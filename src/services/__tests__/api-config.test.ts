import { Platform } from 'react-native';
import { apiUrl } from '../api-config';

jest.mock('expo-constants', () => ({ expoConfig: { hostUri: '192.168.1.23:8081' } }));
const originalPlatform = Platform.OS;
const originalUrl = process.env.EXPO_PUBLIC_API_URL;
afterEach(() => {
  Platform.OS = originalPlatform;
  if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = originalUrl;
});

test('native development replaces only the loopback hostname, retaining scheme, port and prefix', () => {
  Platform.OS = 'android';
  process.env.EXPO_PUBLIC_API_URL = 'https://localhost:9443/bff/';
  expect(apiUrl('/api/speech')).toBe('https://192.168.1.23:9443/bff/api/speech');
  Platform.OS = 'web';
  expect(apiUrl('api/speech')).toBe('https://localhost:9443/bff/api/speech');
});

test.each(['', 'bad-url', 'file:///tmp/api'])('rejects invalid API configuration %p', configured => {
  process.env.EXPO_PUBLIC_API_URL = configured;
  expect(() => apiUrl('/api/health')).toThrow(expect.objectContaining({ kind: 'configuration' }));
});
