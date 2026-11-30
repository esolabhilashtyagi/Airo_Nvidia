export const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');

export const DEFAULT_TIMEOUT_MS = 60_000;
export const LONG_TIMEOUT_MS = 120_000;
export const DEFAULT_RETRY_DELAY_MS = import.meta.env.MODE === 'test' ? 10 : 1_000;
const RETRYABLE_STATUS_CODES = new Set([502, 503, 504]);

export interface ApiClientOptions extends RequestInit {
  timeoutMs?: number;
  retryDelayMs?: number;
}

export class ApiError extends Error {
  code: string;
  details?: any;

  constructor(message: string, code = 'API_ERROR', details?: any) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.details = details;
  }
}

function resolveTimeoutMs(endpoint: string, options: ApiClientOptions): number {
  if (typeof options.timeoutMs === 'number' && options.timeoutMs > 0) {
    return options.timeoutMs;
  }
  if (
    options.body instanceof FormData ||
    endpoint.includes('/coach/') ||
    endpoint.includes('/resumes/') ||
    endpoint.includes('/interviews/') ||
    endpoint.includes('/explore-topic')
  ) {
    return LONG_TIMEOUT_MS;
  }
  return DEFAULT_TIMEOUT_MS;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  url: string,
  fetchOptions: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal | null
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException('Request timed out', 'TimeoutError'));
  }, timeoutMs);

  try {
    return await fetch(url, {
      ...fetchOptions,
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiError('Request timed out. Please try again.', 'TIMEOUT');
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function apiClient<T>(
  endpoint: string,
  options: ApiClientOptions = {}
): Promise<T> {
  const token = localStorage.getItem('aairo_access_token');

  const { timeoutMs: _timeoutMs, retryDelayMs, signal: externalSignal, ...restOptions } = options;

  const headers = new Headers(restOptions.headers || {});
  if (!headers.has('Content-Type') && !(restOptions.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const url = `${API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const method = (restOptions.method || 'GET').toUpperCase();
  const isIdempotentGet = method === 'GET';
  const effectiveTimeoutMs = resolveTimeoutMs(endpoint, options);
  const delayMs = retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;

  const fetchOptions: RequestInit = {
    ...restOptions,
    headers,
  };

  let response: Response;
  try {
    response = await fetchWithTimeout(url, fetchOptions, effectiveTimeoutMs, externalSignal);
    if (isIdempotentGet && RETRYABLE_STATUS_CODES.has(response.status) && !externalSignal?.aborted) {
      await sleep(delayMs);
      response = await fetchWithTimeout(url, fetchOptions, effectiveTimeoutMs, externalSignal);
    }
  } catch (err) {
    const isCallerAbort = externalSignal?.aborted || (err instanceof ApiError && err.code === 'TIMEOUT');
    if (isIdempotentGet && !isCallerAbort) {
      await sleep(delayMs);
      response = await fetchWithTimeout(url, fetchOptions, effectiveTimeoutMs, externalSignal);
    } else {
      throw err;
    }
  }

  if (response.status === 401 && !endpoint.includes('/auth/login')) {
    localStorage.removeItem('aairo_access_token');
    localStorage.removeItem('aairo_refresh_token');
    window.location.href = '/login';
    throw new ApiError('Session expired. Please log in again.', 'UNAUTHORIZED');
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const apiDetail = data?.error?.message || data?.detail;
    const errorMsg = Array.isArray(apiDetail)
      ? apiDetail.map((item) => {
        const field = Array.isArray(item?.loc) ? item.loc.filter((part: unknown) => part !== 'body').join('.') : '';
        return [field, item?.msg].filter(Boolean).join(': ');
      }).filter(Boolean).join('; ') || 'The request could not be validated.'
      : typeof apiDetail === 'string' ? apiDetail
        : apiDetail && typeof apiDetail === 'object' ? 'The request could not be completed.'
          : 'An unexpected error occurred';
    const requestId = data?.request_id || response.headers.get('X-Request-ID');
    const messageWithReference = response.status >= 500 && requestId
      ? `${errorMsg} (Reference: ${requestId})`
      : errorMsg;
    throw new ApiError(messageWithReference, data?.error?.code || 'REQUEST_FAILED', data?.error?.details);
  }

  return data?.data !== undefined ? data.data : data;
}
