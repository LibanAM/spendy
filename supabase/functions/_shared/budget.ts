// Weekly budget maths, shared by the app (for display) and the sync job
// (for alerts), so both always agree.

import { addMonths, inRange, weekEnd, type ISODate } from './week.ts';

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
  /** Monthly bills: each payment is spread over the weeks of its month. */
  spread_monthly: boolean;
  /** Weekly budget in pounds, or null for no budget. */
  weekly_budget: number | null;
}

export interface CategoryWeek {
  category_id: string;
  spent: number; // positive pounds
  budget: number | null;
  ratio: number | null; // spent / budget
  status: 'none' | 'ok' | 'warning' | 'over';
  txn_ids: string[];
}

export interface WeekSummary {
  week_start: ISODate;
  week_end: ISODate;
  money_in: number;
  money_out: number;
  total_budget: number;
  categories: CategoryWeek[];
}

/** 12 months ÷ 52 weeks: share of a monthly payment that lands in one week. */
export const WEEKLY_SHARE_OF_MONTH = 12 / 52;

export const NON_SPENDING = new Set(['income', 'transfer']);

export function summariseWeek(
  start: ISODate,
  txns: BudgetTxn[],
  categories: BudgetCategory[],
  warnAt: number, // e.g. 0.8
): WeekSummary {
  const end = weekEnd(start);
  // A monthly bill counts in every week whose end falls within a month of it.
  const spreadFrom = addMonths(end, -1);

  let moneyIn = 0;
  let moneyOut = 0;
  const byCat = new Map<string, { spent: number; ids: string[] }>();
  const spread = new Set(categories.filter((c) => c.spread_monthly).map((c) => c.id));

  for (const t of txns) {
    if (t.is_transfer || t.category_id === 'transfer') continue;
    const thisWeek = inRange(t.booking_date, start, end);
    if (t.amount > 0) {
      if (thisWeek) moneyIn += t.amount;
      continue;
    }
    if (NON_SPENDING.has(t.category_id)) continue;

    let share = 0;
    if (spread.has(t.category_id)) {
      if (t.booking_date > spreadFrom && t.booking_date <= end) share = -t.amount * WEEKLY_SHARE_OF_MONTH;
    } else if (thisWeek) {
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
  const rows: CategoryWeek[] = categories.map((c) => {
    const e = byCat.get(c.id) ?? { spent: 0, ids: [] };
    const spent = round2(e.spent);
    const budget = c.weekly_budget;
    if (budget) totalBudget += budget;
    const ratio = budget ? spent / budget : null;
    let status: CategoryWeek['status'] = 'none';
    if (ratio !== null) status = ratio > 1 ? 'over' : ratio >= warnAt ? 'warning' : 'ok';
    return { category_id: c.id, spent, budget, ratio, status, txn_ids: e.ids };
  });

  return {
    week_start: start,
    week_end: end,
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
