// Recurring payments: spotted from bank history, then forecast forward.
// Shared by the app (Upcoming screens) so every figure comes from one place.
//
//  - A repeating payment is found when a bill, subscription, saving or
//    investment has been paid at least 3 months in a row, about a month apart,
//    for a similar amount. (Anything else can be added by hand.)
//  - Amounts that vary (energy) are forecast from the last 3 payments.
//  - Savings and investments are set aside, not spending, so they are totalled
//    separately and never count against a budget.

import { addDays, addMonths, daysBetween, daysInMonth, monthStart, type ISODate } from './week.ts';

export type Cadence = 'weekly' | 'monthly' | 'yearly' | 'once';
export type AmountMode = 'average' | 'last' | 'fixed';

export interface RecurringTxn {
  id: string;
  booking_date: ISODate;
  amount: number; // negative = money out
  category_id: string;
  is_transfer: boolean;
  merchant: string;
  description: string;
  spread_months?: number | null;
}

/** What the user said about a repeating payment (or added by hand). */
export interface RecurringSetting {
  /** The merchant key for a spotted payment, or "manual:<id>" for one added by hand. */
  key: string;
  name: string | null;
  category_id: string | null;
  cadence: Cadence;
  /** Fixed amount: for a hand-added payment, or when amount_mode is 'fixed'. */
  amount: number | null;
  /** The next payment, for a hand-added payment. */
  next_date: ISODate | null;
  /** False = "this isn't a repeating payment" (or switched off): left out of the forecast. */
  enabled: boolean;
  amount_mode: AmountMode;
  manual: boolean;
}

export interface RecurringItem {
  key: string;
  name: string;
  category_id: string;
  cadence: Cadence;
  manual: boolean;
  enabled: boolean;
  amount_mode: AmountMode;
  /** The amount the forecast uses, in positive pounds. */
  amount: number;
  /** True when past payments differ, so the amount is an estimate. */
  varies: boolean;
  min: number;
  max: number;
  /** Day of the month it usually lands on. */
  day: number;
  /** The next payment for a hand-added one; the latest payment for a spotted one. */
  anchor: ISODate;
  /** Past payments, newest first. */
  history: { id: string; date: ISODate; amount: number }[];
}

export interface Upcoming {
  key: string;
  name: string;
  category_id: string;
  date: ISODate;
  amount: number;
  approx: boolean;
  /** Due a few days ago and not seen yet: shown as due today. */
  late: boolean;
}

/** Only these are looked for automatically; everyday spending is never forecast. */
export const AUTO_CATEGORIES = new Set(['bills', 'subscriptions', 'savings', 'investments']);
/** Set aside, not spent. */
export const SET_ASIDE = new Set(['savings', 'investments']);

const MIN_PAYMENTS = 3;
const GAP_MIN = 24;
const GAP_MAX = 38;
const STALE_DAYS = 45;
const MAX_SPREAD = 0.5;
const VARIES_OVER = 0.02;
const LATE_DAYS = 4;
const PAID_WITHIN: Record<Cadence, number> = { weekly: 2, monthly: 10, yearly: 10, once: 10 };

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** The same merchant keeps the same key: lower case, reference numbers dropped. */
export function merchantKey(t: { merchant: string; description: string }): string {
  return (t.merchant || t.description)
    .toLowerCase()
    .replace(/\s+\d[\d\s*/-]*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

/** The date in `month` (any date in it) on `day`, kept inside short months. */
function dayIn(month: ISODate, day: number): ISODate {
  return monthStart(month).slice(0, 8) + String(Math.min(day, daysInMonth(month))).padStart(2, '0');
}

export function detectRecurring(txns: RecurringTxn[], today: ISODate, settings: RecurringSetting[]): RecurringItem[] {
  const byKey = groupByMerchant(txns);
  const saved = new Map(settings.map((s) => [s.key, s]));
  const items: RecurringItem[] = [];

  for (const [key, list] of byKey) {
    const spotted = spot(list, today);
    if (!spotted) continue;
    const s = saved.get(key);
    const amounts = spotted.amounts;
    const last = amounts[0];
    const average = round2(amounts.slice(0, 3).reduce((a, b) => a + b, 0) / 3);
    const mode = s?.amount_mode ?? 'average';
    const amount = mode === 'fixed' && s?.amount != null ? s.amount : mode === 'last' ? last : average;
    items.push({
      key,
      name: s?.name || list[0].merchant || list[0].description,
      category_id: s?.category_id || list[0].category_id,
      cadence: 'monthly',
      manual: false,
      enabled: s?.enabled ?? true,
      amount_mode: mode,
      amount,
      varies: spotted.varies,
      min: Math.min(...amounts),
      max: Math.max(...amounts),
      day: spotted.day,
      anchor: list[0].booking_date,
      history: history(list),
    });
  }

  for (const s of settings) {
    if (!s.manual || !s.next_date) continue;
    const nameKey = merchantKey({ merchant: s.name ?? '', description: '' });
    const matched = nameKey ? txns.filter((t) => t.amount < 0 && merchantKey(t).includes(nameKey)) : [];
    const amount = s.amount ?? 0;
    items.push({
      key: s.key,
      name: s.name ?? '',
      category_id: s.category_id ?? 'other',
      cadence: s.cadence,
      manual: true,
      enabled: s.enabled,
      amount_mode: 'fixed',
      amount,
      varies: false,
      min: amount,
      max: amount,
      day: Number(s.next_date.slice(8)),
      anchor: s.next_date,
      history: history(matched.sort((a, b) => (a.booking_date < b.booking_date ? 1 : -1))),
    });
  }
  return items.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

function history(list: RecurringTxn[]): RecurringItem['history'] {
  return list.slice(0, 12).map((t) => ({ id: t.id, date: t.booking_date, amount: -t.amount }));
}

/** Out-going payments grouped by merchant, each group newest first. */
function groupByMerchant(txns: RecurringTxn[]): Map<string, RecurringTxn[]> {
  const out = new Map<string, RecurringTxn[]>();
  for (const t of [...txns].sort((a, b) => (a.booking_date < b.booking_date ? 1 : a.booking_date > b.booking_date ? -1 : 0))) {
    if (t.amount >= 0 || t.is_transfer) continue;
    if (t.spread_months) continue; // covers several months, so it isn't part of a monthly pattern
    const key = merchantKey(t);
    if (!key) continue;
    out.set(key, [...(out.get(key) ?? []), t]);
  }
  return out;
}

/** Is this merchant's history a monthly pattern? List is newest first. */
function spot(list: RecurringTxn[], today: ISODate): { amounts: number[]; varies: boolean; day: number } | null {
  if (!AUTO_CATEGORIES.has(list[0].category_id)) return null;
  const recent = list.slice(0, 6);
  if (recent.length < MIN_PAYMENTS) return null;
  if (daysBetween(recent[0].booking_date, today) > STALE_DAYS) return null;
  for (let i = 0; i + 1 < recent.length; i++) {
    const gap = daysBetween(recent[i + 1].booking_date, recent[i].booking_date);
    if (gap < GAP_MIN || gap > GAP_MAX) return null;
  }
  const amounts = recent.map((t) => -t.amount);
  const mid = median(amounts);
  const spread = (Math.max(...amounts) - Math.min(...amounts)) / mid;
  if (spread > MAX_SPREAD) return null;
  const day = median(recent.slice(0, 3).map((t) => Number(t.booking_date.slice(8))));
  return { amounts, varies: spread > VARIES_OVER, day };
}

/** Every date the item is expected between from and to (a little wider, so edges can be checked). */
function expectedDates(item: RecurringItem, from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  if (item.cadence === 'once') return item.anchor >= from && item.anchor <= to ? [item.anchor] : [];
  if (item.cadence === 'weekly') {
    let d = item.anchor;
    while (d < addDays(from, -LATE_DAYS)) d = addDays(d, 7);
    for (; d <= to; d = addDays(d, 7)) out.push(d);
    return out;
  }
  if (item.cadence === 'yearly') {
    for (let y = 0; y < 60; y++) {
      const d = dayIn(addMonths(monthStart(item.anchor), 12 * y), item.day);
      if (d > to) break;
      if (d >= addDays(from, -LATE_DAYS)) out.push(d);
    }
    return out;
  }
  for (let m = monthStart(addMonths(from, -1)); m <= to; m = addMonths(m, 1)) {
    const d = dayIn(m, item.day);
    const notYet = item.manual && d < item.anchor;
    if (!notYet) out.push(d);
  }
  return out;
}

/**
 * The payments still to come between from and to, soonest first. A payment
 * already seen in the bank feed near its date is skipped, and one that is a
 * few days late is shown as due today.
 */
export function upcomingPayments(items: RecurringItem[], from: ISODate, to: ISODate, today: ISODate): Upcoming[] {
  const out: Upcoming[] = [];
  for (const item of items) {
    if (!item.enabled) continue;
    const within = PAID_WITHIN[item.cadence];
    for (const expected of expectedDates(item, from, to)) {
      if (item.history.some((h) => Math.abs(daysBetween(h.date, expected)) <= within)) continue;
      const late = expected < today;
      if (late && daysBetween(expected, today) > LATE_DAYS) continue;
      const date = late ? today : expected;
      if (date < from || date > to) continue;
      out.push({
        key: item.key,
        name: item.name,
        category_id: item.category_id,
        date,
        amount: item.amount,
        approx: item.varies && item.amount_mode !== 'fixed',
        late,
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

export function forecastTotals(up: Upcoming[]): { total: number; spending: number; set_aside: number } {
  let spending = 0;
  let setAside = 0;
  for (const u of up) {
    if (SET_ASIDE.has(u.category_id)) setAside += u.amount;
    else spending += u.amount;
  }
  return { total: round2(spending + setAside), spending: round2(spending), set_aside: round2(setAside) };
}

export interface CategoryForecast {
  category_id: string;
  spent: number;
  due: number;
  forecast: number;
  budget: number;
  /** Pounds over budget by the end of the period (0 if within). */
  over: number;
}

/** Budgeted categories with payments still due, and where they will end up. */
export function forecastByCategory(
  rows: { category_id: string; spent: number; budget: number | null }[],
  up: Upcoming[],
): CategoryForecast[] {
  const out: CategoryForecast[] = [];
  for (const r of rows) {
    const due = round2(up.filter((u) => u.category_id === r.category_id).reduce((a, u) => a + u.amount, 0));
    if (!due || !r.budget) continue;
    const forecast = round2(r.spent + due);
    out.push({ category_id: r.category_id, spent: r.spent, due, forecast, budget: r.budget, over: Math.max(0, round2(forecast - r.budget)) });
  }
  return out;
}
