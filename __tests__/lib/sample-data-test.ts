import { DEFAULT_CATEGORIES } from '@/lib/categories';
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

  describe('this month looks full whatever day it is', () => {
    const spentBy = (today: string) => {
      const out: Record<string, number> = {};
      for (const t of buildSampleTransactions(today)) {
        if (!t.booking_date.startsWith(today.slice(0, 7)) || t.is_transfer || t.amount >= 0) continue;
        out[t.category_id] = (out[t.category_id] ?? 0) + -t.amount;
      }
      return out;
    };
    const budget = (id: string) => DEFAULT_CATEGORIES.find((c) => c.id === id)!.monthly_budget!;

    it.each(['2026-12-01', '2026-12-03', '2026-12-15', '2026-12-23', '2026-12-31'])('on %s every everyday category has spending', (today) => {
      const spent = spentBy(today);
      for (const id of ['groceries', 'eating_out', 'transport', 'entertainment', 'health', 'shopping', 'other', 'bills', 'car']) {
        expect(spent[id]).toBeGreaterThan(0);
      }
    });

    it('shows under budget, close to budget and over budget side by side', () => {
      for (const today of ['2026-12-03', '2026-12-23']) {
        const spent = spentBy(today);
        expect(spent.groceries).toBeLessThan(budget('groceries') * 0.8);
        expect(spent.transport / budget('transport')).toBeGreaterThanOrEqual(0.8);
        expect(spent.transport).toBeLessThan(budget('transport'));
        expect(spent.eating_out).toBeGreaterThan(budget('eating_out'));
      }
    });

    it('has every category once the month is well under way, plus savings, investments and money in', () => {
      const txns = buildSampleTransactions('2026-12-28').filter((t) => t.booking_date.startsWith('2026-12'));
      const ids = new Set(txns.map((t) => t.category_id));
      for (const c of DEFAULT_CATEGORIES) expect(ids).toContain(c.id);
      for (const id of ['income', 'savings', 'investments', 'transfer']) expect(ids).toContain(id);
    });

    it('has some pending payments dated today, and none in older months', () => {
      const txns = buildSampleTransactions('2026-12-23');
      const pending = txns.filter((t) => t.pending);
      expect(pending.length).toBeGreaterThan(0);
      expect(pending.every((t) => t.booking_date === '2026-12-23')).toBe(true);
    });

    it('keeps ids unique and dates in range on the 1st and the last day', () => {
      for (const today of ['2026-12-01', '2027-01-31', '2027-03-01']) {
        const txns = buildSampleTransactions(today);
        expect(new Set(txns.map((t) => t.id)).size).toBe(txns.length);
        expect(txns.every((t) => t.booking_date <= today)).toBe(true);
      }
    });
  });
});
