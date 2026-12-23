// When a pending payment clears, the bank's final entry arrives with an id of its
// own and nothing that links it to the pending one. So anything you chose by hand
// on the pending one (its category, that it's a transfer, spreading it over months)
// has to be moved across, by finding the new entry that looks like the same payment.

import { haystack, ruleKeyFor } from './categorise.ts';
import { daysBetween, type ISODate } from './week.ts';

/** How far apart the two dates can be, and how long choices wait for a final entry that is late. */
export const CLEARS_WITHIN_DAYS = 10;
/** A payment in another currency can settle a little above or below its pending amount. */
const AMOUNT_DRIFT = 0.05;

/** What the bank says about a payment, as far as recognising it goes. */
export interface BankEntry {
  id: string;
  booking_date: ISODate;
  amount: number;
  description: string;
  counterparty: string | null;
  merchant_name: string | null;
}

/** A payment you made choices on while it was pending, now off the bank's pending list. */
export interface PendingChoice extends BankEntry {
  category_id: string;
  category_locked: boolean;
  is_transfer: boolean;
  transfer_locked: boolean;
  spread_months: number | null;
  /** It left the list in this very sync, so its final entry is most likely among the new ones. */
  just_gone: boolean;
}

// Words about how a payment was made, not who it went to.
const FILLER = new Set(
  'and bank card com contactless credit debit direct for from gbr limited ltd mastercard online payment paypal pending plc pos purchase ref the transfer visa www'.split(' '),
);

function payeeWords(t: BankEntry): string[] {
  return haystack(t).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && /[a-z]/.test(w) && !FILLER.has(w));
}

/** The pending and final names often differ a little ("Admiral", "ADMIRAL INS CARDIFF"), so one word in common will do. */
function samePayee(a: BankEntry, b: BankEntry): boolean {
  if (ruleKeyFor(a) === ruleKeyFor(b)) return true;
  const words = new Set(payeeWords(a));
  return payeeWords(b).some((w) => words.has(w));
}

const daysApart = (a: BankEntry, b: BankEntry) => Math.abs(daysBetween(a.booking_date, b.booking_date));
const sameAmount = (a: BankEntry, b: BankEntry) => Math.abs(a.amount - b.amount) < 0.005;

/**
 * Finds the entries, among those new to us, that choices should move to. Returns
 * entry id → choice. Each is used once: the surest match first, then the closest date.
 */
export function matchCleared(choices: PendingChoice[], arrivals: BankEntry[]): Map<string, PendingChoice> {
  const pairs: { choice: PendingChoice; id: string; rank: number; gap: number }[] = [];
  for (const choice of choices) {
    const near = arrivals.filter((a) => a.id === choice.id || daysApart(choice, a) <= CLEARS_WITHIN_DAYS);
    const onlyOne = near.filter((a) => sameAmount(choice, a)).length === 1;
    for (const a of near) {
      const rank = howSure(choice, a, onlyOne);
      if (rank !== null) pairs.push({ choice, id: a.id, rank, gap: daysApart(choice, a) });
    }
  }
  pairs.sort((x, y) => x.rank - y.rank || x.gap - y.gap);
  const out = new Map<string, PendingChoice>();
  const used = new Set<string>();
  for (const { choice, id } of pairs) {
    if (used.has(choice.id) || out.has(id)) continue;
    used.add(choice.id);
    out.set(id, choice);
  }
  return out;
}

/** 0 is certain, 3 only likely, and null means it isn't the same payment. */
function howSure(c: PendingChoice, a: BankEntry, onlyOneForThatAmount: boolean): number | null {
  if (a.id === c.id) return 0; // still pending: the bank left it off its list for a while
  if (samePayee(c, a)) {
    if (sameAmount(c, a)) return 1;
    return Math.abs(a.amount - c.amount) <= Math.abs(c.amount) * AMOUNT_DRIFT ? 3 : null;
  }
  // Another name, but it took the pending one's place in the same sync, to the penny.
  return c.just_gone && onlyOneForThatAmount && sameAmount(c, a) ? 2 : null;
}
