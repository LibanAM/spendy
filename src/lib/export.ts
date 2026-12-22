// Spreadsheet export: pick the transactions in a range and turn them into a
// CSV file that Numbers, Excel and Google Sheets open directly.

import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { addMonths, monthEnd, monthStart, type ISODate } from '@shared/week';

import { monthLabel, monthShortLabel } from './money';
import type { Account, Category, Transaction } from './types';

export type ExportRange = 'month' | 'quarter' | 'year' | 'all';

export const EXPORT_RANGES: { key: ExportRange; label: string }[] = [
  { key: 'month', label: 'This month' },
  { key: 'quarter', label: 'Last 3 months' },
  { key: 'year', label: 'This year' },
  { key: 'all', label: 'Everything' },
];

export interface ExportWindow {
  /** null = no start date (everything). */
  from: ISODate | null;
  to: ISODate;
  /** "December 2026", "Oct to Dec 2026", "2026", "Since your banks were linked". */
  detail: string;
  /** Used in the file name. */
  slug: string;
}

export function exportWindow(range: ExportRange, today: ISODate): ExportWindow {
  const thisMonth = monthStart(today);
  const to = monthEnd(thisMonth);
  const year = today.slice(0, 4);
  switch (range) {
    case 'month':
      return { from: thisMonth, to, detail: monthLabel(thisMonth), slug: thisMonth.slice(0, 7) };
    case 'quarter': {
      const from = addMonths(thisMonth, -2);
      const fromYear = from.slice(0, 4);
      const detail =
        fromYear === year
          ? `${monthShortLabel(from)} to ${monthShortLabel(thisMonth)} ${year}`
          : `${monthShortLabel(from)} ${fromYear} to ${monthShortLabel(thisMonth)} ${year}`;
      return { from, to, detail, slug: `${from.slice(0, 7)}-to-${thisMonth.slice(0, 7)}` };
    }
    case 'year':
      return { from: `${year}-01-01`, to: `${year}-12-31`, detail: year, slug: year };
    case 'all':
      return { from: null, to, detail: 'Since your banks were linked', slug: 'all' };
  }
}

/** The transactions in the window, newest first. */
export function selectForExport(txns: Transaction[], win: ExportWindow, includeIn: boolean): Transaction[] {
  return txns
    .filter((t) => (win.from == null || t.booking_date >= win.from) && t.booking_date <= win.to && (includeIn || t.amount < 0))
    .sort((a, b) => (a.booking_date < b.booking_date ? 1 : a.booking_date > b.booking_date ? -1 : a.id < b.id ? -1 : 1));
}

export function transactionsLabel(n: number): string {
  return `${n} ${n === 1 ? 'transaction' : 'transactions'}`;
}

const HEADER = ['Date', 'Description', 'Merchant', 'Category', 'Amount', 'Account', 'Bank', 'Bill'];

/**
 * One cell. Quotes when needed, and stops a text cell that starts with = + - @
 * from being run as a formula when the file is opened in a spreadsheet.
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function buildCsv(txns: Transaction[], categories: Category[], accounts: Account[]): string {
  const cat = new Map(categories.map((c) => [c.id, c]));
  const acct = new Map(accounts.map((a) => [a.id, a]));
  const rows = txns.map((t) => {
    const c = cat.get(t.category_id);
    const a = acct.get(t.account_id);
    return [
      t.booking_date,
      csvCell(t.description),
      csvCell(t.merchant),
      csvCell(t.is_transfer ? 'Transfer' : (c?.name ?? 'Other')),
      t.amount.toFixed(2),
      csvCell(a ? [a.name, a.masked_identifier].filter(Boolean).join(' ') : ''),
      csvCell(a?.institution ?? ''),
      c?.spread_monthly ? 'Yes' : 'No',
    ].join(',');
  });
  // The leading byte-order mark makes Excel read £ and accents correctly.
  return '\uFEFF' + [HEADER.join(','), ...rows].join('\r\n') + '\r\n';
}

export function csvFilename(win: ExportWindow): string {
  return `spendy-${win.slug}.csv`;
}

/** Writes the file to the cache and opens the iOS share sheet. */
export async function shareCsv(csv: string, filename: string): Promise<void> {
  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  await file.write(csv);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: 'Export Spendy transactions' });
}
