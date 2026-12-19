import { useMemo } from 'react';

import { summariseWeek, type WeekSummary } from '@shared/budget';
import { addDays, todayLondon, weekStart } from '@shared/week';

import { useStore } from '@/lib/store';

export function useThisWeekStart() {
  return weekStart(todayLondon());
}

export function useWeekSummary(start: string): WeekSummary {
  const { transactions, categories, settings } = useStore();
  return useMemo(
    () => summariseWeek(start, transactions, categories, settings.warn_at),
    [start, transactions, categories, settings.warn_at],
  );
}

/** Spend per week for one category, oldest first, for the trend chart. */
export function useCategoryTrend(categoryId: string, endWeek: string, weeks = 6) {
  const { transactions, categories, settings } = useStore();
  return useMemo(() => {
    const out: { week_start: string; spent: number; budget: number | null }[] = [];
    for (let i = weeks - 1; i >= 0; i--) {
      const s = addDays(endWeek, -7 * i);
      const row = summariseWeek(s, transactions, categories, settings.warn_at).categories.find((c) => c.category_id === categoryId);
      out.push({ week_start: s, spent: row?.spent ?? 0, budget: row?.budget ?? null });
    }
    return out;
  }, [categoryId, endWeek, weeks, transactions, categories, settings.warn_at]);
}
