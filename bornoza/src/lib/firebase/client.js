import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

const firebaseConfig = {
  apiKey: String(process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "").trim(),
  authDomain: String(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "").trim(),
  projectId: String(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "").trim(),
  storageBucket: String(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "").trim(),
  messagingSenderId: String(process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "").trim(),
  appId: String(process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "").trim(),
};

const firestoreDatabaseId = String(process.env.NEXT_PUBLIC_FIRESTORE_DATABASE_ID || "").trim();

export const configuredFirebaseProjectId = firebaseConfig.projectId || "";

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

const isBrowser = typeof window !== "undefined";

export const firebaseApp =
  isFirebaseConfigured ? (getApps().length > 0 ? getApp() : initializeApp(firebaseConfig)) : null;

export const auth = firebaseApp && isBrowser ? getAuth(firebaseApp) : null;

export const googleProvider = (() => {
  if (!auth) return null;
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
})();

let firestorePromise = null;

export async function getFirestoreDb() {
  if (!firebaseApp || !isBrowser) return null;
  if (!firestorePromise) {
    firestorePromise = import("firebase/firestore")
      .then(({ getFirestore }) =>
        firestoreDatabaseId ? getFirestore(firebaseApp, firestoreDatabaseId) : getFirestore(firebaseApp)
      )
      .catch((err) => {
        firestorePromise = null;
        throw err;
      });
  }
  return firestorePromise;
}
