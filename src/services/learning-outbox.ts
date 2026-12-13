import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCurrentAuthUserId, requestLearningApi } from './bff-auth';
import { discardRecording, recordingForm } from './pending-session-store';

type Operation = { key?: string; path: string; method: 'PUT' | 'POST'; body?: string; recording?: string };
const changes = new Set<() => void>();
export function observeLearningChanges(listener: () => void) {
  changes.add(listener);
  return () => { changes.delete(listener); };
}

export async function countPendingChanges(owner: string) {
  return (await AsyncStorage.getAllKeys()).filter(key => key.startsWith(prefix(owner))).length;
}

const active = new Map<string, Promise<void>>();
const prefix = (owner: string) => 'elevate.outbox.' + encodeURIComponent(owner) + '/';
let storage = Promise.resolve();
function serialized<T>(action: () => Promise<T>) {
  const next = storage.then(action);
  storage = next.then(() => undefined, () => undefined);
  return next;
}

export function pendingOperation(owner: string, path: string): Promise<Operation | null> {
  return serialized(async () => JSON.parse(await AsyncStorage.getItem(prefix(owner) + path) ?? 'null'));
}

export async function enqueue(owner: string, op: Operation) {
  await serialized(() => AsyncStorage.setItem(prefix(owner) + (op.key ?? op.path), JSON.stringify(op)));
  changes.forEach(listener => listener());
  void syncLearningChanges(owner).catch(() => undefined);
}

export async function syncLearningChanges(ownerId?: string) {
  const owner = ownerId ?? await getCurrentAuthUserId();
  if (!owner) return;
  const running = active.get(owner);
  if (running) return running;
  const work = flush(owner);
  active.set(owner, work);
  try { await work; } finally { active.delete(owner); }
}

async function flush(owner: string) {
  const keys = (await AsyncStorage.getAllKeys()).filter(key => key.startsWith(prefix(owner)));
  // A pronunciation score references the recording created by its upload.
  keys.sort((a,b) => Number(a.endsWith('/pronunciation-feedback')) - Number(b.endsWith('/pronunciation-feedback')));
  for (const key of keys) {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) continue;
    const op: Operation = JSON.parse(raw);
    try {
      if (op.path.endsWith('/pronunciation-feedback') && await pendingOperation(owner, op.path.replace(/pronunciation-feedback$/, 'recordings'))) continue;
      const body = op.recording ? await recordingForm(owner, op.recording) : op.body;
      if (await getCurrentAuthUserId() !== owner) return;
      await requestLearningApi(op.path, { method: op.method, body });
      await serialized(async () => {
        if (await AsyncStorage.getItem(key) !== raw) return;
        await AsyncStorage.removeItem(key);
        changes.forEach(listener => listener());
        if (op.recording) await discardRecording(owner, op.recording);
      });
    } catch { /* Keep the operation until the server confirms it. */ }
  }
}
