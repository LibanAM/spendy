import {
  countedIn, detectTransfers, periodFlow, round2, spreadOver, summariseMonth, summariseWeek, type BudgetCategory, type BudgetTxn,
} from '@shared/budget';
import { weeksOfMonth } from '@shared/week';

const cats: BudgetCategory[] = [
  { id: 'groceries', name: 'Groceries', spread_monthly: false, monthly_budget: 310 },
  { id: 'bills', name: 'Bills', spread_monthly: true, monthly_budget: 650 },
  { id: 'fun', name: 'Fun', spread_monthly: false, monthly_budget: null },
  { id: 'tiny', name: 'Tiny', spread_monthly: false, monthly_budget: 100 },
  { id: 'big', name: 'Big', spread_monthly: false, monthly_budget: 100 },
  { id: 'zero', name: 'Zero', spread_monthly: false, monthly_budget: 0 },
];
const t = (id: string, booking_date: string, amount: number, category_id: string, is_transfer = false): BudgetTxn => ({
  id, booking_date, amount, category_id, is_transfer,
});
const txns = [
  t('a', '2026-12-15', -45, 'groceries'),
  t('b', '2026-12-01', -600, 'bills'),
  t('c', '2026-12-16', 2000, 'income'),
  t('d', '2026-12-16', -100, 'transfer', true),
  t('e', '2026-12-08', -230, 'groceries'),
  t('f', '2026-11-30', -20, 'groceries'),
  t('g', '2026-12-10', -50, 'tiny'),
  t('h', '2026-12-10', -150, 'big'),
  t('i', '2026-12-11', -5, 'zero'),
  t('j', '2026-12-12', -7, 'income'), // a refund-ish outflow tagged income: ignored
  t('k', '2026-12-12', -9, 'transfer'), // tagged transfer without the flag
  t('l', '2026-12-12', -3, 'fun'),
];

describe('summariseMonth', () => {
  const m = summariseMonth('2026-12-19', txns, cats, 0.8);
  const row = (id: string) => m.categories.find((r) => r.category_id === id)!;
  it('uses the whole calendar month', () => {
    expect([m.kind, m.from, m.to]).toEqual(['month', '2026-12-01', '2026-12-31']);
  });
  it('counts money in and out, leaving transfers out', () => {
    expect(m.money_in).toBe(2000);
    expect(m.money_out).toBe(600 + 45 + 230 + 50 + 150 + 5 + 3);
    expect(m.spent).toBe(m.money_out);
    expect(m.bills_out).toBe(0);
    expect(m.everyday_out).toBe(m.money_out);
  });
  it('rates each category', () => {
    expect(row('groceries').status).toBe('warning');
    expect(row('groceries').txn_ids).toEqual(['a', 'e']);
    expect(row('tiny').status).toBe('ok');
    expect(row('big').status).toBe('over');
    expect(row('fun').status).toBe('none');
    expect(row('fun').budget).toBeNull();
    expect(row('zero').budget).toBe(0);
    expect(row('zero').ratio).toBeNull();
    expect(row('bills').monthly_only).toBe(false);
    expect(m.total_budget).toBe(310 + 650 + 100 + 100);
  });
});

describe('savings and investments', () => {
  const set = [t('s1', '2026-12-10', -150, 'savings'), t('s2', '2026-12-11', -200, 'investments'), t('s3', '2026-12-12', -20, 'groceries')];
  it('are set aside: never spending, never in money out', () => {
    const m = summariseMonth('2026-12-01', set, cats, 0.8);
    expect(m.money_out).toBe(20);
    expect(periodFlow(set, '2026-12-01', '2026-12-31', 'out').map((x) => x.id)).toEqual(['s3']);
  });
});

describe('pending payments', () => {
  const p = (id: string, amount: number, pending: boolean): BudgetTxn => ({ ...t(id, '2026-12-10', amount, 'groceries'), pending });
  it('are counted in spending, and totalled apart', () => {
    const m = summariseMonth('2026-12-01', [p('a', -40, false), p('b', -12.5, true), p('c', -7.5, true)], cats, 0.8);
    const g = m.categories.find((r) => r.category_id === 'groceries')!;
    expect(g.spent).toBe(60);
    expect(g.pending).toBe(20);
    expect(m.money_out).toBe(60);
  });
  it('are zero when nothing is pending', () => {
    const m = summariseMonth('2026-12-01', txns, cats, 0.8);
    expect(m.categories.every((r) => r.pending === 0)).toBe(true);
  });
});

describe('summariseWeek', () => {
  const w = summariseWeek('2026-12-14', '2026-12-20', txns, cats, 0.8);
  it('shares the budget by days and keeps bills out of weekly budgets', () => {
    const g = w.categories.find((r) => r.category_id === 'groceries')!;
    const b = w.categories.find((r) => r.category_id === 'bills')!;
    expect(w.kind).toBe('week');
    expect(g.budget).toBe(round2((310 * 7) / 31));
    expect(g.spent).toBe(45);
    expect(b.monthly_only).toBe(true);
    expect(b.budget).toBeNull();
  });
  it('lists bills paid in the week', () => {
    const wb = summariseWeek('2026-12-01', '2026-12-06', txns, cats, 0.8);
    expect(wb.bills_out).toBe(600);
    expect(wb.bill_ids).toEqual(['b']);
    expect(wb.everyday_out).toBe(wb.money_out - 600);
  });
});

describe('payments spread over several months', () => {
  const insurance = { ...t('ins', '2026-12-07', -600, 'bills'), spread_months: 12 };
  const inEveryday = { ...t('gro', '2026-12-09', -372, 'groceries'), spread_months: 12 }; // £31 a month
  const list = [...txns, insurance, inEveryday, t('jan', '2027-01-05', -40, 'groceries')];
  const month = (start: string, of: BudgetTxn[] = list) => summariseMonth(start, of, cats, 0.8);
  const inMonth = (start: string, id: string, of: BudgetTxn[] = list) => month(start, of).categories.find((r) => r.category_id === id)!;

  it('count one share in each month, starting with the one they were paid in', () => {
    const bills = (start: string) => inMonth(start, 'bills', [insurance]).spent;
    expect(['2026-11-01', '2026-12-01', '2027-01-01', '2027-11-01', '2027-12-01'].map(bills)).toEqual([0, 50, 50, 50, 0]);
    expect(inMonth('2027-01-01', 'bills', [insurance]).txn_ids).toEqual(['ins']);
  });

  it('say which share they are, how much it is of, and when it was paid', () => {
    expect(countedIn([insurance], '2026-12-01', '2026-12-31')[0]).toMatchObject({ booking_date: '2026-12-07', amount: -50, share: { n: 1, of: 12, total: 600, paid: '2026-12-07' } });
    expect(countedIn([insurance], '2027-01-01', '2027-01-31')[0]).toMatchObject({ booking_date: '2027-01-01', amount: -50, share: { n: 2, of: 12, total: 600, paid: '2026-12-07' } });
  });

  it('leave Money out at what really left the account', () => {
    const dec = month('2026-12-01', [insurance]);
    const jan = month('2027-01-01', [insurance]);
    expect([dec.money_out, dec.spent]).toEqual([600, 50]);
    expect([jan.money_out, jan.spent]).toEqual([0, 50]);
    expect(periodFlow([insurance], '2026-12-01', '2026-12-31', 'out').map((x) => x.amount)).toEqual([-600]);
  });

  it('keep the weeks adding up to the month, budgets included', () => {
    for (const start of ['2026-12-01', '2027-01-01']) {
      const weeks = weeksOfMonth(start).map((w) => summariseWeek(w.from, w.to, list, cats, 0.8));
      expect(round2(weeks.reduce((a, w) => a + w.everyday_out + w.bills_out, 0))).toBe(month(start).spent);
      const groceries = weeks.map((w) => w.categories.find((r) => r.category_id === 'groceries')!.budget!);
      expect(groceries.reduce((a, b) => a + b, 0)).toBeCloseTo(310 - 31, 1); // the share comes off the month first
    }
  });

  it('list a share with the week\'s bills, whatever its category', () => {
    const w = summariseWeek('2026-12-07', '2026-12-13', list, cats, 0.8);
    const g = w.categories.find((r) => r.category_id === 'groceries')!;
    expect(w.bill_ids).toEqual(['ins', 'gro']);
    expect(w.bills_out).toBe(81);
    expect(g.txn_ids).toEqual(['e']); // only the ordinary shop
    expect(g.spent).toBe(230);
    expect(inMonth('2026-12-01', 'groceries').spent).toBe(45 + 230 + 31);
  });

  it('never leave a week with less than nothing to spend', () => {
    const big = { ...t('sofa', '2026-12-09', -900, 'tiny'), spread_months: 3 }; // £300 a month against £100
    const w = summariseWeek('2026-12-07', '2026-12-13', [big], cats, 0.8);
    expect(w.categories.find((r) => r.category_id === 'tiny')!.budget).toBe(0);
  });

  it('are only ever spending: not money in, transfers or money set aside', () => {
    expect(spreadOver(insurance)).toBe(12);
    expect(spreadOver(t('plain', '2026-12-07', -5, 'fun'))).toBe(0);
    for (const x of [{ amount: 600 }, { is_transfer: true }, { category_id: 'savings' }]) expect(spreadOver({ ...insurance, ...x })).toBe(0);
    expect(month('2026-12-01', [{ ...insurance, category_id: 'savings' }]).spent).toBe(0);
  });
});

describe('periodFlow', () => {
  it('lists money in and out, newest first, adding up to the month', () => {
    const flowIn = periodFlow(txns, '2026-12-01', '2026-12-31', 'in');
    const flowOut = periodFlow(txns, '2026-12-01', '2026-12-31', 'out');
    const m = summariseMonth('2026-12-01', txns, cats, 0.8);
    expect(flowIn.map((x) => x.id)).toEqual(['c']);
    expect(-flowOut.reduce((p, x) => p + x.amount, 0)).toBe(m.money_out);
    expect(flowOut.map((x) => x.booking_date)).toEqual([...flowOut.map((x) => x.booking_date)].sort().reverse());
  });
  it('keeps the order of same-day payments and skips out-of-range ones', () => {
    const same = [t('x', '2026-12-02', -1, 'fun'), t('y', '2026-12-02', -2, 'fun'), t('z', '2026-12-03', -3, 'fun'), t('w', '2027-01-01', -4, 'fun')];
    expect(periodFlow(same, '2026-12-01', '2026-12-31', 'out').map((x) => x.id)).toEqual(['z', 'x', 'y']);
  });
  it('sorts ascending pairs the other way round too', () => {
    const asc = [t('p', '2026-12-01', -1, 'fun'), t('q', '2026-12-09', -1, 'fun')];
    expect(periodFlow(asc, '2026-12-01', '2026-12-31', 'out').map((x) => x.id)).toEqual(['q', 'p']);
  });
});

describe('detectTransfers', () => {
  const x = (id: string, account_id: string, booking_date: string, amount: number) => ({ id, account_id, booking_date, amount });
  it('pairs an outflow with an equal inflow on another account within two days', () => {
    const found = detectTransfers([
      x('o', 'a1', '2026-12-10', -100),
      x('i', 'a2', '2026-12-11', 100),
      x('same', 'a1', '2026-12-10', 100), // same account: no
      x('late', 'a2', '2026-12-20', 100), // too late: no
      x('lone', 'a1', '2026-12-10', -55),
    ]);
    expect([...found].sort()).toEqual(['i', 'o']);
  });
  it('allows up to five days, so a card repayment that shows late is still caught', () => {
    const x2 = (id: string, a: string, d: string, amt: number) => ({ id, account_id: a, booking_date: d, amount: amt });
    expect(detectTransfers([x2('o', 'bank', '2026-12-18', -412.3), x2('i', 'card', '2026-12-23', 412.3)]).size).toBe(2);
    expect(detectTransfers([x2('o', 'bank', '2026-12-17', -412.3), x2('i', 'card', '2026-12-23', 412.3)]).size).toBe(0);
  });
  it('pairs each repayment with the closest matching inflow', () => {
    const x2 = (id: string, a: string, d: string, amt: number) => ({ id, account_id: a, booking_date: d, amount: amt });
    const found = detectTransfers([
      x2('o1', 'bank', '2026-12-10', -50),
      x2('o2', 'bank', '2026-12-14', -50),
      x2('i2', 'card', '2026-12-14', 50),
      x2('i1', 'card', '2026-12-11', 50),
    ]);
    expect(found.size).toBe(4);
  });
  it('uses each inflow only once', () => {
    const found = detectTransfers([
      x('o1', 'a1', '2026-12-10', -100),
      x('o2', 'a1', '2026-12-10', -100),
      x('i', 'a2', '2026-12-10', 100),
    ]);
    expect(found.size).toBe(2);
  });
});
