export type ApiErrorKind = 'network' | 'http' | 'invalid-response' | 'configuration' | 'client';

export type ApiRequestOptions = {
  networkMessage?: string;
  httpErrorMessage?: string;
  invalidResponseMessage?: string;
};

export class ApiServiceError extends Error {
  constructor(
    message: string,
    readonly kind: ApiErrorKind,
    readonly status?: number,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiServiceError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
    || isRecord(error) && error.name === 'AbortError';
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessage(payload: unknown): string | undefined {
  if (!isRecord(payload)) return undefined;
  const detail = payload.detail;
  if (typeof detail === 'string' && detail.trim()) return detail.trim();
  if (Array.isArray(detail)) {
    const messages = detail.flatMap((item) => isRecord(item) && typeof item.msg === 'string' ? [item.msg.trim()] : []);
    if (messages.length) return messages.join(' ');
  }
  if (typeof payload.message === 'string' && payload.message.trim()) return payload.message.trim();
  return undefined;
}

/** Fetch an API response, normalizing transport and HTTP errors while preserving successful bodies. */
export async function requestResponse(
  url: string,
  init: RequestInit = {},
  options: ApiRequestOptions = {},
): Promise<Response> {
  return withDeadline(init, timed => fetchResponse(url, timed, options));
}

async function withDeadline<T>(init: RequestInit, run: (timed: RequestInit) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (init.signal?.aborted) cancel();
  else init.signal?.addEventListener('abort', cancel);
  let expired = false;
  const timer = setTimeout(() => { expired = true; cancel(); }, 45_000);
  try {
    return await run({ ...init, signal: controller.signal });
  } catch (error) {
    if (expired) throw new ApiServiceError('Máy chủ phản hồi quá lâu. Hãy thử lại.', 'network');
    throw error;
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', cancel);
  }
}

async function fetchResponse(url: string, init: RequestInit, options: ApiRequestOptions) {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new ApiServiceError(options.networkMessage ?? 'Không thể kết nối máy chủ. Hãy kiểm tra mạng và thử lại.', 'network');
  }

  if (!response.ok) {
    let payload: unknown;
    try { payload = await response.clone().json(); } catch { payload = null; }
    throw new ApiServiceError(
      errorMessage(payload) ?? `${options.httpErrorMessage ?? 'Máy chủ không thể xử lý yêu cầu.'} (${response.status}).`,
      'http',
      response.status,
      response.headers.get('X-Request-ID') ?? undefined,
    );
  }
  return response;
}

/** Fetch and decode a JSON API response, normalizing malformed-response errors. */
export async function requestJson<T>(
  url: string,
  init: RequestInit = {},
  options: ApiRequestOptions = {},
): Promise<T> {
  return withDeadline(init, async timed => {
    const response = await fetchResponse(url, timed, options);
    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error) {
      if (timed.signal?.aborted) throw error;
      payload = null;
    }
    if (payload === null) {
      throw new ApiServiceError(
        options.invalidResponseMessage ?? 'Máy chủ trả về dữ liệu không đúng định dạng.',
        'invalid-response', response.status, response.headers.get('X-Request-ID') ?? undefined,
      );
    }
    return payload as T;
  });
}
