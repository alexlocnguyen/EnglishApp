import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { bffAuthProvider, getApiAuthHeaders, requestApi } from '../bff-auth';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

function json(value: unknown, init?: ResponseInit) {
  return new Response(JSON.stringify(value), init);
}

const user = { uid: 'one', email: 'one@example.org', displayName: 'One' };
const fetchMock: jest.MockedFunction<typeof fetch> = jest.fn();
const originalFetch = globalThis.fetch;
const originalUrl = process.env.EXPO_PUBLIC_API_URL;
const originalPlatform = Platform.OS;
beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = 'https://bff.example.org:8443/mobile/';
  globalThis.fetch = fetchMock;
  fetchMock.mockReset();
  jest.clearAllMocks();
});
afterEach(() => {
  Platform.OS = originalPlatform;
  globalThis.fetch = originalFetch;
  if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = originalUrl;
});

test('native login stores the token, sends it to the configured BFF and clears it after offline logout', async () => {
  Platform.OS = 'android';
  fetchMock.mockResolvedValueOnce(json({ user, session_token: 'native-token' }))
    .mockResolvedValueOnce(json({ ok: true })).mockRejectedValueOnce(new TypeError('offline'));
  await expect(bffAuthProvider.login(user.email, 'password')).resolves.toEqual(user);
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('elevate.session', 'native-token');
  await requestApi('api/learning/sessions', { headers: new Headers({ 'X-Trace': 'example' }) });
  expect(fetchMock).toHaveBeenNthCalledWith(2, 'https://bff.example.org:8443/mobile/api/learning/sessions',
    expect.objectContaining({ credentials: 'omit' }));
  const headers = new Headers(fetchMock.mock.calls[1][1]?.headers);
  expect(headers.get('authorization')).toBe('Bearer native-token');
  expect(headers.get('x-trace')).toBe('example');
  await bffAuthProvider.logout();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('elevate.session');
  fetchMock.mockResolvedValueOnce(json({ detail: 'AUTH_SESSION_REQUIRED' }, { status: 401 }));
  expect(await getApiAuthHeaders()).toEqual({});
});

test('web login and logout use cookies and never write a bearer token', async () => {
  Platform.OS = 'web';
  fetchMock.mockResolvedValueOnce(json({ user })).mockResolvedValueOnce(json({ logged_out: true }));
  await bffAuthProvider.login(user.email, 'password');
  await bffAuthProvider.logout();
  for (const [, init] of fetchMock.mock.calls) {
    expect(init?.credentials).toBe('include');
    expect(new Headers(init?.headers).has('authorization')).toBe(false);
  }
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
});

test('preserves the BFF error status and request ID and rejects malformed identity', async () => {
  fetchMock.mockResolvedValueOnce(json({ detail: 'INVALID_PASSWORD' }, {
    status: 401, headers: { 'X-Request-ID': 'req-1' },
  })).mockResolvedValueOnce(json({ user: { uid: 42 } }));
  await expect(bffAuthProvider.login(user.email, 'bad-password')).rejects.toMatchObject({
    name: 'ApiServiceError', kind: 'http', status: 401, requestId: 'req-1', message: 'INVALID_PASSWORD',
  });
  await expect(bffAuthProvider.login(user.email, 'password')).rejects.toMatchObject({ kind: 'invalid-response' });
});
