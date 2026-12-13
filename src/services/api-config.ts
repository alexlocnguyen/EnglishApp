import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { ApiServiceError } from './api-errors';

export function apiPath(path: string): string {
  return path.startsWith('/') ? path : '/' + path;
}

export function apiUrl(path: string): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  let base: URL;
  try {
    base = new URL(configured ?? '');
    if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
      throw new Error();
    }
  } catch {
    throw new ApiServiceError('Hãy cấu hình EXPO_PUBLIC_API_URL bằng địa chỉ HTTP(S) của backend.', 'configuration');
  }
  if (__DEV__ && Platform.OS !== 'web' && ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) {
    const hostUri = Constants.expoConfig?.hostUri;
    if (hostUri) {
      try {
        const host = new URL('http://' + hostUri).hostname;
        if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) && !host.startsWith('127.')) base.hostname = host;
      } catch { /* Use the configured address when Metro has no usable LAN host. */ }
    }
  }
  return base.href.replace(/\/+$/, '') + apiPath(path);
}
