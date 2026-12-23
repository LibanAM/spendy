import { shareAmounts, shareDate } from '@shared/spread';

describe('shareAmounts', () => {
  it('splits a payment into equal monthly shares', () => {
    expect(shareAmounts(600, 12)).toEqual({ first: 50, rest: 50 });
  });
  it('puts odd pennies on the first share, so the shares always add up to the payment', () => {
    expect(shareAmounts(100, 3)).toEqual({ first: 33.34, rest: 33.33 });
    for (const total of [0.05, 19.99, 100, 612.37, 1234.56]) {
      for (const months of [2, 3, 7, 12, 60]) {
        const { first, rest } = shareAmounts(total, months);
        expect(Math.round((first + rest * (months - 1)) * 100)).toBe(Math.round(total * 100));
        expect(first).toBeGreaterThanOrEqual(rest);
      }
    }
  });
});

describe('shareDate', () => {
  it('is the day it was paid, then the 1st of each month after', () => {
    expect([1, 2, 12].map((n) => shareDate('2026-12-07', n))).toEqual(['2026-12-07', '2027-01-01', '2027-11-01']);
  });
  it('never skips a short month', () => {
    expect([1, 2, 3].map((n) => shareDate('2027-01-31', n))).toEqual(['2027-01-31', '2027-02-01', '2027-03-01']);
  });
});
