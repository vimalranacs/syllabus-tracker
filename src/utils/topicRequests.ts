/**
 * Topic Requests - users can request mock topics they want to see.
 * Stored per-user in localStorage. Fully client-side, no new dependencies.
 */

export interface TopicRequest {
  id: string;
  topicName: string;
  status: 'pending' | 'added' | 'rejected';
  requestedAt: string;
  updatedAt: string;
}

const PREFIX = 'mockTopicRequests_';

function key(uid: string): string {
  return `${PREFIX}${uid}`;
}

export function loadTopicRequests(uid: string): TopicRequest[] {
  try {
    const raw = localStorage.getItem(key(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TopicRequest[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTopicRequests(uid: string, requests: TopicRequest[]): void {
  try {
    localStorage.setItem(key(uid), JSON.stringify(requests));
  } catch {
    // private mode / quota — best effort
  }
}

export function addTopicRequest(uid: string, topicName: string): TopicRequest {
  const existing = loadTopicRequests(uid);
  const now = new Date().toISOString();
  const id = 'req_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);

  // Don't create exact duplicate pending requests
  const dup = existing.find(
    r => r.topicName.toLowerCase() === topicName.toLowerCase() && r.status === 'pending'
  );
  if (dup) return dup;

  const request: TopicRequest = {
    id,
    topicName: topicName.trim(),
    status: 'pending',
    requestedAt: now,
    updatedAt: now,
  };
  saveTopicRequests(uid, [...existing, request]);
  return request;
}

export function removeTopicRequest(uid: string, id: string): void {
  const existing = loadTopicRequests(uid);
  saveTopicRequests(uid, existing.filter(r => r.id !== id));
}

export function updateTopicRequestStatus(
  uid: string,
  id: string,
  status: 'added' | 'rejected'
): TopicRequest | null {
  const existing = loadTopicRequests(uid);
  const idx = existing.findIndex(r => r.id === id);
  if (idx < 0) return null;
  existing[idx] = { ...existing[idx], status, updatedAt: new Date().toISOString() };
  saveTopicRequests(uid, existing);
  return existing[idx];
}

export function topicRequestCount(uid: string): number {
  return loadTopicRequests(uid).filter(r => r.status === 'pending').length;
}
