/**
 * Practice-mode mock drafts.
 *
 * Only *practice* (resumable) attempts are ever written here — serious-mode
 * attempts live purely in memory, so leaving a serious mock always resets
 * it to zero. Drafts are stored per student in localStorage.
 */

export type MockMode = 'serious' | 'practice';

export interface MockDraft {
  mockId: string;
  mode: 'practice';
  answers: Record<string, string>;
  flagged: string[];
  flagReasons: Record<string, string>;
  visited: string[];
  currentIndex: number;
  remainingSeconds: number;
  savedAt: string;
}

const PREFIX = 'mockDraft_';

function key(uid: string, mockId: string): string {
  return `${PREFIX}${uid}_${mockId}`;
}

export function loadDraft(uid: string, mockId: string): MockDraft | null {
  try {
    const raw = localStorage.getItem(key(uid, mockId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MockDraft;
    if (parsed.mode !== 'practice' || parsed.mockId !== mockId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveDraft(uid: string, draft: MockDraft): void {
  try {
    localStorage.setItem(key(uid, draft.mockId), JSON.stringify(draft));
  } catch {
    // Private mode / quota — practice drafting is best-effort.
  }
}

export function clearDraft(uid: string, mockId: string): void {
  try {
    localStorage.removeItem(key(uid, mockId));
  } catch {
    /* noop */
  }
}

/** All practice drafts for a student, keyed by mockId (for the catalogue). */
export function listDrafts(uid: string): Map<string, MockDraft> {
  const out = new Map<string, MockDraft>();
  try {
    const prefix = `${PREFIX}${uid}_`;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(prefix)) continue;
      const mockId = k.slice(prefix.length);
      const draft = loadDraft(uid, mockId);
      if (draft) out.set(mockId, draft);
    }
  } catch {
    /* noop */
  }
  return out;
}

export function draftAnsweredCount(draft: MockDraft): number {
  return Object.keys(draft.answers).length;
}
