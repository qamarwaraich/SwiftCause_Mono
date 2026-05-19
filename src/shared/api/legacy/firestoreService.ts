import { db } from '../../lib/firebase';
import {
  collection,
  getDocs,
  doc,
  getDoc,
  updateDoc,
  addDoc,
  query,
  orderBy,
  limit,
  deleteDoc,
  where,
} from 'firebase/firestore';
import { Organization } from '../../types';
export async function getCampaigns(organizationId?: string) {
  const campaignsRef = collection(db, 'campaigns');
  const campaignsQuery = organizationId
    ? query(campaignsRef, where('organizationId', '==', organizationId))
    : campaignsRef;
  const snapshot = await getDocs(campaignsQuery);
  return snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as object) }));
}

export async function getKiosks(organizationId?: string) {
  const kiosksRef = collection(db, 'kiosks');
  const kiosksQuery = organizationId
    ? query(kiosksRef, where('organizationId', '==', organizationId))
    : kiosksRef;
  const snapshot = await getDocs(kiosksQuery);
  return snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as object) }));
}

export async function getAllKiosks() {
  const snapshot = await getDocs(collection(db, 'kiosks'));
  return snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as object) }));
}

export async function updateCampaign(
  campaignId: string,
  data: Record<string, unknown>,
): Promise<void> {
  const ref = doc(db, 'campaigns', campaignId);
  await updateDoc(ref, data);
}

export async function updateCampaignWithImage(
  campaignId: string,
  data: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const ref = doc(db, 'campaigns', campaignId);
  await updateDoc(ref, data);
  return data;
}

export async function getUserById(userId: string) {
  const ref = doc(db, 'users', userId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

export async function getTopCampaigns(limitCount: number) {
  const campaignsRef = collection(db, 'campaigns');
  const q = query(campaignsRef, orderBy('raised', 'desc'), limit(limitCount));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as object) }));
}

export async function getOrganizations() {
  const snapshot = await getDocs(collection(db, 'organizations'));
  return snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as object) }));
}
export async function getOrganizationById(organizationId: string): Promise<Organization | null> {
  const docRef = doc(db, 'organizations', organizationId);
  const docSnap = await getDoc(docRef);

  if (docSnap.exists()) {
    return { ...(docSnap.data() as Organization), id: docSnap.id };
  } else {
    console.warn('No such organization document!');
    return null;
  }
}
export async function getAllCampaigns(organizationId?: string) {
  const campaignsRef = collection(db, 'campaigns');
  const campaignsQuery = organizationId
    ? query(campaignsRef, where('organizationId', '==', organizationId))
    : campaignsRef;
  const snapshot = await getDocs(campaignsQuery);
  return snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as object) }));
}

export async function updateKiosk(kioskId: string, data: Record<string, unknown>): Promise<void> {
  const ref = doc(db, 'kiosks', kioskId);
  await updateDoc(ref, data);
}

export async function createCampaign(
  data: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const campaignsRef = collection(db, 'campaigns');
  const docRef = await addDoc(campaignsRef, { ...data, raised: data.raised || 0 });
  return { id: docRef.id, ...data, raised: data.raised || 0 };
}

export async function createCampaignWithImage(
  data: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const campaignData = {
    ...data,
    raised: 0,
    donationCount: 0,
    createdAt: new Date(),
    status: data.status || 'active',
  };

  const campaignsRef = collection(db, 'campaigns');
  const docRef = await addDoc(campaignsRef, campaignData);
  return { id: docRef.id, ...campaignData };
}

export async function deleteCampaign(campaignId: string) {
  const ref = doc(db, 'campaigns', campaignId);
  await deleteDoc(ref);
}

export async function getRecentDonations(limitCount: number, organizationId?: string) {
  const donationsRef = collection(db, 'donations');
  const donationsQuery = organizationId
    ? query(
        donationsRef,
        where('organizationId', '==', organizationId),
        orderBy('timestamp', 'desc'),
        limit(limitCount),
      )
    : query(donationsRef, orderBy('timestamp', 'desc'), limit(limitCount));
  const snapshot = await getDocs(donationsQuery);
  return snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as object) }));
}

export async function createThankYouMail(recipientEmail: string) {
  const mailRef = collection(db, 'mail');
  const donationThankYouEmail = {
    to: [recipientEmail],
    message: {
      subject: 'Thank you for your donation!',
      text: `Dear Donor,\n\nThank you so much for your generous contribution to our campaign. Your support means a lot to us and helps us move closer to our goal.\n\nWe truly appreciate your kindness and belief in our mission.\n\nWith gratitude,\nSwift Cause`,
      html: `<!DOCTYPE html>
<html>
  <body style="font-family: Arial, sans-serif; color: #333;">
    <h2>Thank You for Your Donation!</h2>
    <p>Dear Donor,</p>
    <p>Thank you so much for your generous contribution to our campaign. Your support means a lot to us and helps us move closer to our goal.</p>
    <p>We truly appreciate your kindness and belief in our mission.</p>
    <p>With gratitude,</p>
    <p><strong>Swift Cause</strong></p>
  </body>
</html>`,
    },
  };

  await addDoc(mailRef, donationThankYouEmail);
}
