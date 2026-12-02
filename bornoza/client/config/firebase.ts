import { FirebaseApp, getApps, initializeApp } from "firebase/app";
import {
  Auth,
  GoogleAuthProvider,
  browserLocalPersistence,
  getAuth,
  setPersistence,
} from "firebase/auth";
import { Firestore, getFirestore } from "firebase/firestore";

const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID || "").trim();

const firebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY || "").trim(),
  authDomain:
    (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "").trim() ||
    (projectId ? `${projectId}.firebaseapp.com` : ""),
  projectId,
  storageBucket:
    (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "").trim() ||
    (projectId ? `${projectId}.firebasestorage.app` : ""),
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "").trim(),
  appId: (import.meta.env.VITE_FIREBASE_APP_ID || "").trim(),
};

export const configuredFirebaseProjectId = firebaseConfig.projectId;

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

let app: FirebaseApp | null = null;
if (isFirebaseConfigured) {
  app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
}

export const auth: Auth | null = app ? getAuth(app) : null;
if (auth) {
  setPersistence(auth, browserLocalPersistence).catch(() => {});
}

export const googleProvider: GoogleAuthProvider | null = app
  ? new GoogleAuthProvider()
  : null;
if (googleProvider) {
  googleProvider.setCustomParameters({ prompt: "select_account" });
}

const firestoreDatabaseId = import.meta.env.VITE_FIRESTORE_DATABASE_ID?.trim();

export const db: Firestore | null = app
  ? firestoreDatabaseId
    ? getFirestore(app, firestoreDatabaseId)
    : getFirestore(app)
  : null;
