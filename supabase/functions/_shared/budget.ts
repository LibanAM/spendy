// Budget maths, shared by the app (for display) and the sync job (for
// alerts), so both always agree.
//
// Budgets are monthly (calendar months). A week is a part of a month:
//  - everyday categories get the month's budget shared out by days, so a
//    7-day week in a 31-day month gets 7/31 of it;
//  - monthly bills (Bills, Subscriptions) count only against the month. A
//    week lists what was paid in it but gives them no weekly budget, so rent
//    never makes a week look over.
//  - a payment you've spread over several months counts one equal share in
//    each of them. In a week a share is listed with the bills, whatever its
//    category, so it never makes a week look over either.
// Everything is counted once, in the week it lands, so a month's weeks add up
// exactly to the month.

import { shareAmounts, shareDate, type Share } from './spread.ts';
import { daysBetween, daysInMonth, inRange, monthEnd, monthStart, type ISODate } from './week.ts';

export interface BudgetTxn {
  id: string;
  booking_date: ISODate;
  amount: number; // negative = money out
  category_id: string;
  is_transfer: boolean;
  /** Not taken out of the account yet. Counted in spending all the same. */
  pending?: boolean;
  /** Months to spread it over, counting the one it was paid in. Empty: not spread. */
  spread_months?: number | null;
}

/** A payment as the budgets count it: whole, or one month's share of one you've spread. */
export type Counted<T> = T & { share?: Share };

export interface BudgetCategory {
  id: string;
  name: string;
  /** Monthly bills: judged against the month only, never a week. */
  spread_monthly: boolean;
  /** Monthly budget in pounds, or null for no budget. */
  monthly_budget: number | null;
}

export interface CategoryPeriod {
  category_id: string;
  spent: number; // positive pounds
  /** The part of `spent` that is still pending (not cleared yet). */
  pending: number;
  budget: number | null;
  ratio: number | null; // spent / budget
  status: 'none' | 'ok' | 'warning' | 'over';
  txn_ids: string[];
  /** In a week: a monthly bill category, listed under bills paid, not budgeted. */
  monthly_only: boolean;
}

export interface PeriodSummary {
  kind: 'month' | 'week';
  from: ISODate;
  to: ISODate;
  money_in: number;
  /** Everything that really left your accounts in the period, bills included. */
  money_out: number;
  /** What counts as spending: money_out, but with only this period's share of a spread payment. */
  spent: number;
  /** In a week: spending on everyday categories. In a month: same as spent. */
  everyday_out: number;
  /** In a week: bills, subscriptions and spread shares. In a month: 0 (they're in the categories). */
  bills_out: number;
  /** The payments behind bills_out. */
  bill_ids: string[];
  /** Sum of the budgets that apply to this period. */
  total_budget: number;
  categories: CategoryPeriod[];
}

// Not spending: money in, moves between your own accounts, and money set aside.
export const NON_SPENDING = new Set(['income', 'transfer', 'savings', 'investments']);

/** Money out that counts as spending. */
export function isSpending(t: BudgetTxn): boolean {
  return t.amount < 0 && !t.is_transfer && !NON_SPENDING.has(t.category_id);
}

/** How many months a payment is spread over, or 0. Only spending can be spread. */
export function spreadOver(t: BudgetTxn): number {
  return isSpending(t) ? (t.spread_months ?? 0) : 0;
}

/**
 * What counts between two dates: ordinary payments on their own day, and in
 * place of a spread one, whichever of its shares land there (one a month).
 */
export function countedIn<T extends BudgetTxn>(txns: T[], from: ISODate, to: ISODate): Counted<T>[] {
  const out: Counted<T>[] = [];
  for (const t of txns) {
    const of = spreadOver(t);
    if (!of) {
      if (inRange(t.booking_date, from, to)) out.push(t);
      continue;
    }
    const { first, rest } = shareAmounts(-t.amount, of);
    for (let n = 1; n <= of; n++) {
      const date = shareDate(t.booking_date, n);
      if (inRange(date, from, to)) {
        out.push({ ...t, booking_date: date, amount: n === 1 ? -first : -rest, share: { n, of, total: -t.amount, paid: t.booking_date } });
      }
    }
  }
  return out;
}

/** A calendar month: budgets in full, everything counted when it lands. */
export function summariseMonth(
  start: ISODate,
  txns: BudgetTxn[],
  categories: BudgetCategory[],
  warnAt: number,
): PeriodSummary {
  const from = monthStart(start);
  return summarise('month', from, monthEnd(from), txns, categories, warnAt);
}

/** Part of a month, usually a Monday-to-Sunday week clipped to the month. */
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
  const share = kind === 'month' ? 1 : (daysBetween(from, to) + 1) / daysInMonth(from);
  const monthlyOnly = new Set(kind === 'week' ? categories.filter((c) => c.spread_monthly).map((c) => c.id) : []);

  let moneyIn = 0;
  let spentOut = 0;
  let billsOut = 0;
  const billIds: string[] = [];
  const byCat = new Map<string, { spent: number; pending: number; ids: string[] }>();

  for (const t of countedIn(txns, from, to)) {
    if (t.is_transfer || t.category_id === 'transfer') continue;
    if (t.amount > 0) {
      moneyIn += t.amount;
      continue;
    }
    if (NON_SPENDING.has(t.category_id)) continue;
    spentOut -= t.amount;
    if (kind === 'week' && (t.share || monthlyOnly.has(t.category_id))) {
      billsOut -= t.amount;
      billIds.push(t.id);
      if (!monthlyOnly.has(t.category_id)) continue; // an everyday category's share: with the bills, not in its week
    }
    const entry = byCat.get(t.category_id) ?? { spent: 0, pending: 0, ids: [] };
    entry.spent -= t.amount;
    if (t.pending) entry.pending -= t.amount;
    entry.ids.push(t.id);
    byCat.set(t.category_id, entry);
  }

  // Shares of spread payments come off the month's budget first. The weeks split what is left.
  const taken = new Map<string, number>();
  if (kind === 'week') {
    for (const t of countedIn(txns, monthStart(from), monthEnd(from))) {
      if (t.share) taken.set(t.category_id, (taken.get(t.category_id) ?? 0) - t.amount);
    }
  }

  let totalBudget = 0;
  const rows: CategoryPeriod[] = categories.map((c) => {
    const e = byCat.get(c.id) ?? { spent: 0, pending: 0, ids: [] };
    const spent = round2(e.spent);
    const pending = Math.min(spent, round2(e.pending));
    const only = monthlyOnly.has(c.id);
    const budget = only || c.monthly_budget == null ? null : round2(Math.max(0, c.monthly_budget - (taken.get(c.id) ?? 0)) * share);
    if (budget) totalBudget += budget;
    const ratio = budget ? spent / budget : null;
    let status: CategoryPeriod['status'] = 'none';
    if (ratio !== null) status = ratio > 1 ? 'over' : ratio >= warnAt ? 'warning' : 'ok';
    return { category_id: c.id, spent, pending, budget, ratio, status, txn_ids: e.ids, monthly_only: only };
  });

  return {
    kind,
    from,
    to,
    money_in: round2(moneyIn),
    money_out: round2(periodFlow(txns, from, to, 'out').reduce((a, t) => a - t.amount, 0)),
    spent: round2(spentOut),
    everyday_out: round2(spentOut - billsOut),
    bills_out: round2(billsOut),
    bill_ids: billIds,
    total_budget: round2(totalBudget),
    categories: rows,
  };
}

/**
 * The transactions behind a period's "money in" or "money out" total, newest
 * first. A spread payment is here in full, on the day it was paid, because
 * that is what left the account. The list always adds up to the figure shown.
 */
export function periodFlow<T extends BudgetTxn>(txns: T[], from: ISODate, to: ISODate, direction: 'in' | 'out'): T[] {
  return txns
    .filter((t) => {
      if (t.is_transfer || t.category_id === 'transfer') return false;
      if (!inRange(t.booking_date, from, to)) return false;
      return direction === 'in' ? t.amount > 0 : t.amount < 0 && !NON_SPENDING.has(t.category_id);
    })
    .sort((a, b) => (a.booking_date < b.booking_date ? 1 : a.booking_date > b.booking_date ? -1 : 0));
}

const TRANSFER_DAYS = 5;

/**
 * Transfers between your own accounts: an outflow and an equal inflow on a
 * different account within 5 days (a card repayment can take a few days to show
 * on the card). Returns the ids of both sides.
 */
export function detectTransfers(
  txns: { id: string; account_id: string; booking_date: ISODate; amount: number }[],
): Set<string> {
  const out = new Set<string>();
  const ins = txns.filter((t) => t.amount > 0);
  const used = new Set<string>();
  for (const o of txns) {
    if (o.amount >= 0) continue;
    // The closest in time wins, so two same-amount payments pair up with their own repayment.
    let match: (typeof txns)[number] | undefined;
    for (const i of ins) {
      if (used.has(i.id) || i.account_id === o.account_id || Math.abs(i.amount + o.amount) >= 0.005) continue;
      const gap = Math.abs(dayNum(i.booking_date) - dayNum(o.booking_date));
      if (gap <= TRANSFER_DAYS && (!match || gap < Math.abs(dayNum(match.booking_date) - dayNum(o.booking_date)))) match = i;
    }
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
