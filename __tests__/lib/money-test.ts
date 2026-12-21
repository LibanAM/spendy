import {
  dayLabel, days, monthLabel, monthName, monthShortLabel, money, parseMoney, rangeLabel, signedMoney, weekLabel, weekdayLabel,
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
