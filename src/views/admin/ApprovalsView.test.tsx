import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import React from 'react';
import type { OrgApplicant } from '@/shared/types';

// ─── module mocks ─────────────────────────────────────────────────────────────

vi.mock('../../features/org-approvals/hooks/useApprovals');
vi.mock('../../features/org-approvals', () => ({
  approvalsApi: {
    approveOrganisation: vi.fn(),
    rejectOrganisation: vi.fn(),
    requestOrganisationInfo: vi.fn(),
  },
}));
vi.mock('../../shared/lib/firebase', () => ({
  auth: {},
  db: {},
  doc: vi.fn(() => 'mock-ref'),
  getDoc: vi.fn(),
  updateDoc: vi.fn(),
  addDoc: vi.fn(),
  collection: vi.fn(),
  deleteFile: vi.fn(),
}));
vi.mock('../../shared/ui/ToastProvider', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));
vi.mock('./AdminLayout', () => ({
  AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('../../shared/ui/dialog', () => ({
  Dialog: ({ children, open }: { children: React.ReactNode; open: boolean }) =>
    open ? <div>{children}</div> : null,
  DialogContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogDescription: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogFooter: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('../../shared/ui/button', () => ({
  Button: ({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) => (
    <button onClick={onClick}>{children}</button>
  ),
}));
vi.mock('../../shared/ui/badge', () => ({
  Badge: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
vi.mock('../../shared/ui/textarea', () => ({
  Textarea: (props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...props} />,
}));
vi.mock('../../shared/ui/input', () => ({
  Input: (props: React.InputHTMLAttributes<HTMLInputElement>) => <input {...props} />,
}));
vi.mock('../../shared/ui/select', () => ({
  Select: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SelectContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SelectItem: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SelectTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SelectValue: () => null,
}));

// ─── imports after mocks ──────────────────────────────────────────────────────

import { useApprovals } from '../../features/org-approvals/hooks/useApprovals';
import { ApprovalsView } from './ApprovalsView';

const mockUseApprovals = vi.mocked(useApprovals);

// ─── IntersectionObserver mock ────────────────────────────────────────────────
// Use a shared spy so we can assert it was called across all observer instances.

const observeSpy = vi.fn();

class MockIntersectionObserver {
  observe = observeSpy;
  disconnect = vi.fn();
  unobserve = vi.fn();
}

// ─── helpers ──────────────────────────────────────────────────────────────────

function makeApplicant(id: string, infoRequestedAt?: string): OrgApplicant {
  return {
    id,
    name: `Org ${id}`,
    currency: 'GBP',
    approval_status: 'pending_review',
    createdAt: '2026-01-01T00:00:00Z',
    ...(infoRequestedAt ? { info_requested_at: infoRequestedAt } : {}),
  } as OrgApplicant;
}

const baseSession = {
  user: {
    id: 'u1',
    username: 'Admin',
    email: 'a@b.com',
    role: 'super_admin' as const,
    permissions: [],
    isActive: true,
  },
  loginTime: new Date().toISOString(),
  permissions: [] as never[],
};

function defaultApprovals(overrides: Partial<ReturnType<typeof useApprovals>> = {}) {
  return {
    pendingApplicants: [],
    pendingLoading: false,
    pendingFetching: false,
    pendingError: null,
    pendingHasMore: false,
    loadMorePending: vi.fn(),
    approvedApplicants: [],
    approvedLoading: false,
    approvedFetching: false,
    approvedError: null,
    approvedHasMore: false,
    loadMoreApproved: vi.fn(),
    rejectedApplicants: [],
    rejectedLoading: false,
    rejectedFetching: false,
    rejectedError: null,
    rejectedHasMore: false,
    loadMoreRejected: vi.fn(),
    optimisticallyApprove: vi.fn(),
    optimisticallyReject: vi.fn(),
    optimisticallyRequestInfo: vi.fn(),
    invalidateAll: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  observeSpy.mockClear();
  Object.defineProperty(window, 'IntersectionObserver', {
    writable: true,
    configurable: true,
    value: MockIntersectionObserver,
  });
});

function renderView() {
  return render(
    <ApprovalsView
      onNavigate={vi.fn()}
      onLogout={vi.fn()}
      userSession={baseSession}
      hasPermission={() => true}
    />,
  );
}

// ─── tests ────────────────────────────────────────────────────────────────────

describe('ApprovalsView – pending stream pagination sentinel', () => {
  it('mounts the sentinel when page 1 is all info-requested and pending tab is active', () => {
    // Dead-end scenario: page 1 only has info-requested items.
    // filteredPending is empty, but pendingHasMore=true.
    // The unified sentinel must still mount so loadMorePending can be triggered.
    mockUseApprovals.mockReturnValue(
      defaultApprovals({
        pendingApplicants: [
          makeApplicant('a', '2026-01-01T00:00:00Z'),
          makeApplicant('b', '2026-01-02T00:00:00Z'),
        ],
        pendingHasMore: true,
      }),
    );

    renderView();

    // observeSpy being called means at least one ScrollSentinel mounted its ref
    expect(observeSpy).toHaveBeenCalled();
  });

  it('mounts the sentinel when page 1 is all pure-pending and info_requested tab is active', () => {
    mockUseApprovals.mockReturnValue(
      defaultApprovals({
        pendingApplicants: [makeApplicant('a'), makeApplicant('b')],
        pendingHasMore: true,
      }),
    );

    renderView();

    expect(observeSpy).toHaveBeenCalled();
  });

  it('does not call loadMorePending on mount when pendingHasMore is false', () => {
    const loadMorePending = vi.fn();
    mockUseApprovals.mockReturnValue(
      defaultApprovals({
        pendingApplicants: [makeApplicant('a')],
        pendingHasMore: false,
        loadMorePending,
      }),
    );

    renderView();

    expect(loadMorePending).not.toHaveBeenCalled();
  });

  it('shows only pure-pending items in the sidebar under the default pending tab', () => {
    mockUseApprovals.mockReturnValue(
      defaultApprovals({
        pendingApplicants: [
          makeApplicant('pure-pending'),
          makeApplicant('info-req', '2026-01-01T00:00:00Z'),
        ],
        pendingHasMore: false,
      }),
    );

    renderView();

    // The default 'pending' tab shows only items without info_requested_at
    const pendingList = screen.getByRole('list', { name: 'Pending applications' });
    expect(within(pendingList).getAllByText(/Org pure-pending/).length).toBeGreaterThan(0);
    // info-req item is NOT visible in the pending tab list
    expect(within(pendingList).queryByText(/Org info-req/)).not.toBeInTheDocument();
  });

  it('calls loadMorePending when search starts and pendingHasMore is true', () => {
    const loadMorePending = vi.fn();
    mockUseApprovals.mockReturnValue(
      defaultApprovals({
        pendingApplicants: [makeApplicant('a')],
        pendingHasMore: true,
        loadMorePending,
      }),
    );

    renderView();

    const searchInput = screen.getByRole('searchbox');
    fireEvent.change(searchInput, { target: { value: 'test' } });

    expect(loadMorePending).toHaveBeenCalled();
  });
});
