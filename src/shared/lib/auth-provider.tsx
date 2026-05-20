'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { getAuth, onAuthStateChanged, sendEmailVerification, signOut } from 'firebase/auth';
import { doc, getDoc, updateDoc, db } from './firebase';
import {
  UserRole,
  User,
  KioskSession,
  AdminSession,
  SignupFormData,
  Permission,
} from '@/shared/types';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { isUsingFirebaseEmulators } from '@/shared/config/firebaseEmulators';
import { FUNCTION_URLS } from '@/shared/config/functions';

const auth = getAuth();
const firestore = getFirestore();

const createVerificationToken = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
};

const getVerificationBaseUrl = (): string => {
  const configuredBaseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configuredBaseUrl) {
    try {
      return new URL(configuredBaseUrl).origin;
    } catch {
      console.error('Invalid NEXT_PUBLIC_APP_URL for verification links:', configuredBaseUrl);
    }
  }

  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }

  return 'http://localhost';
};

const buildVerificationActionSettings = async (uid: string) => {
  const token = createVerificationToken();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  await updateDoc(doc(firestore, 'users', uid), {
    emailVerificationToken: token,
    emailVerificationTokenExpiresAt: expiresAt,
  });

  const continueUrl = new URL('/auth/verify-email', getVerificationBaseUrl());
  continueUrl.searchParams.set('verify_uid', uid);
  continueUrl.searchParams.set('verify_token', token);

  return {
    handleCodeInApp: true,
    url: continueUrl.toString(),
  };
};

const hasFirebaseAuthCode = (error: unknown, code: string): error is { code: string } => {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === code
  );
};

const sendVerificationEmailWithFallback = async (
  user: import('firebase/auth').User,
  uid: string,
) => {
  const actionCodeSettings = await buildVerificationActionSettings(uid);

  try {
    await sendEmailVerification(user, actionCodeSettings);
  } catch (error) {
    if (!hasFirebaseAuthCode(error, 'auth/unauthorized-continue-uri')) {
      throw error;
    }

    console.error('Verification continue URL rejected by Firebase Auth', {
      runtimeOrigin: typeof window !== 'undefined' ? window.location.origin : null,
      continueUrl: actionCodeSettings.url,
      code: error.code,
    });

    // Fallback: send Firebase-hosted verification email so signup can complete.
    await sendEmailVerification(user);
  }
};

interface AuthContextType {
  userRole: UserRole | null;
  currentKioskSession: KioskSession | null;
  currentAdminSession: AdminSession | null;
  isLoadingAuth: boolean;
  handleLogin: (role: UserRole, sessionData?: KioskSession | AdminSession) => Promise<void>;
  handleLogout: () => void;
  handleSignup: (signupData: SignupFormData) => Promise<string>;
  hasPermission: (permission: Permission) => boolean;
  refreshCurrentKioskSession: (kioskIdToRefresh?: string) => Promise<void>;
  handleOrganizationSwitch: (organizationId: string, organizationName?: string) => void;
  resendVerificationEmail: (email: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [currentKioskSession, setCurrentKioskSession] = useState<KioskSession | null>(null);
  const [currentAdminSession, setCurrentAdminSession] = useState<AdminSession | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);

  // Define refreshCurrentKioskSession function first
  const refreshCurrentKioskSession = async (kioskIdToRefresh?: string) => {
    const targetKioskId = kioskIdToRefresh || currentKioskSession?.kioskId;

    if (targetKioskId) {
      try {
        const kioskRef = doc(db, 'kiosks', targetKioskId);
        const kioskSnap = await getDoc(kioskRef);
        if (kioskSnap.exists()) {
          const kioskData = kioskSnap.data() as Record<string, unknown>;

          setCurrentKioskSession((prev) => ({
            ...prev!,
            ...kioskData,
          }));
        } else {
          console.warn('Kiosk document not found during refresh:', targetKioskId);
        }
      } catch (error) {
        console.error('Error refreshing kiosk session:', error);
      }
    }
  };

  useEffect(() => {
    // Set a timeout to prevent infinite loading if Firebase is not configured
    const timeout = setTimeout(() => {
      setIsLoadingAuth(false);
    }, 1000); // Reduced timeout for faster loading

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      clearTimeout(timeout); // Clear timeout when auth state changes

      if (firebaseUser) {
        setIsLoadingAuth(true);
        try {
          // Get ID token result to check custom claims
          if (!isUsingFirebaseEmulators()) {
            await firebaseUser.getIdToken(true);
          }
          const decodedToken = await firebaseUser.getIdTokenResult();

          // Check if this is a kiosk user (UID starts with "kiosk:")
          if (firebaseUser.uid.startsWith('kiosk:')) {
            const kioskId = firebaseUser.uid.replace('kiosk:', '');
            const customClaims = decodedToken.claims;

            // Build kiosk session from custom claims
            const kioskSession: KioskSession = {
              kioskId: kioskId,
              kioskName: (customClaims.kioskName as string) || kioskId,
              startTime: new Date().toISOString(),
              assignedCampaigns: (customClaims.assignedCampaigns as string[]) || [],
              settings: (customClaims.settings as KioskSession['settings']) || {
                displayMode: 'grid',
                showAllCampaigns: false,
                maxCampaignsDisplay: 6,
                autoRotateCampaigns: false,
              },
              loginMethod: 'manual',
              organizationId: customClaims.organizationId as string,
              organizationCurrency: (customClaims.organizationCurrency as string) || 'GBP',
            };

            setUserRole('kiosk');
            setCurrentKioskSession(kioskSession);
            setIsLoadingAuth(false);
            return;
          }

          // Only establish session if email is verified
          if (!firebaseUser.emailVerified) {
            console.warn('AuthProvider: User email not verified:', firebaseUser.email);
            // Don't establish session, but keep user authenticated for resend functionality
            setIsLoadingAuth(false);
            return;
          }

          const userDocRef = doc(db, 'users', firebaseUser.uid);
          const userDocSnap = await getDoc(userDocRef);

          if (userDocSnap.exists()) {
            const rawUserData = userDocSnap.data() as User & {
              emailVerified?: boolean;
              emailVerifiedAt?: string;
            };

            if (firebaseUser.emailVerified && rawUserData.emailVerified !== true) {
              try {
                await updateDoc(userDocRef, {
                  emailVerified: true,
                  emailVerifiedAt: new Date().toISOString(),
                });
                rawUserData.emailVerified = true;
              } catch (error) {
                console.error('Error syncing emailVerified to Firestore:', error);
              }
            }

            const userData = rawUserData as User;

            // Fetch organization, check approval status, and resolve display name
            let organizationName: string | undefined = undefined;
            if (userData.organizationId) {
              let orgDocFound = false;
              try {
                const orgDocRef = doc(db, 'organizations', userData.organizationId);
                const orgDocSnap = await getDoc(orgDocRef);
                if (orgDocSnap.exists()) {
                  orgDocFound = true;
                  const orgData = orgDocSnap.data();
                  const settings = orgData.settings as { displayName?: string } | undefined;
                  organizationName =
                    settings?.displayName ||
                    orgData.name ||
                    orgData.organizationName ||
                    userData.organizationId;

                  // approved_kyc_pending and paused allow login (banner + feature-gate).
                  // Only block statuses with no usable account: pending_review, rejected.
                  const approvalStatus = orgData.approval_status as string | undefined;
                  const LOGIN_BLOCKED_STATUSES = ['pending_review', 'rejected'];
                  if (
                    userData.role !== 'super_admin' &&
                    approvalStatus &&
                    LOGIN_BLOCKED_STATUSES.includes(approvalStatus)
                  ) {
                    handleLogout();
                    setIsLoadingAuth(false);
                    return;
                  }
                }
              } catch (error) {
                if (userData.role !== 'super_admin') {
                  handleLogout();
                  setIsLoadingAuth(false);
                  throw error;
                }
                console.error('Error fetching organization name:', error);
              }

              if (userData.role !== 'super_admin' && !orgDocFound) {
                handleLogout();
                setIsLoadingAuth(false);
                return;
              }
            }

            setUserRole(userData.role);
            setCurrentAdminSession({
              user: {
                ...userData,
                organizationName: organizationName,
              },
              loginTime: new Date().toISOString(),
              permissions: userData.permissions || [],
            });
          } else {
            console.warn('AuthProvider: User document not found for UID:', firebaseUser.uid);
            handleLogout();
          }
        } catch (error) {
          // Handle auth errors gracefully (e.g., network issues, token errors)
          console.error('AuthProvider: Error processing authenticated user:', error);
          // Don't block the app, just clear auth state
          setUserRole(null);
          setCurrentKioskSession(null);
          setCurrentAdminSession(null);
        }
      } else {
        // No Firebase user, clear all sessions
        setUserRole(null);
        setCurrentKioskSession(null);
        setCurrentAdminSession(null);
      }
      setIsLoadingAuth(false);
    });

    return () => {
      clearTimeout(timeout);
      unsubscribe();
    };
  }, []);

  const handleLogin = async (role: UserRole, sessionData?: KioskSession | AdminSession) => {
    setUserRole(role);
    if (
      role === 'admin' ||
      role === 'super_admin' ||
      role === 'manager' ||
      role === 'operator' ||
      role === 'viewer'
    ) {
      setCurrentAdminSession(sessionData as AdminSession);
    } else if (role === 'kiosk') {
      setCurrentKioskSession(sessionData as KioskSession);
    }
  };

  const handleLogout = () => {
    signOut(auth).catch((error) => {
      console.error('Error signing out:', error);
    });

    setUserRole(null);
    setCurrentKioskSession(null);
    setCurrentAdminSession(null);
  };

  const handleSignup = async (signupData: SignupFormData): Promise<string> => {
    try {
      // 1. reCAPTCHA verification
      if (signupData.recaptchaToken) {
        const verifyResponse = await fetch(FUNCTION_URLS.verifySignupRecaptcha, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recaptchaToken: signupData.recaptchaToken,
            email: signupData.contact_work_email,
          }),
        });
        if (!verifyResponse.ok) {
          const errorData = await verifyResponse.json().catch(() => ({}));
          throw new Error(errorData.error || 'reCAPTCHA verification failed');
        }
      }

      // 2. Pre-flight server validation — surfaces field errors and returns the
      //    normalized email needed to create the Firebase Auth user.
      const validationResponse = await fetch(FUNCTION_URLS.validateSignupProfile, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(signupData),
      });
      const validationPayload = await validationResponse.json().catch(() => ({}));
      if (!validationResponse.ok) {
        if (
          validationResponse.status === 422 &&
          typeof validationPayload.fieldErrors === 'object'
        ) {
          const firstFieldError = Object.values(validationPayload.fieldErrors).find(
            (v) => typeof v === 'string',
          );
          if (typeof firstFieldError === 'string' && firstFieldError.trim()) {
            throw new Error(firstFieldError);
          }
        }
        throw new Error(
          validationPayload.error ||
            validationPayload.message ||
            'Signup data validation failed. Please check your entries and try again.',
        );
      }
      const normalizedEmail: string = validationPayload.data?.contact_work_email;
      if (!normalizedEmail) {
        throw new Error('Signup validation returned an unexpected response.');
      }

      // 3. Create Firebase Auth user
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        normalizedEmail,
        signupData.password,
      );

      // 4. Server writes Firestore records, bound to the new user's ID token so
      //    it can't be called with an arbitrary payload.
      let idToken: string;
      try {
        idToken = await userCredential.user.getIdToken();
      } catch {
        await userCredential.user.delete().catch(() => {});
        throw new Error('Failed to obtain auth token after account creation.');
      }

      const completeResponse = await fetch(FUNCTION_URLS.completeSignupProfile, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(signupData),
      });
      if (!completeResponse.ok) {
        // Clean up the orphaned Auth user before surfacing the error
        await userCredential.user
          .delete()
          .catch((e) => console.error('Failed to clean up orphaned auth user:', e));
        const errData = await completeResponse.json().catch(() => ({}));
        throw new Error(
          errData.error || errData.message || 'Failed to complete signup. Please try again.',
        );
      }

      // 5. Send email verification
      await sendVerificationEmailWithFallback(userCredential.user, userCredential.user.uid);

      return normalizedEmail;
    } catch (error) {
      if (error instanceof Error) {
        console.error('Signup error:', error);
        throw error;
      }
      console.error('Unknown signup error:', error);
      throw new Error('Signup failed due to an unknown error.');
    }
  };

  const resendVerificationEmail = async (email: string): Promise<void> => {
    try {
      // Check if there's a current user
      const user = auth.currentUser;

      // If no current user, they need to sign up again
      if (!user) {
        throw new Error('Session expired. Please sign up again.');
      }

      // Verify the email matches
      if (user.email !== email) {
        throw new Error('Email does not match current user');
      }

      // Send verification email
      await sendVerificationEmailWithFallback(user, user.uid);
    } catch (error) {
      console.error('Error resending verification email:', error);
      throw error;
    }
  };

  const hasPermission = (permission: Permission): boolean => {
    if (!currentAdminSession || !Array.isArray(currentAdminSession.user.permissions)) {
      return false;
    }
    return (
      currentAdminSession.user.permissions.includes(permission) ||
      currentAdminSession.user.permissions.includes('system_admin')
    );
  };

  const handleOrganizationSwitch = (organizationId: string, organizationName?: string) => {
    if (currentAdminSession) {
      setCurrentAdminSession((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          user: {
            ...prev.user,
            organizationId: organizationId,
            organizationName: organizationName,
          },
        };
      });
    }
  };

  const value: AuthContextType = {
    userRole,
    currentKioskSession,
    currentAdminSession,
    isLoadingAuth,
    handleLogin,
    handleLogout,
    handleSignup,
    hasPermission,
    refreshCurrentKioskSession,
    handleOrganizationSwitch,
    resendVerificationEmail,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
