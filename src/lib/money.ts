const gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
const gbp0 = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });

export function money(n: number, opts: { whole?: boolean } = {}): string {
  return (opts.whole ? gbp0 : gbp).format(n);
}

export function signedMoney(n: number): string {
  return (n > 0 ? '+' : n < 0 ? '−' : '') + gbp.format(Math.abs(n));
}

export function parseMoney(s: string): number | null {
  const n = Number(s.replace(/[£,\s]/g, ''));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const shortFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function dayLabel(iso: string): string {
  return dayFmt.format(new Date(iso + 'T00:00:00Z'));
}

/** "28 Dec" */
export function shortDate(iso: string): string {
  return shortFmt.format(new Date(iso + 'T00:00:00Z'));
}

export function weekLabel(start: string, end: string): string {
  return `${shortFmt.format(new Date(start + 'T00:00:00Z'))} – ${shortFmt.format(new Date(end + 'T00:00:00Z'))}`;
}

const monthFmt = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthShort = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });
const dayNum = new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: 'UTC' });

/** "December 2026" */
export function monthLabel(start: string): string {
  return monthFmt.format(new Date(start + 'T00:00:00Z'));
}

/** "Dec" */
export function monthShortLabel(start: string): string {
  return monthShort.format(new Date(start + 'T00:00:00Z'));
}

/** "14 – 20 Dec" for a range inside one month. */
export function rangeLabel(from: string, to: string): string {
  const f = new Date(from + 'T00:00:00Z');
  const t = new Date(to + 'T00:00:00Z');
  return from === to ? `${dayNum.format(f)} ${monthShort.format(f)}` : `${dayNum.format(f)} – ${dayNum.format(t)} ${monthShort.format(t)}`;
}

const monthOnly = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' });
const weekdayShort = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' });

/** "December" */
export function monthName(start: string): string {
  return monthOnly.format(new Date(start + 'T00:00:00Z'));
}

/** "Mon" */
export function weekdayLabel(iso: string): string {
  return weekdayShort.format(new Date(iso + 'T00:00:00Z'));
}

/** "1 day" / "11 days" */
export function days(n: number): string {
  return `${n} ${n === 1 ? 'day' : 'days'}`;
}

/** "29/12/2026" (or "29-12-2026") as '2026-12-29', or null if it isn't a real date. */
export function parseDate(s: string): string | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

/** 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th ... 21st */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix}`;
}
