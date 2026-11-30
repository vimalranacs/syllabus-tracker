import { signInAnonymously } from "firebase/auth";
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "../lib/firebase";
import type { UserProfile } from "../types";

/**
 * Simple two-account separation (not security).
 *
 * Each account is mapped to its own student data namespace
 * (`students/{studentId}/...`), so progress, notes, revisions,
 * custom topics and mock attempts never mix between users.
 *
 * IMPORTANT:
 * - `ayushigupta` keeps `student_main`, which is where all the
 *   existing study/mock data already lives. Nothing is migrated
 *   or deleted, so her data stays exactly as it is.
 * - `alkarana` gets a brand-new namespace, so she starts fresh.
 */
export interface AppAccount {
  username: string;
  password: string;
  studentId: string;
  displayName: string;
}

export const ACCOUNTS: AppAccount[] = [
  {
    username: "ayushigupta",
    password: "ayushigupta778",
    studentId: "student_main",
    displayName: "Ayushi Gupta",
  },
  {
    username: "alkarana",
    password: "alkarana778",
    studentId: "student_alkarana",
    displayName: "Alkarana",
  },
];

/** Existing data namespace. Do not change or existing progress will be orphaned. */
export const SHARED_STUDENT_ID = "student_main";

const SESSION_STORAGE_KEY = "ro_aro_session";
const LEGACY_ACCESS_KEY = "ro_aro_access_granted";

export interface StoredSession {
  username: string;
  studentId: string;
  displayName: string;
}

function readSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (!parsed?.username || !parsed?.studentId) return null;
    return {
      username: parsed.username,
      studentId: parsed.studentId,
      displayName: parsed.displayName || parsed.username,
    };
  } catch {
    return null;
  }
}

function writeSession(session: StoredSession): void {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export function getActiveSession(): StoredSession | null {
  return readSession();
}

export function getActiveStudentId(): string {
  return readSession()?.studentId || SHARED_STUDENT_ID;
}

export function getActiveUsername(): string | null {
  return readSession()?.username || null;
}

export function isAccessGranted(): boolean {
  return readSession() !== null;
}

export function revokeAccess(): void {
  localStorage.removeItem(SESSION_STORAGE_KEY);
  // Clear the old single-user gate so the new login is always shown.
  localStorage.removeItem(LEGACY_ACCESS_KEY);
}

export type LoginResult =
  | { ok: true; profile: UserProfile }
  | { ok: false; error: string };

export async function login(username: string, password: string): Promise<LoginResult> {
  const normalizedUsername = username.trim().toLowerCase();
  const account = ACCOUNTS.find(a => a.username === normalizedUsername);

  if (!account || account.password !== password) {
    return { ok: false, error: "Incorrect username or password." };
  }

  const session: StoredSession = {
    username: account.username,
    studentId: account.studentId,
    displayName: account.displayName,
  };
  writeSession(session);
  localStorage.removeItem(LEGACY_ACCESS_KEY);

  await ensureFirebaseSession(account.studentId, account.displayName);

  const profile = await getActiveProfile();
  if (!profile) {
    return { ok: false, error: "Could not start your session. Please try again." };
  }
  return { ok: true, profile };
}

async function ensureFirebaseSession(studentId: string, displayName: string): Promise<void> {
  if (!isFirebaseConfigured) return;
  try {
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }
    const userRef = doc(db, "users", studentId);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: studentId,
        displayName,
        createdAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        lastActiveAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn("Background Firebase session notice:", err);
  }
}

export async function getActiveProfile(): Promise<UserProfile | null> {
  const session = readSession();
  if (!session) return null;

  return {
    uid: session.studentId,
    displayName: session.displayName,
    email: `${session.username}@local.tracker`,
    role: "student",
    createdAt: null,
    lastActiveAt: new Date().toISOString(),
  };
}

export async function updateLastActive(): Promise<void> {
  if (!isFirebaseConfigured) return;
  const session = readSession();
  if (!session) return;
  try {
    const userRef = doc(db, "users", session.studentId);
    await updateDoc(userRef, { lastActiveAt: serverTimestamp() });
  } catch {
    // non-critical
  }
}
