import { act, renderHook } from '@testing-library/react-native';
import { type ReactNode } from 'react';

import { useRecurringItems, useUpcoming } from '@/hooks/use-upcoming';
import { useStore, StoreProvider } from '@/lib/store';

import { flush } from '../helpers';

jest.mock('@/lib/supabase', () => ({ supabase: null, isBackendConfigured: false }));

// Today is Mon 21 Dec 2026 (see jest.setup.tsx).
const wrapper = ({ children }: { children: ReactNode }) => <StoreProvider>{children}</StoreProvider>;

describe('repeating payment hooks', () => {
  it('spot the sample bills, subscriptions, savings and investments', async () => {
    const r = await renderHook(() => useRecurringItems(), { wrapper });
    await flush();
    const names = r.result.current.map((i) => i.name);
    expect(names).toEqual(expect.arrayContaining(['Rent', 'Netflix', 'Vanguard ISA', 'Monzo Holiday Pot', 'Admiral Insurance']));
    expect(names).not.toContain('Salary'); // money in
    expect(names).not.toContain('To Monzo'); // a transfer
  });

  it('forecast what is still due this month and where the budgets end up', async () => {
    const r = await renderHook(() => useUpcoming('2026-12-01'), { wrapper });
    await flush();
    const f = r.result.current;
    expect(f.upcoming.map((u) => [u.name, u.date])).toEqual([
      ['PureGym', '2026-12-22'], ['Monzo Holiday Pot', '2026-12-26'], ['iCloud+', '2026-12-27'], ['Vanguard ISA', '2026-12-27'], ['Admiral Insurance', '2026-12-28'],
    ]);
    expect(f.totals).toEqual({ total: 463.98, spending: 113.98, set_aside: 350 });
    const bills = f.byCategory.find((x) => x.category_id === 'bills')!;
    expect([bills.due, bills.forecast, bills.over]).toEqual([86, 1023.4, 48.4]);
    expect(f.paid.list.map((p) => p.name)).toContain('Rent');
    expect(f.paid.total).toBeGreaterThan(900);
  });

  it('look at the whole of next month, and find nothing left in a past one', async () => {
    const next = await renderHook(() => useUpcoming('2027-01-01'), { wrapper });
    const past = await renderHook(() => useUpcoming('2026-11-01'), { wrapper });
    await flush();
    expect(next.result.current.upcoming.length).toBeGreaterThanOrEqual(13);
    expect(next.result.current.upcoming[0].date >= '2027-01-01').toBe(true);
    expect(past.result.current.upcoming).toEqual([]);
    expect(past.result.current.byCategory).toEqual([]);
  });

  it('leave out payments you switched off', async () => {
    const r = await renderHook(() => ({ f: useUpcoming('2026-12-01'), s: useStore() }), { wrapper });
    await flush();
    const gym = r.result.current.f.items.find((i) => i.name === 'PureGym')!;
    await act(async () => {
      await r.result.current.s.saveRecurring({ key: gym.key, name: null, category_id: null, cadence: 'monthly', amount: null, next_date: null, enabled: false, amount_mode: 'average', manual: false });
    });
    expect(r.result.current.f.upcoming.map((u) => u.name)).not.toContain('PureGym');
  });
});
