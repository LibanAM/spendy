// Quick checks for the shared budget maths. Run: node scripts/test-shared.mts
import assert from 'node:assert/strict';

import { detectTransfers, periodFlow, summariseMonth, summariseWeek } from '../supabase/functions/_shared/budget.ts';
import { categorise, fromEnrichment, ruleKeyFor } from '../supabase/functions/_shared/categorise.ts';
import { monthEnd, monthStart, weekStart, weeksOfMonth } from '../supabase/functions/_shared/week.ts';

// Weeks start on Monday.
assert.equal(weekStart('2026-12-19'), '2026-12-14'); // Saturday → Monday
assert.equal(weekStart('2026-12-14'), '2026-12-14');
assert.equal(weekStart('2026-12-20'), '2026-12-14'); // Sunday still same week

// Months and their Monday-to-Sunday weeks, clipped to the month.
assert.equal(monthStart('2026-12-19'), '2026-12-01');
assert.equal(monthEnd('2026-02-01'), '2026-02-28');
assert.deepEqual(weeksOfMonth('2026-12-01'), [
  { from: '2026-12-01', to: '2026-12-06' }, // Tue–Sun
  { from: '2026-12-07', to: '2026-12-13' },
  { from: '2026-12-14', to: '2026-12-20' },
  { from: '2026-12-21', to: '2026-12-27' },
  { from: '2026-12-28', to: '2026-12-31' }, // Mon–Thu
]);

const cats = [
  { id: 'groceries', name: 'Groceries', spread_monthly: false, monthly_budget: 310 },
  { id: 'bills', name: 'Bills', spread_monthly: true, monthly_budget: 650 },
];
const txns = [
  { id: 'a', booking_date: '2026-12-15', amount: -45, category_id: 'groceries', is_transfer: false },
  { id: 'b', booking_date: '2026-12-01', amount: -600, category_id: 'bills', is_transfer: false },
  { id: 'c', booking_date: '2026-12-16', amount: 2000, category_id: 'income', is_transfer: false },
  { id: 'd', booking_date: '2026-12-16', amount: -100, category_id: 'transfer', is_transfer: true },
  { id: 'e', booking_date: '2026-12-08', amount: -230, category_id: 'groceries', is_transfer: false },
  { id: 'f', booking_date: '2026-11-30', amount: -20, category_id: 'groceries', is_transfer: false }, // last month
];

// Month: full budgets, every payment counted when it lands.
const m = summariseMonth('2026-12-19', txns, cats, 0.8);
const mg = m.categories.find((r) => r.category_id === 'groceries')!;
const mb = m.categories.find((r) => r.category_id === 'bills')!;
assert.equal(m.from, '2026-12-01');
assert.equal(mg.spent, 275);
assert.equal(mg.budget, 310);
assert.equal(mg.status, 'warning'); // 89% ≥ 80%
assert.equal(mb.spent, 600);
assert.equal(mb.status, 'warning');
assert.equal(m.money_in, 2000); // shown, never added to budgets
assert.equal(m.total_budget, 960);

// The lists behind the Money in / Money out boxes add up to the month's totals.
const flowIn = periodFlow(txns, '2026-12-01', '2026-12-31', 'in');
const flowOut = periodFlow(txns, '2026-12-01', '2026-12-31', 'out');
assert.deepEqual(flowIn.map((t) => t.id), ['c']);
assert.deepEqual(flowOut.map((t) => t.id), ['a', 'e', 'b']); // newest first; transfer and last month left out
assert.equal(flowIn.reduce((p, t) => p + t.amount, 0), m.money_in);
assert.equal(-flowOut.reduce((p, t) => p + t.amount, 0), m.money_out);

// Week 14–20 Dec: 7/31 of each everyday budget; bills only count against the month.
const w = summariseWeek('2026-12-14', '2026-12-20', txns, cats, 0.8);
const wg = w.categories.find((r) => r.category_id === 'groceries')!;
const wb = w.categories.find((r) => r.category_id === 'bills')!;
assert.equal(wg.spent, 45);
assert.equal(wg.budget, 70); // 310 × 7/31
assert.equal(wb.budget, null);
assert.equal(wb.monthly_only, true);
assert.equal(wb.spent, 0); // rent went out on the 1st, not this week
assert.equal(w.total_budget, 70);
assert.equal(w.money_in, 2000);

// The week the rent goes out lists it under bills, with no weekly budget.
const w1 = summariseWeek('2026-12-01', '2026-12-06', txns, cats, 0.8);
assert.equal(w1.bills_out, 600);
assert.equal(w1.everyday_out, 0);
assert.equal(w1.categories.find((r) => r.category_id === 'bills')!.status, 'none');

// A month's weeks add up exactly to the month, bills included.
const weeks = weeksOfMonth('2026-12-01').map((x) => summariseWeek(x.from, x.to, txns, cats, 0.8));
assert.equal(weeks.reduce((p, x) => p + x.money_out, 0), m.money_out);
assert.equal(m.money_out, 875);
assert.equal(weeks.reduce((p, x) => p + x.total_budget, 0), 310); // everyday budgets share out exactly

// Transfers: equal and opposite on different accounts within 2 days.
const t = detectTransfers([
  { id: 'out', account_id: 'lloyds', booking_date: '2026-12-15', amount: -150 },
  { id: 'in', account_id: 'monzo', booking_date: '2026-12-16', amount: 150 },
  { id: 'shop', account_id: 'monzo', booking_date: '2026-12-16', amount: -150 },
]);
assert.deepEqual([...t].sort(), ['in', 'out']);

// Categorisation order: your rules, then UK merchants, then Endute, then MCC.
const known = new Set(['groceries', 'eating_out', 'transport', 'bills', 'pets', 'other']);
assert.equal(categorise({ description: 'TESCO STORES 3021', amount: -12 }, [], known), 'groceries');
assert.equal(categorise({ description: 'TESCO STORES 3021', amount: -12 }, [{ match: 'tesco', category_id: 'pets' }], known), 'pets');
assert.equal(categorise({ description: 'CARD PAYMENT', enrichment_category: 'Restaurants', amount: -9 }, [], known), 'eating_out');
assert.equal(categorise({ description: 'XYZ LTD', merchant_category_code: '5812', amount: -9 }, [], known), 'eating_out');
assert.equal(categorise({ description: 'SALARY ACME', amount: 2000 }, [], known), 'income');
assert.equal(categorise({ description: 'MYSTERY', amount: -1 }, [], known), 'other');
assert.equal(ruleKeyFor({ description: 'PRET A MANGER 4471 *123', amount: -4 }), 'pret a manger');

// Endute's "Parent > Child" categories, from the sandbox bank (20 Dec 2026).
const endute: [string, string][] = [
  ['Food & Dining > Groceries', 'groceries'],
  ['Food & Dining > Coffee Shops', 'eating_out'],
  ['Food & Dining > Restaurants & Dining Out', 'eating_out'],
  ['Food & Dining > Takeaway / Fast Food', 'eating_out'],
  ['Transportation > Fuel', 'transport'],
  ['Bills & Utilities > Gas & Electricity', 'bills'],
  ['Bills & Utilities > Internet', 'bills'],
  ['Bills & Utilities > Water & Sewer', 'bills'],
  ['Taxes > Council Tax', 'bills'],
  ['Insurance > Auto', 'bills'],
  ['Subscriptions > Streaming & Media', 'subscriptions'],
  ['Subscriptions > Fitness & Sports', 'subscriptions'],
  ['Shopping > Clothing', 'shopping'],
  ['Shopping > General / Online', 'shopping'],
  ['Shopping > Electronics', 'shopping'],
  ['Shopping > Home Goods', 'shopping'],
  ['Home & Garden > Furniture', 'shopping'],
];
for (const [label, want] of endute) assert.equal(fromEnrichment(label), want, label);
assert.equal(fromEnrichment('Something > Unknown'), null);
// Endute's category beats the keyword list, your own rules beat both.
assert.equal(categorise({ description: 'BOOTS', merchant_name: 'Boots', enrichment_category: 'Shopping > General / Online', amount: -7.67 }, [], known), 'shopping');
assert.equal(categorise({ description: 'BOOTS', merchant_name: 'Boots', enrichment_category: 'Shopping > General / Online', amount: -7.67 }, [{ match: 'boots', category_id: 'pets' }], known), 'pets');
// Refunds and salary are money in, whatever Endute calls them.
assert.equal(categorise({ description: 'EDF', enrichment_category: 'Other Income > Reimbursement', amount: 7.76 }, [], known), 'income');

console.log('All shared checks passed.');
