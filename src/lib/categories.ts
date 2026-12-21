import type { Category } from './types';

// Liban's categories, in his order, in the pastel look. Budgets are monthly,
// in pounds (guesses for the sample; set your own on the Budgets tab).
export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'groceries', name: 'Groceries', emoji: '🛒', color: '#7CC4B2', monthly_budget: 300, spread_monthly: false, sort: 0, builtin: true },
  { id: 'eating_out', name: 'Eating Out', emoji: '🍽️', color: '#F4A77E', monthly_budget: 300, spread_monthly: false, sort: 1, builtin: true },
  { id: 'transport', name: 'Transport', emoji: '🚌', color: '#8EB4E8', monthly_budget: 215, spread_monthly: false, sort: 2, builtin: true },
  { id: 'bills', name: 'Bills', emoji: '💡', color: '#B3A6E0', monthly_budget: 975, spread_monthly: true, sort: 3, builtin: true },
  { id: 'subscriptions', name: 'Subscriptions', emoji: '📺', color: '#D2A98C', monthly_budget: 52, spread_monthly: true, sort: 4, builtin: true },
  { id: 'entertainment', name: 'Entertainment', emoji: '🎬', color: '#EBA0C6', monthly_budget: 110, spread_monthly: false, sort: 5, builtin: true },
  { id: 'health', name: 'Health', emoji: '💊', color: '#8ECDE6', monthly_budget: 65, spread_monthly: false, sort: 6, builtin: true },
  { id: 'shopping', name: 'Shopping', emoji: '🛍️', color: '#EBCB6E', monthly_budget: 260, spread_monthly: false, sort: 7, builtin: true },
  { id: 'other', name: 'Other', emoji: '📦', color: '#B5BAC2', monthly_budget: null, spread_monthly: false, sort: 8, builtin: true },
];

/** The first design's colours and icons, so saved built-in categories can move to the new look. */
export const OLD_BUILTIN_LOOK: Record<string, { color: string; emoji: string }> = {
  groceries: { color: '#0F6E64', emoji: '🛒' },
  eating_out: { color: '#D97706', emoji: '🍜' },
  transport: { color: '#2563EB', emoji: '🚆' },
  bills: { color: '#7C3AED', emoji: '🧾' },
  subscriptions: { color: '#DB2777', emoji: '🔁' },
  entertainment: { color: '#0891B2', emoji: '🎟️' },
  health: { color: '#16A34A', emoji: '💊' },
  shopping: { color: '#9333EA', emoji: '🛍️' },
  other: { color: '#64748B', emoji: '📦' },
};

/** Not budget categories: shown outside spending. */
export const SYSTEM_CATEGORIES: Record<string, { name: string; emoji: string; color: string }> = {
  income: { name: 'Money in', emoji: '💷', color: '#0F6E64' },
  transfer: { name: 'Transfer', emoji: '↔️', color: '#94A3B8' },
};

/** Swatches offered for a new category (pastels, to sit with the built-in ones). */
export const CATEGORY_COLOURS = ['#86D1B9', '#D9A37F', '#A3AAF0', '#F0A1B8', '#C9D47A', '#8FCFE8'];

/** A quick pick of 16; any emoji can be typed instead. */
export const CATEGORY_EMOJIS = [
  '🐶', '🎁', '✈️', '🏋️', '📚', '🧒', '💇', '🎮', '🏠', '🚗', '☕', '🍺', '🎵', '💻', '🌱', '👕',
];

/** Keep only the last emoji (or character) typed, so a field holds exactly one. */
export function lastEmoji(text: string): string {
  const t = text.trim();
  if (!t) return '';
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: 'grapheme' }) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
  if (Seg) {
    const parts = Array.from(new Seg(undefined, { granularity: 'grapheme' }).segment(t), (x) => x.segment);
    return parts[parts.length - 1] ?? '';
  }
  return t.length <= 8 ? t : Array.from(t).slice(-1)[0];
}

export function slugify(name: string): string {
  return (
    name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) ||
    'category'
  );
}
