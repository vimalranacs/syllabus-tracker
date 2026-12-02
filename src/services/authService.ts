import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured, isLocalMode } from '../lib/firebase';
import type { UserProfile } from '../types';

export type LoginResult =
  | { ok: true; profile: UserProfile }
  | { ok: false; error: string };

export type ResetResult =
  | { ok: true }
  | { ok: false; error: string };

const LOCAL_UID = 'local';
const localAuthListeners = new Set<(profile: UserProfile | null) => void>();
let localUser: UserProfile | null = null;
let localInitialised = false;

function notifyLocalAuth(): void {
  localAuthListeners.forEach(listener => listener(localUser));
}

function localProfile(email = 'local@local.tracker'): UserProfile {
  return {
    uid: LOCAL_UID,
    displayName: email.split('@')[0] || 'Local User',
    email,
    role: 'student',
    createdAt: null,
    lastActiveAt: new Date().toISOString(),
  };
}

function toProfile(user: User): UserProfile {
  return {
    uid: user.uid,
    displayName: user.displayName || user.email?.split('@')[0] || 'Candidate',
    email: user.email || '',
    role: 'student',
    createdAt: user.metadata.creationTime || null,
    lastActiveAt: user.metadata.lastSignInTime || null,
  };
}

function authErrorMessage(error: unknown): string {
  const code = (error as { code?: string })?.code;
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    default:
      return 'Sign-in failed. Please try again.';
  }
}

function resetErrorMessage(error: unknown): string {
  const code = (error as { code?: string })?.code;
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many requests. Please wait a few minutes and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    default:
      return 'Could not send the reset email. Please try again.';
  }
}

/** Writes/updates the public profile document for the signed-in Firebase user. */
export async function ensureUserDoc(user: {
  uid: string;
  displayName?: string | null;
  email?: string | null;
}): Promise<void> {
  if (!isFirebaseConfigured) return;

  const ref = doc(db, 'users', user.uid);
  const profile = {
    uid: user.uid,
    displayName: user.displayName || user.email?.split('@')[0] || 'Candidate',
    email: user.email || '',
  };

  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      lastActiveAt: serverTimestamp(),
    });
    return;
  }

  await setDoc(ref, { ...profile, lastActiveAt: serverTimestamp() }, { merge: true });
}

export async function signIn(email: string, password: string): Promise<LoginResult> {
  const cleanEmail = email.trim();

  if (!isFirebaseConfigured) {
    if (!isLocalMode) {
      return { ok: false, error: 'The application is not configured.' };
    }
    if (!cleanEmail || !password) {
      return { ok: false, error: 'Please enter both email and password.' };
    }
    localUser = localProfile(cleanEmail);
    notifyLocalAuth();
    return { ok: true, profile: localUser };
  }

  try {
    const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
    await ensureUserDoc(credential.user);
    return { ok: true, profile: toProfile(credential.user) };
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) };
  }
}

export async function signOutUser(): Promise<void> {
  if (!isFirebaseConfigured) {
    localUser = null;
    notifyLocalAuth();
    return;
  }
  await signOut(auth);
}

export async function resetPassword(email: string): Promise<ResetResult> {
  if (!isFirebaseConfigured) {
    return { ok: false, error: 'Password reset is unavailable in local mode.' };
  }

  try {
    await sendPasswordResetEmail(auth, email.trim());
    return { ok: true };
  } catch (error) {
    return { ok: false, error: resetErrorMessage(error) };
  }
}

/** Single auth subscription used by App.tsx. */
export function subscribeAuth(callback: (profile: UserProfile | null) => void): () => void {
  if (!isFirebaseConfigured) {
    localAuthListeners.add(callback);
    if (!localInitialised) {
      localInitialised = true;
      localUser = isLocalMode ? localProfile() : null;
    }
    callback(localUser);
    return () => {
      localAuthListeners.delete(callback);
    };
  }

  return onAuthStateChanged(auth, user => {
    callback(user ? toProfile(user) : null);
  });
}

let lastActiveWrite = 0;

/** Updates lastActiveAt at most once every five minutes. */
export async function updateLastActive(): Promise<void> {
  if (!isFirebaseConfigured || !auth.currentUser) return;

  const now = Date.now();
  if (now - lastActiveWrite < 5 * 60 * 1000) return;
  lastActiveWrite = now;

  try {
    await setDoc(
      doc(db, 'users', auth.currentUser.uid),
      { lastActiveAt: serverTimestamp() },
      { merge: true }
    );
  } catch {
    // non-critical
  }
}
