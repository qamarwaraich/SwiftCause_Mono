#!/usr/bin/env node
'use strict';

// Must be set before firebase-admin is required.
// Ports must match backend/firebase.json emulator config — update here if they change there.
const EMULATOR_HOST = '127.0.0.1';
const AUTH_EMULATOR_PORT = 9099;
const FIRESTORE_EMULATOR_PORT = 8081;

process.env.FIRESTORE_EMULATOR_HOST = `${EMULATOR_HOST}:${FIRESTORE_EMULATOR_PORT}`;
process.env.FIREBASE_AUTH_EMULATOR_HOST = `${EMULATOR_HOST}:${AUTH_EMULATOR_PORT}`;

const admin = require('firebase-admin');
const http = require('http');

admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'swiftcause-app' });
const db = admin.firestore();
const auth = admin.auth();

const ORG_ID = 'seed-org-001';
const CAMPAIGN_1_ID = 'seed-campaign-001';
const CAMPAIGN_2_ID = 'seed-campaign-002';
const CAMPAIGN_3_ID = 'seed-campaign-003';
const CAMPAIGN_4_ID = 'seed-campaign-004';
const CAMPAIGN_5_ID = 'seed-campaign-005';
const CAMPAIGN_6_ID = 'seed-campaign-006';
const KIOSK_1_ID = 'seed-kiosk-001';
const KIOSK_2_ID = 'seed-kiosk-002';
const ALL_CAMPAIGN_IDS = [
  CAMPAIGN_1_ID,
  CAMPAIGN_2_ID,
  CAMPAIGN_3_ID,
  CAMPAIGN_4_ID,
  CAMPAIGN_5_ID,
  CAMPAIGN_6_ID,
];
const TEST_EMAIL = 'admin@test.local';
const TEST_PASSWORD = 'password123';

const ADMIN_PERMISSIONS = [
  'view_dashboard',
  'view_campaigns',
  'export_campaigns',
  'create_campaign',
  'edit_campaign',
  'delete_campaign',
  'view_kiosks',
  'export_kiosks',
  'create_kiosk',
  'edit_kiosk',
  'delete_kiosk',
  'assign_campaigns',
  'view_donations',
  'export_subscriptions',
  'export_donations',
  'export_giftaid',
  'download_giftaid_exports',
  'view_users',
  'create_user',
  'edit_user',
  'delete_user',
  'change_org_identity',
  'change_org_branding',
  'manage_permissions',
];

// Creates a password-auth user via the Auth emulator REST API, which allows
// immediate email/password sign-in without an email verification step.
function createAuthUserViaRest() {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      returnSecureToken: true,
    });
    const options = {
      hostname: EMULATOR_HOST,
      port: AUTH_EMULATOR_PORT,
      path: '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        const parsed = JSON.parse(data);
        if (parsed.error) return reject(new Error(parsed.error.message));
        resolve(parsed.localId);
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function seed() {
  console.log('Seeding Firebase emulator...\n');

  // Idempotent: remove existing test user if present
  try {
    const existing = await auth.getUserByEmail(TEST_EMAIL);
    await auth.deleteUser(existing.uid);
    console.log('Removed existing test user for clean re-seed.');
  } catch (e) {
    if (e.code !== 'auth/user-not-found') throw e;
  }

  const uid = await createAuthUserViaRest();
  await auth.updateUser(uid, { emailVerified: true });
  console.log(`Auth user created: ${TEST_EMAIL} (uid: ${uid})`);

  const now = new Date().toISOString();
  const batch = db.batch();

  batch.set(db.collection('users').doc(uid), {
    username: 'Test Admin',
    email: TEST_EMAIL,
    role: 'admin',
    permissions: ADMIN_PERMISSIONS,
    isActive: true,
    createdAt: now,
    organizationId: ORG_ID,
    emailVerified: true,
  });

  // Org pre-marked as Stripe-connected so the connect/onboarding screen is skipped
  batch.set(db.collection('organizations').doc(ORG_ID), {
    name: 'Test Charity',
    legal_name: 'Test Charity',
    type: 'registered_charity',
    currency: 'GBP',
    tags: [],
    createdAt: now,
    charity_number: '1234567',
    registered_nation: 'england_wales',
    registered_postcode: 'SW1A 1AA',
    entity_type: 'registered_charity',
    contact_full_name: 'Test Admin',
    contact_role: 'trustee',
    contact_work_email: TEST_EMAIL,
    contact_phone: '+447700000001',
    authorised_signatory: true,
    authorised_signatory_at: now,
    authorised_signatory_on_behalf_of: 'Test Charity',
    gift_aid_registered: 'yes',
    hmrc_charity_reference: 'AA12345',
    primary_setting: 'events',
    estimated_monthly_volume_band: '500_2k',
    terms_accepted: true,
    terms_accepted_at: now,
    terms_policy_version_hash: 'seed',
    privacy_accepted: true,
    privacy_accepted_at: now,
    privacy_policy_version_hash: 'seed',
    marketing_consent: false,
    marketing_consent_at: null,
    marketing_policy_version_hash: null,
    stripe: {
      accountId: 'acct_1RbHd9QKGKb5ypYF',
      chargesEnabled: true,
      payoutsEnabled: true,
    },
    settings: {
      displayName: 'Test Charity',
      logoUrl: null,
      idleImageUrl: null,
      accentColorHex: '#0070f3',
      thankYouMessage: 'Thank you for your donation!',
      updatedAt: now,
      updatedBy: uid,
    },
  });

  batch.set(db.collection('campaigns').doc(CAMPAIGN_1_ID), {
    title: 'Emergency Food Aid',
    description: 'Providing emergency food packages to families in need.',
    goal: 10000,
    raised: 2450,
    coverImageUrl: '',
    category: 'humanitarian',
    tags: ['food', 'emergency'],
    status: 'active',
    createdAt: now,
    organizationId: ORG_ID,
    donationCount: 18,
    isGlobal: false,
    assignedKiosks: [KIOSK_1_ID, KIOSK_2_ID],
    configuration: {
      predefinedAmounts: [5, 10, 25, 50],
      allowCustomAmount: true,
      minCustomAmount: 1,
      maxCustomAmount: 1000,
      suggestedAmounts: [10, 25, 50],
      enableRecurring: true,
      recurringIntervals: ['monthly', 'quarterly', 'yearly'],
      defaultRecurringInterval: 'monthly',
      displayStyle: 'grid',
      showProgressBar: true,
      showDonorCount: true,
      showRecentDonations: true,
      maxRecentDonations: 5,
      primaryCTAText: 'Donate Now',
      theme: 'default',
      requiredFields: ['email', 'name'],
      optionalFields: ['phone'],
      enableAnonymousDonations: false,
      enableSocialSharing: true,
      enableDonorWall: false,
      enableComments: false,
      giftAidEnabled: true,
    },
  });

  batch.set(db.collection('campaigns').doc(CAMPAIGN_2_ID), {
    title: 'Winter Warmth Appeal',
    description: 'Supplying warm clothing and blankets to homeless individuals.',
    goal: 5000,
    raised: 900,
    coverImageUrl: '',
    category: 'homelessness',
    tags: ['winter', 'clothing'],
    status: 'active',
    createdAt: now,
    organizationId: ORG_ID,
    donationCount: 7,
    isGlobal: false,
    assignedKiosks: [KIOSK_1_ID, KIOSK_2_ID],
    configuration: {
      predefinedAmounts: [5, 10, 20],
      allowCustomAmount: true,
      minCustomAmount: 1,
      maxCustomAmount: 500,
      suggestedAmounts: [10, 20],
      enableRecurring: false,
      recurringIntervals: [],
      defaultRecurringInterval: 'monthly',
      displayStyle: 'list',
      showProgressBar: true,
      showDonorCount: false,
      showRecentDonations: false,
      maxRecentDonations: 3,
      primaryCTAText: 'Give Now',
      theme: 'minimal',
      requiredFields: ['email'],
      optionalFields: ['name', 'phone'],
      enableAnonymousDonations: true,
      enableSocialSharing: false,
      enableDonorWall: false,
      enableComments: false,
      giftAidEnabled: true,
    },
  });

  batch.set(db.collection('campaigns').doc(CAMPAIGN_3_ID), {
    title: 'Clean Water for All',
    description: 'Funding wells and water purification in rural communities.',
    goal: 20000,
    raised: 8100,
    coverImageUrl: '',
    category: 'water',
    tags: ['water', 'health'],
    status: 'active',
    createdAt: now,
    organizationId: ORG_ID,
    donationCount: 53,
    isGlobal: false,
    assignedKiosks: [KIOSK_1_ID, KIOSK_2_ID],
    configuration: {
      predefinedAmounts: [10, 25, 50, 100],
      allowCustomAmount: true,
      minCustomAmount: 5,
      maxCustomAmount: 2000,
      suggestedAmounts: [25, 50, 100],
      enableRecurring: true,
      recurringIntervals: ['monthly', 'yearly'],
      defaultRecurringInterval: 'monthly',
      displayStyle: 'grid',
      showProgressBar: true,
      showDonorCount: true,
      showRecentDonations: true,
      maxRecentDonations: 5,
      primaryCTAText: 'Fund a Well',
      theme: 'vibrant',
      requiredFields: ['email', 'name'],
      optionalFields: ['phone', 'address'],
      enableAnonymousDonations: false,
      enableSocialSharing: true,
      enableDonorWall: true,
      enableComments: false,
      giftAidEnabled: true,
    },
  });

  batch.set(db.collection('campaigns').doc(CAMPAIGN_4_ID), {
    title: "Children's Education Fund",
    description: 'Supporting school supplies and tutoring for underprivileged children.',
    goal: 8000,
    raised: 3200,
    coverImageUrl: '',
    category: 'education',
    tags: ['children', 'education'],
    status: 'active',
    createdAt: now,
    organizationId: ORG_ID,
    donationCount: 31,
    isGlobal: false,
    assignedKiosks: [KIOSK_1_ID, KIOSK_2_ID],
    configuration: {
      predefinedAmounts: [5, 15, 30, 60],
      allowCustomAmount: true,
      minCustomAmount: 1,
      maxCustomAmount: 500,
      suggestedAmounts: [15, 30],
      enableRecurring: true,
      recurringIntervals: ['monthly', 'quarterly'],
      defaultRecurringInterval: 'monthly',
      displayStyle: 'carousel',
      showProgressBar: true,
      showDonorCount: true,
      showRecentDonations: false,
      maxRecentDonations: 3,
      primaryCTAText: 'Support a Child',
      theme: 'elegant',
      requiredFields: ['email', 'name'],
      optionalFields: ['phone'],
      enableAnonymousDonations: false,
      enableSocialSharing: true,
      enableDonorWall: false,
      enableComments: true,
      giftAidEnabled: true,
    },
  });

  batch.set(db.collection('campaigns').doc(CAMPAIGN_5_ID), {
    title: 'Mental Health Awareness',
    description: 'Providing free counselling sessions and mental health resources.',
    goal: 6000,
    raised: 1750,
    coverImageUrl: '',
    category: 'health',
    tags: ['mental-health', 'wellbeing'],
    status: 'active',
    createdAt: now,
    organizationId: ORG_ID,
    donationCount: 14,
    isGlobal: false,
    assignedKiosks: [KIOSK_1_ID, KIOSK_2_ID],
    configuration: {
      predefinedAmounts: [5, 10, 20, 40],
      allowCustomAmount: true,
      minCustomAmount: 1,
      maxCustomAmount: 500,
      suggestedAmounts: [10, 20],
      enableRecurring: false,
      recurringIntervals: [],
      defaultRecurringInterval: 'monthly',
      displayStyle: 'grid',
      showProgressBar: true,
      showDonorCount: false,
      showRecentDonations: false,
      maxRecentDonations: 3,
      primaryCTAText: 'Donate Now',
      theme: 'minimal',
      requiredFields: ['email'],
      optionalFields: ['name'],
      enableAnonymousDonations: true,
      enableSocialSharing: false,
      enableDonorWall: false,
      enableComments: false,
      giftAidEnabled: true,
    },
  });

  batch.set(db.collection('campaigns').doc(CAMPAIGN_6_ID), {
    title: 'Elderly Companion Programme',
    description: 'Funding regular visits and activities for isolated elderly residents.',
    goal: 4000,
    raised: 4250,
    coverImageUrl: '',
    category: 'elderly',
    tags: ['elderly', 'community'],
    status: 'exceeded',
    createdAt: now,
    organizationId: ORG_ID,
    donationCount: 42,
    isGlobal: false,
    assignedKiosks: [KIOSK_1_ID, KIOSK_2_ID],
    configuration: {
      predefinedAmounts: [5, 10, 25],
      allowCustomAmount: true,
      minCustomAmount: 1,
      maxCustomAmount: 250,
      suggestedAmounts: [10, 25],
      enableRecurring: true,
      recurringIntervals: ['monthly'],
      defaultRecurringInterval: 'monthly',
      displayStyle: 'list',
      showProgressBar: true,
      showDonorCount: true,
      showRecentDonations: true,
      maxRecentDonations: 5,
      primaryCTAText: 'Keep Going',
      theme: 'default',
      requiredFields: ['email', 'name'],
      optionalFields: ['phone'],
      enableAnonymousDonations: false,
      enableSocialSharing: true,
      enableDonorWall: true,
      enableComments: true,
      giftAidEnabled: true,
    },
  });

  batch.set(db.collection('kiosks').doc(KIOSK_1_ID), {
    name: 'Entrance Kiosk',
    location: 'Main Entrance',
    status: 'online',
    lastActive: now,
    totalDonations: 84,
    totalRaised: 9200,
    accessCode: 'TEST1234',
    assignedCampaigns: ALL_CAMPAIGN_IDS,
    defaultCampaign: CAMPAIGN_1_ID,
    organizationId: ORG_ID,
    settings: {
      displayMode: 'grid',
      showAllCampaigns: false,
      maxCampaignsDisplay: 6,
      autoRotateCampaigns: false,
    },
  });

  batch.set(db.collection('kiosks').doc(KIOSK_2_ID), {
    name: 'Hall Kiosk',
    location: 'Community Hall',
    status: 'online',
    lastActive: now,
    totalDonations: 47,
    totalRaised: 5100,
    accessCode: 'TEST5678',
    assignedCampaigns: ALL_CAMPAIGN_IDS,
    defaultCampaign: CAMPAIGN_3_ID,
    organizationId: ORG_ID,
    settings: {
      displayMode: 'carousel',
      showAllCampaigns: false,
      maxCampaignsDisplay: 6,
      autoRotateCampaigns: true,
      rotationInterval: 8,
    },
  });

  await batch.commit();

  console.log('\n=== Emulator seed complete ===');
  console.log(`  Login email    : ${TEST_EMAIL}`);
  console.log(`  Login password : ${TEST_PASSWORD}`);
  console.log(`  Org ID         : ${ORG_ID}`);
  console.log(`  Kiosk 1        : ${KIOSK_1_ID}  access code: TEST1234`);
  console.log(`  Kiosk 2        : ${KIOSK_2_ID}  access code: TEST5678`);
  console.log(`  Campaigns      : ${ALL_CAMPAIGN_IDS.length} (all assigned to both kiosks)`);
  console.log('==============================\n');
}

seed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
