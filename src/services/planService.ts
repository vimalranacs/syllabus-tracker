import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import type { PlanEntry, PlanEntryInput, PlanStatus } from '../types';

const LOCAL_STORAGE_PREFIX = 'ro_aro_';
const PLAN_COLLECTION = 'plan';

function getLocal<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(LOCAL_STORAGE_PREFIX + key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function setLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    // quota exceeded or private mode
  }
}

function planLocalKey(studentId: string): string {
  return 'plan_' + studentId;
}

function makePlanId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `plan_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function timestampToIso(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  const candidate = value as { toDate?: () => Date };
  if (typeof candidate.toDate === 'function') {
    return candidate.toDate().toISOString();
  }
  return null;
}

function toPlanEntry(id: string, data: Record<string, unknown>): PlanEntry {
  const rawPath = Array.isArray(data.path) ? data.path : [];
  return {
    id,
    date: typeof data.date === 'string' ? data.date : '',
    itemId: typeof data.itemId === 'string' ? data.itemId : undefined,
    title: typeof data.title === 'string' ? data.title : 'Untitled topic',
    subject: typeof data.subject === 'string' ? data.subject : '',
    path: rawPath.filter((part): part is string => typeof part === 'string'),
    status: data.status === 'done' ? 'done' : 'planned',
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export function sortPlanEntries(entries: PlanEntry[]): PlanEntry[] {
  return [...entries].sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate !== 0) return byDate;
    const byCreated = (a.createdAt || '').localeCompare(b.createdAt || '');
    if (byCreated !== 0) return byCreated;
    return a.id.localeCompare(b.id);
  });
}

export async function getAllPlanEntries(studentId: string): Promise<PlanEntry[]> {
  if (!isFirebaseConfigured) {
    return sortPlanEntries(getLocal<PlanEntry[]>(planLocalKey(studentId), []));
  }

  try {
    const snap = await getDocs(collection(db, 'students', studentId, PLAN_COLLECTION));
    const entries: PlanEntry[] = [];
    snap.forEach(item => {
      const entry = toPlanEntry(item.id, item.data());
      if (entry.date) entries.push(entry);
    });
    return sortPlanEntries(entries);
  } catch (error) {
    console.error('Failed to load study plan', error);
    return [];
  }
}

export async function createPlanEntry(
  studentId: string,
  input: PlanEntryInput
): Promise<PlanEntry> {
  const id = makePlanId();
  const now = new Date().toISOString();
  const entry: PlanEntry = {
    ...input,
    id,
    status: 'planned',
    createdAt: now,
    updatedAt: now,
  };

  if (!isFirebaseConfigured) {
    const existing = getLocal<PlanEntry[]>(planLocalKey(studentId), []);
    setLocal(planLocalKey(studentId), sortPlanEntries([...existing, entry]));
    return entry;
  }

  await setDoc(doc(db, 'students', studentId, PLAN_COLLECTION, id), {
    ...input,
    status: 'planned',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return entry;
}

export async function updatePlanEntryStatus(
  studentId: string,
  entryId: string,
  status: PlanStatus
): Promise<void> {
  if (!isFirebaseConfigured) {
    const existing = getLocal<PlanEntry[]>(planLocalKey(studentId), []);
    const next = existing.map(entry =>
      entry.id === entryId
        ? { ...entry, status, updatedAt: new Date().toISOString() }
        : entry
    );
    setLocal(planLocalKey(studentId), sortPlanEntries(next));
    return;
  }

  await setDoc(
    doc(db, 'students', studentId, PLAN_COLLECTION, entryId),
    { status, updatedAt: serverTimestamp() },
    { merge: true }
  );
}

export async function movePlanEntry(
  studentId: string,
  entryId: string,
  date: string
): Promise<void> {
  if (!isFirebaseConfigured) {
    const existing = getLocal<PlanEntry[]>(planLocalKey(studentId), []);
    const next = existing.map(entry =>
      entry.id === entryId
        ? { ...entry, date, updatedAt: new Date().toISOString() }
        : entry
    );
    setLocal(planLocalKey(studentId), sortPlanEntries(next));
    return;
  }

  await setDoc(
    doc(db, 'students', studentId, PLAN_COLLECTION, entryId),
    { date, updatedAt: serverTimestamp() },
    { merge: true }
  );
}

export async function deletePlanEntry(studentId: string, entryId: string): Promise<void> {
  if (!isFirebaseConfigured) {
    const existing = getLocal<PlanEntry[]>(planLocalKey(studentId), []);
    setLocal(
      planLocalKey(studentId),
      existing.filter(entry => entry.id !== entryId)
    );
    return;
  }

  await deleteDoc(doc(db, 'students', studentId, PLAN_COLLECTION, entryId));
}

export function subscribePlan(
  studentId: string,
  callback: (entries: PlanEntry[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  if (!isFirebaseConfigured) {
    callback(sortPlanEntries(getLocal<PlanEntry[]>(planLocalKey(studentId), [])));
    return () => {};
  }

  return onSnapshot(
    collection(db, 'students', studentId, PLAN_COLLECTION),
    snap => {
      const entries: PlanEntry[] = [];
      snap.forEach(item => {
        const entry = toPlanEntry(item.id, item.data());
        if (entry.date) entries.push(entry);
      });
      callback(sortPlanEntries(entries));
    },
    error => {
      console.error('Failed to sync study plan', error);
      onError?.(error);
    }
  );
}
