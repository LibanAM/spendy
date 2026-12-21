import { renderHook } from '@testing-library/react-native';
import { type ReactNode } from 'react';

import { useCategoryTrend, useMonthSummary, useThisMonthStart, useWeekSummary, useWeeksOfMonth } from '@/hooks/use-period';
import { StoreProvider } from '@/lib/store';
import { todayLondon } from '@shared/week';

import { flush } from '../helpers';

jest.mock('@/lib/supabase', () => ({ supabase: null, isBackendConfigured: false }));

const wrapper = ({ children }: { children: ReactNode }) => <StoreProvider>{children}</StoreProvider>;

describe('period hooks', () => {
  it('summarise the sample data', async () => {
    const start = (await renderHook(() => useThisMonthStart())).result.current;
    expect(start).toBe(todayLondon().slice(0, 8) + '01');
    const month = await renderHook(() => useMonthSummary(start), { wrapper });
    const weeks = await renderHook(() => useWeeksOfMonth(start), { wrapper });
    const week = await renderHook(() => useWeekSummary(start, start), { wrapper });
    const trend = await renderHook(() => useCategoryTrend('groceries', start), { wrapper });
    const missing = await renderHook(() => useCategoryTrend('nope', start, 2), { wrapper });
    await flush();
    expect(month.result.current.kind).toBe('month');
    expect(weeks.result.current.length).toBeGreaterThanOrEqual(4);
    expect(week.result.current.from).toBe(start);
    expect(trend.result.current).toHaveLength(6);
    expect(trend.result.current[5].month).toBe(start);
    expect(trend.result.current.some((m) => m.spent > 0 && m.budget !== null)).toBe(true);
    expect(missing.result.current).toEqual([
      { month: expect.any(String), spent: 0, budget: null },
      { month: start, spent: 0, budget: null },
    ]);
  });
});
