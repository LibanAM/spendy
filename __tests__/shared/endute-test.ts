import { enduteClient, EnduteError } from '@shared/endute';

type Reply = { status?: number; body?: unknown; headers?: Record<string, string>; json?: 'fail'; statusText?: string };
function mockFetch(replies: Reply[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  global.fetch = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = replies.shift()!;
    const status = r.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      statusText: r.statusText ?? 'Oops',
      headers: { get: (k: string) => r.headers?.[k] ?? null },
      json: async () => {
        if (r.json === 'fail') throw new Error('not json');
        return r.body;
      },
    } as unknown as Response;
  }) as unknown as typeof fetch;
  return calls;
}

afterEach(() => jest.useRealTimers());

describe('enduteClient', () => {
  it('lists accounts from an array or a results object', async () => {
    const calls = mockFetch([{ body: [{ id: 'a' }] }, { body: { results: [{ id: 'b' }] } }]);
    const c = enduteClient('edk_x');
    expect(await c.accounts()).toEqual([{ id: 'a' }]);
    expect(await c.accounts()).toEqual([{ id: 'b' }]);
    expect(calls[0].url).toBe('https://api.endute.com/v1/accounts');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer edk_x');
  });

  it('lists bank connections from an array or a results object', async () => {
    const calls = mockFetch([{ body: [{ id: 'c', status: 'expired' }] }, { body: { results: [{ id: 'd', status: 'linked' }] } }]);
    const c = enduteClient('edk_x');
    expect(await c.connections()).toEqual([{ id: 'c', status: 'expired' }]);
    expect(await c.connections()).toEqual([{ id: 'd', status: 'linked' }]);
    expect(calls[0].url).toBe('https://api.endute.com/v1/connections');
  });

  it('reads a balance', async () => {
    const calls = mockFetch([{ body: { account_id: 'a', balance: '1.00' } }]);
    expect(await enduteClient('k').balance('a')).toEqual({ account_id: 'a', balance: '1.00' });
    expect(calls[0].url).toBe('https://api.endute.com/v1/accounts/a/balances');
  });

  it('follows cursor pages, including absolute next urls', async () => {
    const calls = mockFetch([
      { body: { next: 'https://api.endute.com/v1/next-page', results: [{ id: '1' }] } },
      { body: { next: null, results: [{ id: '2' }] } },
    ]);
    const out = await enduteClient('k').transactions('a', '2026-12-01');
    expect(out.map((x) => x.id)).toEqual(['1', '2']);
    expect(calls[0].url).toContain('/accounts/a/transactions?from=2026-12-01&include_pending=true');
    expect(calls[1].url).toBe('https://api.endute.com/v1/next-page');
  });

  it('reads a date range, and can leave pending payments out', async () => {
    const calls = mockFetch([{ body: { next: null, results: [] } }]);
    await enduteClient('k').transactions('a', '2026-01-01', { to: '2026-03-31', pending: false });
    expect(calls[0].url).toContain('/accounts/a/transactions?from=2026-01-01&to=2026-03-31&include_pending=false');
  });

  it('fails rather than hand back a list with its end cut off', async () => {
    const calls = mockFetch(Array.from({ length: 450 }, () => ({ body: { next: '/more', results: [] } })));
    await expect(enduteClient('k').transactions('a', '2026-12-01')).rejects.toThrow('more than 400 pages');
    expect(calls).toHaveLength(400);
  });

  it('waits and retries when rate limited, then gives up after three tries', async () => {
    jest.useFakeTimers();
    mockFetch([
      { status: 429, headers: { 'Retry-After': '2' } },
      { status: 429 }, // default wait of 5s
      { status: 429, headers: { 'Retry-After': '99' } }, // capped at 30s
      { status: 429, body: { error: { code: 'rate', message: 'slow down' } } },
    ]);
    const p = enduteClient('k').balance('a');
    const settled = p.catch((e) => e);
    await jest.advanceTimersByTimeAsync(2000);
    await jest.advanceTimersByTimeAsync(5000);
    await jest.advanceTimersByTimeAsync(30000);
    const err = await settled;
    expect(err).toBeInstanceOf(EnduteError);
    expect(err.status).toBe(429);
    expect(err.code).toBe('rate');
  });

  it('retries once and succeeds', async () => {
    jest.useFakeTimers();
    mockFetch([{ status: 429, headers: { 'Retry-After': '1' } }, { body: { account_id: 'a' } }]);
    const p = enduteClient('k').balance('a');
    await jest.advanceTimersByTimeAsync(1000);
    expect(await p).toEqual({ account_id: 'a' });
  });

  it('turns failures into EnduteError with the API code and message', async () => {
    mockFetch([{ status: 401, body: { error: { code: 'bad_key', message: 'Nope' } } }]);
    await expect(enduteClient('k').accounts()).rejects.toThrow('Endute 401 bad_key: Nope');
  });

  it('falls back to the status text when the body has no error details', async () => {
    mockFetch([{ status: 500, body: {}, statusText: 'Server Error' }, { status: 502, body: null, statusText: 'Bad Gateway' }]);
    const c = enduteClient('k');
    await expect(c.accounts()).rejects.toThrow('Endute 500 unknown: Server Error');
    await expect(c.accounts()).rejects.toThrow('Endute 502 unknown: Bad Gateway');
  });

  it('copes with a failure that is not JSON', async () => {
    mockFetch([{ status: 503, json: 'fail', statusText: 'Unavailable' }]);
    await expect(enduteClient('k').accounts()).rejects.toThrow('Endute 503 unknown: Unavailable');
  });
});
