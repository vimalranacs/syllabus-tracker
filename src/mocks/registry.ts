import type { MockDefinition, MockMeta } from './types';

/**
 * Runtime mock catalogue.
 *
 * Mock JSON files are NOT bundled into the app. `scripts/build-mocks.mjs`
 * copies them into `public/mocks/` and writes a small `index.json`; this module
 * fetches only the index for the list page and only the selected mock when a
 * test is opened.
 *
 * To add a mock: drop a valid JSON file into `src/data/mocks/` and build/deploy.
 * No edits to this file are needed.
 */

interface MockIndexFile {
  version: number;
  mocks: MockMeta[];
}

const BASE_URL = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : import.meta.env.BASE_URL + '/';

const INDEX_URL = `${BASE_URL}mocks/index.json`;
const mockUrl = (mockId: string) => `${BASE_URL}mocks/${encodeURIComponent(mockId)}.json`;

let indexPromise: Promise<MockMeta[]> | null = null;
const mockCache = new Map<string, MockDefinition>();

function asDefinition(raw: unknown): MockDefinition {
  const d = raw as MockDefinition;
  return {
    ...d,
    secondsPerQuestion: Number(d.secondsPerQuestion) || 51,
    questions: (d.questions || []).map(q => ({
      ...q,
      id: String(q.id),
      correctOption: String(q.correctOption).toLowerCase(),
      options: (q.options || []).map(o => ({
        id: String(o.id).toLowerCase(),
        text: o.text,
      })),
    })),
  };
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`Failed to load ${url} (${response.status})`);
  }
  return (await response.json()) as T;
}

/** Loads the lightweight mock index (one small request, cached in memory). */
export function listMocks(): Promise<MockMeta[]> {
  if (!indexPromise) {
    indexPromise = fetchJson<MockIndexFile>(INDEX_URL)
      .then(data => data.mocks)
      .catch(error => {
        indexPromise = null;
        throw error;
      });
  }
  return indexPromise;
}

export async function getMockMeta(mockId: string): Promise<MockMeta | null> {
  const mocks = await listMocks();
  return mocks.find(m => m.mockId === mockId) || null;
}

/** Loads one mock on demand. Returns null when it is missing or unreachable. */
export async function loadMock(mockId: string): Promise<MockDefinition | null> {
  const cached = mockCache.get(mockId);
  if (cached) return cached;

  try {
    const raw = await fetchJson<unknown>(mockUrl(mockId));
    const def = asDefinition(raw);
    mockCache.set(mockId, def);
    return def;
  } catch (error) {
    console.error(`Could not load mock "${mockId}"`, error);
    return null;
  }
}

/** total duration = questionCount × secondsPerQuestion (never hardcoded) */
export function getTotalSeconds(def: MockDefinition): number {
  return def.questions.length * def.secondsPerQuestion;
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

export function formatMinutes(totalSeconds: number): string {
  const mins = Math.round(totalSeconds / 60);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}
