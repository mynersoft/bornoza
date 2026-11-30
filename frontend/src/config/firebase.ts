import { initializeApp, getApps } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  browserLocalPersistence,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY ||
    "AIzaSyAjIi7v6KEN8LTshUEdlFQ3s56tPBhKFsg",
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    "earnx-c0a59.firebaseapp.com",
  projectId:
    import.meta.env.VITE_FIREBASE_PROJECT_ID ||
    "earnx-c0a59",
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    "earnx-c0a59.firebasestorage.app",
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    "1092802075583",
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ||
    "1:1092802075583:android:94f98b4219add4bd469f0a",
};

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

export const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch(() => {});

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

const firestoreDatabaseId =
  import.meta.env.VITE_FIRESTORE_DATABASE_ID ||
  "ai-studio-android-englisha-bb22a1bf-9f2d-47c6-89da-ad07f5b6a634";

export const db = getFirestore(app, firestoreDatabaseId);
