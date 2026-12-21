import { useMemo } from 'react';

import { summariseMonth, summariseWeek, type PeriodSummary } from '@shared/budget';
import { addMonths, monthStart, todayLondon, weeksOfMonth } from '@shared/week';

import { useStore } from '@/lib/store';

export function useThisMonthStart() {
  return monthStart(todayLondon());
}

export function useMonthSummary(start: string): PeriodSummary {
  const { transactions, categories, settings } = useStore();
  return useMemo(
    () => summariseMonth(start, transactions, categories, settings.warn_at),
    [start, transactions, categories, settings.warn_at],
  );
}

/** The month's Monday-to-Sunday weeks (clipped to the month), each summarised. */
export function useWeeksOfMonth(start: string): PeriodSummary[] {
  const { transactions, categories, settings } = useStore();
  return useMemo(
    () => weeksOfMonth(start).map((w) => summariseWeek(w.from, w.to, transactions, categories, settings.warn_at)),
    [start, transactions, categories, settings.warn_at],
  );
}

export function useWeekSummary(from: string, to: string): PeriodSummary {
  const { transactions, categories, settings } = useStore();
  return useMemo(
    () => summariseWeek(from, to, transactions, categories, settings.warn_at),
    [from, to, transactions, categories, settings.warn_at],
  );
}

/** Spend per month for one category, oldest first, for the trend chart. */
export function useCategoryTrend(categoryId: string, endMonth: string, months = 6) {
  const { transactions, categories, settings } = useStore();
  return useMemo(() => {
    const out: { month: string; spent: number; budget: number | null }[] = [];
    for (let i = months - 1; i >= 0; i--) {
      const m = addMonths(monthStart(endMonth), -i);
      const row = summariseMonth(m, transactions, categories, settings.warn_at).categories.find((c) => c.category_id === categoryId);
      out.push({ month: m, spent: row?.spent ?? 0, budget: row?.budget ?? null });
    }
    return out;
  }, [categoryId, endMonth, months, transactions, categories, settings.warn_at]);
}
