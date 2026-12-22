import { useMemo } from 'react';

import { summariseMonth } from '@shared/budget';
import {
  detectRecurring, forecastByCategory, forecastTotals, upcomingPayments, type RecurringItem,
} from '@shared/recurring';
import { monthEnd, monthStart, todayLondon } from '@shared/week';

import { useStore } from '@/lib/store';

/** Repeating payments spotted in your history (plus the ones you added), whether or not they are switched on. */
export function useRecurringItems(): RecurringItem[] {
  const { transactions, recurring } = useStore();
  return useMemo(
    () => detectRecurring(transactions, todayLondon(), recurring),
    [transactions, recurring],
  );
}

/**
 * What is still to come in a month: the payments, their totals, and where each
 * budgeted category will end up. For the current month only what is left of it
 * counts; a past month has nothing to come.
 */
export function useUpcoming(start: string) {
  const { transactions, categories, settings } = useStore();
  const items = useRecurringItems();
  return useMemo(() => {
    const today = todayLondon();
    const from = start > today ? start : today;
    const to = monthEnd(start);
    const upcoming = from > to ? [] : upcomingPayments(items, from, to, today);
    const month = summariseMonth(start, transactions, categories, settings.warn_at);
    const byCategory = forecastByCategory(month.categories, upcoming);
    const seen = items
      .filter((i) => i.enabled)
      .flatMap((i) => i.history.filter((h) => monthStart(h.date) === monthStart(start)).map((h) => ({ ...h, key: i.key, name: i.name, category_id: i.category_id })))
      .sort((a, b) => b.date.localeCompare(a.date));
    return {
      items,
      upcoming,
      totals: forecastTotals(upcoming),
      byCategory,
      paid: { list: seen, total: Math.round(seen.reduce((a, h) => a + h.amount, 0) * 100) / 100 },
    };
  }, [items, start, transactions, categories, settings.warn_at]);
}
