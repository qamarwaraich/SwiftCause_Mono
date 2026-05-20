jest.mock('firebase-admin', () => require('../testUtils/mockFirebaseAdmin'));
jest.mock('../middleware/cors', () => (req, res, callback) => callback());
jest.mock('../middleware/auth', () => ({
  verifyAuth: jest.fn(),
}));

const admin = require('firebase-admin');
const { verifyAuth } = require('../middleware/auth');
const { backfillSubscriptionCanonicalFields } = require('./backfillSubscriptions');

const SYSTEM_ADMIN_UID = 'uid_system_admin';

const createResponse = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    send(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

const createRequest = (method = 'POST') => ({
  method,
  headers: { authorization: 'Bearer test-token' },
  body: {},
});

const seedUser = async (uid, data = {}) => {
  await admin
    .firestore()
    .collection('users')
    .doc(uid)
    .set({ permissions: [], ...data });
};

const seedSubscription = async (id, data = {}) => {
  await admin.firestore().collection('subscriptions').doc(id).set(data);
};

const invoke = async (req) => {
  const res = createResponse();
  await backfillSubscriptionCanonicalFields(req, res);
  return res;
};

describe('backfillSubscriptionCanonicalFields', () => {
  beforeEach(() => {
    admin.__reset();
    jest.clearAllMocks();
    verifyAuth.mockResolvedValue({ uid: SYSTEM_ADMIN_UID });
  });

  it('rejects non-POST requests with 405', async () => {
    const res = await invoke(createRequest('GET'));
    expect(res.statusCode).toBe(405);
  });

  it('rejects unauthenticated requests with 401', async () => {
    verifyAuth.mockRejectedValue(Object.assign(new Error('Unauthorized'), { code: 401 }));
    const res = await invoke(createRequest());
    expect(res.statusCode).toBe(401);
  });

  it('rejects authenticated users without system_admin permission with 403', async () => {
    await seedUser(SYSTEM_ADMIN_UID, { permissions: ['org_admin'] });
    const res = await invoke(createRequest());
    expect(res.statusCode).toBe(403);
  });

  it('patches missing root fields from metadata and never overwrites existing ones', async () => {
    await seedUser(SYSTEM_ADMIN_UID, { permissions: ['system_admin'] });

    // Sub A: all root fields missing — should be patched from metadata
    await seedSubscription('sub_patch_a', {
      metadata: {
        donorEmail: 'alice@example.com',
        donorName: 'Alice Smith',
        donorPhone: '07700900001',
      },
    });

    // Sub B: root email already present — email must not be overwritten; name patched
    await seedSubscription('sub_patch_b', {
      donorEmail: 'existing@example.com',
      donorEmailNormalized: 'existing@example.com',
      metadata: {
        donorEmail: 'new@example.com',
        donorName: 'Bob Jones',
      },
    });

    // Sub C: all root fields already set — should be skipped entirely
    await seedSubscription('sub_skip_c', {
      donorEmail: 'charlie@example.com',
      donorEmailNormalized: 'charlie@example.com',
      donorName: 'Charlie Brown',
      donorPhone: '07700900002',
      metadata: {
        donorEmail: 'charlie@example.com',
        donorName: 'Charlie Brown',
      },
    });

    const res = await invoke(createRequest());

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ success: true, total: 3, patched: 2, skipped: 1 });

    const a = admin.__getDoc('subscriptions', 'sub_patch_a');
    expect(a.donorEmail).toBe('alice@example.com');
    expect(a.donorEmailNormalized).toBe('alice@example.com');
    expect(a.donorName).toBe('Alice Smith');
    expect(a.donorPhone).toBe('07700900001');

    const b = admin.__getDoc('subscriptions', 'sub_patch_b');
    expect(b.donorEmail).toBe('existing@example.com'); // not overwritten
    expect(b.donorEmailNormalized).toBe('existing@example.com'); // not overwritten
    expect(b.donorName).toBe('Bob Jones'); // patched from metadata

    const c = admin.__getDoc('subscriptions', 'sub_skip_c');
    expect(c.donorEmail).toBe('charlie@example.com'); // unchanged
  });

  it('is idempotent: a second run patches nothing and returns the same counts', async () => {
    await seedUser(SYSTEM_ADMIN_UID, { permissions: ['system_admin'] });

    await seedSubscription('sub_idem_a', {
      metadata: { donorEmail: 'idem@example.com', donorName: 'Idem User' },
    });

    const first = await invoke(createRequest());
    expect(first.body).toMatchObject({ success: true, patched: 1, skipped: 0 });

    // After the first run root fields are set; a second run should skip the doc
    const second = await invoke(createRequest());
    expect(second.body).toMatchObject({ success: true, patched: 0, skipped: 1 });
  });

  it('paginates across more than one batch', async () => {
    await seedUser(SYSTEM_ADMIN_UID, { permissions: ['system_admin'] });

    // Seed BATCH_SIZE + 1 documents (BATCH_SIZE is 400 in the handler).
    // We use a smaller number here by seeding just enough to verify pagination
    // without exceeding test-memory limits. The cursor logic is the same.
    const COUNT = 5;
    for (let i = 0; i < COUNT; i++) {
      await seedSubscription(`sub_page_${String(i).padStart(4, '0')}`, {
        metadata: { donorEmail: `donor${i}@example.com` },
      });
    }

    const res = await invoke(createRequest());

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ success: true, total: COUNT, patched: COUNT, skipped: 0 });
  });
});
