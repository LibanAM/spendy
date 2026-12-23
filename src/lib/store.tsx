// App state. Two modes:
//  - 'sample': made-up data, edits saved on the phone. Used until the
//    backend is set up and you've signed in, and whenever demo mode is on.
//  - 'live': reads and writes your Supabase backend, which syncs Endute.
//
// Demo mode (for showing the app to friends) forces 'sample' even when signed
// in. It is remembered on the phone, and mirrored to settings.demo_mode so the
// sync job holds alerts instead of sending real figures.

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { ruleKeyFor } from '@shared/categorise';
import type { RecurringSetting } from '@shared/recurring';
import { addMonths, monthStart, todayLondon } from '@shared/week';

import { DEFAULT_CATEGORIES, OLD_BUILTIN_LOOK, SYSTEM_CATEGORIES, slugify } from './categories';
import { SAMPLE_ACCOUNTS, buildSampleTransactions } from './sample-data';
import { supabase } from './supabase';
import type { Account, Category, DataSource, Rule, Settings, Transaction } from './types';

const LOCAL_KEY = 'spendy/local-v1';
const DEMO_KEY = 'spendy/demo-v1';
const DEFAULT_SETTINGS: Settings = { warn_at: 0.8, notify_warning: true, notify_over: true, notify_reconnect: true };

interface LocalState {
  categories: Category[];
  rules: Rule[];
  settings: Settings;
  overrides: Record<string, { category_id?: string; is_transfer?: boolean; spread_months?: number | null }>;
  recurring: RecurringSetting[];
}

interface Store {
  ready: boolean;
  source: DataSource;
  /** Demo mode: made-up data is shown even though you're signed in. */
  demo: boolean;
  userId: string | null;
  categories: Category[];
  transactions: Transaction[];
  accounts: Account[];
  rules: Rule[];
  settings: Settings;
  /** What you've said about repeating payments (switched off, amount rule, added by hand). */
  recurring: RecurringSetting[];
  lastSync: string | null;
  syncing: boolean;
  error: string | null;
  setBudget(categoryId: string, amount: number | null): Promise<void>;
  addCategory(input: { name: string; emoji: string; color: string; monthly_budget: number | null }): Promise<Category>;
  updateCategory(id: string, patch: Partial<Pick<Category, 'name' | 'emoji' | 'color' | 'spread_monthly' | 'monthly_budget'>>): Promise<void>;
  deleteCategory(id: string): Promise<void>;
  recategorise(txnId: string, categoryId: string, remember: boolean): Promise<void>;
  /**
   * Mark a payment as a transfer between your own accounts, or not. `remember`:
   * true also keeps a rule so this payee's other and future payments are transfers
   * too; false removes that rule; left out, rules are not touched.
   */
  setTransfer(txnId: string, isTransfer: boolean, remember?: boolean): Promise<void>;
  /** Spread a payment over this many months, or null to count it all when it was paid. */
  setSpread(txnId: string, months: number | null): Promise<void>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  saveRecurring(setting: RecurringSetting): Promise<void>;
  removeRecurring(key: string): Promise<void>;
  setDemo(on: boolean): Promise<void>;
  syncNow(): Promise<void>;
  refresh(): Promise<void>;
}

const Ctx = createContext<Store | null>(null);

/**
 * Which shop websites we hold a logo for. Kept apart from the main store so the
 * (memoised) payment rows only redraw when this changes, not on every refresh.
 */
const LogoCtx = createContext<ReadonlySet<string>>(new Set());
export function useHeldLogos(): ReadonlySet<string> {
  return useContext(LogoCtx);
}

/** Each shop's name (lower case) → its website, for payments that are known only by name (Upcoming). */
const DomainCtx = createContext<ReadonlyMap<string, string>>(new Map());
export function useMerchantDomains(): ReadonlyMap<string, string> {
  return useContext(DomainCtx);
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [recurring, setRecurring] = useState<RecurringSetting[]>([]);
  const [logos, setLogos] = useState<ReadonlySet<string>>(new Set());
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(!supabase);
  const [demo, setDemoState] = useState(false);
  const [demoChecked, setDemoChecked] = useState(false);
  // What the backend last said demo_mode was (null: not known yet).
  const serverDemo = useRef<boolean | null>(null);
  // A load that finishes after a newer one started, or after demo mode was switched on,
  // is dropped, so real data can never land on screen in demo mode.
  const loadId = useRef(0);
  const demoNow = useRef(false);
  const [loadedAt, setLoadedAt] = useState(0); // bumps after each live load, so the effect below sees serverDemo
  const local = useRef<LocalState>({ categories: DEFAULT_CATEGORIES, rules: [], settings: DEFAULT_SETTINGS, overrides: {}, recurring: [] });

  const source: DataSource = supabase && userId && !demo ? 'live' : 'sample';

  // ---------- loading ----------

  const loadSample = useCallback(async (stale: () => boolean) => {
    const raw = await AsyncStorage.getItem(LOCAL_KEY);
    if (stale()) return;
    if (raw) local.current = upgradeLocal({ ...local.current, ...JSON.parse(raw) });
    const l = local.current;
    const txns = buildSampleTransactions().map((t) => ({ ...t, ...l.overrides[t.id] }));
    setCategories(l.categories);
    setRules(l.rules);
    setSettings({ ...DEFAULT_SETTINGS, ...l.settings }); // saved before a setting existed: it takes its default
    setRecurring(l.recurring);
    setAccounts(SAMPLE_ACCOUNTS);
    setTransactions(txns);
    setLogos(new Set());
    setLastSync(null);
  }, []);

  const loadLive = useCallback(async (db: SupabaseClient, stale: () => boolean) => {
    // Six calendar months: enough for the monthly trend charts.
    const since = monthStart(addMonths(todayLondon(), -5));
    const columns = 'id, account_id, booking_date, amount, description, counterparty, merchant_name, category_id, is_transfer, pending, brand_domain, spread_months';
    const [c, t, sp, a, r, s, run, rp, lg] = await Promise.all([
      db.from('categories').select('*').order('sort'),
      db
        .from('transactions')
        .select(columns)
        .gte('booking_date', since)
        .order('booking_date', { ascending: false })
        .limit(5000),
      // Every payment you've spread, however old: its shares can still be running.
      db.from('transactions').select(columns).not('spread_months', 'is', null).order('booking_date', { ascending: false }),
      db.from('accounts').select('*'),
      db.from('rules').select('id, match, category_id'),
      db.from('settings').select('*').maybeSingle(),
      db.from('accounts').select('last_synced_at').order('last_synced_at', { ascending: false }).limit(1).maybeSingle(),
      db.from('recurring_payments').select('key, name, category_id, cadence, amount, next_date, enabled, amount_mode, manual'),
      db.from('merchant_logos').select('domain').eq('status', 'found').limit(5000),
    ]);
    if (stale()) return;
    const err = c.error ?? t.error ?? sp.error ?? a.error ?? r.error ?? s.error ?? rp.error;
    if (err) throw new Error(err.message);
    setCategories((c.data ?? []).map((x) => ({ ...x, monthly_budget: x.monthly_budget == null ? null : Number(x.monthly_budget) })));
    const rows = new Map([...(t.data ?? []), ...(sp.data ?? [])].map((x) => [x.id, x])); // a recent spread payment is in both lists
    setTransactions(
      [...rows.values()].map((x) => ({
        id: x.id,
        account_id: x.account_id,
        booking_date: x.booking_date,
        amount: Number(x.amount),
        description: x.description,
        merchant: x.merchant_name || x.counterparty || tidy(x.description),
        category_id: x.category_id,
        is_transfer: x.is_transfer,
        pending: x.pending,
        brand_domain: x.brand_domain,
        spread_months: x.spread_months,
      })),
    );
    setAccounts((a.data ?? []).map((x) => ({ ...x, balance: x.balance == null ? null : Number(x.balance) })));
    setRules(r.data ?? []);
    setRecurring((rp.data ?? []).map((x) => ({ ...x, amount: x.amount == null ? null : Number(x.amount) })));
    serverDemo.current = s.data ? s.data.demo_mode === true : false;
    if (s.data) setSettings({ warn_at: Number(s.data.warn_at), notify_warning: s.data.notify_warning, notify_over: s.data.notify_over, notify_reconnect: s.data.notify_reconnect ?? true });
    // Logos are a nicety: if they can't be read, payments simply show their category tile.
    setLogos(new Set((lg.data ?? []).map((x) => x.domain)));
    setLastSync(run.data?.last_synced_at ?? null);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const mine = ++loadId.current;
      if (supabase && userId && !demo) {
        await loadLive(supabase, () => mine !== loadId.current || demoNow.current);
        setLoadedAt((n) => n + 1);
      } else await loadSample(() => mine !== loadId.current);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [userId, demo, loadLive, loadSample]);

  // Demo mode is remembered on the phone, so it is still on after a restart.
  useEffect(() => {
    AsyncStorage.getItem(DEMO_KEY)
      .then((v) => {
        demoNow.current = v === 'true';
        setDemoState(demoNow.current);
      })
      .catch(() => {})
      .finally(() => setDemoChecked(true));
  }, []);

  // Tell the backend, so the sync job holds alerts while demo mode is on. This
  // repeats on the next launch if it failed (for instance, no signal).
  useEffect(() => {
    if (!supabase || !userId || !demoChecked) return;
    if (serverDemo.current === demo || (serverDemo.current === null && !demo)) return;
    const db = supabase;
    db.from('settings')
      .upsert({ user_id: userId, demo_mode: demo }, { onConflict: 'user_id' })
      .then(({ error: e }) => {
        if (!e) serverDemo.current = demo;
      });
  }, [userId, demo, demoChecked, loadedAt]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth
      .getSession()
      .then(({ data }) => setUserId(data.session?.user.id ?? null))
      .finally(() => setAuthChecked(true));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setUserId(session?.user.id ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);

  // First load waits for the saved sign-in and the demo flag, so live users never see sample data flash.
  useEffect(() => {
    if (!authChecked || !demoChecked) return;
    let cancelled = false;
    (async () => {
      await refresh();
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [authChecked, demoChecked, refresh]);

  // ---------- writes ----------

  const saveLocal = useCallback(async (patch: Partial<LocalState>) => {
    local.current = { ...local.current, ...patch };
    await AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(local.current));
  }, []);

  const live = source === 'live' ? supabase : null;

  const setBudget = useCallback<Store['setBudget']>(
    async (categoryId, amount) => {
      const next = categories.map((c) => (c.id === categoryId ? { ...c, monthly_budget: amount } : c));
      setCategories(next);
      if (live) await check(live.from('categories').update({ monthly_budget: amount }).eq('id', categoryId));
      else await saveLocal({ categories: next });
    },
    [categories, live, saveLocal],
  );

  const addCategory = useCallback<Store['addCategory']>(
    async ({ name, emoji, color, monthly_budget }) => {
      let id = slugify(name);
      const taken = new Set([...categories.map((c) => c.id), ...Object.keys(SYSTEM_CATEGORIES)]);
      for (let i = 2; taken.has(id); i++) id = `${slugify(name)}_${i}`;
      const cat: Category = {
        id,
        name: name.trim(),
        emoji,
        color,
        monthly_budget,
        spread_monthly: false,
        sort: Math.max(...categories.map((c) => c.sort), 0) + 1,
        builtin: false,
      };
      const next = [...categories, cat];
      setCategories(next);
      if (live && userId) await check(live.from('categories').insert({ ...cat, user_id: userId }));
      else await saveLocal({ categories: next });
      return cat;
    },
    [categories, live, userId, saveLocal],
  );

  const updateCategory = useCallback<Store['updateCategory']>(
    async (id, patch) => {
      const next = categories.map((c) => (c.id === id ? { ...c, ...patch } : c));
      setCategories(next);
      if (live) await check(live.from('categories').update(patch).eq('id', id));
      else await saveLocal({ categories: next });
    },
    [categories, live, saveLocal],
  );

  const deleteCategory = useCallback<Store['deleteCategory']>(
    async (id) => {
      const cat = categories.find((c) => c.id === id);
      if (!cat || id === 'other') return; // 'Other' is where deleted categories' transactions go
      const next = categories.filter((c) => c.id !== id);
      setCategories(next);
      setTransactions((ts) => ts.map((t) => (t.category_id === id ? { ...t, category_id: 'other' } : t)));
      setRules((rs) => rs.filter((r) => r.category_id !== id));
      if (live) {
        await check(live.from('transactions').update({ category_id: 'other' }).eq('category_id', id));
        await check(live.from('rules').delete().eq('category_id', id));
        await check(live.from('categories').delete().eq('id', id));
      } else {
        const overrides = { ...local.current.overrides };
        for (const t of transactions) if (t.category_id === id) overrides[t.id] = { ...overrides[t.id], category_id: 'other' };
        await saveLocal({ categories: next, rules: local.current.rules.filter((r) => r.category_id !== id), overrides });
      }
    },
    [categories, transactions, live, saveLocal],
  );

  const recategorise = useCallback<Store['recategorise']>(
    async (txnId, categoryId, remember) => {
      const txn = transactions.find((t) => t.id === txnId);
      if (!txn) return;
      const key = ruleKeyFor({ description: txn.description, merchant_name: txn.merchant, amount: txn.amount });
      // With "always", every transaction from this merchant moves too.
      const affected = new Set(
        remember && key
          ? transactions.filter((t) => `${t.merchant} ${t.description}`.toLowerCase().includes(key)).map((t) => t.id)
          : [],
      );
      affected.add(txnId);
      setTransactions((ts) => ts.map((t) => (affected.has(t.id) ? { ...t, category_id: categoryId, is_transfer: categoryId === 'transfer' } : t)));

      let nextRules = rules;
      if (remember && key) {
        nextRules = [...rules.filter((r) => r.match !== key), { id: `local_${Date.now()}`, match: key, category_id: categoryId }];
        setRules(nextRules);
      }
      if (live && userId) {
        await check(
          live
            .from('transactions')
            .update({ category_id: categoryId, category_locked: true, is_transfer: categoryId === 'transfer', transfer_locked: true })
            .in('id', [...affected]),
        );
        if (remember && key) await check(live.from('rules').upsert({ user_id: userId, match: key, category_id: categoryId }, { onConflict: 'user_id,match' }));
      } else {
        const overrides = { ...local.current.overrides };
        for (const id of affected) overrides[id] = { ...overrides[id], category_id: categoryId, is_transfer: categoryId === 'transfer' };
        await saveLocal({ overrides, rules: nextRules });
      }
    },
    [transactions, rules, live, userId, saveLocal],
  );

  const setTransfer = useCallback<Store['setTransfer']>(
    async (txnId, isTransfer, remember) => {
      const txn = transactions.find((t) => t.id === txnId);
      if (!txn) return;
      // "Always": same as moving it to Transfer with a rule, which also moves the payee's other payments.
      if (isTransfer && remember) return recategorise(txnId, 'transfer', true);

      const category_id = isTransfer ? 'transfer' : txn.amount > 0 ? 'income' : 'other';
      setTransactions((ts) => ts.map((t) => (t.id === txnId ? { ...t, is_transfer: isTransfer, category_id } : t)));

      // Stop treating this payee's payments as transfers.
      const key = ruleKeyFor({ description: txn.description, merchant_name: txn.merchant, amount: txn.amount });
      const drop = remember === false && key && rules.some((r) => r.match === key && r.category_id === 'transfer');
      const nextRules = drop ? rules.filter((r) => !(r.match === key && r.category_id === 'transfer')) : rules;
      if (drop) setRules(nextRules);

      if (live) {
        await check(live.from('transactions').update({ is_transfer: isTransfer, transfer_locked: true, category_id, category_locked: true }).eq('id', txnId));
        if (drop && userId) await check(live.from('rules').delete().eq('user_id', userId).eq('match', key).eq('category_id', 'transfer'));
      } else {
        const { overrides } = local.current;
        await saveLocal({ overrides: { ...overrides, [txnId]: { ...overrides[txnId], is_transfer: isTransfer, category_id } }, ...(drop ? { rules: nextRules } : {}) });
      }
    },
    [transactions, rules, live, userId, saveLocal, recategorise],
  );

  const setSpread = useCallback<Store['setSpread']>(
    async (txnId, months) => {
      setTransactions((ts) => ts.map((t) => (t.id === txnId ? { ...t, spread_months: months } : t)));
      if (live) {
        await check(live.from('transactions').update({ spread_months: months }).eq('id', txnId));
      } else {
        const { overrides } = local.current;
        await saveLocal({ overrides: { ...overrides, [txnId]: { ...overrides[txnId], spread_months: months } } });
      }
    },
    [live, saveLocal],
  );

  const updateSettings = useCallback<Store['updateSettings']>(
    async (patch) => {
      const next = { ...settings, ...patch };
      setSettings(next);
      if (live && userId) await check(live.from('settings').upsert({ user_id: userId, ...next }));
      else await saveLocal({ settings: next });
    },
    [settings, live, userId, saveLocal],
  );

  const saveRecurring = useCallback<Store['saveRecurring']>(
    async (setting) => {
      const next = [...recurring.filter((r) => r.key !== setting.key), setting];
      setRecurring(next);
      if (live && userId) await check(live.from('recurring_payments').upsert({ user_id: userId, ...setting }, { onConflict: 'user_id,key' }));
      else await saveLocal({ recurring: next });
    },
    [recurring, live, userId, saveLocal],
  );

  const removeRecurring = useCallback<Store['removeRecurring']>(
    async (key) => {
      const next = recurring.filter((r) => r.key !== key);
      setRecurring(next);
      if (live) await check(live.from('recurring_payments').delete().eq('key', key));
      else await saveLocal({ recurring: next });
    },
    [recurring, live, saveLocal],
  );

  const setDemo = useCallback<Store['setDemo']>(async (on) => {
    // Clear what's on screen first, so real figures never linger while the demo data loads.
    if (on) {
      setTransactions([]);
      setAccounts([]);
    }
    demoNow.current = on;
    setDemoState(on);
    await AsyncStorage.setItem(DEMO_KEY, String(on));
  }, []);

  const syncNow = useCallback(async () => {
    setSyncing(true);
    setError(null);
    try {
      if (live) {
        const { error: e } = await live.functions.invoke('sync', { body: { source: 'app' } });
        if (e) throw new Error(await functionErrorText(e));
      } else {
        await new Promise((r) => setTimeout(r, 900)); // sample mode: nothing to fetch
      }
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSyncing(false);
    }
  }, [live, refresh]);

  const value = useMemo<Store>(
    () => ({
      ready, source, demo, userId, categories, transactions, accounts, rules, settings, recurring, lastSync, syncing, error,
      setBudget, addCategory, updateCategory, deleteCategory, recategorise, setTransfer, setSpread, updateSettings, saveRecurring, removeRecurring, setDemo, syncNow, refresh,
    }),
    [ready, source, demo, userId, categories, transactions, accounts, rules, settings, recurring, lastSync, syncing, error,
      setBudget, addCategory, updateCategory, deleteCategory, recategorise, setTransfer, setSpread, updateSettings, saveRecurring, removeRecurring, setDemo, syncNow, refresh],
  );

  const merchantDomains = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of transactions) if (t.brand_domain) m.set(t.merchant.toLowerCase(), t.brand_domain);
    return m;
  }, [transactions]);

  return (
    <Ctx.Provider value={value}>
      <LogoCtx.Provider value={logos}>
        <DomainCtx.Provider value={merchantDomains}>{children}</DomainCtx.Provider>
      </LogoCtx.Provider>
    </Ctx.Provider>
  );
}

/**
 * Bring phone-saved data up to date: weekly budgets become monthly (× 52 ÷ 12),
 * and built-in categories still in the first design's colours and icons move
 * to the pastel look. Anything the user changed is left alone.
 */
function upgradeLocal(l: LocalState): LocalState {
  const categories = l.categories.map((c) => {
    let next = c;
    const old = (c as Category & { weekly_budget?: number | null }).weekly_budget;
    if (c.monthly_budget === undefined && old !== undefined) {
      const { weekly_budget: _drop, ...rest } = c as Category & { weekly_budget?: number | null };
      next = { ...rest, monthly_budget: old == null ? null : Math.round((old * 52) / 12) };
    }
    const first = OLD_BUILTIN_LOOK[c.id];
    const now = DEFAULT_CATEGORIES.find((d) => d.id === c.id);
    if (c.builtin && first && now) {
      if (next.color === first.color) next = { ...next, color: now.color };
      if (next.emoji === first.emoji) next = { ...next, emoji: now.emoji };
      if (c.id === 'eating_out' && next.name === 'Eating out') next = { ...next, name: 'Eating Out' };
      if (c.id === 'health' && next.color === '#8ECDE6') next = { ...next, color: now.color };
    }
    return next;
  });
  return { ...l, categories: withCar(categories) };
}

/** Add the built-in Car category, after Transport, for saved data from before it existed. */
function withCar(categories: Category[]): Category[] {
  if (categories.some((c) => c.id === 'car')) return categories;
  const car = DEFAULT_CATEGORIES.find((d) => d.id === 'car');
  const after = categories.find((c) => c.id === 'transport');
  if (!car || !after) return categories;
  const sort = after.sort + 1;
  return [...categories.map((c) => (c.sort > after.sort ? { ...c, sort: c.sort + 1 } : c)), { ...car, sort, monthly_budget: null }]
    .sort((a, b) => a.sort - b.sort);
}

/** The sync explains a refusal in its JSON body; show that, not "non-2xx status". */
async function functionErrorText(e: { message: string; context?: unknown }): Promise<string> {
  const res = e.context;
  if (res instanceof Response) {
    try {
      const body = await res.clone().json();
      if (body?.error) return String(body.error);
      if (body?.message) return `Sync ${res.status}: ${body.message}`;
    } catch {
      /* not JSON */
    }
    return `Sync failed (${res.status})`;
  }
  return e.message;
}

async function check(p: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await p;
  if (error) throw new Error(error.message);
}

function tidy(desc: string): string {
  return desc
    .toLowerCase()
    .replace(/\s+\d[\d\s*/-]*$/, '')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}
