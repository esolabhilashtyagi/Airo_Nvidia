// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from './client';

describe('apiClient resilience', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('aborts and throws TIMEOUT ApiError when request exceeds timeoutMs', async () => {
    const fetchMock = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiClient('/industries', { timeoutMs: 25 })).rejects.toMatchObject({
      name: 'ApiError',
      code: 'TIMEOUT',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries idempotent GET once on 503 and succeeds', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: 'Cold start' }), { status: 503 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { ok: true } }), { status: 200 })
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiClient<{ ok: boolean }>('/industries', { retryDelayMs: 1 });
    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries idempotent GET once on network error and succeeds', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: ['item1'] }), { status: 200 })
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiClient<string[]>('/industries', { retryDelayMs: 1 });
    expect(result).toEqual(['item1']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does NOT retry POST requests on 503 or network error', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: 'Service unavailable' }), {
        status: 503,
        headers: { 'X-Request-ID': 'req-123' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      apiClient('/coach/chat', {
        method: 'POST',
        body: JSON.stringify({ message: 'hi' }),
        retryDelayMs: 1,
      })
    ).rejects.toThrowError(ApiError);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    try {
      await apiClient('/coach/chat', {
        method: 'POST',
        body: JSON.stringify({ message: 'hi' }),
        retryDelayMs: 1,
      });
    } catch (err) {
      expect((err as ApiError).message).toContain('(Reference: req-123)');
    }
  });
});
