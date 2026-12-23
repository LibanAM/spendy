// Splitting one big payment, like yearly insurance, into equal monthly shares.
// Which totals use the shares is decided in budget.ts.

import { addMonths, monthStart, type ISODate } from './week.ts';

export const SPREAD_MIN = 2;
export const SPREAD_MAX = 60;

/** One month's share of a payment. */
export interface Share {
  /** 1 in the month it was paid, 2 in the next, and so on. */
  n: number;
  /** How many months it is spread over. */
  of: number;
  /** The whole payment, in positive pounds. */
  total: number;
  /** The day it really left the account. */
  paid: ISODate;
}

/** Equal shares of a total, to the penny. Any odd pennies go on the first one. */
export function shareAmounts(total: number, months: number): { first: number; rest: number } {
  const pence = Math.round(total * 100);
  const rest = Math.floor(pence / months);
  return { first: (pence - rest * (months - 1)) / 100, rest: rest / 100 };
}

/** The day a share counts: the day it was paid, then the 1st of each month after. */
export function shareDate(paid: ISODate, n: number): ISODate {
  return n === 1 ? paid : addMonths(monthStart(paid), n - 1);
}
