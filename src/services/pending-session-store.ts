import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

const DATABASE_NAME = 'elevate-offline-v1';
const STORE_NAME = 'practice-sessions';

function payloadKey(userId: string, sessionId: string): string {
  let left = 2166136261;
  let right = 2246822519;
  for (const character of `${userId}\0${sessionId}`) {
    const code = character.charCodeAt(0);
    left = Math.imul(left ^ code, 16777619);
    right = Math.imul(right ^ code, 3266489917);
  }
  return `practice-${(left >>> 0).toString(16)}-${(right >>> 0).toString(16)}`;
}

function nativeUri(key: string): string {
  if (!FileSystem.documentDirectory) throw new Error('Không có thư mục lưu audio trên thiết bị.');
  return `${FileSystem.documentDirectory}${key}.json`;
}

function openWebDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('Trình duyệt không hỗ trợ lưu audio offline.'));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Không mở được kho audio offline.'));
  });
}

async function webWrite(key: string, value: string | Blob): Promise<void> {
  const db = await openWebDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put(value, key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Không lưu được audio offline.'));
    });
  } finally { db.close(); }
}

async function webRead<T extends string | Blob>(key: string): Promise<T | null> {
  const db = await openWebDatabase();
  try {
    return await new Promise<T | null>((resolve, reject) => {
      const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error ?? new Error('Không đọc được audio offline.'));
    });
  } finally { db.close(); }
}

async function webDelete(key: string): Promise<void> {
  const db = await openWebDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).delete(key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Không xóa được audio đã đồng bộ.'));
    });
  } finally { db.close(); }
}

export async function savePendingPayload(userId: string, sessionId: string, value: string): Promise<void> {
  const key = payloadKey(userId, sessionId);
  if (Platform.OS === 'web') return webWrite(key, value);
  await FileSystem.writeAsStringAsync(nativeUri(key), value);
}

export async function loadPendingPayload(userId: string, sessionId: string): Promise<string | null> {
  const key = payloadKey(userId, sessionId);
  if (Platform.OS === 'web') return webRead<string>(key);
  const uri = nativeUri(key);
  if (!(await FileSystem.getInfoAsync(uri)).exists) return null;
  return FileSystem.readAsStringAsync(uri);
}

export async function removePendingPayload(userId: string, sessionId: string): Promise<void> {
  const key = payloadKey(userId, sessionId);
  if (Platform.OS === 'web') return webDelete(key);
  await FileSystem.deleteAsync(nativeUri(key), { idempotent: true });
}

export async function persistRecording(owner: string, session: string, uri: string): Promise<void> {
  const key = 'recording-' + payloadKey(owner, session);
  if (Platform.OS === 'web') {
    const blob = await fetch(uri).then(response => response.blob());
    await webWrite(key, blob);
  } else {
    await FileSystem.copyAsync({ from: uri, to: nativeUri(key) + '.m4a' });
  }
}

export async function recordingForm(owner: string, session: string): Promise<FormData> {
  const key = 'recording-' + payloadKey(owner, session);
  const form = new FormData();
  if (Platform.OS === 'web') {
    const blob = await webRead<Blob>(key);
    if (!blob) throw new Error('Không tìm thấy bản ghi đã lưu.');
    form.append('file', blob, 'practice-recording.webm');
  } else {
    form.append('file', { uri: nativeUri(key) + '.m4a', name: 'recording.m4a', type: 'audio/mp4' } as unknown as Blob);
  }
  return form;
}

export async function discardRecording(owner: string, session: string): Promise<void> {
  const key = 'recording-' + payloadKey(owner, session);
  if (Platform.OS === 'web') await webDelete(key);
  else await FileSystem.deleteAsync(nativeUri(key) + '.m4a', { idempotent: true });
}
