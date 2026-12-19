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

export function weekLabel(start: string, end: string): string {
  return `${shortFmt.format(new Date(start + 'T00:00:00Z'))} – ${shortFmt.format(new Date(end + 'T00:00:00Z'))}`;
}
