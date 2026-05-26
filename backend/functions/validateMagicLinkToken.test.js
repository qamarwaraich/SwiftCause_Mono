jest.mock('firebase-admin', () => {
  const mock = require('./testUtils/mockFirebaseAdmin');
  mock.initializeApp = jest.fn();
  return mock;
});
jest.mock('firebase-functions', () => ({
  https: { onRequest: (fn) => fn },
  logger: { log: jest.fn(), info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));
jest.mock('firebase-functions/v2/https', () => ({ onRequest: jest.fn() }));
jest.mock('firebase-functions/v2/scheduler', () => ({ onSchedule: jest.fn() }));
jest.mock('firebase-functions/params', () => ({ defineSecret: jest.fn(() => ({})) }));
jest.mock('./handlers/users', () => ({
  createUser: jest.fn(),
  updateUser: jest.fn(),
  deleteUser: jest.fn(),
}));
jest.mock('./handlers/email', () => ({
  sendDonationThankYouEmail: jest.fn(),
  sendContactConfirmationEmail: jest.fn(),
}));
jest.mock('./handlers/webhooks', () => ({
  handleAccountUpdatedStripeWebhook: jest.fn(),
  handlePaymentCompletedStripeWebhook: jest.fn(),
  handleSubscriptionWebhook: jest.fn(),
}));
jest.mock('./handlers/payments', () => ({
  createOnboardingLink: jest.fn(),
  createKioskPaymentIntent: jest.fn(),
  createPaymentIntent: jest.fn(),
  createExpressDashboardLink: jest.fn(),
}));
jest.mock('./handlers/giftAid', () => ({
  exportGiftAidDeclarations: jest.fn(),
  downloadGiftAidExportBatchFile: jest.fn(),
  exportGasdsCsv: jest.fn(),
  downloadGasdsExportBatchFile: jest.fn(),
}));
jest.mock('./handlers/donationsExport', () => ({ exportDonations: jest.fn() }));
jest.mock('./handlers/subscriptionsExport', () => ({ exportSubscriptions: jest.fn() }));
jest.mock('./handlers/kiosksExport', () => ({ exportKiosks: jest.fn() }));
jest.mock('./handlers/campaignsExport', () => ({ exportCampaigns: jest.fn() }));
jest.mock('./handlers/subscriptions', () => ({
  createRecurringSubscription: jest.fn(),
  cancelRecurringSubscription: jest.fn(),
  updateSubscriptionPaymentMethod: jest.fn(),
}));
jest.mock('./handlers/subscriptionManagement', () => ({
  sendSubscriptionMagicLink: jest.fn(),
  verifySubscriptionMagicLink: jest.fn(),
  getSubscriptionsByEmail: jest.fn(),
  createCustomerPortalSession: jest.fn(),
  getPaymentHistory: jest.fn(),
}));
jest.mock('./handlers/triggers', () => ({
  createStripeAccountForNewOrg: jest.fn(),
  sendWelcomeEmailForNewOrg: jest.fn(),
}));
jest.mock('./utils/tokenManager', () => ({
  cleanupExpiredTokens: jest.fn(),
  deleteOldTokens: jest.fn(),
}));
jest.mock('./handlers/signup', () => ({
  verifySignupRecaptcha: jest.fn(),
  validateSignupProfile: jest.fn(),
  completeSignupProfile: jest.fn(),
}));
jest.mock('./handlers/kiosk', () => ({ kioskLogin: jest.fn() }));
jest.mock('./handlers/managedDevices', () => ({
  kioskDeviceRegister: jest.fn(),
  kioskDevicePolicy: jest.fn(),
  kioskDeviceStatus: jest.fn(),
  kioskDeviceHeartbeat: jest.fn(),
  kioskApkDownload: jest.fn(),
  kioskDeviceCommands: jest.fn(),
  kioskDeviceCommandResult: jest.fn(),
  adminCreateDeviceProfile: jest.fn(),
  adminListManagedDevices: jest.fn(),
  adminUpdateManagedDeviceMetadata: jest.fn(),
  adminQueueDeviceCommand: jest.fn(),
  adminListDeviceCommands: jest.fn(),
  adminListDeviceEvents: jest.fn(),
}));
jest.mock('./handlers/verification', () => ({ completeEmailVerification: jest.fn() }));
jest.mock('./handlers/auth', () => ({ logAuthEvent: jest.fn() }));
jest.mock('./handlers/terminal', () => ({ createConnectionToken: jest.fn() }));
jest.mock('./handlers/organizationSettings', () => ({ updateOrganizationSettings: jest.fn() }));
jest.mock('./handlers/backfillSubscriptions', () => ({
  backfillSubscriptionCanonicalFields: jest.fn(),
}));
jest.mock('./handlers/orgApprovals', () => ({
  approveOrganisation: jest.fn(),
  rejectOrganisation: jest.fn(),
  requestOrganisationInfo: jest.fn(),
}));

const crypto = require('crypto');
const admin = require('firebase-admin');
const { validateMagicLinkToken } = require('./index');

const hashToken = (plain) => crypto.createHash('sha256').update(plain).digest('hex');

const makeRequest = (body = {}) => ({
  headers: { origin: 'http://localhost:3000' },
  method: 'POST',
  body,
  connection: { remoteAddress: '127.0.0.1' },
});

const createResponse = () => {
  const res = {
    statusCode: 200,
    body: null,
    headers: {},
    set(key, value) {
      this.headers[key] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
    send(data) {
      this.body = data;
      return this;
    },
  };
  return res;
};

const seedActiveToken = async (plainToken, extraFields = {}) => {
  const tokenHash = hashToken(plainToken);
  const futureMs = Date.now() + 30 * 24 * 60 * 60 * 1000;
  await admin
    .firestore()
    .collection('magicLinkTokens')
    .doc(tokenHash)
    .set({
      tokenHash,
      donationId: 'don_test_001',
      campaignId: 'camp_test_001',
      charityId: 'org_test_001',
      amount: 2300,
      currency: 'gbp',
      purpose: 'gift_aid',
      status: 'active',
      blocked: false,
      validationAttempts: 0,
      expiresAt: admin.firestore.Timestamp.fromMillis(futureMs),
      ...extraFields,
    });
  return tokenHash;
};

describe('validateMagicLinkToken', () => {
  beforeEach(() => {
    admin.__reset();
    jest.clearAllMocks();
  });

  it('returns donorEmail in the response when the token document has one', async () => {
    const plainToken = 'test-token-with-email';
    await seedActiveToken(plainToken, { donorEmail: 'donor@example.com' });

    const res = createResponse();
    await validateMagicLinkToken(makeRequest({ token: plainToken }), res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      valid: true,
      donorEmail: 'donor@example.com',
    });
  });

  it('returns donorEmail as null when the token document has no email', async () => {
    const plainToken = 'test-token-no-email';
    await seedActiveToken(plainToken, { donorEmail: null });

    const res = createResponse();
    await validateMagicLinkToken(makeRequest({ token: plainToken }), res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      valid: true,
      donorEmail: null,
    });
  });

  it('returns all expected fields alongside donorEmail', async () => {
    const plainToken = 'test-token-full-fields';
    await seedActiveToken(plainToken, { donorEmail: 'full@example.com' });

    const res = createResponse();
    await validateMagicLinkToken(makeRequest({ token: plainToken }), res);

    expect(res.body).toMatchObject({
      valid: true,
      donationId: 'don_test_001',
      campaignId: 'camp_test_001',
      charityId: 'org_test_001',
      amount: 2300,
      currency: 'gbp',
      donorEmail: 'full@example.com',
    });
    expect(res.body.expiresAt).toBeDefined();
  });

  it('returns TOKEN_NOT_FOUND for an unknown token', async () => {
    const res = createResponse();
    await validateMagicLinkToken(makeRequest({ token: 'unknown-token' }), res);

    expect(res.statusCode).toBe(404);
    expect(res.body).toMatchObject({ valid: false, error: 'TOKEN_NOT_FOUND' });
  });
});
