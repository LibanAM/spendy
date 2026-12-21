import { buildSampleTransactions, SAMPLE_ACCOUNTS } from '@/lib/sample-data';

describe('sample data', () => {
  const txns = buildSampleTransactions('2026-12-21');
  it('has four accounts', () => {
    expect(SAMPLE_ACCOUNTS.map((a) => a.id)).toEqual(['acc_lloyds', 'acc_monzo', 'acc_revolut', 'acc_amex']);
  });
  it('covers six months, never in the future, newest first', () => {
    expect(txns.length).toBeGreaterThan(100);
    expect(txns.every((t) => t.booking_date <= '2026-12-21' && t.booking_date >= '2026-07-01')).toBe(true);
    const dates = txns.map((t) => t.booking_date);
    expect(dates).toEqual([...dates].sort().reverse());
  });
  it('has unique ids, a salary, bills, brand domains and matching transfers', () => {
    expect(new Set(txns.map((t) => t.id)).size).toBe(txns.length);
    expect(txns.some((t) => t.merchant === 'Salary' && t.amount > 0 && t.brand_domain === null)).toBe(true);
    expect(txns.some((t) => t.category_id === 'bills')).toBe(true);
    expect(txns.some((t) => t.brand_domain === 'tesco.com')).toBe(true);
    const tr = txns.filter((t) => t.is_transfer);
    expect(tr.length % 2).toBe(0);
    expect(tr.every((t) => t.category_id === 'transfer')).toBe(true);
  });
  it('defaults to today in London', () => {
    expect(buildSampleTransactions().length).toBeGreaterThan(50);
  });
});
