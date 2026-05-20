import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';

// ─── Firebase mocks ───────────────────────────────────────────────────────────

type AuthCallback = (user: unknown) => void;
let capturedAuthCallback: AuthCallback | null = null;

vi.mock('firebase/firestore', () => ({
  getFirestore: vi.fn(() => ({})),
  doc: vi.fn(() => 'mock-ref'),
  getDoc: vi.fn(),
  updateDoc: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => ({})),
  onAuthStateChanged: vi.fn((_auth: unknown, cb: AuthCallback) => {
    capturedAuthCallback = cb;
    return () => {};
  }),
  signOut: vi.fn().mockResolvedValue(undefined),
  sendEmailVerification: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
}));

// auth-provider imports doc/getDoc/updateDoc from ./firebase (not firebase/firestore directly)
vi.mock('./firebase', () => ({
  auth: {},
  db: {},
  doc: vi.fn(() => 'mock-ref'),
  getDoc: vi.fn(),
  updateDoc: vi.fn().mockResolvedValue(undefined),
  addDoc: vi.fn(),
  collection: vi.fn(),
  deleteFile: vi.fn(),
}));

vi.mock('@/shared/config/firebaseEmulators', () => ({
  isUsingFirebaseEmulators: vi.fn(() => true),
}));

vi.mock('@/shared/config/functions', () => ({
  FUNCTION_URLS: {},
}));

// ─── imports after mocks ──────────────────────────────────────────────────────

import { getDoc } from './firebase';
import { signOut } from 'firebase/auth';
import { AuthProvider, useAuth } from './auth-provider';

const mockGetDoc = vi.mocked(getDoc);
const mockSignOut = vi.mocked(signOut);

// ─── helpers ──────────────────────────────────────────────────────────────────

function makeUserSnap(overrides: Record<string, unknown> = {}) {
  return {
    exists: () => true,
    id: 'user-1',
    data: () => ({
      role: 'admin',
      organizationId: 'org-1',
      permissions: [],
      isActive: true,
      emailVerified: true,
      ...overrides,
    }),
  };
}

function makeOrgSnap(exists: boolean, data: Record<string, unknown> = {}) {
  return { exists: () => exists, id: 'org-1', data: () => data };
}

function makeFbUser(uid = 'user-1', emailVerified = true) {
  return {
    uid,
    emailVerified,
    getIdTokenResult: vi.fn().mockResolvedValue({ claims: {} }),
  };
}

function SessionProbe() {
  const { userRole, currentAdminSession, isLoadingAuth } = useAuth();
  if (isLoadingAuth) return <div data-testid="loading" />;
  return (
    <div
      data-testid="session"
      data-role={userRole ?? 'none'}
      data-has-session={currentAdminSession ? 'yes' : 'no'}
    />
  );
}

function renderWithAuth() {
  return render(
    <AuthProvider>
      <SessionProbe />
    </AuthProvider>,
  );
}

async function fireAuthStateChange(user: unknown) {
  await waitFor(() => expect(capturedAuthCallback).not.toBeNull());
  capturedAuthCallback!(user);
}

// ─── tests ────────────────────────────────────────────────────────────────────

describe('AuthProvider – org-status gating on session bootstrap', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    capturedAuthCallback = null;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('establishes session for an active org', async () => {
    mockGetDoc
      .mockResolvedValueOnce(makeUserSnap() as never)
      .mockResolvedValueOnce(
        makeOrgSnap(true, { name: 'Test Org', approval_status: 'active' }) as never,
      );

    renderWithAuth();
    await fireAuthStateChange(makeFbUser());

    await waitFor(() => {
      const el = screen.getByTestId('session');
      expect(el).toHaveAttribute('data-role', 'admin');
      expect(el).toHaveAttribute('data-has-session', 'yes');
    });
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('establishes session when org has no approval_status (legacy org)', async () => {
    mockGetDoc
      .mockResolvedValueOnce(makeUserSnap() as never)
      .mockResolvedValueOnce(makeOrgSnap(true, { name: 'Legacy Org' }) as never);

    renderWithAuth();
    await fireAuthStateChange(makeFbUser());

    await waitFor(() => {
      expect(screen.getByTestId('session')).toHaveAttribute('data-has-session', 'yes');
    });
  });

  it('calls signOut and blocks session when org doc is missing', async () => {
    mockGetDoc
      .mockResolvedValueOnce(makeUserSnap() as never)
      .mockResolvedValueOnce(makeOrgSnap(false) as never);

    renderWithAuth();
    await fireAuthStateChange(makeFbUser());

    await waitFor(() => {
      expect(screen.getByTestId('session')).toHaveAttribute('data-has-session', 'no');
    });
    expect(mockSignOut).toHaveBeenCalled();
  });

  it.each(['pending_review', 'rejected'])('blocks session for status: %s', async (status) => {
    mockGetDoc
      .mockResolvedValueOnce(makeUserSnap() as never)
      .mockResolvedValueOnce(makeOrgSnap(true, { approval_status: status }) as never);

    renderWithAuth();
    await fireAuthStateChange(makeFbUser());

    await waitFor(() => {
      expect(screen.getByTestId('session')).toHaveAttribute('data-has-session', 'no');
    });
    expect(mockSignOut).toHaveBeenCalled();
  });

  it.each(['approved_kyc_pending', 'paused'])(
    'establishes session for status: %s (login allowed, banner+feature-gate handles it)',
    async (status) => {
      mockGetDoc
        .mockResolvedValueOnce(makeUserSnap() as never)
        .mockResolvedValueOnce(makeOrgSnap(true, { approval_status: status }) as never);

      renderWithAuth();
      await fireAuthStateChange(makeFbUser());

      await waitFor(() => {
        expect(screen.getByTestId('session')).toHaveAttribute('data-has-session', 'yes');
      });
      expect(mockSignOut).not.toHaveBeenCalled();
    },
  );

  it('blocks session, clears state, and signs out when org Firestore read fails for non-super_admin', async () => {
    mockGetDoc
      .mockResolvedValueOnce(makeUserSnap() as never)
      .mockRejectedValueOnce(new Error('Firestore unavailable') as never);

    renderWithAuth();
    await fireAuthStateChange(makeFbUser());

    await waitFor(() => {
      expect(screen.getByTestId('session')).toHaveAttribute('data-has-session', 'no');
    });
    expect(mockSignOut).toHaveBeenCalled();
  });

  it('establishes session for super_admin even when org doc is missing', async () => {
    mockGetDoc
      .mockResolvedValueOnce(makeUserSnap({ role: 'super_admin' }) as never)
      .mockResolvedValueOnce(makeOrgSnap(false) as never);

    renderWithAuth();
    await fireAuthStateChange(makeFbUser());

    await waitFor(() => {
      expect(screen.getByTestId('session')).toHaveAttribute('data-role', 'super_admin');
      expect(screen.getByTestId('session')).toHaveAttribute('data-has-session', 'yes');
    });
    expect(mockSignOut).not.toHaveBeenCalled();
  });
});
