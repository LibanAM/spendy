import { createHmac } from 'node:crypto';

const SECRET = ['whsec', 'test'].join('_');
const NOW = 1_800_000_000;

type Handler = (req: unknown) => Promise<Response>;
let handler: Handler;
const fetchMock = jest.fn(() => Promise.resolve({}));

function load(env: Record<string, string> = { ENDUTE_WEBHOOK_SECRET: SECRET, SYNC_SECRET: 'sync', SUPABASE_URL: 'https://x.supabase.co' }) {
  jest.resetModules();
  (globalThis as any).Deno = {
    env: { get: (k: string) => env[k] },
    serve: (h: Handler) => { handler = h; },
  };
  require('../../supabase/functions/endute-webhook/index.ts');
}

const sign = (ts: string, body: string) => 'v1=' + createHmac('sha256', Buffer.from(SECRET)).update(`${ts}.${body}`).digest('hex');
function request(body: string, headers: Record<string, string | undefined>) {
  return {
    arrayBuffer: async () => new TextEncoder().encode(body).buffer,
    headers: { get: (k: string) => headers[k] ?? null },
  };
}
const signed = (event: object, over: Record<string, string | undefined> = {}) => {
  const body = JSON.stringify(event);
  const ts = String(NOW);
  return request(body, { 'Endute-Webhook-Timestamp': ts, 'Endute-Webhook-Signature': sign(ts, body), ...over });
};

beforeEach(() => {
  jest.spyOn(Date, 'now').mockReturnValue(NOW * 1000);
  jest.spyOn(console, 'log').mockImplementation(() => {});
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockClear();
  delete (globalThis as any).EdgeRuntime;
  load();
});
afterEach(() => { jest.restoreAllMocks(); delete (globalThis as any).Deno; });

describe('Endute webhook', () => {
  it('rejects stale requests, including ones with no timestamp', async () => {
    const old = String(NOW - 1000);
    const body = '{}';
    expect((await handler(request(body, { 'Endute-Webhook-Timestamp': old, 'Endute-Webhook-Signature': sign(old, body) }))).status).toBe(400);
    expect((await handler(request(body, {}))).status).toBe(400);
  });

  it('rejects a missing or wrong signature', async () => {
    const ts = String(NOW);
    expect((await handler(request('{}', { 'Endute-Webhook-Timestamp': ts }))).status).toBe(401); // none
    expect((await handler(request('{}', { 'Endute-Webhook-Timestamp': ts, 'Endute-Webhook-Signature': 'v1=abc' }))).status).toBe(401); // wrong length
    const wrong = sign(ts, '{"a":1}');
    expect((await handler(request('{}', { 'Endute-Webhook-Timestamp': ts, 'Endute-Webhook-Signature': wrong }))).status).toBe(401); // same length, wrong
  });

  it('accepts any one of several signatures (secret rotation)', async () => {
    const body = JSON.stringify({ type: 'webhook.test', data: {} });
    const ts = String(NOW);
    const res = await handler(request(body, { 'Endute-Webhook-Timestamp': ts, 'Endute-Webhook-Signature': `v1=${'0'.repeat(64)}, ${sign(ts, body)}` }));
    expect(res.status).toBe(200);
  });

  it('answers verification and test events without syncing', async () => {
    expect(await (await handler(signed({ type: 'webhook.verify', data: { x: 1 } }))).text()).toBe('ok');
    expect(await (await handler(signed({ type: 'webhook.test' }))).text()).toBe('ok');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ignores events that need no sync', async () => {
    expect((await handler(signed({ type: 'something.else' }))).status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('starts a sync for each trigger event', async () => {
    for (const type of ['account.transactions.available', 'account.pending_transactions.available', 'account.balance.updated', 'connection.status.changed']) {
      await handler(signed({ type, id: 'evt_1' }));
    }
    expect(fetchMock).toHaveBeenCalledTimes(4);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, { headers: Record<string, string>; body: string }];
    expect(url).toBe('https://x.supabase.co/functions/v1/sync');
    expect(init.headers['x-sync-secret']).toBe('sync');
    expect(JSON.parse(init.body)).toEqual({ source: 'webhook', event: 'evt_1' });
  });

  it('keeps the sync alive after answering when the runtime allows it', async () => {
    const waitUntil = jest.fn();
    (globalThis as any).EdgeRuntime = { waitUntil };
    await handler(signed({ type: 'account.balance.updated' }));
    expect(waitUntil).toHaveBeenCalledTimes(1);
    (globalThis as any).EdgeRuntime = {}; // runtime without waitUntil
    await handler(signed({ type: 'account.balance.updated' }));
  });
});
