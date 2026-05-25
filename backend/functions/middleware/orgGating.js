const admin = require('firebase-admin');

const ACTIVE_ORG_STATUSES = new Set(['active']);

/**
 * Assert that an organisation is in an active state.
 * Pass a pre-fetched org DocumentSnapshot as the second argument to avoid a
 * double Firestore read when the caller has already fetched the doc upstream.
 *
 * Throws with error.code = 404 if the org doc does not exist.
 * Throws with error.code = 403 if the org is not active.
 */
const assertOrgActive = async (orgId, orgDoc = null) => {
  const doc = orgDoc || (await admin.firestore().collection('organizations').doc(orgId).get());

  if (!doc.exists) {
    const error = new Error('Organisation not found');
    error.code = 404;
    throw error;
  }

  const status = doc.data()?.approval_status;
  if (!ACTIVE_ORG_STATUSES.has(status)) {
    const error = new Error('Organisation is not active');
    error.code = 403;
    throw error;
  }
};

module.exports = { assertOrgActive };
