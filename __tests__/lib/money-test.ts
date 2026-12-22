import {
  dayLabel, days, monthLabel, monthName, monthShortLabel, money, ordinal, parseDate, parseMoney, rangeLabel, signedMoney, weekLabel, weekdayLabel,
} from '@/lib/money';

describe('money formatting', () => {
  it('formats pounds', () => {
    expect(money(1234.5)).toBe('£1,234.50');
    expect(money(1234.5, { whole: true })).toBe('£1,235');
    expect(signedMoney(5)).toBe('+£5.00');
    expect(signedMoney(-5)).toBe('−£5.00');
    expect(signedMoney(0)).toBe('£0.00');
  });
  it('parses what people type', () => {
    expect(parseMoney('£1,200.555')).toBe(1200.56);
    expect(parseMoney(' 12 ')).toBe(12);
    expect(parseMoney('abc')).toBeNull();
    expect(parseMoney('-3')).toBeNull();
  });
  it('parses dates typed as day/month/year', () => {
    expect(parseDate('29/12/2026')).toBe('2026-12-29');
    expect(parseDate(' 1-2-2027 ')).toBe('2027-02-01');
    expect(parseDate('5.6.2026')).toBe('2026-06-05');
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('2026-12-29')).toBeNull();
    expect(parseDate('')).toBeNull();
  });
  it('writes ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 30].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '30th']);
  });
  it('labels dates', () => {
    expect(dayLabel('2026-12-14')).toMatch(/Mon/);
    expect(weekLabel('2026-12-14', '2026-12-20')).toBe('14 Dec – 20 Dec');
    expect(monthLabel('2026-12-01')).toBe('December 2026');
    expect(monthShortLabel('2026-12-01')).toBe('Dec');
    expect(monthName('2026-12-01')).toBe('December');
    expect(weekdayLabel('2026-12-14')).toBe('Mon');
    expect(rangeLabel('2026-12-14', '2026-12-20')).toBe('14 – 20 Dec');
    expect(rangeLabel('2026-12-14', '2026-12-14')).toBe('14 Dec');
    expect(days(1)).toBe('1 day');
    expect(days(11)).toBe('11 days');
  });
});
