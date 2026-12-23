import AsyncStorage from '@react-native-async-storage/async-storage';
import { act } from '@testing-library/react-native';
import { Text } from 'react-native';

import { useStore } from '@/lib/store';

import { flush, renderStore } from '../helpers';

jest.mock('@/lib/supabase', () => ({ supabase: null, isBackendConfigured: false }));

const LOCAL_KEY = 'spendy/local-v1';

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('useStore', () => {
  it('refuses to work outside the provider', async () => {
    const { render } = require('@testing-library/react-native');
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    function Bad() {
      useStore();
      return <Text>x</Text>;
    }
    await expect(render(<Bad />)).rejects.toThrow('useStore outside StoreProvider');
    spy.mockRestore();
  });
});

describe('store in sample mode', () => {
  it('loads sample data', async () => {
    const { store } = await renderStore();
    await flush();
    expect(store().ready).toBe(true);
    expect(store().source).toBe('sample');
    expect(store().transactions.length).toBeGreaterThan(50);
    expect(store().accounts).toHaveLength(4);
    expect(store().error).toBeNull();
  });

  it('sets a budget and remembers it on the phone', async () => {
    const { store } = await renderStore();
    await flush();
    await act(async () => { await store().setBudget('groceries', 123); });
    expect(store().categories.find((c) => c.id === 'groceries')!.monthly_budget).toBe(123);
    expect(JSON.parse((await AsyncStorage.getItem(LOCAL_KEY))!).categories.find((c: any) => c.id === 'groceries').monthly_budget).toBe(123);
  });

  it('adds categories with unique ids', async () => {
    const { store } = await renderStore();
    await flush();
    let a: any, b: any, c: any;
    await act(async () => { a = await store().addCategory({ name: ' Dog Food ', emoji: '🐶', color: '#000', monthly_budget: 20 }); });
    await act(async () => { b = await store().addCategory({ name: 'Dog Food', emoji: '🐶', color: '#000', monthly_budget: null }); });
    await act(async () => { c = await store().addCategory({ name: 'Income', emoji: '💷', color: '#000', monthly_budget: null }); });
    expect([a.id, b.id, c.id]).toEqual(['dog_food', 'dog_food_2', 'income_2']);
    expect(a.name).toBe('Dog Food');
    expect(a.sort).toBe(10);
    expect(store().categories).toHaveLength(13);
  });

  it('updates a category', async () => {
    const { store } = await renderStore();
    await flush();
    await act(async () => { await store().updateCategory('bills', { name: 'House' }); });
    expect(store().categories.find((c) => c.id === 'bills')!.name).toBe('House');
  });

  it('deletes a category, moving its payments to Other and dropping its rules', async () => {
    const { store } = await renderStore();
    await flush();
    const txn = store().transactions.find((t) => t.category_id === 'groceries')!;
    await act(async () => { await store().recategorise(txn.id, 'groceries', true); }); // makes a rule
    expect(store().rules.length).toBe(1);
    await act(async () => { await store().deleteCategory('groceries'); });
    expect(store().categories.some((c) => c.id === 'groceries')).toBe(false);
    expect(store().transactions.some((t) => t.category_id === 'groceries')).toBe(false);
    expect(store().rules).toHaveLength(0);
    // survives a restart
    const second = await renderStore();
    await flush();
    expect(second.store().categories.some((c) => c.id === 'groceries')).toBe(false);
    expect(second.store().transactions.find((t) => t.id === txn.id)!.category_id).toBe('other');
  });

  it('never deletes Other or a category that does not exist', async () => {
    const { store } = await renderStore();
    await flush();
    await act(async () => { await store().deleteCategory('other'); });
    await act(async () => { await store().deleteCategory('nope'); });
    expect(store().categories.some((c) => c.id === 'other')).toBe(true);
    expect(store().categories).toHaveLength(10);
  });

  it('recategorises one payment, or every payment from that merchant', async () => {
    const { store } = await renderStore();
    await flush();
    const tfl = store().transactions.filter((t) => t.merchant === 'TfL Travel');
    await act(async () => { await store().recategorise(tfl[0].id, 'shopping', false); });
    expect(store().transactions.find((t) => t.id === tfl[0].id)!.category_id).toBe('shopping');
    expect(store().transactions.find((t) => t.id === tfl[1].id)!.category_id).toBe('transport');
    await act(async () => { await store().recategorise(tfl[0].id, 'health', true); });
    expect(store().transactions.filter((t) => t.merchant === 'TfL Travel').every((t) => t.category_id === 'health')).toBe(true);
    expect(store().rules).toHaveLength(1);
    // Replaces the same rule rather than adding another.
    await act(async () => { await store().recategorise(tfl[0].id, 'bills', true); });
    expect(store().rules).toHaveLength(1);
    expect(store().rules[0].category_id).toBe('bills');
    // Moving to Transfer marks it as a transfer.
    await act(async () => { await store().recategorise(tfl[0].id, 'transfer', false); });
    expect(store().transactions.find((t) => t.id === tfl[0].id)!.is_transfer).toBe(true);
    // Unknown payment: nothing happens.
    await act(async () => { await store().recategorise('missing', 'bills', false); });
  });

  it('marks transfers on and off', async () => {
    const { store } = await renderStore();
    await flush();
    const out = store().transactions.find((t) => t.amount < 0 && !t.is_transfer)!;
    const inn = store().transactions.find((t) => t.amount > 0 && !t.is_transfer)!;
    await act(async () => { await store().setTransfer(out.id, true); });
    expect(store().transactions.find((t) => t.id === out.id)).toMatchObject({ is_transfer: true, category_id: 'transfer' });
    await act(async () => { await store().setTransfer(out.id, false); });
    expect(store().transactions.find((t) => t.id === out.id)!.category_id).toBe('other');
    await act(async () => { await store().setTransfer(inn.id, true); await store().setTransfer(inn.id, false); });
    expect(store().transactions.find((t) => t.id === inn.id)!.category_id).toBe('income');
    await act(async () => { await store().setTransfer('missing', true); });
  });

  it('keeps a rule when a payment is marked as a transfer "always", and drops it when switched off', async () => {
    const { store } = await renderStore();
    await flush();
    const out = store().transactions.find((t) => t.amount < 0 && !t.is_transfer)!;
    await act(async () => { await store().setTransfer(out.id, true, true); });
    expect(store().rules.some((r) => r.category_id === 'transfer')).toBe(true);
    expect(store().transactions.find((t) => t.id === out.id)).toMatchObject({ is_transfer: true, category_id: 'transfer' });
    await act(async () => { await store().setTransfer(out.id, true, false); });
    expect(store().rules.some((r) => r.category_id === 'transfer')).toBe(false);
    expect(store().transactions.find((t) => t.id === out.id)!.is_transfer).toBe(true);
  });

  it('remembers a spread payment, and keeps it when the payment is moved', async () => {
    const { store } = await renderStore();
    await flush();
    const id = store().transactions.find((t) => t.merchant === 'Thames Water')!.id;
    const now = (s = store()) => s.transactions.find((t) => t.id === id)!;
    await act(async () => { await store().setSpread(id, 12); });
    expect(now().spread_months).toBe(12);
    await act(async () => { await store().recategorise(id, 'other', false); });
    await act(async () => { await store().setTransfer(id, true); });
    await act(async () => { await store().setTransfer(id, false); });
    const restarted = await renderStore();
    await flush();
    expect(now(restarted.store())).toMatchObject({ category_id: 'other', is_transfer: false, spread_months: 12 });
    await act(async () => { await restarted.store().setSpread(id, null); });
    expect(now(restarted.store()).spread_months).toBeNull();
  });

  it('updates settings', async () => {
    const { store } = await renderStore();
    await flush();
    await act(async () => { await store().updateSettings({ warn_at: 0.5 }); });
    expect(store().settings).toEqual({ warn_at: 0.5, notify_warning: true, notify_over: true, notify_reconnect: true });
  });

  it('gives settings saved before the reconnect switch existed its default', async () => {
    await AsyncStorage.setItem(LOCAL_KEY, JSON.stringify({ settings: { warn_at: 0.6, notify_warning: false, notify_over: true } }));
    const { store } = await renderStore();
    await flush();
    expect(store().settings).toEqual({ warn_at: 0.6, notify_warning: false, notify_over: true, notify_reconnect: true });
  });

  it('saves what you say about repeating payments on the phone, replacing an earlier answer', async () => {
    const setting = { key: 'netflix', name: null, category_id: null, cadence: 'monthly' as const, amount: null, next_date: null, enabled: false, amount_mode: 'average' as const, manual: false };
    const { store } = await renderStore();
    await flush();
    expect(store().recurring).toEqual([]);
    await act(async () => { await store().saveRecurring(setting); });
    await act(async () => { await store().saveRecurring({ ...setting, enabled: true }); });
    await act(async () => { await store().saveRecurring({ ...setting, key: 'manual:1', manual: true }); });
    expect(store().recurring.map((r) => [r.key, r.enabled])).toEqual([['netflix', true], ['manual:1', false]]);
    expect(JSON.parse((await AsyncStorage.getItem(LOCAL_KEY))!).recurring).toHaveLength(2);
    await act(async () => { await store().removeRecurring('manual:1'); });
    expect(store().recurring.map((r) => r.key)).toEqual(['netflix']);
    expect(JSON.parse((await AsyncStorage.getItem(LOCAL_KEY))!).recurring).toHaveLength(1);
  });

  it('shows sample repeating payments, including savings and investments set aside', async () => {
    const { store } = await renderStore();
    await flush();
    const ids = new Set(store().transactions.map((t) => t.category_id));
    expect(ids.has('savings') && ids.has('investments')).toBe(true);
  });

  it('"syncs" by waiting a moment and reloading', async () => {
    jest.useFakeTimers();
    try {
      const { store } = await renderStore();
      await act(async () => { await jest.advanceTimersByTimeAsync(10); });
      let p!: Promise<void>;
      await act(async () => { p = store().syncNow(); });
      expect(store().syncing).toBe(true);
      await act(async () => { await jest.advanceTimersByTimeAsync(1000); await p; });
      expect(store().syncing).toBe(false);
      expect(store().error).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('reports errors from loading', async () => {
    // The first read is the demo-mode flag; the next ones are the saved data.
    jest.spyOn(AsyncStorage, 'getItem').mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('disk full')).mockRejectedValueOnce('plain string');
    const { store } = await renderStore();
    await flush();
    expect(store().error).toBe('disk full');
    expect(store().ready).toBe(true);
    await act(async () => { await store().refresh(); });
    expect(store().error).toBe('plain string');
    await act(async () => { await store().refresh(); });
    expect(store().error).toBeNull();
  });

  it('stops waiting for the first load if the screen goes away', async () => {
    const { unmount } = await renderStore();
    await unmount();
    await flush();
  });
});

describe('upgrading older saved data', () => {
  it('moves weekly budgets to monthly and first-design built-ins to the new look', async () => {
    await AsyncStorage.setItem(
      LOCAL_KEY,
      JSON.stringify({
        categories: [
          { id: 'groceries', name: 'Groceries', emoji: '🛒', color: '#0F6E64', weekly_budget: 70, spread_monthly: false, sort: 0, builtin: true },
          { id: 'eating_out', name: 'Eating out', emoji: '🍜', color: '#D97706', weekly_budget: null, spread_monthly: false, sort: 1, builtin: true },
          { id: 'health', name: 'Health', emoji: '💊', color: '#8ECDE6', monthly_budget: 65, spread_monthly: false, sort: 2, builtin: true },
          { id: 'transport', name: 'Transport', emoji: '🐴', color: '#123456', monthly_budget: 10, spread_monthly: false, sort: 3, builtin: true },
          { id: 'mine', name: 'Mine', emoji: '🐶', color: '#0F6E64', monthly_budget: 1, spread_monthly: false, sort: 4, builtin: false },
          { id: 'bills', name: 'Bills', emoji: '🧾', color: '#7C3AED', monthly_budget: 5, spread_monthly: true, sort: 5, builtin: true },
          { id: 'custom_builtin', name: 'X', emoji: '🧾', color: '#000', monthly_budget: 5, spread_monthly: true, sort: 6, builtin: true },
        ],
      }),
    );
    const { store } = await renderStore();
    await flush();
    const get = (id: string) => store().categories.find((c) => c.id === id)!;
    expect(get('groceries')).toMatchObject({ monthly_budget: 303, color: '#7CC4B2' });
    expect('weekly_budget' in get('groceries')).toBe(false);
    expect(get('eating_out')).toMatchObject({ monthly_budget: null, name: 'Eating Out', emoji: '🍽️', color: '#F4A77E' });
    expect(get('health').color).toBe('#B7D87C');
    expect(get('transport')).toMatchObject({ emoji: '🐴', color: '#123456' });
    expect(get('mine').color).toBe('#0F6E64'); // user-made categories are left alone
    expect(get('bills')).toMatchObject({ color: '#B3A6E0', emoji: '💡' });
    expect(get('custom_builtin').color).toBe('#000');
  });

  it('adds Car right after Transport, and leaves a Car you already made alone', async () => {
    await AsyncStorage.setItem(
      LOCAL_KEY,
      JSON.stringify({
        categories: [
          { id: 'transport', name: 'Transport', emoji: '🚌', color: '#8EB4E8', monthly_budget: 10, spread_monthly: false, sort: 0, builtin: true },
          { id: 'bills', name: 'Bills', emoji: '💡', color: '#B3A6E0', monthly_budget: 5, spread_monthly: true, sort: 1, builtin: true },
        ],
      }),
    );
    const first = await renderStore();
    await flush();
    expect(first.store().categories.map((c) => [c.id, c.sort])).toEqual([['transport', 0], ['car', 1], ['bills', 2]]);
    expect(first.store().categories[1]).toMatchObject({ name: 'Car', emoji: '🚗', builtin: true, monthly_budget: null });
    await first.unmount();

    await AsyncStorage.setItem(
      LOCAL_KEY,
      JSON.stringify({
        categories: [
          { id: 'transport', name: 'Transport', emoji: '🚌', color: '#8EB4E8', monthly_budget: 10, spread_monthly: false, sort: 0, builtin: true },
          { id: 'car', name: 'My motor', emoji: '🏎️', color: '#111', monthly_budget: 99, spread_monthly: false, sort: 1, builtin: false },
        ],
      }),
    );
    const second = await renderStore();
    await flush();
    expect(second.store().categories.filter((c) => c.id === 'car')).toEqual([expect.objectContaining({ name: 'My motor', monthly_budget: 99 })]);
    await second.unmount();

    // No Transport to put it after: nothing is added.
    await AsyncStorage.setItem(
      LOCAL_KEY,
      JSON.stringify({ categories: [{ id: 'bills', name: 'Bills', emoji: '💡', color: '#B3A6E0', monthly_budget: 5, spread_monthly: true, sort: 0, builtin: true }] }),
    );
    const third = await renderStore();
    await flush();
    expect(third.store().categories.map((c) => c.id)).toEqual(['bills']);
  });
});

describe('leaving early', () => {
  it('does not mark ready if the provider is gone before the first load ends', async () => {
    let release!: (v: string | null) => void;
    jest.spyOn(AsyncStorage, 'getItem').mockReturnValueOnce(new Promise((r) => { release = r; }));
    const { store, unmount } = await renderStore();
    await unmount();
    await act(async () => { release(null); await Promise.resolve(); });
    expect(store().ready).toBe(false);
  });
});
