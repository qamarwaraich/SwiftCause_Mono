import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { approvalsApi, type ApprovalPage } from '../api/approvalsApi';
import type { OrgApplicant } from '@/shared/types';
import type { QueryDocumentSnapshot, DocumentData } from 'firebase/firestore';

type ApprovalStatus = 'pending_review' | 'approved_kyc_pending' | 'rejected';
type CacheShape = InfiniteData<ApprovalPage, QueryDocumentSnapshot<DocumentData> | null>;

const fetchers: Record<
  ApprovalStatus,
  (cursor: QueryDocumentSnapshot<DocumentData> | null) => Promise<ApprovalPage>
> = {
  pending_review: (cursor) => approvalsApi.fetchPendingPage(cursor),
  approved_kyc_pending: (cursor) => approvalsApi.fetchApprovedPage(cursor),
  rejected: (cursor) => approvalsApi.fetchRejectedPage(cursor),
};

function useApprovalsQuery(status: ApprovalStatus) {
  return useInfiniteQuery({
    queryKey: ['approvals', status] as const,
    queryFn: ({ pageParam }: { pageParam: QueryDocumentSnapshot<DocumentData> | null }) =>
      fetchers[status](pageParam),
    initialPageParam: null as QueryDocumentSnapshot<DocumentData> | null,
    getNextPageParam: (lastPage: ApprovalPage) => (lastPage.hasMore ? lastPage.cursor : undefined),
    staleTime: 30_000,
  });
}

function flattenPages(query: ReturnType<typeof useApprovalsQuery>): OrgApplicant[] {
  return query.data?.pages.flatMap((p) => p.items) ?? [];
}

export function useApprovals() {
  const queryClient = useQueryClient();

  const pendingQuery = useApprovalsQuery('pending_review');
  const approvedQuery = useApprovalsQuery('approved_kyc_pending');
  const rejectedQuery = useApprovalsQuery('rejected');

  const allPending = flattenPages(pendingQuery);
  const allApproved = flattenPages(approvedQuery);
  const allRejected = flattenPages(rejectedQuery);

  function mutateCacheItems(
    status: ApprovalStatus,
    transform: (items: OrgApplicant[]) => OrgApplicant[],
  ) {
    queryClient.setQueryData<CacheShape>(['approvals', status], (old) => {
      if (!old) return old;
      return {
        ...old,
        pages: old.pages.map((page) => ({ ...page, items: transform(page.items) })),
      };
    });
  }

  function removeFromPending(orgId: string) {
    mutateCacheItems('pending_review', (items) => items.filter((item) => item.id !== orgId));
  }

  function prependToStatus(status: ApprovalStatus, item: OrgApplicant) {
    queryClient.setQueryData<CacheShape>(['approvals', status], (old) => {
      if (!old) {
        return {
          pages: [{ items: [item], cursor: null, hasMore: false }],
          pageParams: [null],
        };
      }
      if (old.pages.length === 0) return old;
      const [first, ...rest] = old.pages;
      return { ...old, pages: [{ ...first, items: [item, ...first.items] }, ...rest] };
    });
  }

  function optimisticallyApprove(org: OrgApplicant) {
    removeFromPending(org.id);
    prependToStatus('approved_kyc_pending', { ...org, approval_status: 'approved_kyc_pending' });
  }

  function optimisticallyReject(org: OrgApplicant, reason: string) {
    removeFromPending(org.id);
    prependToStatus('rejected', { ...org, approval_status: 'rejected', rejection_reason: reason });
  }

  function optimisticallyRequestInfo(orgId: string) {
    mutateCacheItems('pending_review', (items) =>
      items.map((item) =>
        item.id === orgId ? { ...item, info_requested_at: new Date().toISOString() } : item,
      ),
    );
  }

  function invalidateAll() {
    queryClient.invalidateQueries({ queryKey: ['approvals'] });
  }

  return {
    pendingApplicants: allPending,
    pendingLoading: pendingQuery.isLoading,
    pendingFetching: pendingQuery.isFetchingNextPage,
    pendingError: pendingQuery.isError ? 'Failed to load applications. Please try again.' : null,
    pendingHasMore: pendingQuery.hasNextPage,
    loadMorePending: () => pendingQuery.fetchNextPage(),

    approvedApplicants: allApproved,
    approvedLoading: approvedQuery.isLoading,
    approvedFetching: approvedQuery.isFetchingNextPage,
    approvedError: approvedQuery.isError ? 'Failed to load applications. Please try again.' : null,
    approvedHasMore: approvedQuery.hasNextPage,
    loadMoreApproved: () => approvedQuery.fetchNextPage(),

    rejectedApplicants: allRejected,
    rejectedLoading: rejectedQuery.isLoading,
    rejectedFetching: rejectedQuery.isFetchingNextPage,
    rejectedError: rejectedQuery.isError ? 'Failed to load applications. Please try again.' : null,
    rejectedHasMore: rejectedQuery.hasNextPage,
    loadMoreRejected: () => rejectedQuery.fetchNextPage(),

    optimisticallyApprove,
    optimisticallyReject,
    optimisticallyRequestInfo,
    invalidateAll,
  };
}
