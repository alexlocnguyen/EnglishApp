import { enqueue, pendingOperation } from './learning-outbox';
import { persistRecording } from './pending-session-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { ApiServiceError } from './api-errors';
import { getCurrentAuthUserId, requestLearningApi } from './bff-auth';

const REMINDER_KEY = 'elevate.reminder.settings.v1';
const reminderKey = (userId: string | null) => REMINDER_KEY + '/' + (userId ? 'user/' + encodeURIComponent(userId) : 'guest');
const REMINDER_TAG = 'elevate-daily-practice';

export type Lesson = { lesson_id: number; topic_id: number; lesson_title: string; content: string; objectives: string; sort_order: number };
export type Topic = { topic_id: number; topic_name: string; level: string; description: string };
export type CatalogVocabulary = { vocabulary_id: number; lesson_id: number; word: string; definition: string; example: string; audio_pronunciation_url?: string | null };
export type LearningCatalog = { topics: Topic[]; lessons: Lesson[]; vocabulary: CatalogVocabulary[] };
export type LearningProgress = { session_count: number; total_practice_minutes: number; last_active_at: string | null; sessions_last_7_days: number; completed_lesson_count: number; total_lesson_count: number; streak_days: number };
export type ReminderSettings = { enabled: boolean; local_time: string; weekdays: number[] };

export function getLearningApiErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof ApiServiceError)) return fallback;
  if (error.message === 'DATABASE_NOT_CONFIGURED') return 'Backend chưa cấu hình DATABASE_URL trong backend/.env.';
  if (error.message === 'DATABASE_UNAVAILABLE') return 'Backend không kết nối được PostgreSQL. Hãy kiểm tra máy chủ database và DATABASE_URL.';
  if (error.message === 'AUTH_SESSION_REQUIRED' || error.message === 'AUTH_SESSION_EXPIRED' || error.status === 401) {
    return 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Hãy đăng nhập lại.';
  }
  if (error.message === 'ADMIN_ROLE_REQUIRED' || error.status === 403) {
    return 'Tài khoản chưa có quyền quản trị. Hãy thêm email vào INITIAL_ADMIN_EMAILS rồi đăng nhập lại.';
  }
  return fallback;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
});

export async function getLearningCatalog(): Promise<LearningCatalog> {
  return requestLearningApi<LearningCatalog>('/catalog');
}

export async function getLearningProgress(): Promise<LearningProgress> {
  return requestLearningApi<LearningProgress>('/progress');
}

export async function completeLesson(lessonId: number): Promise<void> {
  await requestLearningApi(`/lessons/${lessonId}/complete`, { method: 'POST' });
}

export async function getLessonProgress(): Promise<{ lesson_id: number; status: string }[]> {
  return requestLearningApi<{ lesson_id: number; status: string }[]>('/lesson-progress');
}

export async function getCurrentLearningUser(): Promise<{ email: string; display_name: string; roles: string[] }> {
  return requestLearningApi('/me');
}

export type AdminUser = { user_id: number; email: string; display_name: string; roles: string[] };
export async function getAdminUsers(): Promise<AdminUser[]> { return requestLearningApi('/admin/users'); }
export async function setUserRole(userId: number, role: 'learner' | 'admin'): Promise<void> {
  await requestLearningApi(`/admin/users/${userId}/role/${role}`, { method: 'PUT' });
}
export async function createTopic(input: { topic_name: string; description: string; level: string }): Promise<void> {
  await requestLearningApi('/admin/topics', { method: 'POST', body: JSON.stringify(input) });
}
export async function createLesson(input: { topic_id: number; lesson_title: string; content: string; objectives: string }): Promise<void> {
  await requestLearningApi('/admin/lessons', { method: 'POST', body: JSON.stringify(input) });
}
export async function createCatalogVocabulary(input: { lesson_id: number; word: string; definition: string; example: string }): Promise<void> {
  await requestLearningApi('/admin/vocabulary', { method: 'POST', body: JSON.stringify(input) });
}

export type SavedVocabulary = { user_vocabulary_id: number; vocabulary_id: number; word: string; definition: string; example: string; status: 'learning' | 'known'; lesson_id?: number | null };
function savedVocabularyKey(userId: string | null): string {
  return `elevate.saved-vocabulary.v1.${userId ? encodeURIComponent(userId) : 'guest'}`;
}

export async function syncPendingVocabulary(userId: string | null = null): Promise<void> {
  const ownerId = userId ?? await getCurrentAuthUserId();
  if (!ownerId) return;
  const key = savedVocabularyKey(ownerId);
  const raw = await AsyncStorage.getItem(key);
  let local: SavedVocabulary[] = [];
  try { local = raw ? JSON.parse(raw) as SavedVocabulary[] : []; } catch { return; }
  for (const item of local.filter((entry) => entry.user_vocabulary_id < 0)) {
    if (await getCurrentAuthUserId() !== ownerId) return;
    try {
      const saved = await requestLearningApi<{ user_vocabulary_id: number; vocabulary_id: number }>('/vocabulary', { method: 'POST', body: JSON.stringify({
        word: item.word, definition: item.definition, example: item.example, lesson_id: item.lesson_id ?? null,
      }) });
      if (item.status === 'known') {
        await requestLearningApi(`/vocabulary/${saved.user_vocabulary_id}/reviewed`, { method: 'POST' });
      }
      const currentRaw = await AsyncStorage.getItem(key);
      const current = currentRaw ? JSON.parse(currentRaw) as SavedVocabulary[] : [];
      if (current.some((entry) => entry.user_vocabulary_id === item.user_vocabulary_id && JSON.stringify(entry) === JSON.stringify(item))) {
        await AsyncStorage.setItem(key, JSON.stringify(current.map((entry) => entry.user_vocabulary_id === item.user_vocabulary_id
          ? { ...entry, user_vocabulary_id: saved.user_vocabulary_id, vocabulary_id: saved.vocabulary_id }
          : entry)));
      }
    } catch { /* Retry when the backend becomes available. */ }
  }
}
async function readSavedVocabulary(userId: string | null): Promise<SavedVocabulary[]> {
  const key = savedVocabularyKey(userId);
  const raw = await AsyncStorage.getItem(key);
  let local: SavedVocabulary[] = [];
  try { local = raw ? JSON.parse(raw) as SavedVocabulary[] : []; } catch { local = []; }
  if (!userId) return local;
  await syncPendingVocabulary(userId);
  if (await getCurrentAuthUserId() !== userId) return [];
  try {
    const remote = await requestLearningApi<SavedVocabulary[]>('/vocabulary');
    if (await getCurrentAuthUserId() !== userId) return [];
    const stillPendingRaw = await AsyncStorage.getItem(key);
    const stillPending = stillPendingRaw ? JSON.parse(stillPendingRaw) as SavedVocabulary[] : [];
    const merged = new Map(remote.map((item) => [item.word.toLocaleLowerCase(), item]));
    for (const item of stillPending) if (item.user_vocabulary_id < 0 || item.status === 'known' && merged.get(item.word.toLocaleLowerCase())?.status === 'learning') merged.set(item.word.toLocaleLowerCase(), item);
    local = [...merged.values()];
    await AsyncStorage.setItem(key, JSON.stringify(local));
  } catch { /* keep the on-device collection available offline */ }
  return local;
}

export async function getSavedVocabulary(): Promise<SavedVocabulary[]> {
  return readSavedVocabulary(await getCurrentAuthUserId());
}

export async function saveVocabulary(item: { word: string; definition?: string; example?: string; lesson_id?: number | null }): Promise<void> {
  const userId = await getCurrentAuthUserId();
  const key = savedVocabularyKey(userId);
  const raw = await AsyncStorage.getItem(key);
  let current: SavedVocabulary[] = [];
  try { current = raw ? JSON.parse(raw) as SavedVocabulary[] : []; } catch { /* Start a fresh local list. */ }
  const existing = current.find((saved) => saved.word.toLocaleLowerCase() === item.word.toLocaleLowerCase());
  const localItem: SavedVocabulary = {
    user_vocabulary_id: existing?.user_vocabulary_id ?? -Date.now(),
    vocabulary_id: existing?.vocabulary_id ?? -Date.now(),
    word: item.word,
    definition: item.definition ?? '',
    example: item.example ?? '',
    status: 'learning',
    lesson_id: item.lesson_id ?? null,
  };
  await AsyncStorage.setItem(key, JSON.stringify([localItem, ...current.filter((saved) => saved.word.toLocaleLowerCase() !== item.word.toLocaleLowerCase())]));
  if (!userId || await getCurrentAuthUserId() !== userId) return;
  void syncPendingVocabulary(userId).catch(() => undefined);
}

export async function markVocabularyKnown(id: number): Promise<void> {
  const userId = await getCurrentAuthUserId();
  const key = savedVocabularyKey(userId);
  const current: SavedVocabulary[] = JSON.parse(await AsyncStorage.getItem(key) ?? '[]');
  const next = current.map((item) => item.user_vocabulary_id === id ? { ...item, status: 'known' as const } : item);
  await AsyncStorage.setItem(key, JSON.stringify(next));
  if (userId && id > 0 && await getCurrentAuthUserId() === userId) {
    await enqueue(userId, { path: `/vocabulary/${id}/reviewed`, method: 'POST' });
  }
}

export async function uploadPracticeRecording(sessionId: string, uri: string): Promise<void> {
  const owner = await getCurrentAuthUserId();
  if (!owner) return;
  await persistRecording(owner, sessionId, uri);
  await enqueue(owner, { path: '/sessions/' + encodeURIComponent(sessionId) + '/recordings', method: 'POST', recording: sessionId });
}

export async function savePronunciationFeedback(sessionId: string, detail: string, score?: number): Promise<void> {
  const owner = await getCurrentAuthUserId();
  if (owner) await enqueue(owner, {
    path: '/sessions/' + encodeURIComponent(sessionId) + '/pronunciation-feedback', method: 'POST',
    body: JSON.stringify({ pronunciation_score: score ?? null, detailed_feedback: detail }),
  });
}

export async function loadReminderSettings(): Promise<ReminderSettings> {
  const owner = await getCurrentAuthUserId();
  const key = reminderKey(owner);
  const defaults = { enabled: false, local_time: '19:00', weekdays: [0, 1, 2, 3, 4, 5, 6] };
  try {
    if (!owner) return JSON.parse(await AsyncStorage.getItem(key) ?? 'null') ?? defaults;
    const queued = await pendingOperation(owner, '/reminders');
    if (queued?.body) return JSON.parse(queued.body);
    const saved = await requestLearningApi<ReminderSettings>('/reminders');
    if (await getCurrentAuthUserId() !== owner) return defaults;
    const changed = await pendingOperation(owner, '/reminders');
    if (changed?.body) return JSON.parse(changed.body);
    await AsyncStorage.setItem(key, JSON.stringify(saved));
    return saved;
  } catch {
    if (await getCurrentAuthUserId() !== owner) return defaults;
    const raw = await AsyncStorage.getItem(key);
    if (raw) {
      try { return JSON.parse(raw) as ReminderSettings; } catch { /* use defaults */ }
    }
    return defaults;
  }
}

let scheduleWork = Promise.resolve();
function changeSchedule<T>(action: () => Promise<T>) {
  const next = scheduleWork.then(action);
  scheduleWork = next.then(() => undefined, () => undefined);
  return next;
}

export function restoreAccountReminders(owner: string | null) {
  return changeSchedule(async () => {
    if (Platform.OS === 'web' || await getCurrentAuthUserId() !== owner) return;
    const raw = await AsyncStorage.getItem(reminderKey(owner));
    const settings: ReminderSettings = raw ? JSON.parse(raw) : { enabled: false, local_time: '19:00', weekdays: [] };
    await scheduleReminder(settings, owner, false);
  });
}

async function scheduleReminder(settings: ReminderSettings, owner: string | null, askPermission: boolean) {
  let scheduled = false;
  if (Platform.OS !== 'web') {
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(existing.filter((item) => item.content.data?.tag === REMINDER_TAG)
      .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)));
    if (settings.enabled) {
      await Notifications.setNotificationChannelAsync('practice-reminders', {
        name: 'Nhắc luyện tập', importance: Notifications.AndroidImportance.DEFAULT,
      });
      let permission = await Notifications.getPermissionsAsync();
      if (!permission.granted) {
        if (!askPermission) return false;
        permission = await Notifications.requestPermissionsAsync();
      }
      if (!permission.granted) throw new Error('NOTIFICATION_PERMISSION_DENIED');
      const [hour, minute] = settings.local_time.split(':').map(Number);
      await Promise.all(settings.weekdays.map((day) => Notifications.scheduleNotificationAsync({
        content: { title: 'Đến giờ luyện nói rồi!', body: 'Dành 15 phút luyện tiếng Anh hôm nay nhé.', data: { tag: REMINDER_TAG, owner } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: day + 1, hour, minute, channelId: 'practice-reminders' },
      })));
      scheduled = settings.weekdays.length > 0;
    }
  }
  return scheduled;
}

export async function updateReminderSettings(settings: ReminderSettings): Promise<{ settings: ReminderSettings; scheduled: boolean }> {
  const owner = await getCurrentAuthUserId();
  return changeSchedule(async () => {
    if (await getCurrentAuthUserId() !== owner) throw new Error('AUTH_USER_CHANGED');
    const scheduled = await scheduleReminder(settings, owner, true);
    await AsyncStorage.setItem(reminderKey(owner), JSON.stringify(settings));
    if (owner) await enqueue(owner, { path: '/reminders', method: 'PUT', body: JSON.stringify(settings) });
    return { settings, scheduled };
  });
}

export async function getNotifications() {
  return requestLearningApi<{ notification_id: number; title: string; message: string; is_read: boolean; created_at: string }[]>('/notifications');
}

export async function markNotificationRead(id: number) {
  await requestLearningApi(`/notifications/${id}/read`, { method: 'POST' });
}
