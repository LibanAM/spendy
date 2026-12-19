// Endute webhook receiver. When Endute says new transactions or a connection
// change arrived, run the sync straight away instead of waiting up to 4 hours.
// Set up in the Endute portal → Webhooks with this function's URL, then
//   supabase secrets set ENDUTE_WEBHOOK_SECRET=whsec_...
// Deploy with --no-verify-jwt (Endute does not send a Supabase token).

const WEBHOOK_SECRET = Deno.env.get('ENDUTE_WEBHOOK_SECRET')!;
const SYNC_SECRET = Deno.env.get('SYNC_SECRET')!;
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;

const TRIGGERS = new Set([
  'account.transactions.available',
  'account.pending_transactions.available',
  'account.balance.updated',
  'connection.status.changed',
]);

Deno.serve(async (req) => {
  const raw = new Uint8Array(await req.arrayBuffer());
  const ts = req.headers.get('Endute-Webhook-Timestamp') ?? '';
  const sig = req.headers.get('Endute-Webhook-Signature') ?? '';

  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return new Response('stale', { status: 400 });
  if (!(await verify(ts, raw, sig))) return new Response('bad signature', { status: 401 });

  const event = JSON.parse(new TextDecoder().decode(raw));
  if (event.type === 'webhook.verify' || event.type === 'webhook.test') {
    console.log('webhook', event.type, JSON.stringify(event.data));
    return new Response('ok');
  }
  if (TRIGGERS.has(event.type)) {
    // Run the sync in the background and answer Endute quickly.
    const job = fetch(`${SUPABASE_URL}/functions/v1/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-sync-secret': SYNC_SECRET },
      body: JSON.stringify({ source: 'webhook', event: event.id }),
    });
    // deno-lint-ignore no-explicit-any
    (globalThis as any).EdgeRuntime?.waitUntil?.(job);
  }
  return new Response('ok');
});

// HMAC-SHA256 over "<timestamp>.<raw body>", lowercase hex, prefixed "v1=".
async function verify(ts: string, body: Uint8Array, header: string): Promise<boolean> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const msg = new Uint8Array([...enc.encode(ts + '.'), ...body]);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
  const expected = 'v1=' + [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  // A header may carry several signatures during secret rotation.
  return header.split(/[,\s]+/).some((s) => constantTimeEqual(s, expected));
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
