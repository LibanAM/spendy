import { act } from '@testing-library/react-native';

import { fakeSupabase, flush, renderStore, type FakeSupabase } from '../helpers';

let mockFake: FakeSupabase;
jest.mock('@/lib/supabase', () => ({ get supabase() { return mockFake.client; }, isBackendConfigured: true }));

const cat = (id: string, extra = {}) => ({ id, name: id, emoji: 'x', color: '#000', monthly_budget: '10.50', spread_monthly: false, sort: 0, builtin: false, ...extra });
const txn = (id: string, extra = {}) => ({
  id, account_id: 'a', booking_date: '2026-12-01', amount: '-4.50', description: 'COSTA 1234', counterparty: null, merchant_name: null,
  category_id: 'eating_out', is_transfer: false, pending: false, brand_domain: null, ...extra,
});

function seed() {
  mockFake = fakeSupabase();
  mockFake.tables = {
    categories: { data: [cat('eating_out'), cat('other', { monthly_budget: null }), cat('mine')] },
    transactions: {
      data: [
        txn('t1'),
        txn('t2', { merchant_name: 'Costa', description: 'COSTA 99' }),
        txn('t3', { counterparty: 'Mr Smith', description: 'x' }),
        txn('t4', { description: '', amount: '5' }),
      ],
    },
    // The newest-sync lookup reads the same table with maybeSingle(); an array that also carries the field serves both.
    accounts: { data: Object.assign([{ id: 'a', institution: 'Lloyds', balance: '12.30' }, { id: 'b', institution: 'Monzo', balance: null }], { last_synced_at: '2026-12-20T10:00:00Z' }) },
    rules: { data: [{ id: 'r', match: 'costa', category_id: 'eating_out' }] },
    settings: { data: { warn_at: '0.7', notify_warning: false, notify_over: true } },
  };
}
beforeEach(seed);

const calls = (table: string, method: string) => mockFake.log.filter((l) => l[0] === table && l[1] === method);

describe('store in live mode', () => {
  it('loads everything from Supabase', async () => {
    const { store } = await renderStore();
    await flush();
    const s = store();
    expect(s.source).toBe('live');
    expect(s.userId).toBe('user-1');
    expect(s.categories.map((c) => c.monthly_budget)).toEqual([10.5, null, 10.5]);
    expect(s.transactions.map((t) => t.merchant)).toEqual(['Costa', 'Costa', 'Mr Smith', '']);
    expect(s.transactions[0].amount).toBe(-4.5);
    expect(s.accounts.map((a) => a.balance)).toEqual([12.3, null]);
    expect(s.rules).toHaveLength(1);
    expect(s.settings).toEqual({ warn_at: 0.7, notify_warning: false, notify_over: true, notify_reconnect: true });
    expect(s.lastSync).toBe('2026-12-20T10:00:00Z');
  });

  it('reads every payment, however many, and from before the last six months', async () => {
    const { store } = await renderStore();
    await flush();
    expect(calls('transactions', 'gte')).toHaveLength(0); // no cut-off date
    expect(calls('transactions', 'range')[0].slice(2)).toEqual([0, 999]);
    expect(store().transactions).toHaveLength(4);
  });

  it('still shows payments when the shop logos cannot be read', async () => {
    mockFake.tables.merchant_logos = { error: { message: 'no logos today' } };
    const { store } = await renderStore();
    await flush();
    expect(store().transactions).toHaveLength(4);
    expect(store().error).toBeNull();
  });

  it('copes with empty tables and no saved settings', async () => {
    mockFake.tables = { categories: {}, transactions: {}, accounts: {}, rules: {}, settings: {}, recurring_payments: {} };
    const { store } = await renderStore();
    await flush();
    expect(store().categories).toEqual([]);
    expect(store().transactions).toEqual([]);
    expect(store().accounts).toEqual([]);
    expect(store().rules).toEqual([]);
    expect(store().settings.warn_at).toBe(0.8);
    expect(store().lastSync).toBeNull();
  });

  it('reads the reconnect reminders switch, on unless it was turned off', async () => {
    mockFake.tables.settings = { data: { warn_at: '0.8', notify_warning: true, notify_over: true, notify_reconnect: false } };
    const { store } = await renderStore();
    await flush();
    expect(store().settings.notify_reconnect).toBe(false);
  });

  it('shows the first load error', async () => {
    mockFake.tables.categories = { error: { message: 'rls says no' } };
    const { store } = await renderStore();
    await flush();
    expect(store().error).toBe('rls says no');
    expect(store().ready).toBe(true);
  });

  it('falls back to sample data when nobody is signed in, and follows sign-in and sign-out', async () => {
    mockFake.session = null;
    const { store, unmount } = await renderStore();
    await flush();
    expect(store().source).toBe('sample');
    await act(async () => { mockFake.authListeners[0]('SIGNED_IN', { user: { id: 'u2' } }); });
    await flush();
    expect(store().userId).toBe('u2');
    await act(async () => { mockFake.authListeners[0]('SIGNED_OUT', null); });
    await flush();
    expect(store().userId).toBeNull();
    await unmount();
    expect(mockFake.unsubscribe).toHaveBeenCalled();
  });

  it('writes budgets, categories and settings to the backend', async () => {
    const { store } = await renderStore();
    await flush();
    await act(async () => { await store().setBudget('mine', 5); });
    expect(calls('categories', 'update')[0][2]).toEqual({ monthly_budget: 5 });
    await act(async () => { await store().updateCategory('mine', { name: 'New' }); });
    expect(calls('categories', 'update')[1][2]).toEqual({ name: 'New' });
    await act(async () => { await store().addCategory({ name: 'Pets', emoji: '🐶', color: '#111', monthly_budget: 1 }); });
    expect(calls('categories', 'insert')[0][2]).toMatchObject({ id: 'pets', user_id: 'user-1' });
    await act(async () => { await store().updateSettings({ warn_at: 0.9 }); });
    expect(calls('settings', 'upsert')[0][2]).toMatchObject({ user_id: 'user-1', warn_at: 0.9 });
  });

  it('loads, saves and removes what you say about repeating payments', async () => {
    mockFake.tables.recurring_payments = {
      data: [{ key: 'netflix', name: null, category_id: null, cadence: 'monthly', amount: '12.50', next_date: null, enabled: false, amount_mode: 'fixed', manual: false },
        { key: 'manual:1', name: 'ISA', category_id: 'investments', cadence: 'monthly', amount: null, next_date: '2026-12-29', enabled: true, amount_mode: 'fixed', manual: true }],
    };
    const { store } = await renderStore();
    await flush();
    expect(store().recurring.map((r) => r.amount)).toEqual([12.5, null]);
    const setting = { ...store().recurring[0], enabled: true };
    await act(async () => { await store().saveRecurring(setting); });
    expect(calls('recurring_payments', 'upsert')[0][2]).toMatchObject({ user_id: 'user-1', key: 'netflix', enabled: true });
    expect(calls('recurring_payments', 'upsert')[0][3]).toEqual({ onConflict: 'user_id,key' });
    await act(async () => { await store().removeRecurring('manual:1'); });
    expect(calls('recurring_payments', 'delete')).toHaveLength(1);
    expect(calls('recurring_payments', 'eq')[0].slice(2)).toEqual(['key', 'manual:1']);
    expect(store().recurring.map((r) => r.key)).toEqual(['netflix']);
  });

  it('shows the first load error from the repeating payments table', async () => {
    mockFake.tables.recurring_payments = { error: { message: 'no table' } };
    const { store } = await renderStore();
    await flush();
    expect(store().error).toBe('no table');
  });

  it('throws when a write fails', async () => {
    const { store } = await renderStore();
    await flush();
    mockFake.tables.categories = { error: { message: 'nope' } };
    await act(async () => { await expect(store().setBudget('mine', 5)).rejects.toThrow('nope'); });
  });

  it('deletes a category in the backend, moving payments to Other', async () => {
    const { store } = await renderStore();
    await flush();
    await act(async () => { await store().deleteCategory('mine'); });
    expect(calls('transactions', 'update')[0][2]).toEqual({ category_id: 'other' });
    expect(calls('rules', 'delete')).toHaveLength(1);
    expect(calls('categories', 'delete')).toHaveLength(1);
  });

  it('recategorises in the backend, and saves a rule when asked', async () => {
    const { store } = await renderStore();
    await flush();
    await act(async () => { await store().recategorise('t3', 'mine', false); });
    expect(calls('transactions', 'update')[0][2]).toMatchObject({ category_id: 'mine', category_locked: true, is_transfer: false });
    expect(calls('rules', 'upsert')).toHaveLength(0);
    await act(async () => { await store().recategorise('t3', 'mine', true); });
    expect(calls('rules', 'upsert')[0][2]).toMatchObject({ user_id: 'user-1', match: 'mr smith', category_id: 'mine' });
    // Nothing to match on (blank merchant and description): only that payment moves, no rule.
    await act(async () => { await store().recategorise('t4', 'mine', true); });
    expect(calls('rules', 'upsert')).toHaveLength(1);
  });

  it('spreads a payment in the backend, and stops', async () => {
    const { store } = await renderStore();
    await flush();
    await act(async () => { await store().setSpread('t1', 12); });
    expect(store().transactions.find((t) => t.id === 't1')!.spread_months).toBe(12);
    await act(async () => { await store().setSpread('t1', null); });
    expect(calls('transactions', 'update').map((l) => l[2])).toEqual([{ spread_months: 12 }, { spread_months: null }]);
    expect(calls('transactions', 'eq').map((l) => l.slice(2))).toEqual([['id', 't1'], ['id', 't1']]);
  });

  it('asks for every payment you have spread, however old, without listing one twice', async () => {
    mockFake.tables.transactions = { data: [txn('new', { spread_months: 12 }), txn('old', { booking_date: '2026-02-01', spread_months: 24 })] };
    const { store } = await renderStore();
    await flush();
    expect(calls('transactions', 'not')[0].slice(2)).toEqual(['spread_months', 'is', null]);
    expect(store().transactions.map((t) => [t.id, t.spread_months])).toEqual([['new', 12], ['old', 24]]);
  });

  it('marks a transfer in the backend', async () => {
    const { store } = await renderStore();
    await flush();
    await act(async () => { await store().setTransfer('t1', true); });
    expect(calls('transactions', 'update')[0][2]).toMatchObject({ is_transfer: true, category_id: 'transfer' });
  });

  it('saves a transfer rule when asked, and removes it again', async () => {
    const { store } = await renderStore();
    await flush();
    await act(async () => { await store().setTransfer('t3', true, true); });
    expect(calls('rules', 'upsert')[0][2]).toMatchObject({ user_id: 'user-1', match: 'mr smith', category_id: 'transfer' });
    await act(async () => { await store().setTransfer('t3', false, false); });
    expect(calls('rules', 'delete')).toHaveLength(1);
  });

  describe('sync', () => {
    it('runs the sync function and reloads', async () => {
      const { store } = await renderStore();
      await flush();
      await act(async () => { await store().syncNow(); });
      expect(mockFake.invoke).toHaveBeenCalledWith('sync', { body: { source: 'app' } });
      expect(store().error).toBeNull();
    });

    const failWith = async (error: unknown) => {
      mockFake.invoke.mockResolvedValue({ error });
      const { store } = await renderStore();
      await flush();
      await act(async () => { await store().syncNow(); });
      return store().error;
    };
    const response = (status: number, body: string) => ({ message: 'non-2xx', context: new Response(body, { status }) });

    it('explains a refusal from its body', async () => {
      expect(await failWith(response(403, '{"error":"Not the owner"}'))).toBe('Not the owner');
      expect(await failWith(response(500, '{"message":"boom"}'))).toBe('Sync 500: boom');
      expect(await failWith(response(502, '{}'))).toBe('Sync failed (502)');
      expect(await failWith(response(502, 'not json'))).toBe('Sync failed (502)');
    });
    it('uses the plain message when there is no response', async () => {
      expect(await failWith({ message: 'offline' })).toBe('offline');
    });
    it('stringifies non-Error failures', async () => {
      mockFake.invoke.mockRejectedValue('weird');
      const { store } = await renderStore();
      await flush();
      await act(async () => { await store().syncNow(); });
      expect(store().error).toBe('weird');
    });
  });
});
