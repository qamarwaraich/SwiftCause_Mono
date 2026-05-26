jest.mock('firebase-admin', () => require('../testUtils/mockFirebaseAdmin'));

const admin = require('firebase-admin');
const { assertOrgActive } = require('./orgGating');

const seedOrg = (id, overrides = {}) =>
  admin
    .firestore()
    .collection('organizations')
    .doc(id)
    .set({
      name: 'Test Org',
      approval_status: 'pending_review',
      ...overrides,
    });

beforeEach(() => admin.__reset());

describe('assertOrgActive', () => {
  it('resolves for an active org', async () => {
    await seedOrg('org-1', { approval_status: 'active' });
    await expect(assertOrgActive('org-1')).resolves.toBeUndefined();
  });

  it('throws 403 for pending_review', async () => {
    await seedOrg('org-1', { approval_status: 'pending_review' });
    const err = await assertOrgActive('org-1').catch((e) => e);
    expect(err.httpStatus).toBe(403);
    expect(err.message).toBe('Organisation is not active');
  });

  it('throws 403 for rejected', async () => {
    await seedOrg('org-1', { approval_status: 'rejected' });
    const err = await assertOrgActive('org-1').catch((e) => e);
    expect(err.httpStatus).toBe(403);
  });

  it('throws 403 for approved_kyc_pending', async () => {
    await seedOrg('org-1', { approval_status: 'approved_kyc_pending' });
    const err = await assertOrgActive('org-1').catch((e) => e);
    expect(err.httpStatus).toBe(403);
  });

  it('throws 403 for paused', async () => {
    await seedOrg('org-1', { approval_status: 'paused' });
    const err = await assertOrgActive('org-1').catch((e) => e);
    expect(err.httpStatus).toBe(403);
  });

  it('throws 404 when org doc does not exist', async () => {
    const err = await assertOrgActive('nonexistent-org').catch((e) => e);
    expect(err.httpStatus).toBe(404);
    expect(err.message).toBe('Organisation not found');
  });

  it('uses a pre-fetched doc and skips a second Firestore read', async () => {
    await seedOrg('org-1', { approval_status: 'active' });
    const orgDoc = await admin.firestore().collection('organizations').doc('org-1').get();

    const getSpy = jest.spyOn(admin.firestore().collection('organizations'), 'doc');
    await assertOrgActive('org-1', orgDoc);
    expect(getSpy).not.toHaveBeenCalled();
    getSpy.mockRestore();
  });

  it('throws 403 when pre-fetched doc has non-active status', async () => {
    await seedOrg('org-1', { approval_status: 'paused' });
    const orgDoc = await admin.firestore().collection('organizations').doc('org-1').get();
    const err = await assertOrgActive('org-1', orgDoc).catch((e) => e);
    expect(err.httpStatus).toBe(403);
  });
});
