import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { getDoc, updateDoc } from 'firebase/firestore';

vi.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  onAuthStateChanged: vi.fn(),
  sendEmailVerification: vi.fn(),
  applyActionCode: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  verifyPasswordResetCode: vi.fn(),
  confirmPasswordReset: vi.fn(),
}));

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(() => 'mock-ref'),
  getDoc: vi.fn(),
  updateDoc: vi.fn(),
  setDoc: vi.fn(),
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  getDocs: vi.fn(),
}));

vi.mock('../../../shared/lib/firebase', () => ({
  auth: {},
  db: {},
}));

// Dynamic import required for ESM mock hoisting — vi.mock calls are hoisted above
// static imports, so authApi must be imported dynamically to guarantee mocks are active.
const { authApi } = await import('./authApi');

// ─── helpers ─────────────────────────────────────────────────────────────────

function makeUserSnap(overrides: Record<string, unknown> = {}) {
  return {
    exists: () => true,
    id: 'user-1',
    data: () => ({
      role: 'admin',
      organizationId: 'org-1',
      isActive: true,
      permissions: [],
      ...overrides,
    }),
  };
}

function makeOrgSnap(exists: boolean, data: Record<string, unknown> = {}) {
  return {
    exists: () => exists,
    id: 'org-1',
    data: () => data,
  };
}

// ─── tests ───────────────────────────────────────────────────────────────────

describe('authApi.signIn – org-status gating', () => {
  const mockSignIn = vi.mocked(signInWithEmailAndPassword);
  const mockSignOut = vi.mocked(signOut);
  const mockGetDoc = vi.mocked(getDoc);
  const mockUpdateDoc = vi.mocked(updateDoc);

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockSignIn.mockResolvedValue({ user: { uid: 'user-1', emailVerified: true } } as never);
    mockUpdateDoc.mockResolvedValue(undefined as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves for an active org', async () => {
    mockGetDoc
      .mockResolvedValueOnce(makeUserSnap() as never)
      .mockResolvedValueOnce(
        makeOrgSnap(true, { name: 'Test Org', approval_status: 'active' }) as never,
      );

    const result = await authApi.signIn('user@org.com', 'pass');
    expect(result).not.toBeNull();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('resolves when org has no approval_status (legacy org)', async () => {
    mockGetDoc
      .mockResolvedValueOnce(makeUserSnap() as never)
      .mockResolvedValueOnce(makeOrgSnap(true, { name: 'Legacy Org' }) as never);

    const result = await authApi.signIn('user@org.com', 'pass');
    expect(result).not.toBeNull();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it.each([
    ['pending_review', 'Your organisation is currently under review.'],
    ['rejected', 'Your organisation application was not approved.'],
  ])('rejects with org/%s and signs out', async (status, expectedMessage) => {
    mockGetDoc
      .mockResolvedValueOnce(makeUserSnap() as never)
      .mockResolvedValueOnce(
        makeOrgSnap(true, { name: 'Blocked Org', approval_status: status }) as never,
      );

    await expect(authApi.signIn('user@org.com', 'pass')).rejects.toMatchObject({
      code: `org/${status}`,
      message: expectedMessage,
    });
    expect(mockSignOut).toHaveBeenCalledOnce();
  });

  it.each(['approved_kyc_pending', 'paused'])(
    'resolves for status: %s (login allowed, banner+feature-gate handles it)',
    async (status) => {
      mockGetDoc
        .mockResolvedValueOnce(makeUserSnap() as never)
        .mockResolvedValueOnce(makeOrgSnap(true, { approval_status: status }) as never);

      const result = await authApi.signIn('user@org.com', 'pass');
      expect(result).not.toBeNull();
      expect(mockSignOut).not.toHaveBeenCalled();
    },
  );

  it('rejects with org/not_found and signs out when org doc is missing', async () => {
    mockGetDoc
      .mockResolvedValueOnce(makeUserSnap() as never)
      .mockResolvedValueOnce(makeOrgSnap(false) as never);

    await expect(authApi.signIn('user@org.com', 'pass')).rejects.toMatchObject({
      code: 'org/not_found',
    });
    expect(mockSignOut).toHaveBeenCalledOnce();
  });

  it('rejects when org Firestore read fails for non-super_admin', async () => {
    mockGetDoc
      .mockResolvedValueOnce(makeUserSnap() as never)
      .mockRejectedValueOnce(new Error('Firestore unavailable') as never);

    await expect(authApi.signIn('user@org.com', 'pass')).rejects.toThrow('Firestore unavailable');
    expect(mockSignOut).toHaveBeenCalledOnce();
  });

  it('resolves for super_admin even when org doc is missing', async () => {
    mockGetDoc
      .mockResolvedValueOnce(
        makeUserSnap({ role: 'super_admin', organizationId: 'org-1' }) as never,
      )
      .mockResolvedValueOnce(makeOrgSnap(false) as never);

    const result = await authApi.signIn('admin@platform.com', 'pass');
    expect(result).not.toBeNull();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('resolves for super_admin when org Firestore read fails', async () => {
    mockGetDoc
      .mockResolvedValueOnce(
        makeUserSnap({ role: 'super_admin', organizationId: 'org-1' }) as never,
      )
      .mockRejectedValueOnce(new Error('Firestore unavailable') as never);

    const result = await authApi.signIn('admin@platform.com', 'pass');
    expect(result).not.toBeNull();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('resolves when user has no organizationId', async () => {
    mockGetDoc.mockResolvedValueOnce(makeUserSnap({ organizationId: undefined }) as never);

    const result = await authApi.signIn('user@org.com', 'pass');
    expect(result).not.toBeNull();
    expect(mockSignOut).not.toHaveBeenCalled();
  });
});
