import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiUrl } from './api-config';
import { Platform } from 'react-native';
import { ApiServiceError, isRecord, requestJson, requestResponse, type ApiRequestOptions } from './api-errors';
import type { AuthProvider, AuthUser } from './auth-provider';

const SESSION_KEY = 'elevate.session';
const USER_KEY = 'elevate.session.user';
type AuthResponse = { user?: AuthUser; session_token?: string };
let sessionToken: string | null = null;
let currentUser: AuthUser | null = null;
let restorePromise: Promise<void> | undefined;
let generation = 0;
const listeners = new Set<(user: AuthUser | null) => void>();

function publish(user: AuthUser | null) {
  currentUser = user;
  listeners.forEach((listener) => {
    try {
      listener(user);
    } catch (error) {
      console.error('[auth] User session listener failed.', error);
    }
  });
}

async function request(path: string, body?: Record<string, string>, method = 'POST'): Promise<AuthResponse> {
  const init = authenticatedRequest({ method, ...(body ? { body: JSON.stringify(body) } : {}) });
  const data = await requestJson<unknown>(apiUrl('/api/auth' + path), init, {
    networkMessage: 'NETWORK_REQUEST_FAILED', httpErrorMessage: 'AUTH_REQUEST_FAILED',
  });
  if (!isRecord(data) || (data.user !== undefined && !isAuthUser(data.user))
      || (data.session_token !== undefined && typeof data.session_token !== 'string')) {
    throw new ApiServiceError('Dữ liệu phiên đăng nhập không hợp lệ.', 'invalid-response');
  }
  return { user: data.user, session_token: data.session_token };
}

function isAuthUser(value: unknown): value is AuthUser {
  return isRecord(value) && typeof value.uid === 'string' && value.uid.length > 0
    && typeof value.email === 'string' && typeof value.displayName === 'string';
}

async function ensureNativeSession() {
  if (Platform.OS !== 'web' && !sessionToken) {
    restorePromise ??= restoreSession();
    await restorePromise;
  }
}

function apiRequestHeaders(init: RequestInit): Headers {
  const headers = new Headers(init.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  headers.set('X-Elevate-Client', Platform.OS === 'web' ? 'web' : 'native');
  const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData;
  if (init.body && !isForm && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (Platform.OS !== 'web' && sessionToken) headers.set('Authorization', 'Bearer ' + sessionToken);
  return headers;
}

function authenticatedRequest(init: RequestInit): RequestInit {
  return { ...init, headers: apiRequestHeaders(init), credentials: Platform.OS === 'web' ? 'include' : 'omit' };
}

export async function requestApi<T>(path: string, init: RequestInit = {}, options: ApiRequestOptions = {}): Promise<T> {
  await ensureNativeSession();
  return requestJson<T>(apiUrl(path), authenticatedRequest(init), {
    networkMessage: 'NETWORK_REQUEST_FAILED', httpErrorMessage: 'API_REQUEST_FAILED', ...options,
  });
}

export async function requestApiResponse(path: string, init: RequestInit = {}, options: ApiRequestOptions = {}): Promise<Response> {
  await ensureNativeSession();
  return requestResponse(apiUrl(path), authenticatedRequest(init), {
    networkMessage: 'NETWORK_REQUEST_FAILED', httpErrorMessage: 'API_REQUEST_FAILED', ...options,
  });
}

export async function getApiAuthHeaders(): Promise<Record<string, string>> {
  await ensureNativeSession();
  return Platform.OS !== 'web' && sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {};
}

export async function requestLearningApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  return requestApi<T>(`/api/learning${path}`, init);
}

async function acceptSession(data: AuthResponse) {
  if (!data.user) throw new ApiServiceError('Backend không trả về thông tin tài khoản.', 'invalid-response');
  if (Platform.OS !== 'web') {
    if (!data.session_token) throw new ApiServiceError('Backend không trả về mã phiên bảo mật.', 'invalid-response');
    sessionToken = data.session_token;
    try {
      await SecureStore.setItemAsync(SESSION_KEY, sessionToken);
    } catch {
      await request('/logout').catch(() => undefined);
      sessionToken = null;
      throw new ApiServiceError('SECURE_SESSION_STORAGE_FAILED', 'client');
    }
  }
  generation += 1;
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(data.user)).catch(() => undefined);
  publish(data.user);
  return data.user;
}

async function restoreSession() {
  const savedGeneration = generation;
  try {
    if (Platform.OS !== 'web') {
      const stored = await SecureStore.getItemAsync(SESSION_KEY);
      if (generation !== savedGeneration) return;
      sessionToken = stored;
    }
    const data = await request('/session', undefined, 'GET');
    if (generation === savedGeneration) {
      if (data.user) await AsyncStorage.setItem(USER_KEY, JSON.stringify(data.user)).catch(() => undefined);
      if (generation === savedGeneration) publish(data.user ?? null);
    }
  } catch (error) {
    if (generation === savedGeneration) {
      if (error instanceof ApiServiceError && (error.kind === 'network' || error.status === 503)) {
        const cachedRaw = await AsyncStorage.getItem(USER_KEY).catch(() => null);
        if (generation !== savedGeneration) return;
        try {
          const cached: unknown = cachedRaw ? JSON.parse(cachedRaw) : null;
          if (isAuthUser(cached) && (Platform.OS === 'web' || sessionToken)) {
            publish(cached);
            return;
          }
        } catch { /* Clear invalid cached identity below. */ }
      }
      sessionToken = null;
      if (Platform.OS !== 'web') await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined);
      await AsyncStorage.removeItem(USER_KEY).catch(() => undefined);
      publish(null);
    }
  }
}

function observeUser(onChange: (user: AuthUser | null) => void) {
  listeners.add(onChange);
  if (currentUser) {
    try {
      onChange(currentUser);
    } catch (error) {
      console.error('[auth] User session listener failed.', error);
    }
  }
  restorePromise ??= restoreSession();
  return () => listeners.delete(onChange);
}

export async function getCurrentAuthUserId(): Promise<string | null> {
  restorePromise ??= restoreSession();
  await restorePromise;
  return currentUser?.uid ?? null;
}

/** A new login starts a new cache lifetime, including a login to the same account. */
export async function getSessionCacheScope(): Promise<number | null> {
  if (!currentUser) await getCurrentAuthUserId();
  return currentUser ? generation : null;
}

async function register(email: string, password: string, displayName: string) {
  return acceptSession(await request('/register', { email: email.trim(), password, display_name: displayName.trim() }));
}

async function login(email: string, password: string) {
  return acceptSession(await request('/login', { email: email.trim(), password }));
}

async function requestPasswordReset(email: string) {
  await request('/password-reset', { email: email.trim() });
}

async function logout() {
  try {
    await request('/logout');
  } catch {
    // Always clear the local credential, even if the backend is temporarily unavailable.
  } finally {
    generation += 1;
    sessionToken = null;
    if (Platform.OS !== 'web') await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined);
    await AsyncStorage.removeItem(USER_KEY).catch(() => undefined);
    publish(null);
  }
}

function getErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  const errors: Record<string, string> = {
    EMAIL_EXISTS: 'Email này đã được đăng ký.',
    INVALID_EMAIL: 'Địa chỉ email chưa hợp lệ.',
    WEAK_PASSWORD: 'Mật khẩu cần có ít nhất 6 ký tự.',
    INVALID_LOGIN_CREDENTIALS: 'Email hoặc mật khẩu không chính xác.',
    EMAIL_NOT_FOUND: 'Email hoặc mật khẩu không chính xác.',
    INVALID_PASSWORD: 'Email hoặc mật khẩu không chính xác.',
    USER_DISABLED: 'Tài khoản này đã bị vô hiệu hóa.',
    TOO_MANY_ATTEMPTS_TRY_LATER: 'Bạn thử quá nhiều lần. Hãy chờ một chút rồi thử lại.',
    OPERATION_NOT_ALLOWED: 'Email/mật khẩu chưa được bật trong Firebase Authentication.',
    CONFIGURATION_NOT_FOUND: 'Firebase Authentication chưa được khởi tạo cho project. Hãy mở Authentication trong Firebase Console và chọn Get started.',
    FIREBASE_AUTH_NOT_CONFIGURED: 'Backend chưa được cấu hình Firebase Authentication.',
    AUTH_ORIGIN_NOT_ALLOWED: 'Địa chỉ ứng dụng chưa được cho phép trong cấu hình backend CORS_ORIGINS.',
    AUTH_SESSION_NOT_CONFIGURED: 'Backend chưa được cấu hình mã hóa phiên. Kiểm tra AUTH_SESSION_ENCRYPTION_KEY.',
    NETWORK_REQUEST_FAILED: 'Không thể kết nối backend. Hãy kiểm tra mạng và địa chỉ API.',
    SECURE_SESSION_STORAGE_FAILED: 'Không thể lưu phiên đăng nhập an toàn trên thiết bị.',
  };
  if (error instanceof ApiServiceError && error.kind === 'network') return errors[error.message] ?? 'Không thể kết nối backend. Hãy kiểm tra mạng và địa chỉ API.';
  if (errors[message]) return errors[message];
  if (message && !/^[A-Z0-9_:-]+$/.test(message)) return message;
  return message.startsWith('FIREBASE_') ? 'Firebase không thể xác thực yêu cầu. Hãy kiểm tra cấu hình Authentication.' : 'Không thể xác thực lúc này. Vui lòng thử lại.';
}

export const bffAuthProvider: AuthProvider = { observeUser, register, login, requestPasswordReset, logout, getErrorMessage };
