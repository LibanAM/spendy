import {
  addDays, addMonths, daysBetween, daysInMonth, inRange, monthEnd, monthStart, weekEnd, weekStart, weeksOfMonth,
} from '@shared/week';

// The test setup pins todayLondon for the app; here we want the real one.
const { todayLondon, londonHour } = jest.requireActual('@shared/week');

describe('week helpers', () => {
  it('adds days and months', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addMonths('2026-11-15', 2)).toBe('2027-01-15');
  });
  it('weeks start on Monday', () => {
    expect(weekStart('2026-12-19')).toBe('2026-12-14');
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
    expect(weekEnd('2026-12-14')).toBe('2026-12-20');
  });
  it('checks ranges', () => {
    expect(inRange('2026-12-05', '2026-12-01', '2026-12-31')).toBe(true);
    expect(inRange('2026-11-30', '2026-12-01', '2026-12-31')).toBe(false);
    expect(inRange('2027-01-01', '2026-12-01', '2026-12-31')).toBe(false);
  });
  it('gives today in London, across the date line', () => {
    expect(todayLondon(new Date('2026-07-01T23:30:00Z'))).toBe('2026-07-02'); // BST
    expect(todayLondon(new Date('2026-12-01T23:30:00Z'))).toBe('2026-12-01'); // GMT
    expect(todayLondon()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('gives the hour in London, in summer and winter', () => {
    expect(londonHour(new Date('2026-07-01T08:30:00Z'))).toBe(9); // BST
    expect(londonHour(new Date('2026-12-01T08:30:00Z'))).toBe(8); // GMT
    expect(londonHour(new Date('2026-12-01T00:10:00Z'))).toBe(0);
    expect(londonHour()).toBeGreaterThanOrEqual(0);
  });
  it('counts days and months', () => {
    expect(daysBetween('2026-12-01', '2026-12-31')).toBe(30);
    expect(monthStart('2026-12-19')).toBe('2026-12-01');
    expect(monthEnd('2026-02-10')).toBe('2026-02-28');
    expect(daysInMonth('2028-02-10')).toBe(29);
  });
  it('splits a month into clipped Monday-to-Sunday weeks', () => {
    expect(weeksOfMonth('2026-12-19')).toEqual([
      { from: '2026-12-01', to: '2026-12-06' },
      { from: '2026-12-07', to: '2026-12-13' },
      { from: '2026-12-14', to: '2026-12-20' },
      { from: '2026-12-21', to: '2026-12-27' },
      { from: '2026-12-28', to: '2026-12-31' },
    ]);
    // A month that starts on a Monday and ends on a Sunday has no clipping.
    expect(weeksOfMonth('2026-06-01')[0]).toEqual({ from: '2026-06-01', to: '2026-06-07' });
    expect(weeksOfMonth('2026-02-01')).toHaveLength(5);
  });
});
