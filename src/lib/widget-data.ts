// What the home screen widget shows. The widget itself is only layout, so
// everything is worked out and formatted here, in the app.

import type { CategoryPeriod, PeriodSummary } from '@shared/budget';
import { addDays, daysBetween, monthEnd, monthStart, type ISODate } from '@shared/week';

import { days, money } from './money';
import type { Category } from './types';

export interface WidgetTop {
  emoji: string;
  name: string;
  /** "96%" */
  pct: string;
  /** Share of the budget used, 0 to 1. */
  ratio: number;
  /** warning and over are drawn in the alert colours; ok in the category's own colour. */
  tone: 'ok' | 'warning' | 'over';
  colour: string;
}

export interface WidgetProps {
  /** ok: money left. over: over budget. none: no budgets set yet. */
  mode: 'ok' | 'over' | 'none';
  label: string;
  /** "£585.71" */
  amount: string;
  /** Share of the month's budget used, 0 to 1. */
  ratio: number;
  line1: string;
  line2: string;
  /** The categories closest to their limit, fullest first. */
  top: WidgetTop[];
}

export const EMPTY_WIDGET: WidgetProps = {
  mode: 'none',
  label: 'Spendy',
  amount: 'No budgets yet',
  ratio: 0,
  line1: 'Set one in Budgets',
  line2: '',
  top: [],
};

/** Works out the widget's content from this month's summary, as on the month screen's top card. */
export function buildWidgetProps(s: PeriodSummary, categories: Category[], today: ISODate): WidgetProps {
  const budgeted = s.categories.filter((r) => r.budget != null);
  if (!s.total_budget) return EMPTY_WIDGET;

  const spent = budgeted.reduce((a, r) => a + r.spent, 0);
  const left = s.total_budget - spent;
  const daysLeft = daysBetween(today, monthEnd(monthStart(today))) + 1;
  const byId = new Map(categories.map((c) => [c.id, c]));

  // A budget of £0 has nothing to measure against, so it counts as empty.
  const used = (r: CategoryPeriod) => (r.budget ? r.spent / r.budget : 0);
  const top = budgeted
    .filter((r) => byId.has(r.category_id))
    .sort((a, b) => used(b) - used(a))
    .slice(0, 3)
    .map((r): WidgetTop => {
      const cat = byId.get(r.category_id)!;
      const ratio = used(r);
      return {
        emoji: cat.emoji,
        name: cat.name,
        pct: `${Math.round(ratio * 100)}%`,
        ratio: Math.min(1, ratio),
        tone: r.status === 'over' ? 'over' : r.status === 'warning' ? 'warning' : 'ok',
        colour: cat.color,
      };
    });

  const over = left < 0;
  return {
    mode: over ? 'over' : 'ok',
    label: over ? 'Over budget' : 'Left this month',
    amount: money(over ? -left : left),
    ratio: Math.min(1, spent / s.total_budget),
    line1: over ? `${money(spent)} of ${money(s.total_budget)}` : `${Math.round((spent / s.total_budget) * 100)}% used`,
    line2: `${days(daysLeft)} to go`,
    top,
  };
}

/**
 * One entry for now and one for each following midnight to the end of the
 * month, so "days to go" stays right on days you don't open the app.
 */
export function widgetTimeline(props: WidgetProps, today: ISODate, now: Date): { date: Date; props: WidgetProps }[] {
  const last = monthEnd(monthStart(today));
  const total = daysBetween(today, last) + 1;
  const entries = [{ date: now, props }];
  if (props.mode === 'none') return entries;
  for (let i = 1; i < total; i++) {
    const [y, m, d] = addDays(today, i).split('-').map(Number);
    entries.push({ date: new Date(y, m - 1, d), props: { ...props, line2: `${days(total - i)} to go` } });
  }
  return entries;
}
