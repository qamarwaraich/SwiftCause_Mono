const admin = require('firebase-admin');
const cors = require('../middleware/cors');
const { verifyAuth } = require('../middleware/auth');

const BATCH_SIZE = 400;

const toStringOrNull = (value) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const normalizeEmail = (value) => {
  const email = toStringOrNull(value);
  return email ? email.toLowerCase() : null;
};

const isSystemAdmin = (callerData) => {
  const permissions = Array.isArray(callerData?.permissions) ? callerData.permissions : [];
  return permissions.includes('system_admin');
};

/**
 * One-time admin-triggered backfill.
 *
 * Iterates all subscription documents and promotes missing canonical root
 * fields (donorEmail, donorEmailNormalized, donorName, donorPhone) from
 * their metadata payloads.
 *
 * Only patches documents where a root field is absent AND the corresponding
 * metadata field is present — it never overwrites existing root values.
 *
 * After running this and verifying the output (patched count, spot-checks),
 * the legacy query fallbacks in subscriptionManagement.js (queries 2-4)
 * and the metadata read paths in subscriptionsExport.js can be removed.
 *
 * Endpoint: POST /backfillSubscriptionCanonicalFields
 * Auth: system_admin permission required
 * Response: { success, total, patched, skipped }
 */
const backfillSubscriptionCanonicalFields = (req, res) => {
  return new Promise((resolve, reject) => {
    cors(req, res, () => {
      Promise.resolve(_run(req, res)).then(resolve, reject);
    });
  });
};

const _run = async (req, res) => {
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    let auth;
    try {
      auth = await verifyAuth(req);
    } catch (err) {
      return res.status(err.code || 401).json({ error: err.message || 'Unauthorized' });
    }

    const callerDoc = await admin.firestore().collection('users').doc(auth.uid).get();
    if (!callerDoc.exists || !isSystemAdmin(callerDoc.data() || {})) {
      return res.status(403).json({ error: 'Forbidden: system_admin required' });
    }

    const db = admin.firestore();
    const ref = db.collection('subscriptions');

    let patched = 0;
    let skipped = 0;
    let total = 0;
    let cursor = null;

    for (;;) {
      let query = ref.orderBy(admin.firestore.FieldPath.documentId()).limit(BATCH_SIZE);
      if (cursor) query = query.startAfter(cursor);

      const snap = await query.get();
      if (snap.empty) break;

      cursor = snap.docs[snap.docs.length - 1];
      total += snap.size;

      const batch = db.batch();
      let batchCount = 0;

      snap.docs.forEach((doc) => {
        const data = doc.data();
        const meta = data.metadata || {};

        const hasRootEmailNormalized =
          typeof data.donorEmailNormalized === 'string' && data.donorEmailNormalized.length > 0;
        const hasRootEmail = typeof data.donorEmail === 'string' && data.donorEmail.length > 0;
        const hasRootName = typeof data.donorName === 'string' && data.donorName.length > 0;
        const hasRootPhone = typeof data.donorPhone === 'string' && data.donorPhone.length > 0;

        const metaEmail = toStringOrNull(meta.donorEmail);
        const metaEmailNormalized = normalizeEmail(meta.donorEmail || meta.donorEmailNormalized);
        const metaName = toStringOrNull(meta.donorName);
        const metaPhone = toStringOrNull(meta.donorPhone);

        const needsPatch =
          (!hasRootEmailNormalized && metaEmailNormalized) ||
          (!hasRootEmail && metaEmail) ||
          (!hasRootName && metaName) ||
          (!hasRootPhone && metaPhone);

        if (!needsPatch) {
          skipped++;
          return;
        }

        const update = { updatedAt: admin.firestore.Timestamp.now() };

        if (!hasRootEmailNormalized && metaEmailNormalized) {
          update.donorEmailNormalized = metaEmailNormalized;
        }
        if (!hasRootEmail && metaEmail) {
          update.donorEmail = metaEmail;
        }
        if (!hasRootName && metaName) {
          update.donorName = metaName;
        }
        if (!hasRootPhone && metaPhone) {
          update.donorPhone = metaPhone;
        }

        batch.update(doc.ref, update);
        batchCount++;
        patched++;
      });

      if (batchCount > 0) await batch.commit();
      if (snap.size < BATCH_SIZE) break;
    }

    console.log(
      `[Backfill] subscriptions canonical fields: total=${total} patched=${patched} skipped=${skipped}`,
    );
    return res.status(200).json({ success: true, total, patched, skipped });
  } catch (error) {
    console.error('[Backfill] Error:', error);
    const statusCode = Number.isInteger(error.code) ? error.code : 500;
    return res.status(statusCode).json({ error: error.message || 'Backfill failed' });
  }
};

module.exports = { backfillSubscriptionCanonicalFields, BATCH_SIZE };
