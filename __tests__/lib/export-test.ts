import { buildCsv, csvCell, csvFilename, exportWindow, selectForExport, shareCsv, transactionsLabel } from '@/lib/export';
import type { Account, Category, Transaction } from '@/lib/types';

const mockCreate = jest.fn();
const mockWrite = jest.fn();
const mockFiles: { dir: string; name: string }[] = [];
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'CACHE' },
  File: class {
    uri: string;
    constructor(dir: string, name: string) {
      mockFiles.push({ dir, name });
      this.uri = `file:///${dir}/${name}`;
    }
    create(...a: unknown[]) { return mockCreate(...a); }
    write(...a: unknown[]) { return mockWrite(...a); }
  },
}));
const mockShare = jest.fn();
jest.mock('expo-sharing', () => ({ shareAsync: (...a: unknown[]) => mockShare(...a) }));

const t = (id: string, date: string, amount: number, extra: Partial<Transaction> = {}): Transaction => ({
  id, account_id: 'a1', booking_date: date, amount, description: `desc ${id}`, merchant: `Shop ${id}`, category_id: 'groceries',
  is_transfer: false, pending: false, brand_domain: null, ...extra,
});
const cats: Category[] = [
  { id: 'groceries', name: 'Groceries', emoji: '🛒', color: '#1', monthly_budget: null, spread_monthly: false, sort: 0, builtin: true },
  { id: 'bills', name: 'Bills', emoji: '💡', color: '#2', monthly_budget: null, spread_monthly: true, sort: 1, builtin: true },
];
const accts: Account[] = [
  { id: 'a1', institution: 'Lloyds', name: 'Current', account_type: null, masked_identifier: '••1234', balance: null, last_synced_at: null, consent_renewal_due: null, connection_status: null, connection_expires_at: null },
  { id: 'a2', institution: 'Monzo', name: 'Pot', account_type: null, masked_identifier: null, balance: null, last_synced_at: null, consent_renewal_due: null, connection_status: null, connection_expires_at: null },
];

describe('exportWindow', () => {
  it('describes each range from today', () => {
    expect(exportWindow('month', '2026-12-21')).toEqual({ from: '2026-12-01', to: '2026-12-31', detail: 'December 2026', slug: '2026-12' });
    expect(exportWindow('quarter', '2026-12-21')).toEqual({ from: '2026-10-01', to: '2026-12-31', detail: 'Oct to Dec 2026', slug: '2026-10-to-2026-12' });
    expect(exportWindow('quarter', '2027-01-05').detail).toBe('Nov 2026 to Jan 2027');
    expect(exportWindow('year', '2026-12-21')).toEqual({ from: '2026-01-01', to: '2026-12-31', detail: '2026', slug: '2026' });
    expect(exportWindow('all', '2026-12-21')).toEqual({ from: null, to: '2026-12-31', detail: 'Since your banks were linked', slug: 'all' });
  });
});

describe('selectForExport', () => {
  const all = [t('b', '2026-12-10', -5), t('a', '2026-12-10', 50), t('c', '2026-12-20', -1), t('old', '2025-06-01', -9), t('future', '2027-01-02', -2)];
  it('keeps the range, newest first, with equal days in a steady order', () => {
    const win = exportWindow('month', '2026-12-21');
    expect(selectForExport(all, win, true).map((x) => x.id)).toEqual(['c', 'a', 'b']);
    expect(selectForExport([t('b', '2026-12-10', 1), t('a', '2026-12-10', 1)].reverse(), win, true).map((x) => x.id)).toEqual(['a', 'b']);
  });
  it('can leave money in out', () => {
    expect(selectForExport(all, exportWindow('month', '2026-12-21'), false).map((x) => x.id)).toEqual(['c', 'b']);
  });
  it('takes everything up to the end of this month', () => {
    expect(selectForExport(all, exportWindow('all', '2026-12-21'), true).map((x) => x.id)).toEqual(['c', 'a', 'b', 'old']);
  });
});

describe('csv', () => {
  it('quotes cells and defuses formulas', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a, b')).toBe('"a, b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('-cmd')).toBe("'-cmd");
    expect(csvCell('@x')).toBe("'@x");
  });
  it('builds one row per transaction under a header', () => {
    const csv = buildCsv(
      [
        t('1', '2026-12-20', -12.5, { description: 'TESCO, 12', merchant: 'Tesco' }),
        t('2', '2026-12-19', 1850, { category_id: 'bills', account_id: 'a2', merchant: '=Salary' }),
        t('3', '2026-12-18', -30, { is_transfer: true, category_id: 'transfer' }),
        t('4', '2026-12-17', -3, { category_id: 'gone', account_id: 'missing' }),
      ],
      cats,
      accts,
    );
    expect(csv.startsWith('\uFEFFDate,Description,Merchant,Category,Amount,Account,Bank,Bill\r\n')).toBe(true);
    expect(csv.split('\r\n')).toEqual([
      '\uFEFFDate,Description,Merchant,Category,Amount,Account,Bank,Bill',
      '2026-12-20,"TESCO, 12",Tesco,Groceries,-12.50,Current ••1234,Lloyds,No',
      "2026-12-19,desc 2,'=Salary,Bills,1850.00,Pot,Monzo,Yes",
      '2026-12-18,desc 3,Shop 3,Transfer,-30.00,Current ••1234,Lloyds,No',
      '2026-12-17,desc 4,Shop 4,Other,-3.00,,,No',
      '',
    ]);
  });
  it('names the file after the range', () => {
    expect(csvFilename(exportWindow('month', '2026-12-21'))).toBe('spendy-2026-12.csv');
  });
  it('says how many transactions', () => {
    expect(transactionsLabel(1)).toBe('1 transaction');
    expect(transactionsLabel(41)).toBe('41 transactions');
  });
});

describe('shareCsv', () => {
  beforeEach(() => jest.clearAllMocks());
  it('writes the file to the cache and opens the share sheet', async () => {
    await shareCsv('a,b', 'spendy-2026-12.csv');
    expect(mockFiles.at(-1)).toEqual({ dir: 'CACHE', name: 'spendy-2026-12.csv' });
    expect(mockCreate).toHaveBeenCalledWith({ overwrite: true });
    expect(mockWrite).toHaveBeenCalledWith('a,b');
    expect(mockShare).toHaveBeenCalledWith('file:///CACHE/spendy-2026-12.csv', expect.objectContaining({ mimeType: 'text/csv' }));
  });
});
