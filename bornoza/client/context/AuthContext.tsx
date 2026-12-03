import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User as FirebaseUser,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import {
  auth,
  configuredFirebaseProjectId,
  db,
  googleProvider,
  isFirebaseConfigured,
} from "../config/firebase";
import { ApiError, apiRequest } from "../lib/apiClient";
import { clearUserScopedCache } from "../lib/queryClient";
import { LearningLevel, PublicUser, UserProfileDoc } from "../types/api";

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  backendUser: PublicUser | null;
  profileDoc: UserProfileDoc | null;
  initializing: boolean;
  requiresVerification: boolean;
  isDeactivated: boolean;
  isAdmin: boolean;
  syncError: string | null;
  signInEmail: (email: string, password: string) => Promise<void>;
  registerEmail: (params: {
    name: string;
    email: string;
    password: string;
    learningLevel: LearningLevel;
    dailyGoalMinutes: number;
  }) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  resendVerification: () => Promise<void>;
  checkVerification: () => Promise<boolean>;
  sendResetEmail: (email: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  updatePreferences: (patch: Partial<UserProfileDoc>) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password. Please check and try again.";
    case "auth/email-already-in-use":
      return "An account with this email already exists.";
    case "auth/weak-password":
      return "Password is too weak. Use at least 8 characters with letters and numbers.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a minute before trying again.";
    case "auth/popup-closed-by-user":
      return "Google sign-in was cancelled.";
    case "auth/popup-blocked":
      return "Sign-in popup was blocked by your browser. Please allow popups and try again.";
    case "auth/operation-not-allowed":
      return "This sign-in method is not enabled in Firebase yet. Enable Email/Password and Google in Firebase Console -> Authentication -> Sign-in method.";
    case "auth/unauthorized-domain":
      return "This domain is not authorized for sign-in. Add your site domain under Firebase Console -> Authentication -> Settings -> Authorized domains.";
    case "auth/user-disabled":
      return "This account has been disabled. Please contact support.";
    case "auth/api-key-not-valid":
    case "auth/api-key-not-valid.-please-pass-a-valid-api-key.":
    case "auth/invalid-api-key":
      return "Firebase Web API key is invalid or restricted. Set VITE_FIREBASE_API_KEY and VITE_FIREBASE_APP_ID to your Firebase Web App config in Vercel Environment Variables and redeploy.";
    case "auth/network-request-failed":
      return "Network error. Please check your internet connection.";
    default:
      return (err as Error)?.message || "Authentication failed. Please try again.";
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [backendUser, setBackendUser] = useState<PublicUser | null>(null);
  const [profileDoc, setProfileDoc] = useState<UserProfileDoc | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [verificationTick, setVerificationTick] = useState(0);
  const activeUidRef = useRef<string | null>(null);

  const syncWithBackendAndFirestore = useCallback(
    async (user: FirebaseUser, preferredName?: string, extras?: Partial<UserProfileDoc>) => {
      setSyncError(null);
      try {
        const res = await apiRequest<{ user: PublicUser }>("/api/v1/auth/sync", {
          method: "POST",
          body: { name: preferredName || user.displayName || undefined },
        });
        setBackendUser(res.user);
        const roleAdmin = res.user?.role === "admin";
        setIsAdmin(roleAdmin);
        apiRequest<{ admin?: boolean }>("/api/v1/admin/me", { directJson: true })
          .then((adminRes) => {
            setIsAdmin(Boolean(adminRes?.admin));
          })
          .catch(() => {
            setIsAdmin(roleAdmin);
          });
      } catch (err) {
        let msg = err instanceof Error ? err.message : "Could not sync with server";
        if (err instanceof ApiError && (err.status === 401 || err.status === 500)) {
          try {
            const health = await apiRequest<{ firebaseProjectId?: string | null }>("/api/v1/health", {
              skipAuth: true,
              directJson: true,
            });
            if (
              health?.firebaseProjectId &&
              configuredFirebaseProjectId &&
              health.firebaseProjectId !== configuredFirebaseProjectId
            ) {
              msg = `Firebase project mismatch: website is using "${configuredFirebaseProjectId}" but API server is using "${health.firebaseProjectId}". Update VITE_FIREBASE_* in Vercel and redeploy.`;
            }
          } catch {
            // keep original error message
          }
        }
        setSyncError(msg);
      }

      if (db) {
        try {
          const ref = doc(db, "users", user.uid);
          const snap = await getDoc(ref);
          if (!snap.exists()) {
            const initial: UserProfileDoc = {
              userId: user.uid,
              email: user.email || "",
              displayName: preferredName || user.displayName || user.email?.split("@")[0] || "Learner",
              learningLevel: extras?.learningLevel || "Beginner",
              dailyGoalMinutes: extras?.dailyGoalMinutes || 20,
              banglaExplanations: true,
              currentDay: 1,
              streakDays: 1,
              accountStatus: "ACTIVE",
            };
            await setDoc(ref, { ...initial, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
            setProfileDoc(initial);
          } else {
            setProfileDoc(snap.data() as UserProfileDoc);
          }
        } catch {
        // Firestore read optional if backend sync succeeded
        setProfileDoc((prev) =>
          prev || {
            displayName: user.displayName || user.email?.split("@")[0] || "Learner",
            email: user.email || "",
            learningLevel: "Beginner",
            dailyGoalMinutes: 20,
            banglaExplanations: true,
            currentDay: 1,
            streakDays: 1,
            accountStatus: "ACTIVE",
          }
        );
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setInitializing(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (user) => {
      const nextUid = user?.uid || null;
      if (activeUidRef.current !== null && activeUidRef.current !== nextUid) {
        clearUserScopedCache();
      }
      activeUidRef.current = nextUid;
      setFirebaseUser(user);
      if (!user) {
        clearUserScopedCache();
        setBackendUser(null);
        setProfileDoc(null);
        setIsAdmin(false);
        setSyncError(null);
        setInitializing(false);
        return;
      }

      const isPasswordProvider = user.providerData.some((p) => p.providerId === "password");
      if (!isPasswordProvider || user.emailVerified) {
        await syncWithBackendAndFirestore(user);
      }
      setInitializing(false);
    });
    return () => unsub();
  }, [syncWithBackendAndFirestore]);

  const isPasswordUser =
    firebaseUser?.providerData.some((p) => p.providerId === "password") ?? false;
  const requiresVerification = Boolean(
    firebaseUser && isPasswordUser && !firebaseUser.emailVerified && verificationTick >= 0
  );
  const isDeactivated = Boolean(
    (backendUser && backendUser.status !== "active") ||
      profileDoc?.accountStatus === "DEACTIVATED"
  );

  const signInEmail = async (email: string, password: string) => {
    if (!auth) throw new Error("Firebase is not configured. Set VITE_FIREBASE_* env variables.");
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      localStorage.setItem("english_ai_last_email", email.trim());
      if (cred.user.emailVerified) {
        const res = await apiRequest<{ user: PublicUser }>("/api/v1/auth/email/login", {
          method: "POST",
        });
        setBackendUser(res.user);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "FIREBASE_PROJECT_MISMATCH") {
        await signOut(auth).catch(() => {});
        throw err;
      }
      throw new Error(friendlyAuthError(err));
    }
  };

  const registerEmail = async ({
    name,
    email,
    password,
    learningLevel,
    dailyGoalMinutes,
  }: {
    name: string;
    email: string;
    password: string;
    learningLevel: LearningLevel;
    dailyGoalMinutes: number;
  }) => {
    if (!auth) throw new Error("Firebase is not configured. Set VITE_FIREBASE_* env variables.");
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: name.trim() });
      localStorage.setItem("english_ai_last_email", email.trim());
      await sendEmailVerification(cred.user);
      await syncWithBackendAndFirestore(cred.user, name.trim(), {
        learningLevel,
        dailyGoalMinutes,
      });
    } catch (err) {
      throw new Error(friendlyAuthError(err));
    }
  };

  const signInWithGoogle = async () => {
    if (!auth || !googleProvider) throw new Error("Firebase is not configured. Set VITE_FIREBASE_* env variables.");
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user.email) {
        localStorage.setItem("english_ai_last_email", cred.user.email);
      }
      const res = await apiRequest<{ user: PublicUser }>("/api/v1/auth/google", {
        method: "POST",
      });
      setBackendUser(res.user);
      await syncWithBackendAndFirestore(cred.user);
    } catch (err) {
      if (err instanceof ApiError && err.code === "FIREBASE_PROJECT_MISMATCH") {
        await signOut(auth).catch(() => {});
        throw err;
      }
      throw new Error(friendlyAuthError(err));
    }
  };

  const resendVerification = async () => {
    if (!auth?.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  };

  const checkVerification = async () => {
    if (!auth?.currentUser) return false;
    await reload(auth.currentUser);
    setVerificationTick((t) => t + 1);
    if (auth.currentUser.emailVerified) {
      await syncWithBackendAndFirestore(auth.currentUser);
      return true;
    }
    return false;
  };

  const sendResetEmail = async (email: string) => {
    if (!auth) throw new Error("Firebase is not configured. Set VITE_FIREBASE_* env variables.");
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw new Error(friendlyAuthError(err));
    }
  };

  const refreshProfile = async () => {
    if (!auth?.currentUser) return;
    await syncWithBackendAndFirestore(auth.currentUser);
  };

  const updatePreferences = async (patch: Partial<UserProfileDoc>) => {
    if (!auth?.currentUser) return;
    const uid = auth.currentUser.uid;
    if (patch.displayName && patch.displayName !== auth.currentUser.displayName) {
      await updateProfile(auth.currentUser, { displayName: patch.displayName });
      await apiRequest("/api/v1/auth/sync", {
        method: "POST",
        body: { name: patch.displayName },
      }).catch(() => {});
    }
    if (db) {
      const ref = doc(db, "users", uid);
      await setDoc(ref, { ...patch, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
    }
    setProfileDoc((prev) => ({ ...(prev || {}), ...patch }));
  };

  const logout = async () => {
    clearUserScopedCache();
    try {
      await apiRequest("/api/v1/auth/logout", { method: "POST" }).catch(() => {});
    } finally {
      if (auth) {
        await signOut(auth);
      }
      clearUserScopedCache();
      setBackendUser(null);
      setProfileDoc(null);
      setIsAdmin(false);
    }
  };

  const deleteAccount = async () => {
    await apiRequest("/api/v1/auth/account", { method: "DELETE" });
    clearUserScopedCache();
    if (auth) {
      await signOut(auth);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        backendUser,
        profileDoc,
        initializing,
        requiresVerification,
        isDeactivated,
        isAdmin,
        syncError,
        signInEmail,
        registerEmail,
        signInWithGoogle,
        resendVerification,
        checkVerification,
        sendResetEmail,
        refreshProfile,
        updatePreferences,
        logout,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
