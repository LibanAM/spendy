import AsyncStorage from '@react-native-async-storage/async-storage';
import { act } from '@testing-library/react-native';

import { fakeSupabase, flush, renderStore, type FakeSupabase } from '../helpers';

let mockFake: FakeSupabase;
jest.mock('@/lib/supabase', () => ({ get supabase() { return mockFake.client; }, isBackendConfigured: true }));

const DEMO_KEY = 'spendy/demo-v1';
const REAL = { id: 'real1', account_id: 'a', booking_date: '2026-12-01', amount: '-4.50', description: 'COSTA', counterparty: null, merchant_name: 'Real Cafe', category_id: 'eating_out', is_transfer: false, pending: false, brand_domain: null };

function seed(settings: object | null = { warn_at: '0.8', notify_warning: true, notify_over: true, demo_mode: false }) {
  mockFake = fakeSupabase();
  mockFake.tables = {
    categories: { data: [{ id: 'eating_out', name: 'Eating Out', emoji: 'x', color: '#000', monthly_budget: '10', spread_monthly: false, sort: 0, builtin: true }] },
    transactions: { data: [REAL] },
    accounts: { data: [{ id: 'a', institution: 'Real Bank', balance: '99.00' }] },
    rules: { data: [] },
    settings: { data: settings },
  };
}
const settingsWrites = () => mockFake.log.filter((l) => l[0] === 'settings' && l[1] === 'upsert');

beforeEach(async () => {
  await AsyncStorage.clear();
  seed();
});

describe('demo mode', () => {
  it('is off by default, and shows your own data when signed in', async () => {
    const { store } = await renderStore();
    await flush();
    expect(store().demo).toBe(false);
    expect(store().source).toBe('live');
    expect(store().transactions.map((t) => t.merchant)).toEqual(['Real Cafe']);
    expect(settingsWrites()).toHaveLength(0);
  });

  it('swaps in the made-up data, even though you are signed in, and swaps back', async () => {
    const { store } = await renderStore();
    await flush();
    await act(async () => { await store().setDemo(true); });
    await flush();
    expect(store().demo).toBe(true);
    expect(store().source).toBe('sample');
    expect(store().userId).toBe('user-1');
    expect(store().accounts.map((a) => a.institution)).not.toContain('Real Bank');
    expect(store().transactions.length).toBeGreaterThan(50);
    expect(store().transactions.some((t) => t.merchant === 'Real Cafe')).toBe(false);

    await act(async () => { await store().setDemo(false); });
    await flush();
    expect(store().source).toBe('live');
    expect(store().transactions.map((t) => t.merchant)).toEqual(['Real Cafe']);
    expect(store().accounts.map((a) => a.institution)).toEqual(['Real Bank']);
  });

  it('never shows real transactions while the demo data loads', async () => {
    const { store } = await renderStore();
    await flush();
    await act(async () => { await store().setDemo(true); });
    expect(store().transactions.some((t) => t.merchant === 'Real Cafe')).toBe(false);
    expect(store().accounts.some((a) => a.institution === 'Real Bank')).toBe(false);
  });

  it('tells the backend, so alerts are held, and when it is switched off again', async () => {
    const { store } = await renderStore();
    await flush();
    await act(async () => { await store().setDemo(true); });
    await flush();
    expect(settingsWrites().map((l) => l[2])).toEqual([{ user_id: 'user-1', demo_mode: true }]);
    expect(settingsWrites()[0][3]).toEqual({ onConflict: 'user_id' });
    await act(async () => { await store().setDemo(false); });
    await flush();
    expect(settingsWrites().map((l) => l[2])).toEqual([{ user_id: 'user-1', demo_mode: true }, { user_id: 'user-1', demo_mode: false }]);
  });

  it('stays on after the app is closed and reopened', async () => {
    const first = await renderStore();
    await flush();
    await act(async () => { await first.store().setDemo(true); });
    expect(await AsyncStorage.getItem(DEMO_KEY)).toBe('true');
    await first.unmount();

    const second = await renderStore();
    await flush();
    expect(second.store().demo).toBe(true);
    expect(second.store().source).toBe('sample');
    expect(second.store().transactions.some((t) => t.merchant === 'Real Cafe')).toBe(false);
  });

  it('never loads your real data on the way to the demo', async () => {
    await AsyncStorage.setItem(DEMO_KEY, 'true');
    const { store } = await renderStore();
    await flush();
    expect(mockFake.log.some((l) => l[0] === 'transactions')).toBe(false);
    expect(store().ready).toBe(true);
  });

  it('turns the backend flag off if an earlier switch-off never reached it', async () => {
    seed({ warn_at: '0.8', notify_warning: true, notify_over: true, demo_mode: true });
    const { store } = await renderStore();
    await flush();
    expect(store().demo).toBe(false);
    expect(settingsWrites().map((l) => l[2])).toEqual([{ user_id: 'user-1', demo_mode: false }]);
  });

  it('keeps edits made in demo mode away from your real data', async () => {
    const { store } = await renderStore();
    await flush();
    await act(async () => { await store().setDemo(true); });
    await flush();
    mockFake.log.length = 0;
    await act(async () => { await store().setBudget('groceries', 999); });
    await act(async () => { await store().addCategory({ name: 'Pets', emoji: '🐶', color: '#000', monthly_budget: 5 }); });
    const bill = store().transactions.find((t) => t.merchant === 'Council Tax')!;
    await act(async () => { await store().setSpread(bill.id, 12); });
    expect(mockFake.log.filter((l) => l[1] === 'update' || l[1] === 'insert')).toEqual([]);
    expect(store().categories.find((c) => c.id === 'groceries')!.monthly_budget).toBe(999);
    expect(store().transactions.find((t) => t.id === bill.id)!.spread_months).toBe(12);
  });

  it('does nothing harmful when there is no backend', async () => {
    mockFake = { ...fakeSupabase(), client: null } as unknown as FakeSupabase;
    const { store } = await renderStore();
    await flush();
    await act(async () => { await store().setDemo(true); });
    await flush();
    expect(store().source).toBe('sample');
  });

  it('keeps trying to tell the backend when the first attempt fails', async () => {
    const orig = mockFake.client.from;
    mockFake.client.from = (t: string) => {
      const q = orig(t);
      return t === 'settings' ? new Proxy(q, { get: (target, p) => (p === 'upsert' ? () => Promise.resolve({ error: { message: 'offline' } }) : target[p]) }) : q;
    };
    const first = await renderStore();
    await flush();
    await act(async () => { await first.store().setDemo(true); });
    await flush();
    await first.unmount();
    // Next launch: demo is still on and the backend still doesn't know, so it tries again, and this time it works.
    seed();
    const second = await renderStore();
    await flush();
    expect(second.store().demo).toBe(true);
    expect(settingsWrites().map((l) => l[2])).toEqual([{ user_id: 'user-1', demo_mode: true }]);
  });

  it('ignores a load that finishes after demo mode was switched on', async () => {
    const orig = mockFake.client.from;
    mockFake.client.from = (t: string) => {
      const q = orig(t);
      if (t !== 'categories') return q;
      // Every step of the query returns a version that answers 60ms late.
      const slow = (inner: any): any =>
        new Proxy(inner, {
          get: (target, p) => {
            if (p === 'then') return (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => new Promise((r) => setTimeout(r, 60)).then(() => target.then(res, rej));
            return (...a: unknown[]) => slow(target[p](...a));
          },
        });
      return slow(q);
    };
    const { store } = await renderStore();
    await flush(); // the real load has started and is waiting
    await act(async () => { await store().setDemo(true); });
    await act(async () => { await new Promise((r) => setTimeout(r, 120)); });
    expect(store().ready).toBe(true);
    expect(store().source).toBe('sample');
    expect(store().transactions.some((t) => t.merchant === 'Real Cafe')).toBe(false);
  });

  it('carries on without demo mode if the saved flag cannot be read', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk full'));
    const { store } = await renderStore();
    await flush();
    expect(store().demo).toBe(false);
    expect(store().ready).toBe(true);
    expect(store().source).toBe('live');
  });

  it('only uses the newest of two loads at once', async () => {
    await AsyncStorage.setItem(DEMO_KEY, 'true');
    const { store } = await renderStore();
    await flush();
    await act(async () => { await Promise.all([store().refresh(), store().refresh()]); });
    expect(store().error).toBeNull();
    expect(store().transactions.length).toBeGreaterThan(50);
  });
});
