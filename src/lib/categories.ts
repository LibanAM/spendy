import type { Category } from './types';

// Liban's categories, in his order. Budgets are monthly, in pounds (guesses
// for the sample; set your own on the Budgets tab).
export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'groceries', name: 'Groceries', emoji: '🛒', color: '#0F6E64', monthly_budget: 300, spread_monthly: false, sort: 0, builtin: true },
  { id: 'eating_out', name: 'Eating out', emoji: '🍜', color: '#D97706', monthly_budget: 300, spread_monthly: false, sort: 1, builtin: true },
  { id: 'transport', name: 'Transport', emoji: '🚆', color: '#2563EB', monthly_budget: 215, spread_monthly: false, sort: 2, builtin: true },
  { id: 'bills', name: 'Bills', emoji: '🧾', color: '#7C3AED', monthly_budget: 975, spread_monthly: true, sort: 3, builtin: true },
  { id: 'subscriptions', name: 'Subscriptions', emoji: '🔁', color: '#DB2777', monthly_budget: 52, spread_monthly: true, sort: 4, builtin: true },
  { id: 'entertainment', name: 'Entertainment', emoji: '🎟️', color: '#0891B2', monthly_budget: 110, spread_monthly: false, sort: 5, builtin: true },
  { id: 'health', name: 'Health', emoji: '💊', color: '#16A34A', monthly_budget: 65, spread_monthly: false, sort: 6, builtin: true },
  { id: 'shopping', name: 'Shopping', emoji: '🛍️', color: '#9333EA', monthly_budget: 260, spread_monthly: false, sort: 7, builtin: true },
  { id: 'other', name: 'Other', emoji: '📦', color: '#64748B', monthly_budget: null, spread_monthly: false, sort: 8, builtin: true },
];

/** Not budget categories: shown outside spending. */
export const SYSTEM_CATEGORIES: Record<string, { name: string; emoji: string; color: string }> = {
  income: { name: 'Money in', emoji: '💷', color: '#0F6E64' },
  transfer: { name: 'Transfer', emoji: '↔️', color: '#94A3B8' },
};

export const CATEGORY_COLOURS = [
  '#0F6E64', '#D97706', '#2563EB', '#7C3AED', '#DB2777', '#0891B2',
  '#16A34A', '#9333EA', '#64748B', '#B45309', '#BE123C', '#4F46E5',
];

export const CATEGORY_EMOJIS = [
  '🐶', '🎁', '✈️', '🏋️', '📚', '🧒', '💇', '🎮', '🏠', '🚗', '☕', '🍺',
  '🎵', '💻', '🌱', '🧴', '👕', '💼', '🎓', '❤️', '🍼', '🛠️', '⚽', '📦',
];

export function slugify(name: string): string {
  return (
    name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) ||
    'category'
  );
}
