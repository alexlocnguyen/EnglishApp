import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCurrentAuthUserId, requestLearningApi } from '../bff-auth';
import { enqueue, pendingOperation, syncLearningChanges } from '../learning-outbox';
import { loadPendingPayload } from '../pending-session-store';
import { getReviewCards, markReviewCardDone, getPracticeSessions, savePracticeSession, syncPendingPracticeSessions, type PracticeSession } from '../practice-history';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

jest.mock('../bff-auth', () => ({
  getCurrentAuthUserId: jest.fn(),
  requestLearningApi: jest.fn(),
}));

jest.mock('../pending-session-store', () => {
  const payloads = new Map<string, string>();
  const key = (userId: string, sessionId: string) => `${userId}:${sessionId}`;
  return {
    savePendingPayload: jest.fn(async (userId: string, sessionId: string, value: string) => { payloads.set(key(userId, sessionId), value); }),
    loadPendingPayload: jest.fn(async (userId: string, sessionId: string) => payloads.get(key(userId, sessionId)) ?? null),
    removePendingPayload: jest.fn(async (userId: string, sessionId: string) => { payloads.delete(key(userId, sessionId)); }),
  };
});

const authUser = getCurrentAuthUserId as jest.MockedFunction<typeof getCurrentAuthUserId>;
const request = requestLearningApi as jest.MockedFunction<typeof requestLearningApi>;

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  authUser.mockResolvedValue('learner-1');
});

test('retries an offline session with its audio and keeps the local copy until confirmed', async () => {
  const session: PracticeSession = {
    id: 'session-1', topic: 'Interview', createdAt: '2026-11-11T00:00:00Z',
    durationSeconds: 12, transcript: 'Hello', turns: [{ transcript: 'Hello', audioBase64: 'UklGRg==' }],
  };
  request.mockRejectedValueOnce(new Error('offline'));
  await savePracticeSession(session);
  await syncPendingPracticeSessions();

  const local = JSON.parse((await AsyncStorage.getItem('elevate.practice.sessions.v1.learner-1')) ?? '[]') as PracticeSession[];
  expect(local[0].turns[0].audioBase64).toBeUndefined();
  expect(await loadPendingPayload('learner-1', session.id)).toContain('UklGRg==');

  request.mockResolvedValueOnce({ session_id: 1 });
  await syncPendingPracticeSessions();
  request.mockResolvedValueOnce([{ ...session, turns: [{ transcript: 'Hello', hasAudio: true }] }]);
  const result = await getPracticeSessions();

  expect(request).toHaveBeenCalledWith('/sessions', expect.objectContaining({
    method: 'POST', body: expect.stringContaining('UklGRg=='),
  }));
  expect(result).toHaveLength(1);
  expect(await AsyncStorage.getItem('elevate.practice.pending.v1.learner-1')).toBe('[]');
  expect(await loadPendingPayload('learner-1', session.id)).toBeNull();
});

test('merges an offline reviewed phrase with its remote card and replays only for its owner', async () => {
  const local = { id: 'abc', createdAt: '2026-11-01', topic: 'Travel', turns: [{ suggestions: ['Hello!'] }] };
  await AsyncStorage.setItem('elevate.practice.sessions.v1.learner-1', JSON.stringify([local]));
  request.mockRejectedValue(new Error('offline'));
  const [card] = await getReviewCards();
  await markReviewCardDone(card);
  await syncLearningChanges('learner-1');
  request.mockClear();
  authUser.mockResolvedValue('second-user');
  await syncLearningChanges('learner-1');
  expect(request).not.toHaveBeenCalled();
  authUser.mockResolvedValue('learner-1');
  request.mockResolvedValue({ reviewed: true });
  await syncLearningChanges('learner-1');
  expect(request).toHaveBeenCalledWith('/review-cards/reviewed', expect.objectContaining({ method: 'POST' }));
  request.mockResolvedValue([{ ...card, title: 'HELLO!', id: '27', reviewed: false }]);
  expect(await getReviewCards()).toEqual([expect.objectContaining({ id: '27', reviewed: true })]);
});

test('keeps newer reminders queued when an older request finishes', async () => {
  let acknowledge!: () => void;
  let starting!: () => void;
  const started = new Promise<void>(resolve => { starting = resolve; });
  request.mockImplementationOnce(() => new Promise(resolve => {
    starting();
    acknowledge = () => resolve({});
  }));
  const owner = 'learner-1';
  const op = { path: '/reminders', method: 'PUT' as const, body: '{"enabled":true}' };
  await enqueue(owner, op);
  await started;
  await enqueue(owner, { ...op, body: '{"enabled":false}' });
  const sending = syncLearningChanges(owner);
  acknowledge();
  await sending;
  expect((await pendingOperation(owner, '/reminders'))?.body).toBe('{"enabled":false}');
  expect(await pendingOperation('second-user', '/reminders')).toBeNull();
  request.mockResolvedValue({});
  await syncLearningChanges(owner);
  expect(await pendingOperation(owner, '/reminders')).toBeNull();
});
