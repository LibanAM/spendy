// Week helpers. A budgeting week runs Monday to Sunday, in UK local dates.
// Dates are handled as 'YYYY-MM-DD' strings so time zones never shift a
// transaction into the wrong week.

export type ISODate = string; // 'YYYY-MM-DD'

function toUTC(d: ISODate): Date {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

function fromUTC(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: ISODate, days: number): ISODate {
  const x = toUTC(d);
  x.setUTCDate(x.getUTCDate() + days);
  return fromUTC(x);
}

export function addMonths(d: ISODate, months: number): ISODate {
  const x = toUTC(d);
  x.setUTCMonth(x.getUTCMonth() + months);
  return fromUTC(x);
}

/** Monday of the week containing `d`. */
export function weekStart(d: ISODate): ISODate {
  const x = toUTC(d);
  const dow = (x.getUTCDay() + 6) % 7; // Mon=0 … Sun=6
  x.setUTCDate(x.getUTCDate() - dow);
  return fromUTC(x);
}

export function weekEnd(start: ISODate): ISODate {
  return addDays(start, 6);
}

export function inRange(d: ISODate, from: ISODate, to: ISODate): boolean {
  return d >= from && d <= to;
}

/** Today's date in London, as 'YYYY-MM-DD'. */
export function todayLondon(now: Date = new Date()): ISODate {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** The hour of the day (0 to 23) in London. */
export function londonHour(now: Date = new Date()): number {
  const hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23' }).format(now);
  return Number(hour);
}

export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / 86_400_000);
}

/** First day of the calendar month containing `d`. */
export function monthStart(d: ISODate): ISODate {
  return d.slice(0, 8) + '01';
}

/** Last day of the month that starts on `start`. */
export function monthEnd(start: ISODate): ISODate {
  return addDays(addMonths(monthStart(start), 1), -1);
}

export function daysInMonth(d: ISODate): number {
  const s = monthStart(d);
  return daysBetween(s, monthEnd(s)) + 1;
}

/**
 * The Monday-to-Sunday weeks of a month, clipped to the month so they add up
 * to it exactly. The first and last can be shorter than 7 days.
 */
export function weeksOfMonth(start: ISODate): { from: ISODate; to: ISODate }[] {
  const first = monthStart(start);
  const last = monthEnd(first);
  const out: { from: ISODate; to: ISODate }[] = [];
  for (let mon = weekStart(first); mon <= last; mon = addDays(mon, 7)) {
    const from = mon < first ? first : mon;
    const sun = addDays(mon, 6);
    out.push({ from, to: sun > last ? last : sun });
  }
  return out;
}
