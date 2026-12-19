// Step 1 of the plan: prove the bank link before building on it.
// Lists your linked accounts and prints the last 30 days of transactions.
//
// Windows PowerShell:
//   $env:ENDUTE_API_KEY="edk_..."; node scripts/endute-check.mjs
// macOS/Linux:
//   ENDUTE_API_KEY=edk_... node scripts/endute-check.mjs
//
// The key stays on your computer. Never paste it into the app or a chat.

const key = process.env.ENDUTE_API_KEY;
if (!key?.startsWith('edk_')) {
  console.error('Set ENDUTE_API_KEY to your Endute key (it starts with edk_).');
  process.exit(1);
}

const BASE = 'https://api.endute.com/v1';
async function get(pathOrUrl) {
  const res = await fetch(pathOrUrl.startsWith('http') ? pathOrUrl : BASE + pathOrUrl, {
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${res.status} ${res.statusText}: ${body.slice(0, 300)}`);
  }
  return res.json();
}

const from = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
const gbp = (n) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(n);

const raw = await get('/accounts');
const accounts = Array.isArray(raw) ? raw : raw.results;
console.log(`\n${accounts.length} account(s) linked\n`);

for (const a of accounts) {
  const bal = await get(`/accounts/${a.id}/balances`).catch(() => null);
  console.log(`■ ${a.institution} · ${a.name} ${a.masked_identifier ?? ''}${a.sandbox ? ' (sandbox)' : ''}`);
  console.log(`  type ${a.account_type ?? '?'} · status ${a.status} · balance ${bal?.balance != null ? gbp(Number(bal.balance)) : 'not yet'}`);
  console.log(`  last synced ${a.last_synced_at ?? 'never'} · consent renewal due ${a.consent_renewal_due ?? 'n/a'}`);

  let next = `/accounts/${a.id}/transactions?from=${from}&include_pending=true`;
  const txns = [];
  while (next && txns.length < 1000) {
    const page = await get(next);
    txns.push(...page.results);
    next = page.next;
  }
  let out = 0;
  let inn = 0;
  for (const t of txns) {
    const amt = Number(t.amount);
    if (amt < 0) out += -amt;
    else inn += amt;
    const name = t.enrichment?.merchant_name || t.counterparty || t.description;
    const cat = t.enrichment?.category ?? '';
    console.log(`  ${t.booking_date}  ${(amt < 0 ? '-' : '+') + gbp(Math.abs(amt)).padStart(10)}  ${String(name).slice(0, 34).padEnd(34)} ${cat}${t.pending ? ' (pending)' : ''}`);
  }
  console.log(`  ${txns.length} transactions since ${from}: ${gbp(out)} out, ${gbp(inn)} in\n`);
}
