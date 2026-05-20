import { getAuth } from 'firebase/auth';
import {
  collection,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  QueryDocumentSnapshot,
  DocumentData,
} from 'firebase/firestore';
import { db } from '../../../shared/lib/firebase';
import { FUNCTION_URLS } from '@/shared/config/functions';
import type { OrgApplicant, OrgApprovalStatus } from '@/shared/types';

export const APPROVALS_PAGE_SIZE = 15;

export interface ApprovalPage {
  items: OrgApplicant[];
  cursor: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

const getCurrentUserToken = async (): Promise<string> => {
  const auth = getAuth();
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Authentication token not found. Please log in.');
  }
  return token;
};

const callApprovalFunction = async (url: string, body: Record<string, unknown>): Promise<void> => {
  const token = await getCurrentUserToken();

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not reach the approval service. Check your connection and try again.');
  }

  if (!response.ok) {
    let message = 'Action failed.';
    try {
      const data = await response.json();
      if (data.error) message = data.error;
    } catch {
      // non-JSON error body — use default message
    }
    throw new Error(message);
  }
};

async function fetchByStatus(
  status: OrgApprovalStatus,
  cursor: QueryDocumentSnapshot<DocumentData> | null,
): Promise<ApprovalPage> {
  const constraints = [
    where('approval_status', '==', status),
    orderBy('createdAt', 'desc'),
    limit(APPROVALS_PAGE_SIZE + 1),
    ...(cursor ? [startAfter(cursor)] : []),
  ];

  const snapshot = await getDocs(query(collection(db, 'organizations'), ...constraints));
  const hasMore = snapshot.docs.length > APPROVALS_PAGE_SIZE;
  const docs = hasMore ? snapshot.docs.slice(0, APPROVALS_PAGE_SIZE) : snapshot.docs;

  return {
    items: docs.map((d) => ({ id: d.id, ...d.data() })) as OrgApplicant[],
    cursor: docs.length > 0 ? docs[docs.length - 1] : null,
    hasMore,
  };
}

export const approvalsApi = {
  fetchPendingPage(
    cursor: QueryDocumentSnapshot<DocumentData> | null = null,
  ): Promise<ApprovalPage> {
    return fetchByStatus('pending_review', cursor);
  },

  fetchApprovedPage(
    cursor: QueryDocumentSnapshot<DocumentData> | null = null,
  ): Promise<ApprovalPage> {
    return fetchByStatus('approved_kyc_pending', cursor);
  },

  fetchRejectedPage(
    cursor: QueryDocumentSnapshot<DocumentData> | null = null,
  ): Promise<ApprovalPage> {
    return fetchByStatus('rejected', cursor);
  },

  async approveOrganisation(orgId: string): Promise<void> {
    await callApprovalFunction(FUNCTION_URLS.approveOrganisation, { orgId });
  },

  async rejectOrganisation(orgId: string, reason: string): Promise<void> {
    await callApprovalFunction(FUNCTION_URLS.rejectOrganisation, { orgId, reason });
  },

  async requestOrganisationInfo(orgId: string, message: string): Promise<void> {
    await callApprovalFunction(FUNCTION_URLS.requestOrganisationInfo, { orgId, message });
  },
};
