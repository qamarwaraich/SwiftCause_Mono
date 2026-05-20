import { getAuth } from 'firebase/auth';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../../shared/lib/firebase';
import { FUNCTION_URLS } from '@/shared/config/functions';
import type { OrgApplicant } from '@/shared/types';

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
    throw new Error(`Could not reach approval function at ${url}.`);
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Action failed.');
  }
};

export const approvalsApi = {
  async fetchPendingApplicants(): Promise<OrgApplicant[]> {
    const q = query(
      collection(db, 'organizations'),
      where('approval_status', '==', 'pending_review'),
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnapshot) => ({
      id: docSnapshot.id,
      ...docSnapshot.data(),
    })) as OrgApplicant[];
  },

  async fetchRejectedApplicants(): Promise<OrgApplicant[]> {
    const q = query(collection(db, 'organizations'), where('approval_status', '==', 'rejected'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnapshot) => ({
      id: docSnapshot.id,
      ...docSnapshot.data(),
    })) as OrgApplicant[];
  },

  async fetchApprovedApplicants(): Promise<OrgApplicant[]> {
    const q = query(
      collection(db, 'organizations'),
      where('approval_status', '==', 'approved_kyc_pending'),
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnapshot) => ({
      id: docSnapshot.id,
      ...docSnapshot.data(),
    })) as OrgApplicant[];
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
