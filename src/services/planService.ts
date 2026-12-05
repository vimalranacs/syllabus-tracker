import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import type { DayPlan, PlanEntry, PlanEntryInput, PlanStatus } from '../types';

const LOCAL_STORAGE_PREFIX = 'ro_aro_';
const PLAN_COLLECTION = 'plan';
const PLAN_SETTINGS_COLLECTION = 'planSettings';
const PLAN_DAYS_DOC = 'days';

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

function planDaysLocalKey(studentId: string): string {
  return 'planDays_' + studentId;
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
    durationMins:
      typeof data.durationMins === 'number' && data.durationMins > 0
        ? data.durationMins
        : null,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

function toDayPlan(date: string, data: Record<string, unknown>): DayPlan {
  const studyMinutes =
    typeof data.studyMinutes === 'number' && data.studyMinutes > 0
      ? Math.round(data.studyMinutes)
      : null;
  const startTime =
    typeof data.startTime === 'string' && /^\d{2}:\d{2}$/.test(data.startTime)
      ? data.startTime
      : null;
  return { date, studyMinutes, startTime };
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

function mapDayPlans(raw: unknown): Record<string, DayPlan> {
  const days: Record<string, DayPlan> = {};
  if (!raw || typeof raw !== 'object') return days;
  for (const [date, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    if (!value || typeof value !== 'object') continue;
    days[date] = toDayPlan(date, value as Record<string, unknown>);
  }
  return days;
}

export async function getAllDayPlans(studentId: string): Promise<Record<string, DayPlan>> {
  if (!isFirebaseConfigured) {
    return mapDayPlans(getLocal<Record<string, DayPlan>>(planDaysLocalKey(studentId), {}));
  }

  try {
    const snap = await getDoc(
      doc(db, 'students', studentId, PLAN_SETTINGS_COLLECTION, PLAN_DAYS_DOC)
    );
    if (!snap.exists()) return {};
    return mapDayPlans(snap.data().days);
  } catch (error) {
    console.error('Failed to load study-time settings', error);
    return {};
  }
}

export async function saveDayPlans(
  studentId: string,
  days: Record<string, DayPlan>
): Promise<void> {
  if (!isFirebaseConfigured) {
    setLocal(planDaysLocalKey(studentId), days);
    return;
  }

  await setDoc(
    doc(db, 'students', studentId, PLAN_SETTINGS_COLLECTION, PLAN_DAYS_DOC),
    { days, updatedAt: serverTimestamp() }
  );
}

export function subscribeDayPlans(
  studentId: string,
  callback: (days: Record<string, DayPlan>) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  if (!isFirebaseConfigured) {
    callback(mapDayPlans(getLocal<Record<string, DayPlan>>(planDaysLocalKey(studentId), {})));
    return () => {};
  }

  return onSnapshot(
    doc(db, 'students', studentId, PLAN_SETTINGS_COLLECTION, PLAN_DAYS_DOC),
    snap => {
      callback(snap.exists() ? mapDayPlans(snap.data().days) : {});
    },
    error => {
      console.error('Failed to sync study-time settings', error);
      onError?.(error);
    }
  );
}
