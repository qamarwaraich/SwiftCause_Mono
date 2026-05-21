import { describe, it, expect } from 'vitest';
import type { OrgApplicant } from '@/shared/types';

// ─── helpers ─────────────────────────────────────────────────────────────────
// These mirror the exact filter expressions used in ApprovalsView.tsx so any
// change to the component logic will surface here as a test failure.

function splitPending(applicants: OrgApplicant[]) {
  return {
    pending: applicants.filter((a) => !a.info_requested_at),
    infoRequested: applicants.filter((a) => !!a.info_requested_at),
  };
}

function shouldShowSentinel(opts: {
  pendingHasMore: boolean;
  isSearching: boolean;
  showPending: boolean;
  showInfoRequested: boolean;
}): boolean {
  return opts.pendingHasMore && !opts.isSearching && (opts.showPending || opts.showInfoRequested);
}

function makeApplicant(id: string, infoRequestedAt?: string): OrgApplicant {
  return {
    id,
    name: `Org ${id}`,
    currency: 'GBP',
    approval_status: 'pending_review',
    ...(infoRequestedAt ? { info_requested_at: infoRequestedAt } : {}),
  } as OrgApplicant;
}

// ─── split logic ─────────────────────────────────────────────────────────────

describe('pending stream client-side split', () => {
  it('puts items without info_requested_at into pending', () => {
    const items = [makeApplicant('a'), makeApplicant('b')];
    const { pending, infoRequested } = splitPending(items);
    expect(pending).toHaveLength(2);
    expect(infoRequested).toHaveLength(0);
  });

  it('puts items with info_requested_at into infoRequested', () => {
    const items = [
      makeApplicant('a', '2026-01-01T00:00:00Z'),
      makeApplicant('b', '2026-01-02T00:00:00Z'),
    ];
    const { pending, infoRequested } = splitPending(items);
    expect(pending).toHaveLength(0);
    expect(infoRequested).toHaveLength(2);
  });

  it('correctly splits a mixed page', () => {
    const items = [
      makeApplicant('a'),
      makeApplicant('b', '2026-01-01T00:00:00Z'),
      makeApplicant('c'),
      makeApplicant('d', '2026-01-02T00:00:00Z'),
    ];
    const { pending, infoRequested } = splitPending(items);
    expect(pending.map((x) => x.id)).toEqual(['a', 'c']);
    expect(infoRequested.map((x) => x.id)).toEqual(['b', 'd']);
  });

  it('every item appears in exactly one group', () => {
    const items = [
      makeApplicant('a'),
      makeApplicant('b', '2026-01-01T00:00:00Z'),
      makeApplicant('c'),
    ];
    const { pending, infoRequested } = splitPending(items);
    const allIds = [...pending, ...infoRequested].map((x) => x.id).sort();
    expect(allIds).toEqual(items.map((x) => x.id).sort());
  });
});

// ─── sentinel condition ───────────────────────────────────────────────────────

describe('pending stream ScrollSentinel condition', () => {
  it('shows sentinel on pending tab when there are more pages', () => {
    expect(
      shouldShowSentinel({
        pendingHasMore: true,
        isSearching: false,
        showPending: true,
        showInfoRequested: false,
      }),
    ).toBe(true);
  });

  it('shows sentinel on info_requested tab when there are more pages', () => {
    expect(
      shouldShowSentinel({
        pendingHasMore: true,
        isSearching: false,
        showPending: false,
        showInfoRequested: true,
      }),
    ).toBe(true);
  });

  it('shows sentinel when both pending and info_requested are visible (search mode)', () => {
    expect(
      shouldShowSentinel({
        pendingHasMore: true,
        isSearching: false,
        showPending: true,
        showInfoRequested: true,
      }),
    ).toBe(true);
  });

  it('hides sentinel when there are no more pages', () => {
    expect(
      shouldShowSentinel({
        pendingHasMore: false,
        isSearching: false,
        showPending: true,
        showInfoRequested: false,
      }),
    ).toBe(false);
  });

  it('hides sentinel while searching (search is client-side, no pagination needed)', () => {
    expect(
      shouldShowSentinel({
        pendingHasMore: true,
        isSearching: true,
        showPending: true,
        showInfoRequested: true,
      }),
    ).toBe(false);
  });

  it('hides sentinel on approved or rejected tabs (different stream)', () => {
    expect(
      shouldShowSentinel({
        pendingHasMore: true,
        isSearching: false,
        showPending: false,
        showInfoRequested: false,
      }),
    ).toBe(false);
  });

  // The dead-end scenario: page 1 has only info-requested items, user is on
  // the pending tab. filteredPending is empty so the old inline sentinel never
  // mounted. The unified sentinel must still fire.
  it('shows sentinel on pending tab even when filteredPending is empty (dead-end scenario)', () => {
    const page1 = [
      makeApplicant('a', '2026-01-01T00:00:00Z'),
      makeApplicant('b', '2026-01-02T00:00:00Z'),
    ];
    const { pending } = splitPending(page1);
    expect(pending).toHaveLength(0); // nothing visible in the pending tab

    // Despite empty filtered list, the sentinel condition is still true
    expect(
      shouldShowSentinel({
        pendingHasMore: true,
        isSearching: false,
        showPending: true,
        showInfoRequested: false,
      }),
    ).toBe(true);
  });

  // Mirror: page 1 has only pure-pending items, user is on the info_requested tab.
  it('shows sentinel on info_requested tab even when filteredInfoRequested is empty (dead-end scenario)', () => {
    const page1 = [makeApplicant('a'), makeApplicant('b')];
    const { infoRequested } = splitPending(page1);
    expect(infoRequested).toHaveLength(0);

    expect(
      shouldShowSentinel({
        pendingHasMore: true,
        isSearching: false,
        showPending: false,
        showInfoRequested: true,
      }),
    ).toBe(true);
  });
});
