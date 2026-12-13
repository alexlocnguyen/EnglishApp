import { enqueue } from './learning-outbox';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCurrentAuthUserId, requestLearningApi } from './bff-auth';
import { loadPendingPayload, removePendingPayload, savePendingPayload } from './pending-session-store';

const SESSIONS_KEY = 'elevate.practice.sessions.v1';
const REVIEWED_KEY = 'elevate.practice.reviewed.v1';
const PENDING_KEY = 'elevate.practice.pending.v1';
const pendingSyncs = new Map<string, Promise<void>>();
const pendingMutations = new Map<string, Promise<void>>();

async function mutatePending<T>(userId: string, action: () => Promise<T>): Promise<T> {
  const previous = pendingMutations.get(userId) ?? Promise.resolve();
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  pendingMutations.set(userId, gate);
  await previous;
  try { return await action(); } finally {
    release();
    if (pendingMutations.get(userId) === gate) pendingMutations.delete(userId);
  }
}

async function scopedKey(base: string, userId?: string | null): Promise<string> {
  const owner = userId === undefined ? await getCurrentAuthUserId() : userId;
  return `${base}.${owner ? encodeURIComponent(owner) : 'guest'}`;
}

export type PracticeTurn = {
  transcript: string;
  translation?: string;
  reply?: string;
  suggestions?: string[];
  feedback?: string;
  pronunciationFeedback?: string;
  hasAudio?: boolean;
  audioBase64?: string;
};

export type PracticeFeedbackItem = {
  title: string;
  detail: string;
  score?: string;
};

export type PracticeSession = {
  id: string;
  topic: string;
  createdAt: string;
  durationSeconds: number;
  transcript: string;
  turns: PracticeTurn[];
  summary?: string;
  feedback?: PracticeFeedbackItem[];
  lessonId?: number;
};

export type ReviewCard = {
  id: string;
  sessionId: string;
  topic: string;
  title: string;
  prompt: string;
  answer: string;
  kind: 'feedback' | 'phrase';
  reviewed: boolean;
};

async function readSessions(key?: string): Promise<PracticeSession[]> {
  const storageKey = key ?? await scopedKey(SESSIONS_KEY);
  const raw = await AsyncStorage.getItem(storageKey);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed as PracticeSession[] : [];
  } catch {
    return [];
  }
}

async function readPendingSessions(userId: string): Promise<PracticeSession[]> {
  return Promise.all((await readPendingIds(userId)).map(async (id) => {
    const payload = await loadPendingPayload(userId, id);
    if (!payload) throw new Error('PENDING_SESSION_PAYLOAD_MISSING');
    return JSON.parse(payload) as PracticeSession;
  }));
}

async function readPendingIds(userId: string): Promise<string[]> {
  const raw = await AsyncStorage.getItem(await scopedKey(PENDING_KEY, userId));
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every((id) => typeof id === 'string')) throw new Error('PENDING_SESSION_INDEX_INVALID');
  return parsed;
}

async function queuePendingSession(userId: string, session: PracticeSession): Promise<void> {
  await mutatePending(userId, async () => {
    const key = await scopedKey(PENDING_KEY, userId);
    await savePendingPayload(userId, session.id, JSON.stringify(session));
    const ids = await readPendingIds(userId);
    if (!ids.includes(session.id)) await AsyncStorage.setItem(key, JSON.stringify([session.id, ...ids]));
  });
}

export async function syncPendingPracticeSessions(userId: string | null = null): Promise<void> {
  const ownerId = userId ?? await getCurrentAuthUserId();
  if (!ownerId) return;
  const active = pendingSyncs.get(ownerId);
  if (active) return active;
  const task = flushPendingPracticeSessions(ownerId);
  pendingSyncs.set(ownerId, task);
  try { await task; } finally { pendingSyncs.delete(ownerId); }
}

async function flushPendingPracticeSessions(ownerId: string): Promise<void> {
  for (const session of await readPendingSessions(ownerId)) {
    if (await getCurrentAuthUserId() !== ownerId) return;
    try {
      await syncPracticeSession(session, ownerId);
      if (await getCurrentAuthUserId() !== ownerId) return;
      await mutatePending(ownerId, async () => {
        const queued = await loadPendingPayload(ownerId, session.id);
        if (queued === JSON.stringify(session)) {
          const key = await scopedKey(PENDING_KEY, ownerId);
          await AsyncStorage.setItem(key, JSON.stringify((await readPendingIds(ownerId)).filter((id) => id !== session.id)));
          await removePendingPayload(ownerId, session.id);
        }
      });
    } catch {
      // Retain the complete payload, including audio, for the next retry.
    }
  }
}

export async function getPracticeSessions(): Promise<PracticeSession[]> {
  const userId = await getCurrentAuthUserId();
  const key = await scopedKey(SESSIONS_KEY, userId);
  const local = await readSessions(key);
  if (!userId) return local.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  void syncPendingPracticeSessions(userId).catch(() => undefined);
  if (await getCurrentAuthUserId() !== userId) return [];
  try {
    const remote = await requestLearningApi<PracticeSession[]>('/sessions');
    if (await getCurrentAuthUserId() !== userId) return [];
    const pendingIds = new Set(await readPendingIds(userId));
    const merged = new Map(remote.map((session) => [session.id, session]));
    for (const session of local) if (pendingIds.has(session.id) || !merged.has(session.id)) merged.set(session.id, session);
    const sessions = [...merged.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100);
    await AsyncStorage.setItem(key, JSON.stringify(sessions.slice(0, 50)));
    return sessions;
  } catch {
    return local.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

export async function savePracticeSession(session: PracticeSession): Promise<void> {
  const userId = await getCurrentAuthUserId();
  const key = await scopedKey(SESSIONS_KEY, userId);
  const sessions = await readSessions(key);
  if (userId) await queuePendingSession(userId, session);
  const localSession: PracticeSession = { ...session, turns: session.turns.map((turn) => {
    const safeTurn = { ...turn };
    delete safeTurn.audioBase64;
    return safeTurn;
  }) };
  const next = [localSession, ...sessions.filter((item) => item.id !== session.id)].slice(0, 50);
  await AsyncStorage.setItem(key, JSON.stringify(next));
  if (userId) void syncPendingPracticeSessions(userId).catch(() => undefined);
}

async function syncPracticeSession(session: PracticeSession, ownerId: string): Promise<void> {
  if (await getCurrentAuthUserId() !== ownerId) throw new Error('AUTH_USER_CHANGED');
  await requestLearningApi('/sessions', {
    method: 'POST',
    body: JSON.stringify({
      client_session_id: session.id,
      topic: session.topic,
      lesson_id: session.lessonId ?? null,
      created_at: session.createdAt,
      duration_seconds: session.durationSeconds,
      transcript: session.transcript,
      turns: session.turns,
      summary: session.summary ?? null,
      feedback: session.feedback ?? [],
    }),
  });
}

export async function updatePracticeSession(
  id: string,
  update: Partial<Pick<PracticeSession, 'transcript' | 'summary' | 'feedback'>>,
): Promise<void> {
  const userId = await getCurrentAuthUserId();
  const key = await scopedKey(SESSIONS_KEY, userId);
  const sessions = await readSessions(key);
  const next = sessions.map((session) => session.id === id ? { ...session, ...update } : session);
  await AsyncStorage.setItem(key, JSON.stringify(next));
  const updated = next.find((session) => session.id === id);
  if (updated && userId) {
    const pendingPayload = await loadPendingPayload(userId, id);
    const pending = pendingPayload ? JSON.parse(pendingPayload) as PracticeSession : null;
    await queuePendingSession(userId, { ...updated, turns: updated.turns.map((turn, index) => ({
      ...turn, ...(pending?.turns[index]?.audioBase64 ? { audioBase64: pending.turns[index].audioBase64 } : {}),
    })) });
    void syncPendingPracticeSessions(userId).catch(() => undefined);
  }
}

function cardKey(card: Pick<ReviewCard, 'sessionId' | 'kind' | 'title'>) {
  return JSON.stringify([card.sessionId, card.kind, card.title.trim().normalize().toLowerCase()]);
}

export async function getReviewCards(): Promise<ReviewCard[]> {
  const userId = await getCurrentAuthUserId();
  const sessionsKey = await scopedKey(SESSIONS_KEY, userId);
  const reviewedKey = await scopedKey(REVIEWED_KEY, userId);
  const [sessions, rawReviewed] = await Promise.all([
    readSessions(sessionsKey),
    AsyncStorage.getItem(reviewedKey),
  ]);
  let reviewedIds: string[] = [];
  try {
    const parsed: unknown = rawReviewed ? JSON.parse(rawReviewed) : [];
    if (Array.isArray(parsed)) reviewedIds = parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    reviewedIds = [];
  }
  const reviewed = new Set(reviewedIds);
  const cards: ReviewCard[] = [];
  const seen = new Set<string>();

  for (const session of sessions.sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    for (const [index, item] of (session.feedback ?? []).entries()) {
      const id = `${session.id}:feedback:${index}`;
      const dedupeKey = cardKey({ sessionId: session.id, kind: 'feedback', title: item.title });
      if (!dedupeKey || seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      cards.push({
        id,
        sessionId: session.id,
        topic: session.topic,
        title: item.title,
        prompt: `Bạn cần cải thiện điều gì về “${item.title}” trong chủ đề ${session.topic}?`,
        answer: item.detail,
        kind: 'feedback',
        reviewed: reviewed.has(id) || reviewed.has(dedupeKey),
      });
    }

    for (const [turnIndex, turn] of session.turns.entries()) {
      for (const [suggestionIndex, suggestion] of (turn.suggestions ?? []).entries()) {
        const id = `${session.id}:phrase:${turnIndex}:${suggestionIndex}`;
        const dedupeKey = cardKey({ sessionId: session.id, kind: 'phrase', title: suggestion });
        if (!dedupeKey || seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        cards.push({
          id,
          sessionId: session.id,
          topic: session.topic,
          title: suggestion,
          prompt: `Hãy thử nói câu này trong một tình huống tương tự:`,
          answer: suggestion,
          kind: 'phrase',
          reviewed: reviewed.has(id) || reviewed.has(dedupeKey),
        });
      }
    }
  }
  if (!userId) return cards;
  if (await getCurrentAuthUserId() !== userId) return [];
  try {
    const remote = await requestLearningApi<ReviewCard[]>('/review-cards');
    if (await getCurrentAuthUserId() !== userId) return [];
    const merged = new Map(cards.map((card) => [cardKey(card), card]));
    for (const card of remote) {
      const key = cardKey(card);
      merged.set(key, { ...card, reviewed: card.reviewed || reviewed.has(card.id) || reviewed.has(key) || !!merged.get(key)?.reviewed });
    }
    return [...merged.values()];
  } catch {
    return cards;
  }
}

export async function markReviewCardDone(card: ReviewCard): Promise<void> {
  const userId = await getCurrentAuthUserId();
  const key = await scopedKey(REVIEWED_KEY, userId);
  const identity = cardKey(card);
  await mutatePending(key, async () => {
    const ids: string[] = JSON.parse(await AsyncStorage.getItem(key) ?? '[]');
    if (!ids.includes(identity)) await AsyncStorage.setItem(key, JSON.stringify([...ids, identity]));
  });
  if (userId) await enqueue(userId, {
    key: 'card/' + identity, path: '/review-cards/reviewed', method: 'POST',
    body: JSON.stringify({ session: card.sessionId, kind: card.kind, title: card.title.trim() }),
  });
}
