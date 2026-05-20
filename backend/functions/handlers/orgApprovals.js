const admin = require('firebase-admin');
const cors = require('../middleware/cors');
const { verifyAuth } = require('../middleware/auth');
const {
  sendOrgApprovalEmail,
  sendOrgRejectionEmail,
  sendOrgRequestInfoEmail,
} = require('../services/email');

// ─── HttpError ────────────────────────────────────────────────────────────────
// Structured HTTP error with an explicit status code.
// Distinguishing HttpError from unexpected errors allows the handler wrapper to
// send clean 4xx responses without logging stack traces for expected failures.

class HttpError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
  }
}

// ─── Constants ────────────────────────────────────────────────────────────────

const APPROVAL_STATUS = Object.freeze({
  PENDING_REVIEW: 'pending_review',
  APPROVED_KYC_PENDING: 'approved_kyc_pending',
  REJECTED: 'rejected',
});

const MAX = Object.freeze({
  ORG_ID: 128,
  REASON: 2000,
  MESSAGE: 2000,
});

// ─── Input validation ─────────────────────────────────────────────────────────

const parseOrgId = (value) => {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError('orgId is required', 400);
  }
  const trimmed = value.trim();
  if (trimmed.length > MAX.ORG_ID) {
    throw new HttpError('orgId is invalid', 400);
  }
  return trimmed;
};

const parseRequiredText = (value, fieldName, maxLength) => {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(`${fieldName} is required`, 400);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new HttpError(`${fieldName} must be ${maxLength} characters or fewer`, 400);
  }
  return trimmed;
};

// ─── Auth ─────────────────────────────────────────────────────────────────────

const requireSuperAdmin = async (uid) => {
  const callerDoc = await admin.firestore().collection('users').doc(uid).get();
  if (!callerDoc.exists) {
    throw new HttpError('Caller is not a valid user', 403);
  }
  if (callerDoc.data().role !== 'super_admin') {
    throw new HttpError('Only super admins may perform this action', 403);
  }
};

// ─── Transaction helpers ──────────────────────────────────────────────────────

// Reads the org inside an open transaction and asserts it is in pending_review.
// Doing the state check inside the transaction prevents a TOCTOU race where two
// admins act on the same org concurrently — the second commit will see the
// already-updated status and throw 409 instead of writing a duplicate transition.
const readOrgInPendingReview = async (txn, orgRef) => {
  const orgSnap = await txn.get(orgRef);
  if (!orgSnap.exists) {
    throw new HttpError('Organisation not found', 404);
  }
  const orgData = orgSnap.data();
  if (orgData.approval_status !== APPROVAL_STATUS.PENDING_REVIEW) {
    throw new HttpError(
      `Organisation is not in pending_review state (current: ${orgData.approval_status || 'unset'})`,
      409,
    );
  }
  return orgData;
};

// Queues an immutable audit entry within an open transaction.
// The doc ref is created outside the txn callback (no network call) and the
// write is queued via txn.set — landing atomically with the org update.
const queueAuditEntry = (
  txn,
  { orgId, previousStatus, resultingStatus, adminUid, actionType, reason, message },
) => {
  const auditRef = admin.firestore().collection('orgAuditLog').doc();
  const entry = {
    organisation_id: orgId,
    previous_status: previousStatus,
    resulting_status: resultingStatus,
    acting_super_admin_id: adminUid,
    action_type: actionType,
    created_at: admin.firestore.FieldValue.serverTimestamp(),
  };
  if (reason !== undefined) entry.reason = reason;
  if (message !== undefined) entry.message = message;
  txn.set(auditRef, entry);
};

// ─── Email ────────────────────────────────────────────────────────────────────

// Email delivery must not fail the approval action — a failed email should not
// roll back a committed Firestore transaction. We fire-and-forget and log the
// failure for alerting/retry via a separate monitoring channel.
const fireAndForgetEmail = (emailPromise, context) => {
  emailPromise.catch((err) => {
    console.error(
      JSON.stringify({
        severity: 'ERROR',
        message: 'Email delivery failed',
        error: err.message,
        ...context,
      }),
    );
  });
};

// ─── Higher-order handler ─────────────────────────────────────────────────────

// Wraps an inner handler function with CORS, POST-only enforcement, auth
// verification, super-admin role check, and uniform error handling.
// Inner handlers receive (body, adminUid) and return a plain object that becomes
// the 200 response body — they never touch req/res directly.
const withSuperAdminHandler = (handlerFn) => (req, res) => {
  cors(req, res, async () => {
    if (req.method !== 'POST') {
      return res.status(405).send({ error: 'Method not allowed' });
    }
    try {
      const auth = await verifyAuth(req);
      await requireSuperAdmin(auth.uid);
      const result = await handlerFn(req.body ?? {}, auth.uid);
      return res.status(200).send(result);
    } catch (error) {
      // Only log unexpected errors — HttpErrors are intentional control flow.
      if (!(error instanceof HttpError)) {
        console.error(
          JSON.stringify({
            severity: 'ERROR',
            handler: handlerFn.name,
            message: error.message,
            stack: error.stack,
          }),
        );
      }
      const statusCode =
        error instanceof HttpError
          ? error.statusCode
          : Number.isInteger(error.code)
            ? error.code
            : 500;
      return res.status(statusCode).send({ error: error.message || 'Internal server error' });
    }
  });
};

// ─── Handler implementations ──────────────────────────────────────────────────

const handleApprove = async (body, adminUid) => {
  const orgId = parseOrgId(body.orgId);
  const db = admin.firestore();
  const orgRef = db.collection('organizations').doc(orgId);

  // orgData is captured inside the transaction so we can use it for the email
  // after commit without a second Firestore read.
  let orgData;

  await db.runTransaction(async (txn) => {
    orgData = await readOrgInPendingReview(txn, orgRef);

    txn.update(orgRef, {
      approval_status: APPROVAL_STATUS.APPROVED_KYC_PENDING,
      approved_at: admin.firestore.FieldValue.serverTimestamp(),
      approved_by: adminUid,
    });

    queueAuditEntry(txn, {
      orgId,
      previousStatus: orgData.approval_status,
      resultingStatus: APPROVAL_STATUS.APPROVED_KYC_PENDING,
      adminUid,
      actionType: 'approve',
    });
  });

  if (orgData.contact_work_email) {
    fireAndForgetEmail(
      sendOrgApprovalEmail({
        to: orgData.contact_work_email,
        orgName: orgData.legal_name || orgData.name || '',
        recipientName: orgData.contact_full_name || '',
        orgId,
      }),
      { handler: 'approveOrganisation', orgId },
    );
  }

  console.log(
    JSON.stringify({
      severity: 'INFO',
      handler: 'approveOrganisation',
      orgId,
      adminUid,
      resultingStatus: APPROVAL_STATUS.APPROVED_KYC_PENDING,
    }),
  );

  return { success: true, orgId, resultingStatus: APPROVAL_STATUS.APPROVED_KYC_PENDING };
};

const handleReject = async (body, adminUid) => {
  const orgId = parseOrgId(body.orgId);
  const reason = parseRequiredText(body.reason, 'reason', MAX.REASON);
  const db = admin.firestore();
  const orgRef = db.collection('organizations').doc(orgId);

  let orgData;

  await db.runTransaction(async (txn) => {
    orgData = await readOrgInPendingReview(txn, orgRef);

    txn.update(orgRef, {
      approval_status: APPROVAL_STATUS.REJECTED,
      rejection_reason: reason,
      rejected_at: admin.firestore.FieldValue.serverTimestamp(),
      rejected_by: adminUid,
    });

    queueAuditEntry(txn, {
      orgId,
      previousStatus: orgData.approval_status,
      resultingStatus: APPROVAL_STATUS.REJECTED,
      adminUid,
      actionType: 'reject',
      reason,
    });
  });

  if (orgData.contact_work_email) {
    fireAndForgetEmail(
      sendOrgRejectionEmail({
        to: orgData.contact_work_email,
        orgName: orgData.legal_name || orgData.name || '',
        recipientName: orgData.contact_full_name || '',
        reason,
        orgId,
      }),
      { handler: 'rejectOrganisation', orgId },
    );
  }

  console.log(
    JSON.stringify({
      severity: 'INFO',
      handler: 'rejectOrganisation',
      orgId,
      adminUid,
      resultingStatus: APPROVAL_STATUS.REJECTED,
    }),
  );

  return { success: true, orgId, resultingStatus: APPROVAL_STATUS.REJECTED };
};

const handleRequestInfo = async (body, adminUid) => {
  const orgId = parseOrgId(body.orgId);
  const message = parseRequiredText(body.message, 'message', MAX.MESSAGE);
  const db = admin.firestore();
  const orgRef = db.collection('organizations').doc(orgId);

  let orgData;

  await db.runTransaction(async (txn) => {
    orgData = await readOrgInPendingReview(txn, orgRef);

    // Stamp the org so the queue UI can surface "info requested" without
    // querying the audit log. approval_status is intentionally unchanged.
    txn.update(orgRef, {
      info_requested_at: admin.firestore.FieldValue.serverTimestamp(),
      info_requested_by: adminUid,
    });

    queueAuditEntry(txn, {
      orgId,
      previousStatus: orgData.approval_status,
      resultingStatus: APPROVAL_STATUS.PENDING_REVIEW,
      adminUid,
      actionType: 'request_info',
      message,
    });
  });

  if (orgData.contact_work_email) {
    fireAndForgetEmail(
      sendOrgRequestInfoEmail({
        to: orgData.contact_work_email,
        orgName: orgData.legal_name || orgData.name || '',
        recipientName: orgData.contact_full_name || '',
        message,
        orgId,
      }),
      { handler: 'requestOrganisationInfo', orgId },
    );
  }

  console.log(
    JSON.stringify({
      severity: 'INFO',
      handler: 'requestOrganisationInfo',
      orgId,
      adminUid,
    }),
  );

  return { success: true, orgId, resultingStatus: APPROVAL_STATUS.PENDING_REVIEW };
};

// ─── Exports ──────────────────────────────────────────────────────────────────

const approveOrganisation = withSuperAdminHandler(handleApprove);
const rejectOrganisation = withSuperAdminHandler(handleReject);
const requestOrganisationInfo = withSuperAdminHandler(handleRequestInfo);

module.exports = {
  approveOrganisation,
  rejectOrganisation,
  requestOrganisationInfo,
};
