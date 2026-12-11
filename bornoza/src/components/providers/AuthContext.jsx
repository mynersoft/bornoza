"use client";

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
} from "firebase/auth";
import {
  auth,
  configuredFirebaseProjectId,
  getFirestoreDb,
  googleProvider,
  isFirebaseConfigured,
} from "@/lib/firebase/client";
import { ApiError, apiRequest } from "@/lib/apiClient";
import { clearUserScopedCache } from "@/lib/queryClient";

const AuthContext = createContext(null);

function friendlyAuthError(err) {
  const code = err?.code || "";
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
      return "Firebase Web API key is invalid or restricted. Set NEXT_PUBLIC_FIREBASE_API_KEY and NEXT_PUBLIC_FIREBASE_APP_ID in Vercel Environment Variables and redeploy.";
    case "auth/network-request-failed":
      return "Network error. Please check your internet connection.";
    default:
      return err?.message || "Authentication failed. Please try again.";
  }
}

const VERIFY_LATER_PREFIX = "bornoza_verify_later_";

function getVerifyLaterStorage(uid) {
  if (typeof window === "undefined" || !uid) return false;
  try {
    return localStorage.getItem(`${VERIFY_LATER_PREFIX}${uid}`) === "1";
  } catch {
    return false;
  }
}

function setVerifyLaterStorage(uid, deferred) {
  if (typeof window === "undefined" || !uid) return;
  try {
    if (deferred) {
      localStorage.setItem(`${VERIFY_LATER_PREFIX}${uid}`, "1");
    } else {
      localStorage.removeItem(`${VERIFY_LATER_PREFIX}${uid}`);
    }
  } catch {
    // ignore storage errors
  }
}

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [backendUser, setBackendUser] = useState(null);
  const [profileDoc, setProfileDoc] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [syncError, setSyncError] = useState(null);
  const [verificationTick, setVerificationTick] = useState(0);
  const activeUidRef = useRef(null);

  const syncWithBackendAndFirestore = useCallback(async (user, preferredName, extras) => {
    setSyncError(null);
    try {
      const res = await apiRequest("/api/v1/auth/sync", {
        method: "POST",
        body: { name: preferredName || user.displayName || undefined },
      });
      setBackendUser(res.user);
      setIsAdmin(res.user?.role === "admin");
    } catch (err) {
      let msg = err instanceof Error ? err.message : "Could not sync with server";
      if (err instanceof ApiError && (err.status === 401 || err.status === 500)) {
        try {
          const health = await apiRequest("/api/v1/health", {
            skipAuth: true,
            directJson: true,
          });
          if (
            health?.firebaseProjectId &&
            configuredFirebaseProjectId &&
            health.firebaseProjectId !== configuredFirebaseProjectId
          ) {
            msg = `Firebase project mismatch: website is using "${configuredFirebaseProjectId}" but API server is using "${health.firebaseProjectId}". Update NEXT_PUBLIC_FIREBASE_* in Vercel and redeploy.`;
          }
        } catch {
          // keep original error message
        }
      }
      setSyncError(msg);
    }

    const firestoreDb = await getFirestoreDb().catch(() => null);
    if (firestoreDb) {
      try {
        const { doc, getDoc, serverTimestamp, setDoc } = await import("firebase/firestore");
        const ref = doc(firestoreDb, "users", user.uid);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          const initial = {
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
          setProfileDoc(snap.data());
        }
      } catch {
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
  }, []);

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
        if (typeof window !== "undefined") {
          localStorage.removeItem("bornoza_has_session");
        }
        clearUserScopedCache();
        setBackendUser(null);
        setProfileDoc(null);
        setIsAdmin(false);
        setSyncError(null);
        setInitializing(false);
        return;
      }

      if (typeof window !== "undefined") {
        localStorage.setItem("bornoza_has_session", "1");
      }
      setInitializing(false);
      void syncWithBackendAndFirestore(user);
    });
    return () => unsub();
  }, [syncWithBackendAndFirestore]);

  const isPasswordUser =
    firebaseUser?.providerData.some((p) => p.providerId === "password") ?? false;
  const isEmailUnverified = Boolean(
    firebaseUser && isPasswordUser && !firebaseUser.emailVerified && verificationTick >= 0
  );
  const isVerifyLaterDeferred = Boolean(
    firebaseUser?.uid && verificationTick >= 0 && getVerifyLaterStorage(firebaseUser.uid)
  );
  const requiresVerification = Boolean(isEmailUnverified && !isVerifyLaterDeferred);
  const isDeactivated = Boolean(
    (backendUser && backendUser.status !== "active") ||
      profileDoc?.accountStatus === "DEACTIVATED"
  );

  const signInEmail = async (email, password) => {
    if (!auth) throw new Error("Firebase is not configured. Set NEXT_PUBLIC_FIREBASE_* env variables.");
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (typeof window !== "undefined") {
        localStorage.setItem("english_ai_last_email", email.trim());
      }
      if (cred.user.emailVerified) {
        const res = await apiRequest("/api/v1/auth/email/login", {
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
  }) => {
    if (!auth) throw new Error("Firebase is not configured. Set NEXT_PUBLIC_FIREBASE_* env variables.");
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      setVerifyLaterStorage(cred.user.uid, true);
      setVerificationTick((t) => t + 1);
      await updateProfile(cred.user, { displayName: name.trim() });
      if (typeof window !== "undefined") {
        localStorage.setItem("english_ai_last_email", email.trim());
      }
      void sendEmailVerification(cred.user).catch(() => {});
      await syncWithBackendAndFirestore(cred.user, name.trim(), {
        learningLevel,
        dailyGoalMinutes,
      });
    } catch (err) {
      throw new Error(friendlyAuthError(err));
    }
  };

  const signInWithGoogle = async () => {
    if (!auth || !googleProvider) {
      throw new Error("Firebase is not configured. Set NEXT_PUBLIC_FIREBASE_* env variables.");
    }
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user.email && typeof window !== "undefined") {
        localStorage.setItem("english_ai_last_email", cred.user.email);
      }
      const res = await apiRequest("/api/v1/auth/google", {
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

  const deferVerification = useCallback(() => {
    const uid = auth?.currentUser?.uid;
    if (!uid) return;
    setVerifyLaterStorage(uid, true);
    setVerificationTick((t) => t + 1);
    void syncWithBackendAndFirestore(auth.currentUser);
  }, [syncWithBackendAndFirestore]);

  const checkVerification = async () => {
    if (!auth?.currentUser) return false;
    await reload(auth.currentUser);
    setVerificationTick((t) => t + 1);
    if (auth.currentUser.emailVerified) {
      setVerifyLaterStorage(auth.currentUser.uid, false);
      await syncWithBackendAndFirestore(auth.currentUser);
      return true;
    }
    return false;
  };

  const sendResetEmail = async (email) => {
    if (!auth) throw new Error("Firebase is not configured. Set NEXT_PUBLIC_FIREBASE_* env variables.");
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

  const updatePreferences = async (patch) => {
    if (!auth?.currentUser) return;
    const uid = auth.currentUser.uid;
    let updatedPublicUser = null;

    if (patch.displayName !== undefined || patch.username !== undefined) {
      const profileRes = await apiRequest("/api/v1/student/profile", {
        method: "PATCH",
        body: {
          ...(patch.displayName !== undefined ? { name: patch.displayName } : {}),
          ...(patch.username !== undefined ? { username: patch.username } : {}),
        },
      });
      if (profileRes?.user) {
        updatedPublicUser = profileRes.user;
        setBackendUser((prev) => ({ ...(prev || {}), ...profileRes.user }));
      }
      if (
        updatedPublicUser?.name &&
        updatedPublicUser.name !== auth.currentUser.displayName
      ) {
        await updateProfile(auth.currentUser, { displayName: updatedPublicUser.name }).catch(
          () => {}
        );
      }
    }

    const firestoreDb = await getFirestoreDb().catch(() => null);
    if (firestoreDb) {
      const { doc, serverTimestamp, setDoc } = await import("firebase/firestore");
      const ref = doc(firestoreDb, "users", uid);
      const firestorePatch = {
        ...patch,
        ...(updatedPublicUser?.name ? { displayName: updatedPublicUser.name } : {}),
        ...(updatedPublicUser?.username ? { username: updatedPublicUser.username } : {}),
      };
      await setDoc(ref, { ...firestorePatch, updatedAt: serverTimestamp() }, { merge: true }).catch(
        () => {}
      );
    }

    setProfileDoc((prev) => ({
      ...(prev || {}),
      ...patch,
      ...(updatedPublicUser?.name ? { displayName: updatedPublicUser.name } : {}),
      ...(updatedPublicUser?.username ? { username: updatedPublicUser.username } : {}),
    }));

    return updatedPublicUser;
  };

  const logout = async () => {
    clearUserScopedCache();
    if (typeof window !== "undefined") {
      localStorage.removeItem("bornoza_has_session");
    }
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
        isEmailUnverified,
        requiresVerification,
        isDeactivated,
        isAdmin,
        syncError,
        signInEmail,
        registerEmail,
        signInWithGoogle,
        resendVerification,
        deferVerification,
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
