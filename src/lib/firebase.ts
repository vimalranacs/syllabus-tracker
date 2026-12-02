import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  import.meta.env.VITE_FIREBASE_API_KEY &&
  import.meta.env.VITE_FIREBASE_AUTH_DOMAIN &&
  import.meta.env.VITE_FIREBASE_PROJECT_ID &&
  import.meta.env.VITE_FIREBASE_STORAGE_BUCKET &&
  import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID &&
  import.meta.env.VITE_FIREBASE_APP_ID
);

/**
 * Development-only fallback. It is deliberately unavailable in a production
 * build, so a missing configuration can never fall back to browser storage.
 */
export const isLocalMode = !isFirebaseConfigured && import.meta.env.DEV;

/**
 * Firebase modules require an initialized app even when local mode is active.
 * These inert values are never used for network calls in local mode.
 */
const inertConfig = {
  apiKey: 'local-mode',
  authDomain: 'local-mode.invalid',
  projectId: 'local-mode',
  storageBucket: 'local-mode.invalid',
  messagingSenderId: '0',
  appId: '1:0:web:local',
};

const app = getApps().length === 0
  ? initializeApp(isFirebaseConfigured ? firebaseConfig : inertConfig)
  : getApps()[0];

export const auth = getAuth(app);
export const db = getFirestore(app);

export default app;
