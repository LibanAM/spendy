import {
  detectRecurring, forecastByCategory, forecastTotals, merchantKey, round2, upcomingPayments,
  type RecurringSetting, type RecurringTxn,
} from '@shared/recurring';

let n = 0;
const tx = (date: string, amount: number, category_id: string, merchant: string, extra: Partial<RecurringTxn> = {}): RecurringTxn => ({
  id: `t${n++}`, booking_date: date, amount, category_id, is_transfer: false, merchant, description: merchant.toUpperCase(), ...extra,
});
/** One payment a month on `day`, for the given months (as [year, month]). */
const monthly = (merchant: string, category: string, day: number, amounts: number[], last: [number, number] = [2026, 12]) =>
  amounts.map((a, i) => {
    const d = new Date(Date.UTC(last[0], last[1] - 1 - (amounts.length - 1 - i), day));
    return tx(d.toISOString().slice(0, 10), -a, category, merchant);
  });
const setting = (key: string, extra: Partial<RecurringSetting> = {}): RecurringSetting => ({
  key, name: null, category_id: null, cadence: 'monthly', amount: null, next_date: null, enabled: true, amount_mode: 'average', manual: false, ...extra,
});

const TODAY = '2026-12-22';

describe('merchantKey', () => {
  it('lower-cases, drops reference numbers and falls back to the description', () => {
    expect(merchantKey({ merchant: 'Netflix 1234', description: 'x' })).toBe('netflix');
    expect(merchantKey({ merchant: '', description: 'PURE  GYM 9 8' })).toBe('pure gym');
    expect(merchantKey({ merchant: 'A'.repeat(60), description: '' })).toHaveLength(40);
    expect(merchantKey({ merchant: '', description: '' })).toBe('');
  });
});

describe('detectRecurring', () => {
  it('spots a fixed monthly payment', () => {
    const items = detectRecurring(monthly('Netflix', 'subscriptions', 14, [10.99, 10.99, 10.99, 10.99, 10.99]), TODAY, []);
    expect(items).toHaveLength(1);
    const i = items[0];
    expect([i.name, i.category_id, i.cadence, i.manual, i.enabled, i.varies, i.amount, i.day]).toEqual(['Netflix', 'subscriptions', 'monthly', false, true, false, 10.99, 14]);
    expect(i.history).toHaveLength(5);
    expect(i.history[0]).toMatchObject({ date: '2026-12-14', amount: 10.99 });
    expect(i.anchor).toBe('2026-12-14');
  });

  it('forecasts a varying amount from the last 3 payments, or as the user chose', () => {
    const txns = monthly('Octopus Energy', 'bills', 3, [71.2, 69.5, 72.8, 76.4, 79.6, 78]);
    const [avg] = detectRecurring(txns, TODAY, []);
    expect([avg.varies, avg.amount, avg.min, avg.max, avg.amount_mode]).toEqual([true, 78, 69.5, 79.6, 'average']);
    expect(avg.history).toHaveLength(6);
    expect(detectRecurring(txns, TODAY, [setting('octopus energy', { amount_mode: 'last' })])[0].amount).toBe(78);
    expect(detectRecurring(txns, TODAY, [setting('octopus energy', { amount_mode: 'fixed', amount: 80 })])[0].amount).toBe(80);
    expect(detectRecurring(txns, TODAY, [setting('octopus energy', { amount_mode: 'fixed', amount: null })])[0].amount).toBe(78);
    // Three payments are enough.
    expect(detectRecurring(monthly('Gym', 'subscriptions', 5, [20, 22, 24]), TODAY, [])[0].amount).toBe(22);
  });

  it('only looks at bills, subscriptions, savings and investments', () => {
    expect(detectRecurring(monthly('Tesco', 'groceries', 14, [20, 20, 20, 20]), TODAY, [])).toEqual([]);
    expect(detectRecurring(monthly('Vanguard', 'investments', 14, [200, 200, 200]), TODAY, [])).toHaveLength(1);
    expect(detectRecurring(monthly('Pot', 'savings', 14, [50, 50, 50]), TODAY, [])).toHaveLength(1);
  });

  it('needs 3 payments, a monthly rhythm, similar amounts and a recent payment', () => {
    expect(detectRecurring(monthly('Two', 'bills', 5, [10, 10]), TODAY, [])).toEqual([]);
    // Stale: stopped in September.
    expect(detectRecurring(monthly('Old', 'bills', 5, [10, 10, 10], [2026, 9]), TODAY, [])).toEqual([]);
    // Weekly is not monthly.
    const weekly = [0, 7, 14, 21].map((d, i) => tx(`2026-12-0${1 + d / 7 * 0}`.slice(0, 8) + String(1 + d).padStart(2, '0'), -10, 'bills', 'Weekly'));
    expect(weekly).toHaveLength(4);
    expect(detectRecurring(weekly, TODAY, [])).toEqual([]);
    // Two payments in one month, then a gap, is not a rhythm either.
    expect(detectRecurring([...monthly('Odd', 'bills', 5, [10, 10]), tx('2026-12-12', -10, 'bills', 'Odd')], TODAY, [])).toEqual([]);
    // Wildly different amounts.
    expect(detectRecurring(monthly('Random', 'bills', 5, [5, 50, 5, 50]), TODAY, [])).toEqual([]);
  });

  it('is not thrown off by an old payment you have spread', () => {
    const yearly = tx('2026-01-28', -600, 'bills', 'Admiral', { spread_months: 12 });
    const [i] = detectRecurring([...monthly('Admiral', 'bills', 5, [20, 20, 20]), yearly], TODAY, []);
    expect(i.amount).toBe(20);
    expect(i.history).toHaveLength(3);
  });

  it('ignores money in, transfers and payments with no name', () => {
    const txns = [
      ...monthly('Salary', 'bills', 25, [2000, 2000, 2000]).map((t) => ({ ...t, amount: 2000 })),
      ...monthly('To Monzo', 'bills', 25, [150, 150, 150]).map((t) => ({ ...t, is_transfer: true })),
      ...monthly('', 'bills', 25, [10, 10, 10]).map((t) => ({ ...t, description: '' })),
    ];
    expect(detectRecurring(txns, TODAY, [])).toEqual([]);
  });

  it('applies what the user said: rename, recategorise, switch off', () => {
    const txns = monthly('Netflix', 'subscriptions', 14, [10.99, 10.99, 10.99]);
    const [i] = detectRecurring(txns, TODAY, [setting('netflix', { name: 'Telly', category_id: 'bills', enabled: false })]);
    expect([i.name, i.category_id, i.enabled]).toEqual(['Telly', 'bills', false]);
  });

  it('falls back to the description for a name, and copes with payments on the same day', () => {
    const base = monthly('', 'bills', 5, [10, 10, 10]).map((t) => ({ ...t, description: 'Ref Co' }));
    const sameDay = [tx('2026-12-14', -1, 'groceries', 'A'), tx('2026-12-14', -1, 'groceries', 'B')];
    const [i] = detectRecurring([...base, ...sameDay], TODAY, []);
    expect(i.name).toBe('Ref Co');
  });

  it('adds payments entered by hand, matching them to the bank feed by name', () => {
    const txns = [
      tx('2026-11-29', -200, 'investments', 'Vanguard ISA'),
      tx('2026-10-29', -200, 'investments', 'Vanguard ISA'),
      tx('2026-12-29', -200, 'investments', 'Vanguard ISA 77'),
      tx('2026-12-01', 50, 'income', 'Vanguard ISA'),
    ];
    const items = detectRecurring(txns, TODAY, [
      setting('manual:1', { manual: true, name: 'Vanguard ISA', category_id: 'investments', amount: 200, next_date: '2026-12-29' }),
      setting('manual:2', { manual: true, next_date: '2027-01-31', amount: null }),
      setting('manual:3', { manual: true, name: 'No date' }),
    ]);
    const v = items.find((x) => x.key === 'manual:1')!;
    expect([v.manual, v.amount, v.day, v.anchor, v.category_id, v.cadence]).toEqual([true, 200, 29, '2026-12-29', 'investments', 'monthly']);
    expect(v.history.map((h) => h.date)).toEqual(['2026-12-29', '2026-11-29', '2026-10-29']);
    const blank = items.find((x) => x.key === 'manual:2')!;
    expect([blank.name, blank.category_id, blank.amount, blank.history]).toEqual(['', 'other', 0, []]);
    expect(items.find((x) => x.key === 'manual:3')).toBeUndefined();
  });
});

describe('upcomingPayments', () => {
  const spotted = (txns: RecurringTxn[], settings: RecurringSetting[] = []) => detectRecurring(txns, TODAY, settings);
  const bank = [
    ...monthly('Netflix', 'subscriptions', 14, [10.99, 10.99, 10.99]),
    ...monthly('PureGym', 'subscriptions', 22, [24.99, 24.99, 24.99], [2026, 11]),
    ...monthly('Octopus Energy', 'bills', 3, [71, 74, 77]),
  ];

  it('lists what is due this month and skips what has been paid', () => {
    const up = upcomingPayments(spotted(bank), '2026-12-01', '2026-12-31', TODAY);
    expect(up.map((u) => [u.name, u.date, u.late, u.approx])).toEqual([['PureGym', '2026-12-22', false, false]]);
    expect(up[0].amount).toBe(24.99);
  });

  it('looks ahead to next month, with varying amounts marked as estimates', () => {
    const up = upcomingPayments(spotted(bank), '2027-01-01', '2027-01-31', TODAY);
    expect(up.map((u) => [u.name, u.date, u.approx])).toEqual([
      ['Octopus Energy', '2027-01-03', true], ['Netflix', '2027-01-14', false], ['PureGym', '2027-01-22', false],
    ]);
    const fixed = upcomingPayments(spotted(bank, [setting('octopus energy', { amount_mode: 'fixed', amount: 80 })]), '2027-01-01', '2027-01-31', TODAY);
    expect(fixed[0]).toMatchObject({ name: 'Octopus Energy', amount: 80, approx: false });
  });

  it('shows a payment a few days late as due today, and drops one that is long overdue', () => {
    const items = spotted(bank);
    const late = upcomingPayments(items, '2026-12-01', '2026-12-31', '2026-12-25');
    expect(late[0]).toMatchObject({ name: 'PureGym', date: '2026-12-25', late: true });
    expect(upcomingPayments(items, '2026-12-01', '2026-12-31', '2026-12-28')).toEqual([]);
    // A late payment shows as due today, so a window that ended before today leaves it out.
    expect(upcomingPayments(items, '2026-12-01', '2026-12-23', '2026-12-25')).toEqual([]);
    // ...and before a window that starts after today.
    expect(upcomingPayments(items, '2027-01-01', '2027-01-31', '2026-12-25').map((u) => u.date)).toEqual(['2027-01-03', '2027-01-14', '2027-01-22']);
  });

  it('leaves out payments switched off', () => {
    const items = spotted(bank, [setting('puregym', { enabled: false })]);
    expect(upcomingPayments(items, '2026-12-01', '2026-12-31', TODAY)).toEqual([]);
  });

  it('keeps day 31 inside short months', () => {
    const items = spotted(monthly('Late Bill', 'bills', 31, [10, 10, 10], [2026, 12]));
    const feb = upcomingPayments(items, '2027-02-01', '2027-02-28', TODAY);
    expect(feb.map((u) => u.date)).toEqual(['2027-02-28']);
  });

  it('forecasts hand-added payments by their rhythm', () => {
    const manual = (key: string, extra: Partial<RecurringSetting>) =>
      setting(key, { manual: true, name: key, category_id: 'bills', amount: 20, next_date: '2026-12-29', ...extra });
    const items = spotted([], [
      manual('Monthly', { cadence: 'monthly' }),
      manual('Weekly', { cadence: 'weekly', next_date: '2026-12-14' }),
      manual('Yearly', { cadence: 'yearly', next_date: '2025-03-10' }),
      manual('Once', { cadence: 'once', next_date: '2026-12-30' }),
      manual('Once far', { cadence: 'once', next_date: '2027-06-01' }),
    ]);
    const dec = upcomingPayments(items, '2026-12-01', '2026-12-31', TODAY).map((u) => [u.name, u.date, u.late]);
    expect(dec).toEqual([['Weekly', '2026-12-22', true], ['Weekly', '2026-12-28', false], ['Monthly', '2026-12-29', false], ['Once', '2026-12-30', false]]);
    const jan = upcomingPayments(items, '2027-01-01', '2027-01-31', TODAY).filter((u) => u.name === 'Monthly');
    expect(jan.map((u) => u.date)).toEqual(['2027-01-29']);
    expect(upcomingPayments(items, '2027-03-01', '2027-03-31', TODAY).filter((u) => u.name === 'Yearly').map((u) => u.date)).toEqual(['2027-03-10']);
    expect(upcomingPayments(items, '2027-06-01', '2027-06-30', TODAY).map((u) => u.name)).toContain('Once far');
  });

  it('skips a hand-added payment once it shows up in the bank feed, and orders ties by name', () => {
    const txns = [tx('2026-12-21', -20, 'bills', 'Weekly pay'), tx('2026-12-28', -20, 'bills', 'Weekly pay')];
    const manual = (name: string) => setting(`manual:${name}`, { manual: true, name, category_id: 'bills', amount: 5, next_date: '2026-12-30' });
    const items = detectRecurring(txns, TODAY, [
      setting('manual:w', { manual: true, name: 'Weekly pay', cadence: 'weekly', amount: 20, next_date: '2026-12-14' }),
      manual('Zed'), manual('Abe'), manual('Zed'),
    ]);
    expect(items.map((i) => i.name)).toEqual(['Abe', 'Weekly pay', 'Zed', 'Zed']);
    const up = upcomingPayments(items, '2026-12-22', '2026-12-31', TODAY);
    expect(up.map((u) => u.name)).toEqual(['Abe', 'Zed', 'Zed']);
  });
});

describe('forecasts', () => {
  const up = [
    { key: 'a', name: 'PureGym', category_id: 'subscriptions', date: '2026-12-22', amount: 24.99, approx: false, late: false },
    { key: 'b', name: 'ISA', category_id: 'investments', date: '2026-12-29', amount: 200, approx: false, late: false },
    { key: 'c', name: 'Pot', category_id: 'savings', date: '2026-12-28', amount: 150, approx: false, late: false },
    { key: 'd', name: 'Insurance', category_id: 'bills', date: '2026-12-30', amount: 86, approx: false, late: false },
  ];
  it('totals what is due, keeping savings and investments apart from spending', () => {
    expect(forecastTotals(up)).toEqual({ total: 460.99, spending: 110.99, set_aside: 350 });
    expect(forecastTotals([])).toEqual({ total: 0, spending: 0, set_aside: 0 });
  });
  it('shows where a budgeted category will end up', () => {
    const rows = [
      { category_id: 'bills', spent: 937.4, budget: 975 },
      { category_id: 'subscriptions', spent: 22.98, budget: 52 },
      { category_id: 'savings', spent: 0, budget: null },
      { category_id: 'groceries', spent: 10, budget: 300 },
      { category_id: 'health', spent: 10, budget: null },
    ];
    expect(forecastByCategory(rows, up)).toEqual([
      { category_id: 'bills', spent: 937.4, due: 86, forecast: 1023.4, budget: 975, over: 48.4 },
      { category_id: 'subscriptions', spent: 22.98, due: 24.99, forecast: 47.97, budget: 52, over: 0 },
    ]);
  });
  it('rounds pounds to pence', () => {
    expect(round2(1.234)).toBe(1.23);
  });
});
