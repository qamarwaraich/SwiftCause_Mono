jest.mock('firebase-admin', () => require('../testUtils/mockFirebaseAdmin'));
jest.mock('../middleware/cors', () => (req, res, callback) => callback());
jest.mock('../middleware/auth', () => ({
  verifyAuth: jest.fn(),
}));
jest.mock('../services/email', () => ({
  sendOrgApprovalEmail: jest.fn().mockResolvedValue(undefined),
  sendOrgRejectionEmail: jest.fn().mockResolvedValue(undefined),
  sendOrgRequestInfoEmail: jest.fn().mockResolvedValue(undefined),
}));

const admin = require('firebase-admin');
const { verifyAuth } = require('../middleware/auth');
const {
  approveOrganisation,
  rejectOrganisation,
  requestOrganisationInfo,
} = require('./orgApprovals');
const {
  sendOrgApprovalEmail,
  sendOrgRejectionEmail,
  sendOrgRequestInfoEmail,
} = require('../services/email');

// ─── Test helpers ─────────────────────────────────────────────────────────────

const createResponse = () => {
  const res = { statusCode: 200, body: null };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.send = (payload) => {
    res.body = payload;
    return res;
  };
  return res;
};

const createRequest = (body, method = 'POST') => ({
  method,
  body,
  headers: { authorization: 'Bearer test-token' },
});

const invokeHandler = (handler) => async (request) => {
  let done;
  const finished = new Promise((resolve) => {
    done = resolve;
  });

  const response = createResponse();
  const originalSend = response.send.bind(response);
  response.send = (payload) => {
    originalSend(payload);
    done();
    return response;
  };

  handler(request, response);
  await finished;
  return response;
};

const invokeApprove = invokeHandler(approveOrganisation);
const invokeReject = invokeHandler(rejectOrganisation);
const invokeRequestInfo = invokeHandler(requestOrganisationInfo);

// ─── Seed helpers ─────────────────────────────────────────────────────────────

const seedOrg = (id, overrides = {}) =>
  admin
    .firestore()
    .collection('organizations')
    .doc(id)
    .set({
      name: 'Test Org',
      legal_name: 'Test Org Ltd',
      approval_status: 'pending_review',
      contact_work_email: 'contact@testorg.example',
      contact_full_name: 'Jane Smith',
      ...overrides,
    });

const seedUser = (uid, overrides = {}) =>
  admin
    .firestore()
    .collection('users')
    .doc(uid)
    .set({
      role: 'super_admin',
      ...overrides,
    });

const getOrg = (id) => admin.__getDoc('organizations', id);

const getAuditEntries = (orgId) =>
  admin.__getCollection('orgAuditLog').filter((e) => e.data.organisation_id === orgId);

// ─── approveOrganisation ──────────────────────────────────────────────────────

describe('approveOrganisation', () => {
  beforeEach(() => {
    admin.__reset();
    jest.clearAllMocks();
    verifyAuth.mockResolvedValue({ uid: 'admin-1' });
    process.env.GCLOUD_PROJECT = 'swiftcause-app';
  });

  it('transitions org to approved_kyc_pending and returns 200', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    const res = await invokeApprove(createRequest({ orgId: 'org-1' }));

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      success: true,
      orgId: 'org-1',
      resultingStatus: 'approved_kyc_pending',
    });

    const org = getOrg('org-1');
    expect(org.approval_status).toBe('approved_kyc_pending');
    expect(org.approved_by).toBe('admin-1');
    expect(org.approved_at).toBeDefined();
  });

  it('writes an audit entry with correct fields', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    await invokeApprove(createRequest({ orgId: 'org-1' }));

    const entries = getAuditEntries('org-1');
    expect(entries).toHaveLength(1);
    expect(entries[0].data).toMatchObject({
      organisation_id: 'org-1',
      previous_status: 'pending_review',
      resulting_status: 'approved_kyc_pending',
      acting_super_admin_id: 'admin-1',
      action_type: 'approve',
    });
    expect(entries[0].data).not.toHaveProperty('reason');
    expect(entries[0].data).not.toHaveProperty('message');
  });

  it('returns 409 when org is not in pending_review', async () => {
    await seedOrg('org-1', { approval_status: 'approved_kyc_pending' });
    await seedUser('admin-1');

    const res = await invokeApprove(createRequest({ orgId: 'org-1' }));

    expect(res.statusCode).toBe(409);
    expect(getOrg('org-1').approval_status).toBe('approved_kyc_pending');
  });

  it('returns 404 when org does not exist', async () => {
    await seedUser('admin-1');

    const res = await invokeApprove(createRequest({ orgId: 'ghost-org' }));

    expect(res.statusCode).toBe(404);
  });

  it('returns 403 for a non-super-admin caller', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1', { role: 'admin' });

    const res = await invokeApprove(createRequest({ orgId: 'org-1' }));

    expect(res.statusCode).toBe(403);
    expect(getOrg('org-1').approval_status).toBe('pending_review');
  });

  it('returns 403 when caller user doc does not exist', async () => {
    await seedOrg('org-1');

    const res = await invokeApprove(createRequest({ orgId: 'org-1' }));

    expect(res.statusCode).toBe(403);
  });

  it('returns 400 when orgId is missing', async () => {
    await seedUser('admin-1');

    const res = await invokeApprove(createRequest({}));

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ error: 'orgId is required' });
  });

  it('returns 405 for non-POST requests', async () => {
    const res = await invokeApprove(createRequest({ orgId: 'org-1' }, 'GET'));

    expect(res.statusCode).toBe(405);
  });

  it('returns 400 when orgId exceeds 128 characters', async () => {
    await seedUser('admin-1');

    const res = await invokeApprove(createRequest({ orgId: 'x'.repeat(129) }));

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ error: 'orgId is invalid' });
  });

  // parseOrgId checks typeof — non-string values must never slip through to Firestore
  it.each([
    ['number', 42],
    ['null', null],
    ['object', { id: 'org-1' }],
  ])('returns 400 when orgId is %s', async (_, invalidId) => {
    await seedUser('admin-1');

    const res = await invokeApprove(createRequest({ orgId: invalidId }));

    expect(res.statusCode).toBe(400);
  });

  // Validates that ALL non-pending_review states are rejected, not just one
  it.each([['approved_kyc_pending'], ['rejected'], ['active']])(
    'returns 409 when org is in %s state',
    async (status) => {
      await seedOrg('org-1', { approval_status: status });
      await seedUser('admin-1');

      const res = await invokeApprove(createRequest({ orgId: 'org-1' }));

      expect(res.statusCode).toBe(409);
      expect(getOrg('org-1').approval_status).toBe(status);
    },
  );
});

// ─── rejectOrganisation ───────────────────────────────────────────────────────

describe('rejectOrganisation', () => {
  beforeEach(() => {
    admin.__reset();
    jest.clearAllMocks();
    verifyAuth.mockResolvedValue({ uid: 'admin-1' });
    process.env.GCLOUD_PROJECT = 'swiftcause-app';
  });

  it('transitions org to rejected, stores reason, and returns 200', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    const res = await invokeReject(
      createRequest({ orgId: 'org-1', reason: 'Incomplete application' }),
    );

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      success: true,
      orgId: 'org-1',
      resultingStatus: 'rejected',
    });

    const org = getOrg('org-1');
    expect(org.approval_status).toBe('rejected');
    expect(org.rejection_reason).toBe('Incomplete application');
    expect(org.rejected_by).toBe('admin-1');
    expect(org.rejected_at).toBeDefined();
  });

  it('writes an audit entry with reason', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    await invokeReject(createRequest({ orgId: 'org-1', reason: 'Incomplete application' }));

    const entries = getAuditEntries('org-1');
    expect(entries).toHaveLength(1);
    expect(entries[0].data).toMatchObject({
      organisation_id: 'org-1',
      previous_status: 'pending_review',
      resulting_status: 'rejected',
      acting_super_admin_id: 'admin-1',
      action_type: 'reject',
      reason: 'Incomplete application',
    });
  });

  it('returns 400 when reason is missing', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    const res = await invokeReject(createRequest({ orgId: 'org-1' }));

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ error: 'reason is required' });
  });

  it('returns 400 when reason is blank whitespace', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    const res = await invokeReject(createRequest({ orgId: 'org-1', reason: '   ' }));

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ error: 'reason is required' });
  });

  it('returns 400 when reason exceeds max length', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    const res = await invokeReject(createRequest({ orgId: 'org-1', reason: 'x'.repeat(2001) }));

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ error: 'reason must be 2000 characters or fewer' });
  });

  it('returns 409 when org is not in pending_review', async () => {
    await seedOrg('org-1', { approval_status: 'rejected' });
    await seedUser('admin-1');

    const res = await invokeReject(
      createRequest({ orgId: 'org-1', reason: 'Duplicate submission' }),
    );

    expect(res.statusCode).toBe(409);
  });

  it('returns 403 for a non-super-admin caller', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1', { role: 'admin' });

    const res = await invokeReject(createRequest({ orgId: 'org-1', reason: 'Incomplete' }));

    expect(res.statusCode).toBe(403);
    expect(getOrg('org-1').approval_status).toBe('pending_review');
  });

  // Boundary: exactly 2000 chars is valid; 2001 is already tested above
  it('accepts reason at exactly the 2000-character limit', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    const reason = 'x'.repeat(2000);
    const res = await invokeReject(createRequest({ orgId: 'org-1', reason }));

    expect(res.statusCode).toBe(200);
    expect(getOrg('org-1').rejection_reason).toBe(reason);
  });

  it.each([['approved_kyc_pending'], ['active']])(
    'returns 409 when org is in %s state',
    async (status) => {
      await seedOrg('org-1', { approval_status: status });
      await seedUser('admin-1');

      const res = await invokeReject(createRequest({ orgId: 'org-1', reason: 'Too late' }));

      expect(res.statusCode).toBe(409);
      expect(getOrg('org-1').approval_status).toBe(status);
    },
  );
});

// ─── requestOrganisationInfo ──────────────────────────────────────────────────

describe('requestOrganisationInfo', () => {
  beforeEach(() => {
    admin.__reset();
    jest.clearAllMocks();
    verifyAuth.mockResolvedValue({ uid: 'admin-1' });
    process.env.GCLOUD_PROJECT = 'swiftcause-app';
  });

  it('preserves pending_review, stamps info_requested fields, and returns 200', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    const res = await invokeRequestInfo(
      createRequest({ orgId: 'org-1', message: 'Please provide proof of registration' }),
    );

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      success: true,
      orgId: 'org-1',
      resultingStatus: 'pending_review',
    });

    const org = getOrg('org-1');
    expect(org.approval_status).toBe('pending_review');
    expect(org.info_requested_by).toBe('admin-1');
    expect(org.info_requested_at).toBeDefined();
  });

  it('writes an audit entry with message and pending_review as resulting_status', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    await invokeRequestInfo(
      createRequest({ orgId: 'org-1', message: 'Please provide proof of registration' }),
    );

    const entries = getAuditEntries('org-1');
    expect(entries).toHaveLength(1);
    expect(entries[0].data).toMatchObject({
      organisation_id: 'org-1',
      previous_status: 'pending_review',
      resulting_status: 'pending_review',
      acting_super_admin_id: 'admin-1',
      action_type: 'request_info',
      message: 'Please provide proof of registration',
    });
  });

  it('returns 400 when message is missing', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    const res = await invokeRequestInfo(createRequest({ orgId: 'org-1' }));

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ error: 'message is required' });
  });

  it('returns 400 when message is blank whitespace', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    const res = await invokeRequestInfo(createRequest({ orgId: 'org-1', message: '   ' }));

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ error: 'message is required' });
  });

  it('returns 409 when org is not in pending_review', async () => {
    await seedOrg('org-1', { approval_status: 'approved_kyc_pending' });
    await seedUser('admin-1');

    const res = await invokeRequestInfo(
      createRequest({ orgId: 'org-1', message: 'Need more info' }),
    );

    expect(res.statusCode).toBe(409);
    expect(getOrg('org-1').approval_status).toBe('approved_kyc_pending');
  });

  it('returns 403 for a non-super-admin caller', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1', { role: 'admin' });

    const res = await invokeRequestInfo(
      createRequest({ orgId: 'org-1', message: 'Need more info' }),
    );

    expect(res.statusCode).toBe(403);
  });

  it('returns 400 when message exceeds 2000 characters', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    const res = await invokeRequestInfo(
      createRequest({ orgId: 'org-1', message: 'x'.repeat(2001) }),
    );

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ error: 'message must be 2000 characters or fewer' });
  });

  // request_info never changes approval_status, so a second call on the same org
  // should also succeed — documents the intentional idempotency of this action
  it('two consecutive request-info calls both succeed and each write an audit entry', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    const [res1, res2] = await Promise.all([
      invokeRequestInfo(createRequest({ orgId: 'org-1', message: 'First request' })),
      invokeRequestInfo(createRequest({ orgId: 'org-1', message: 'Second request' })),
    ]);

    expect(res1.statusCode).toBe(200);
    expect(res2.statusCode).toBe(200);
    expect(getOrg('org-1').approval_status).toBe('pending_review');
    expect(getAuditEntries('org-1')).toHaveLength(2);
  });
});

// ─── Email side effects ───────────────────────────────────────────────────────

// These tests verify that the correct email function is invoked with the correct
// payload after a successful action. Email is fire-and-forget but the call itself
// is synchronous inside the handler, so it is observable immediately after await.

describe('email side effects', () => {
  beforeEach(() => {
    admin.__reset();
    jest.clearAllMocks();
    verifyAuth.mockResolvedValue({ uid: 'admin-1' });
    process.env.GCLOUD_PROJECT = 'swiftcause-app';
  });

  it('approve: sends approval email with correct arguments', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    await invokeApprove(createRequest({ orgId: 'org-1' }));

    expect(sendOrgApprovalEmail).toHaveBeenCalledTimes(1);
    expect(sendOrgApprovalEmail).toHaveBeenCalledWith({
      to: 'contact@testorg.example',
      orgName: 'Test Org Ltd',
      recipientName: 'Jane Smith',
      orgId: 'org-1',
    });
  });

  it('reject: sends rejection email with reason', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    await invokeReject(createRequest({ orgId: 'org-1', reason: 'Incomplete application' }));

    expect(sendOrgRejectionEmail).toHaveBeenCalledTimes(1);
    expect(sendOrgRejectionEmail).toHaveBeenCalledWith({
      to: 'contact@testorg.example',
      orgName: 'Test Org Ltd',
      recipientName: 'Jane Smith',
      reason: 'Incomplete application',
      orgId: 'org-1',
    });
  });

  it('requestInfo: sends info-request email with message', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    await invokeRequestInfo(
      createRequest({ orgId: 'org-1', message: 'Please provide proof of registration' }),
    );

    expect(sendOrgRequestInfoEmail).toHaveBeenCalledTimes(1);
    expect(sendOrgRequestInfoEmail).toHaveBeenCalledWith({
      to: 'contact@testorg.example',
      orgName: 'Test Org Ltd',
      recipientName: 'Jane Smith',
      message: 'Please provide proof of registration',
      orgId: 'org-1',
    });
  });

  // The email guard is `if (orgData.contact_work_email)` — a missing email must
  // not cause the handler to crash and must not invoke the email service
  it('approve: skips email when org has no contact_work_email', async () => {
    await seedOrg('org-1', { contact_work_email: null });
    await seedUser('admin-1');

    const res = await invokeApprove(createRequest({ orgId: 'org-1' }));

    expect(res.statusCode).toBe(200);
    expect(sendOrgApprovalEmail).not.toHaveBeenCalled();
  });

  // Email must not be triggered when the action itself fails
  it('approve: does not send email when action fails with 409', async () => {
    await seedOrg('org-1', { approval_status: 'approved_kyc_pending' });
    await seedUser('admin-1');

    await invokeApprove(createRequest({ orgId: 'org-1' }));

    expect(sendOrgApprovalEmail).not.toHaveBeenCalled();
  });

  it('reject: does not send email when action fails with 403', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1', { role: 'admin' });

    await invokeReject(createRequest({ orgId: 'org-1', reason: 'Incomplete' }));

    expect(sendOrgRejectionEmail).not.toHaveBeenCalled();
  });
});

// ─── Email failure resilience ─────────────────────────────────────────────────

// A SendGrid failure must NEVER roll back a committed Firestore transaction.
// The handler fires email as a side effect and returns 200 regardless of delivery.

describe('email failure resilience', () => {
  beforeEach(() => {
    admin.__reset();
    jest.clearAllMocks();
    verifyAuth.mockResolvedValue({ uid: 'admin-1' });
    process.env.GCLOUD_PROJECT = 'swiftcause-app';
  });

  it('approve: returns 200 and persists state when email rejects', async () => {
    sendOrgApprovalEmail.mockRejectedValueOnce(new Error('SendGrid timeout'));
    await seedOrg('org-1');
    await seedUser('admin-1');

    const res = await invokeApprove(createRequest({ orgId: 'org-1' }));

    expect(res.statusCode).toBe(200);
    expect(getOrg('org-1').approval_status).toBe('approved_kyc_pending');
    expect(getAuditEntries('org-1')).toHaveLength(1);
  });

  it('reject: returns 200 and persists state when email rejects', async () => {
    sendOrgRejectionEmail.mockRejectedValueOnce(new Error('SendGrid timeout'));
    await seedOrg('org-1');
    await seedUser('admin-1');

    const res = await invokeReject(createRequest({ orgId: 'org-1', reason: 'Incomplete' }));

    expect(res.statusCode).toBe(200);
    expect(getOrg('org-1').approval_status).toBe('rejected');
    expect(getAuditEntries('org-1')).toHaveLength(1);
  });

  it('requestInfo: returns 200 and persists state when email rejects', async () => {
    sendOrgRequestInfoEmail.mockRejectedValueOnce(new Error('SendGrid timeout'));
    await seedOrg('org-1');
    await seedUser('admin-1');

    const res = await invokeRequestInfo(
      createRequest({ orgId: 'org-1', message: 'Need more info' }),
    );

    expect(res.statusCode).toBe(200);
    expect(getOrg('org-1').approval_status).toBe('pending_review');
    expect(getAuditEntries('org-1')).toHaveLength(1);
  });
});

// ─── Concurrency — TOCTOU protection ─────────────────────────────────────────

// These tests validate that Firestore transactions prevent double-processing.
// The mock serializes transactions via a promise gate, mirroring the guarantee
// that production Firestore transactions provide: the second actor reads the
// state committed by the first and hits 409.

describe('concurrency — TOCTOU protection', () => {
  beforeEach(() => {
    admin.__reset();
    jest.clearAllMocks();
    verifyAuth.mockResolvedValue({ uid: 'admin-1' });
    process.env.GCLOUD_PROJECT = 'swiftcause-app';
  });

  it('two simultaneous approvals: exactly one succeeds and one audit entry is written', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    const [res1, res2] = await Promise.all([
      invokeApprove(createRequest({ orgId: 'org-1' })),
      invokeApprove(createRequest({ orgId: 'org-1' })),
    ]);

    const statuses = [res1.statusCode, res2.statusCode].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    expect(getOrg('org-1').approval_status).toBe('approved_kyc_pending');
    expect(getAuditEntries('org-1')).toHaveLength(1);
  });

  it('simultaneous approve and reject: exactly one succeeds', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    const [approveRes, rejectRes] = await Promise.all([
      invokeApprove(createRequest({ orgId: 'org-1' })),
      invokeReject(createRequest({ orgId: 'org-1', reason: 'Rejected simultaneously' })),
    ]);

    const statuses = [approveRes.statusCode, rejectRes.statusCode].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    // Org must be in exactly one terminal state — no hybrid write
    const finalStatus = getOrg('org-1').approval_status;
    expect(['approved_kyc_pending', 'rejected']).toContain(finalStatus);
    expect(getAuditEntries('org-1')).toHaveLength(1);
  });

  it('two simultaneous rejects: exactly one succeeds', async () => {
    await seedOrg('org-1');
    await seedUser('admin-1');

    const [res1, res2] = await Promise.all([
      invokeReject(createRequest({ orgId: 'org-1', reason: 'First rejection' })),
      invokeReject(createRequest({ orgId: 'org-1', reason: 'Second rejection' })),
    ]);

    const statuses = [res1.statusCode, res2.statusCode].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    expect(getOrg('org-1').approval_status).toBe('rejected');
    expect(getAuditEntries('org-1')).toHaveLength(1);
  });
});
