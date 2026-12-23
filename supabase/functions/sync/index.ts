// Bank sync: runs every 4 hours (pg_cron), on an Endute webhook, or when you
// tap "Sync now" in the app. Steps:
//   1. fetch accounts and balances
//   2. fetch new transactions, swap pending ones that have cleared for their final
//      version (keeping what you chose by hand on them), then bring in older
//      history the bank holds that we haven't saved yet, a few months at a time
//   3. categorise them (your rules → UK merchants → Endute's category)
//   4. mark transfers between your own accounts
//   5. check this month's budgets and send push alerts once per category
//   6. remind you to reconnect banks (10, 3 and 1 days before, then when one
//      stops updating and every 3 days until it is fixed)
//   7. fetch logos for shops we haven't looked up yet (once per shop, kept)

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { detectTransfers, summariseMonth, type BudgetCategory } from '../_shared/budget.ts';
import { categorise, type Rule } from '../_shared/categorise.ts';
import { enduteClient, type EnduteAccount, type EnduteConnection, type EnduteTransaction } from '../_shared/endute.ts';
import { domainsToLookUp, fetchLogo, MAX_LOOKUPS_PER_SYNC, RETRY_MISSING_DAYS, SUSPICIOUS_MISSES, type LogoRow } from '../_shared/logos.ts';
import { fetchAll } from '../_shared/paged.ts';
import { CLEARS_WITHIN_DAYS, matchCleared, type PendingChoice } from '../_shared/pending.ts';
import { banksFrom, connectionFor, dueReminders, inDaytime, reminderMessage } from '../_shared/reconnect.ts';
import { addDays, londonHour, monthStart, todayLondon } from '../_shared/week.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ENDUTE_API_KEY = Deno.env.get('ENDUTE_API_KEY')!;
const SYNC_SECRET = Deno.env.get('SYNC_SECRET')!;
const OWNER_USER_ID = Deno.env.get('OWNER_USER_ID')!;
const LOGO_DEV_SECRET_KEY = Deno.env.get('LOGO_DEV_SECRET_KEY') ?? '';

const FIRST_SYNC_DAYS = 90; // about three months of history on the first run
const OVERLAP_DAYS = 10; // re-read recent days so late-settling items aren't missed
const HISTORY_CHUNK_DAYS = 92; // older history is read this much at a time
const HISTORY_BUDGET_MS = 60_000; // …for up to this long a sync, then carries on next time
const LOOKUP_BATCH = 150; // ids per "which of these do we already hold" request (they go in the URL)

Deno.serve(async (req) => {
  const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

  const denied = await checkCaller(req, db);
  if (denied) return json({ error: denied }, 401);

  const { data: run } = await db.from('sync_runs').insert({}).select('id').single();
  try {
    const result = await sync(db, OWNER_USER_ID);
    await db.from('sync_runs').update({ finished_at: new Date().toISOString(), ok: true, new_transactions: result.newTransactions, detail: JSON.stringify(result) }).eq('id', run?.id);
    return json(result);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await db.from('sync_runs').update({ finished_at: new Date().toISOString(), ok: false, detail: msg }).eq('id', run?.id);
    return json({ error: msg }, 500);
  }
});

/** Compares two secrets in constant time (hashes first, so length doesn't leak either). */
async function sameSecret(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map(async (v) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(v)))));
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

/** Returns null when the caller may run the sync, else a plain reason. */
async function checkCaller(req: Request, db: SupabaseClient): Promise<string | null> {
  const secret = req.headers.get('x-sync-secret');
  if (secret) return SYNC_SECRET && (await sameSecret(secret, SYNC_SECRET)) ? null : 'The sync secret does not match SYNC_SECRET.';
  // "Sync now" from the app: a signed-in user's token, and only the owner.
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return 'Not signed in.';
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return 'Your sign-in has expired. Sign out and back in.';
  if (!OWNER_USER_ID) return `OWNER_USER_ID is not set. Run: supabase secrets set OWNER_USER_ID=${data.user.id} --remote`;
  if (data.user.id !== OWNER_USER_ID) return `This account (${data.user.id}) is not OWNER_USER_ID. Run: supabase secrets set OWNER_USER_ID=${data.user.id} --remote`;
  return null;
}

export async function sync(db: SupabaseClient, userId: string) {
  const endute = enduteClient(ENDUTE_API_KEY);
  const today = todayLondon();

  // 1. Accounts and balances. Connection status says whether a bank has stopped
  // syncing; if that can't be read, the saved status is left as it was.
  const accounts = await endute.accounts();
  const connections = await endute.connections().catch(() => null);
  for (const a of accounts) {
    const bal = await endute.balance(a.id).catch(() => null);
    const conn = connections ? connectionFor(connections, a.institution) : undefined;
    await db.from('accounts').upsert({
      id: a.id,
      user_id: userId,
      institution: a.institution,
      name: a.name,
      account_type: a.account_type,
      masked_identifier: a.masked_identifier,
      currency: a.currency,
      status: a.status,
      balance: bal?.balance ?? null,
      balance_fetched_at: bal?.fetched_at ?? null,
      last_synced_at: a.last_synced_at,
      consent_renewal_due: a.consent_renewal_due,
      ...(connections ? { connection_status: conn?.status ?? null, connection_expires_at: conn?.expires_at ?? null } : {}),
      updated_at: new Date().toISOString(),
    });
  }

  // Rules and categories for categorising.
  const [{ data: rules }, { data: cats }] = await Promise.all([
    db.from('rules').select('match, category_id').eq('user_id', userId),
    db.from('categories').select('id, name, spread_monthly, monthly_budget').eq('user_id', userId),
  ]);
  const known = new Set<string>([...(cats ?? []).map((c) => c.id), 'income', 'transfer', 'savings', 'investments']);

  // 2–3. Transactions per account.
  let newTransactions = 0;
  // Choices whose final payment never came: the bank dropped it.
  await db.from('pending_choices').delete().lt('gone_at', new Date(Date.now() - CLEARS_WITHIN_DAYS * 86400_000).toISOString());
  for (const a of accounts) {
    const { data: latest } = await db
      .from('transactions')
      .select('booking_date')
      .eq('account_id', a.id)
      .eq('pending', false)
      .order('booking_date', { ascending: false })
      .limit(1)
      .maybeSingle();
    const from = latest ? addDays(latest.booking_date, -OVERLAP_DAYS) : addDays(today, -FIRST_SYNC_DAYS);
    const txns = await endute.transactions(a.id, from);

    const choices = await removeGonePending(db, userId, a.id, txns, known);
    newTransactions += await saveTransactions(db, userId, a.id, txns, (rules ?? []) as Rule[], known, choices);
  }

  // 2b. Older history the bank holds that we haven't saved yet.
  const history = await backfillHistory(db, userId, endute, accounts, (rules ?? []) as Rule[], known);

  // 4. Transfers between your own accounts, over the last 6 weeks, or further back
  // when older history has just been brought in.
  const sixWeeksAgo = addDays(today, -42);
  const transfersFrom = history.oldest && history.oldest < sixWeeksAgo ? addDays(history.oldest, -5) : sixWeeksAgo;
  const { data: recent, error: recentError } = await fetchAll<{ id: string; account_id: string; booking_date: string; amount: string | number; transfer_locked: boolean; is_transfer: boolean }>((from, to) =>
    db
      .from('transactions')
      .select('id, account_id, booking_date, amount, transfer_locked, is_transfer')
      .eq('user_id', userId)
      .gte('booking_date', transfersFrom)
      .order('id')
      .range(from, to),
  );
  if (recentError) throw new Error(`reading recent payments: ${recentError.message}`);
  const transferIds = detectTransfers(recent!.map((t) => ({ ...t, amount: Number(t.amount) })));
  const toMark = recent!.filter((t) => !t.transfer_locked && !t.is_transfer && transferIds.has(t.id)).map((t) => t.id);
  if (toMark.length) await db.from('transactions').update({ is_transfer: true, category_id: 'transfer' }).in('id', toMark);

  // 5. Budgets and alerts for this month.
  const alerts = await checkBudgets(db, userId, today, (cats ?? []) as BudgetCategory[]);

  // 6. Bank reconnect reminders.
  const reminders = await checkReconnects(db, userId, today, accounts, connections ?? []);

  // 7. Shop logos. Never lets a logo problem stop the bank sync.
  const logos = await lookUpLogos(db, userId).catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));

  return { accounts: accounts.length, newTransactions, history, transfersMarked: toMark.length, alerts, reminders, logos };
}

/**
 * The bank's pending list is a snapshot. A payment leaves it when it clears or is
 * dropped, and the final version of one that cleared arrives as a new payment, in
 * the same sync or a later one. This removes the ones that have left, first putting
 * aside anything you had chosen by hand on them. Returns every choice still waiting
 * for its final payment, for saveTransactions to move across.
 */
async function removeGonePending(db: SupabaseClient, userId: string, accountId: string, txns: EnduteTransaction[], known: Set<string>): Promise<PendingChoice[]> {
  const { data: held, error } = await db
    .from('transactions')
    .select('id, account_id, booking_date, amount, description, counterparty, merchant_name, category_id, category_locked, is_transfer, transfer_locked, spread_months')
    .eq('account_id', accountId)
    .eq('pending', true);
  if (error) throw new Error(`reading pending payments: ${error.message}`);
  const listed = new Set(txns.map((t) => t.id));
  const gone = (held ?? []).filter((t) => !listed.has(t.id));
  const chosen = gone.filter((t) => t.category_locked || t.transfer_locked || t.spread_months);
  if (chosen.length) {
    const { error } = await db.from('pending_choices').upsert(chosen.map((t) => ({ ...t, user_id: userId })));
    if (error) throw new Error(`keeping choices on pending payments: ${error.message}`);
  }
  if (gone.length) {
    const { error } = await db.from('transactions').delete().in('id', gone.map((t) => t.id));
    if (error) throw new Error(`removing cleared pending payments: ${error.message}`);
  }

  const { data: waiting } = await db.from('pending_choices').select('*').eq('account_id', accountId);
  return (waiting ?? []).map((w) => ({
    ...w,
    amount: Number(w.amount),
    category_locked: w.category_locked && known.has(w.category_id), // unless you've deleted that category since
    just_gone: chosen.some((t) => t.id === w.id),
  }));
}

/**
 * Saves payments from the bank. Ones we already hold keep the category and transfer
 * choices you made by hand, and one that turns out to be a pending payment, now
 * cleared, takes over the choices you made on that. The rest are categorised by your
 * rules, then the usual guesses. Returns how many were new.
 */
async function saveTransactions(db: SupabaseClient, userId: string, accountId: string, txns: EnduteTransaction[], rules: Rule[], known: Set<string>, choices: PendingChoice[] = []) {
  const prior = new Map<string, { id: string; category_locked: boolean; transfer_locked: boolean; category_id: string; is_transfer: boolean }>();
  const ids = txns.map((t) => t.id);
  for (let i = 0; i < ids.length; i += LOOKUP_BATCH) {
    const { data: existing } = await db.from('transactions').select('id, category_locked, transfer_locked, category_id, is_transfer').in('id', ids.slice(i, i + LOOKUP_BATCH));
    for (const e of existing ?? []) prior.set(e.id, e);
  }
  const arrivals = txns.filter((t) => !prior.has(t.id));
  const moved = matchCleared(choices, arrivals.map((t) => ({ ...t, amount: Number(t.amount), merchant_name: t.enrichment?.merchant_name ?? null })));

  const rows = txns.map((t) => {
    const amount = Number(t.amount);
    const old = prior.get(t.id) ?? moved.get(t.id);
    const category_id = old?.category_locked
      ? old.category_id
      : categorise(
          {
            description: t.description,
            counterparty: t.counterparty,
            merchant_name: t.enrichment?.merchant_name,
            enrichment_category: t.enrichment?.category,
            merchant_category_code: t.merchant_category_code,
            amount,
          },
          rules,
          known,
        );
    return {
      id: t.id,
      user_id: userId,
      account_id: accountId,
      booking_date: t.booking_date,
      value_date: t.value_date,
      amount,
      currency: t.currency,
      description: t.description,
      counterparty: t.counterparty,
      merchant_name: t.enrichment?.merchant_name ?? null,
      enrichment_category: t.enrichment?.category ?? null,
      brand_domain: t.enrichment?.brand_domain ?? null,
      brand_confidence: t.enrichment?.confidence ?? null,
      merchant_category_code: t.merchant_category_code,
      pending: t.pending,
      category_id,
      category_locked: old?.category_locked ?? false,
      // A rule that sends this payee to Transfer makes it one, unless you set it by hand.
      is_transfer: old?.transfer_locked ? old.is_transfer : (old?.is_transfer ?? false) || category_id === 'transfer',
      transfer_locked: old?.transfer_locked ?? false,
    };
  });
  // Payments we already hold keep their spread because it isn't sent. One that takes
  // over a choice has to set it, so those go in a request of their own: a column that
  // any row in a request names is written for every row in it.
  const batches: object[][] = [];
  const plain = rows.filter((r) => !moved.has(r.id));
  for (let i = 0; i < plain.length; i += 500) batches.push(plain.slice(i, i + 500));
  if (moved.size) batches.push(rows.filter((r) => moved.has(r.id)).map((r) => ({ ...r, spread_months: moved.get(r.id)!.spread_months })));
  for (const batch of batches) {
    const { error } = await db.from('transactions').upsert(batch);
    if (error) throw new Error(`saving transactions: ${error.message}`);
  }
  if (moved.size) await db.from('pending_choices').delete().in('id', [...moved.values()].map((c) => c.id));
  return arrivals.length;
}

/**
 * The first sync and the ones after it only read recent days, but the bank may
 * hold years more. This reads them in steps of about three months, newest first,
 * and after each step records how far back we are (accounts.history_from), so a
 * run that runs out of time carries on at the next sync without leaving a gap.
 * Nothing here can trigger a budget alert: those only look at this month.
 */
async function backfillHistory(
  db: SupabaseClient,
  userId: string,
  endute: ReturnType<typeof enduteClient>,
  accounts: EnduteAccount[],
  rules: Rule[],
  known: Set<string>,
) {
  const result = { added: 0, accountsLeft: 0, oldest: null as string | null };
  const behind = accounts.filter((a) => a.oldest_booking_date);
  if (!behind.length) return result;

  const { data: saved } = await db.from('accounts').select('id, history_from').in('id', behind.map((a) => a.id));
  const savedTo = new Map((saved ?? []).map((x) => [x.id as string, x.history_from as string | null]));
  const deadline = Date.now() + HISTORY_BUDGET_MS;

  for (const a of behind) {
    const target = a.oldest_booking_date!.slice(0, 10);
    // Where the saved history starts: what a past run recorded, else the oldest payment held.
    let start = savedTo.get(a.id) ?? null;
    if (!start) {
      const { data: oldest } = await db.from('transactions').select('booking_date').eq('account_id', a.id).eq('pending', false).order('booking_date').limit(1).maybeSingle();
      start = oldest?.booking_date ?? null;
    }
    if (!start) continue; // nothing saved yet: the normal sync starts it off first
    while (start > target) {
      if (Date.now() > deadline) {
        result.accountsLeft++;
        break;
      }
      const from = addDays(start, -HISTORY_CHUNK_DAYS) > target ? addDays(start, -HISTORY_CHUNK_DAYS) : target;
      const txns = await endute.transactions(a.id, from, { to: addDays(start, -1), pending: false });
      result.added += await saveTransactions(db, userId, a.id, txns, rules, known);
      start = from;
      if (!result.oldest || from < result.oldest) result.oldest = from; // the furthest back, over all accounts
      await db.from('accounts').update({ history_from: start }).eq('id', a.id);
    }
  }
  return result;
}

/**
 * Looks up each shop's logo once and keeps it. The first runs after setup work
 * through your whole history (up to MAX_LOOKUPS_PER_SYNC a run, to stay under
 * Logo.dev's rate limit); after that only shops not seen before are looked up.
 */
async function lookUpLogos(db: SupabaseClient, userId: string) {
  if (!LOGO_DEV_SECRET_KEY) return { skipped: 'LOGO_DEV_SECRET_KEY is not set' };
  const [{ data: txns, error }, { data: known }] = await Promise.all([
    fetchAll<{ brand_domain: string; brand_confidence: number | null }>((from, to) =>
      db.from('transactions').select('brand_domain, brand_confidence').eq('user_id', userId).not('brand_domain', 'is', null).order('id').range(from, to),
    ),
    db.from('merchant_logos').select('domain, status, retry_after'),
  ]);
  if (error) throw new Error(`reading shops: ${error.message}`);
  const wanted = domainsToLookUp(txns!, (known ?? []) as LogoRow[], new Date());
  const queue = wanted.slice(0, MAX_LOOKUPS_PER_SYNC);
  const result = { found: 0, missing: 0, failed: 0, left: wanted.length - queue.length, stopped: null as string | null, why: null as string | null };

  const misses: string[] = [];
  const worker = async () => {
    while (!result.stopped && queue.length) {
      const domain = queue.shift()!;
      const r = await fetchLogo(domain, LOGO_DEV_SECRET_KEY);
      if (r.kind === 'stop') {
        result.stopped = r.reason;
        result.left++;
      } else if (r.kind === 'later') {
        result.failed++;
        result.why ??= `${domain}: ${r.why}`; // the first reason, so a run's details say what went wrong
      } else if (r.kind === 'missing') {
        misses.push(domain);
      } else {
        const { error } = await db.storage.from('merchant-logos').upload(`${domain}.webp`, r.bytes, { contentType: 'image/webp', upsert: true });
        if (error) {
          result.failed++;
          result.why ??= `${domain}: saving failed: ${error.message}`;
          continue;
        }
        await db.from('merchant_logos').upsert({ domain, status: 'found', etag: r.etag, checked_at: new Date().toISOString(), retry_after: null });
        result.found++;
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  result.left += queue.length; // anything not reached because the run stopped early

  // "No logo" is remembered for a month, so a run where nearly every shop said no
  // (and none was found) is treated as a fault, not as 48 unknown shops: nothing
  // is remembered and the next sync asks again.
  if (misses.length >= SUSPICIOUS_MISSES && result.found === 0) {
    result.failed += misses.length;
    result.why ??= `all ${misses.length} lookups said "no logo" and none was found, so none was remembered`;
  } else if (misses.length) {
    const retry = new Date(Date.now() + RETRY_MISSING_DAYS * 86400_000).toISOString();
    const checked = new Date().toISOString();
    await db.from('merchant_logos').upsert(misses.map((domain) => ({ domain, status: 'missing', checked_at: checked, retry_after: retry })));
    result.missing = misses.length;
  }
  return result;
}

async function checkBudgets(db: SupabaseClient, userId: string, today: string, cats: BudgetCategory[]) {
  const start = monthStart(today);
  const { data: settings } = await db.from('settings').select('*').eq('user_id', userId).maybeSingle();
  const warnAt = Number(settings?.warn_at ?? 0.8);

  const columns = 'id, booking_date, amount, category_id, is_transfer, spread_months';
  const [{ data: thisMonth }, { data: spread }] = await Promise.all([
    db.from('transactions').select(columns).eq('user_id', userId).gte('booking_date', start),
    // Every payment you've spread, however old: it can still have a share this month.
    db.from('transactions').select(columns).eq('user_id', userId).not('spread_months', 'is', null),
  ]);
  const txns = new Map([...(thisMonth ?? []), ...(spread ?? [])].map((t) => [t.id, t])); // one spread this month is in both lists
  const summary = summariseMonth(
    start,
    [...txns.values()].map((t) => ({ ...t, amount: Number(t.amount) })),
    cats.map((c) => ({ ...c, monthly_budget: c.monthly_budget == null ? null : Number(c.monthly_budget) })),
    warnAt,
  );

  const { data: already } = await db.from('alerts_sent').select('category_id, level').eq('user_id', userId).eq('period_start', start);
  const sent = new Set((already ?? []).map((a) => `${a.category_id}:${a.level}`));

  const messages: { category_id: string; level: 'warning' | 'over'; title: string; body: string }[] = [];
  for (const row of summary.categories) {
    if (row.status !== 'warning' && row.status !== 'over') continue;
    const cat = cats.find((c) => c.id === row.category_id)!;
    const level = row.status;
    if (sent.has(`${row.category_id}:${level}`)) continue;
    if (level === 'warning' && (settings?.notify_warning === false || sent.has(`${row.category_id}:over`))) continue;
    if (level === 'over' && settings?.notify_over === false) continue;
    const spent = gbp(row.spent);
    const budget = gbp(row.budget!);
    messages.push(
      level === 'over'
        ? { category_id: row.category_id, level, title: `${cat.name} is over budget`, body: `You've spent ${spent} of your ${budget} monthly budget.` }
        : { category_id: row.category_id, level, title: `${cat.name} is at ${Math.round(row.ratio! * 100)}%`, body: `${spent} of ${budget} spent this month. ${gbp(row.budget! - row.spent)} left.` },
    );
  }
  if (!messages.length) return 0;

  const sentPush = await sendPush(
    db,
    userId,
    messages.map((m) => ({ title: m.title, body: m.body, data: { category_id: m.category_id, url: `/category/${m.category_id}` } })),
  );
  // No phone registered yet: hold the alerts so they go out once one is.
  if (!sentPush) return 0;
  await db.from('alerts_sent').insert(messages.map((m) => ({ user_id: userId, period_start: start, category_id: m.category_id, level: m.level })));
  return messages.length;
}

/**
 * Sends to every registered phone. Returns false, sending nothing, when there is
 * none yet, or while demo mode is on (the caller holds the message until then).
 */
async function sendPush(db: SupabaseClient, userId: string, messages: { title: string; body: string; data: Record<string, string> }[]): Promise<boolean> {
  const { data: demo } = await db.from('settings').select('demo_mode').eq('user_id', userId).maybeSingle();
  if (demo?.demo_mode === true) return false;
  const { data: tokens } = await db.from('device_tokens').select('token').eq('user_id', userId);
  if (!tokens?.length) return false;
  const payload = messages.flatMap((m) => tokens.map((t) => ({ to: t.token, title: m.title, body: m.body, sound: 'default', data: m.data })));
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`push failed: ${res.status} ${await res.text()}`);
  return true;
}

async function checkReconnects(
  db: SupabaseClient,
  userId: string,
  today: string,
  accounts: EnduteAccount[],
  connections: EnduteConnection[],
) {
  const { data: settings } = await db.from('settings').select('notify_reconnect').eq('user_id', userId).maybeSingle();
  if (settings?.notify_reconnect === false) return 0;
  if (!inDaytime(londonHour())) return 0; // held until the next sync in the daytime

  const { data: sent } = await db.from('bank_reminders_sent').select('institution, cycle, stage, last_sent_at').eq('user_id', userId);
  const due = dueReminders(banksFrom(accounts, connections), sent ?? [], today);
  if (!due.length) return 0;

  // One notification, however many banks are due.
  const { title, body } = reminderMessage(due);
  if (!(await sendPush(db, userId, [{ title, body, data: { url: '/settings' } }]))) return 0;
  const now = new Date().toISOString();
  await db.from('bank_reminders_sent').upsert(due.map((r) => ({ user_id: userId, institution: r.bank.institution, cycle: r.cycle, stage: r.stage, last_sent_at: now })));
  return due.length;
}

function gbp(n: number) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(n);
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
