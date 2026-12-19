// Quick checks for the shared budget maths. Run: node scripts/test-shared.mts
import assert from 'node:assert/strict';

import { detectTransfers, summariseWeek } from '../supabase/functions/_shared/budget.ts';
import { categorise, ruleKeyFor } from '../supabase/functions/_shared/categorise.ts';
import { weekStart } from '../supabase/functions/_shared/week.ts';

// Weeks start on Monday.
assert.equal(weekStart('2026-12-19'), '2026-12-14'); // Saturday → Monday
assert.equal(weekStart('2026-12-14'), '2026-12-14');
assert.equal(weekStart('2026-12-20'), '2026-12-14'); // Sunday still same week

const cats = [
  { id: 'groceries', name: 'Groceries', spread_monthly: false, weekly_budget: 50 },
  { id: 'bills', name: 'Bills', spread_monthly: true, weekly_budget: 150 },
];
const txns = [
  { id: 'a', booking_date: '2026-12-15', amount: -45, category_id: 'groceries', is_transfer: false },
  { id: 'b', booking_date: '2026-12-01', amount: -600, category_id: 'bills', is_transfer: false },
  { id: 'c', booking_date: '2026-12-16', amount: 2000, category_id: 'income', is_transfer: false },
  { id: 'd', booking_date: '2026-12-16', amount: -100, category_id: 'transfer', is_transfer: true },
  { id: 'e', booking_date: '2026-12-08', amount: -30, category_id: 'groceries', is_transfer: false }, // last week
];
const s = summariseWeek('2026-12-14', txns, cats, 0.8);
const g = s.categories.find((r) => r.category_id === 'groceries')!;
const b = s.categories.find((r) => r.category_id === 'bills')!;
assert.equal(g.spent, 45);
assert.equal(g.status, 'warning'); // 90% ≥ 80%
assert.equal(b.spent, 138.46); // £600 × 12 ÷ 52
assert.equal(b.status, 'warning');
assert.equal(s.money_in, 2000); // income shown, never added to budgets
assert.equal(s.total_budget, 200);

// A bill booked more than a month before the week's end no longer counts.
const later = summariseWeek('2027-01-04', txns, cats, 0.8);
assert.equal(later.categories.find((r) => r.category_id === 'bills')!.spent, 0);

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

console.log('All shared checks passed.');
