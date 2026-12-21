// Budget maths, shared by the app (for display) and the sync job (for
// alerts), so both always agree.
//
// Budgets are monthly (calendar months). A week's budget is the month's
// budget shared out by days: a 7-day week in a 31-day month gets 7/31 of it.

import { addMonths, daysBetween, daysInMonth, inRange, monthEnd, monthStart, type ISODate } from './week.ts';

export interface BudgetTxn {
  id: string;
  booking_date: ISODate;
  amount: number; // negative = money out
  category_id: string;
  is_transfer: boolean;
}

export interface BudgetCategory {
  id: string;
  name: string;
  /** Monthly bills: in a week's view, each payment is spread over its month. */
  spread_monthly: boolean;
  /** Monthly budget in pounds, or null for no budget. */
  monthly_budget: number | null;
}

export interface CategoryPeriod {
  category_id: string;
  spent: number; // positive pounds
  budget: number | null;
  ratio: number | null; // spent / budget
  status: 'none' | 'ok' | 'warning' | 'over';
  txn_ids: string[];
}

export interface PeriodSummary {
  kind: 'month' | 'week';
  from: ISODate;
  to: ISODate;
  money_in: number;
  money_out: number;
  total_budget: number;
  categories: CategoryPeriod[];
}

/** Average days in a month, for spreading a monthly bill over a week. */
export const AVG_MONTH_DAYS = 365.25 / 12;

export const NON_SPENDING = new Set(['income', 'transfer']);

/** A calendar month: budgets in full, every payment counted when it lands. */
export function summariseMonth(
  start: ISODate,
  txns: BudgetTxn[],
  categories: BudgetCategory[],
  warnAt: number,
): PeriodSummary {
  const from = monthStart(start);
  return summarise('month', from, monthEnd(from), txns, categories, warnAt);
}

/**
 * Part of a month (usually a Monday-to-Sunday week, clipped to the month).
 * Budgets are the month's share by days. Monthly bills are spread, so the
 * week the rent goes out doesn't look like an overspend.
 */
export function summariseWeek(
  from: ISODate,
  to: ISODate,
  txns: BudgetTxn[],
  categories: BudgetCategory[],
  warnAt: number,
): PeriodSummary {
  return summarise('week', from, to, txns, categories, warnAt);
}

function summarise(
  kind: 'month' | 'week',
  from: ISODate,
  to: ISODate,
  txns: BudgetTxn[],
  categories: BudgetCategory[],
  warnAt: number,
): PeriodSummary {
  const days = daysBetween(from, to) + 1;
  const budgetShare = kind === 'month' ? 1 : days / daysInMonth(from);
  const spreadShare = days / AVG_MONTH_DAYS;
  // In a week, a monthly bill counts if it went out within a month of the week's end.
  const spreadFrom = addMonths(to, -1);
  const spread = new Set(kind === 'week' ? categories.filter((c) => c.spread_monthly).map((c) => c.id) : []);

  let moneyIn = 0;
  let moneyOut = 0;
  const byCat = new Map<string, { spent: number; ids: string[] }>();

  for (const t of txns) {
    if (t.is_transfer || t.category_id === 'transfer') continue;
    const inside = inRange(t.booking_date, from, to);
    if (t.amount > 0) {
      if (inside) moneyIn += t.amount;
      continue;
    }
    if (NON_SPENDING.has(t.category_id)) continue;

    let share = 0;
    if (spread.has(t.category_id)) {
      if (t.booking_date > spreadFrom && t.booking_date <= to) share = -t.amount * spreadShare;
    } else if (inside) {
      share = -t.amount;
    }
    if (share === 0) continue;
    const entry = byCat.get(t.category_id) ?? { spent: 0, ids: [] };
    entry.spent += share;
    entry.ids.push(t.id);
    byCat.set(t.category_id, entry);
    moneyOut += share;
  }

  let totalBudget = 0;
  const rows: CategoryPeriod[] = categories.map((c) => {
    const e = byCat.get(c.id) ?? { spent: 0, ids: [] };
    const spent = round2(e.spent);
    const budget = c.monthly_budget == null ? null : round2(c.monthly_budget * budgetShare);
    if (budget) totalBudget += budget;
    const ratio = budget ? spent / budget : null;
    let status: CategoryPeriod['status'] = 'none';
    if (ratio !== null) status = ratio > 1 ? 'over' : ratio >= warnAt ? 'warning' : 'ok';
    return { category_id: c.id, spent, budget, ratio, status, txn_ids: e.ids };
  });

  return {
    kind,
    from,
    to,
    money_in: round2(moneyIn),
    money_out: round2(moneyOut),
    total_budget: round2(totalBudget),
    categories: rows,
  };
}

/**
 * Transfers between your own accounts: an outflow and an equal inflow on a
 * different account within 2 days. Returns the ids of both sides.
 */
export function detectTransfers(
  txns: { id: string; account_id: string; booking_date: ISODate; amount: number }[],
): Set<string> {
  const out = new Set<string>();
  const ins = txns.filter((t) => t.amount > 0);
  const used = new Set<string>();
  for (const o of txns) {
    if (o.amount >= 0) continue;
    const match = ins.find(
      (i) =>
        !used.has(i.id) &&
        i.account_id !== o.account_id &&
        Math.abs(i.amount + o.amount) < 0.005 &&
        Math.abs(dayNum(i.booking_date) - dayNum(o.booking_date)) <= 2,
    );
    if (match) {
      used.add(match.id);
      out.add(o.id);
      out.add(match.id);
    }
  }
  return out;
}

function dayNum(d: ISODate): number {
  return Date.parse(d + 'T00:00:00Z') / 86_400_000;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
