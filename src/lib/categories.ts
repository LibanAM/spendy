import type { Category } from './types';

// Liban's categories, in his order, in the pastel look. Budgets are monthly,
// in pounds (guesses for the sample; set your own on the Budgets tab).
export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'groceries', name: 'Groceries', emoji: '🛒', color: '#7CC4B2', monthly_budget: 300, spread_monthly: false, sort: 0, builtin: true },
  { id: 'eating_out', name: 'Eating Out', emoji: '🍽️', color: '#F4A77E', monthly_budget: 300, spread_monthly: false, sort: 1, builtin: true },
  { id: 'transport', name: 'Transport', emoji: '🚌', color: '#8EB4E8', monthly_budget: 215, spread_monthly: false, sort: 2, builtin: true },
  { id: 'car', name: 'Car', emoji: '🚗', color: '#E89C9C', monthly_budget: null, spread_monthly: false, sort: 3, builtin: true },
  { id: 'bills', name: 'Bills', emoji: '💡', color: '#B3A6E0', monthly_budget: 975, spread_monthly: true, sort: 4, builtin: true },
  { id: 'subscriptions', name: 'Subscriptions', emoji: '📺', color: '#D2A98C', monthly_budget: 52, spread_monthly: true, sort: 5, builtin: true },
  { id: 'entertainment', name: 'Entertainment', emoji: '🎬', color: '#EBA0C6', monthly_budget: 110, spread_monthly: false, sort: 6, builtin: true },
  { id: 'health', name: 'Health', emoji: '💊', color: '#B7D87C', monthly_budget: 65, spread_monthly: false, sort: 7, builtin: true },
  { id: 'shopping', name: 'Shopping', emoji: '🛍️', color: '#EBCB6E', monthly_budget: 260, spread_monthly: false, sort: 8, builtin: true },
  { id: 'other', name: 'Other', emoji: '📦', color: '#B5BAC2', monthly_budget: null, spread_monthly: false, sort: 9, builtin: true },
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

/** Not budget categories: shown outside spending. Their ids are reserved, so a custom category can't take them. */
export const SYSTEM_CATEGORIES: Record<string, { name: string; emoji: string; color: string }> = {
  income: { name: 'Money in', emoji: '💷', color: '#0F6E64' },
  transfer: { name: 'Transfer', emoji: '↔️', color: '#94A3B8' },
  // Set aside, not spent: no budget, left out of "Spent".
  savings: { name: 'Savings', emoji: '🐷', color: '#9CE8E8' },
  investments: { name: 'Investments', emoji: '📈', color: '#DCB1F1' },
};

/**
 * Pastel swatches for a category, in rainbow order then neutrals. Every
 * built-in category's colour is in here, and each swatch is clearly different
 * from the others, so each category can have a colour of its own.
 */
export const CATEGORY_COLOURS = [
  '#E89C9C', '#F1BCB1', '#F4A77E', '#F1D1B1', '#E8CE9C', '#EBCB6E', '#F1E7B1', '#DBE89C', '#B7D87C', '#D1F1B1',
  '#9CE89C', '#B1F1BC', '#9CE8C2', '#B1F1DC', '#7CC4B2', '#9CE8E8', '#B1E7F1', '#B1D1F1', '#8EB4E8', '#B1BCF1',
  '#9C9CE8', '#B3A6E0', '#C29CE8', '#DCB1F1', '#E89CE8', '#F1B1E7', '#EBA0C6', '#F1B1BC', '#D2A98C', '#B5BAC2',
];

/** The first swatch no category is using yet (or the first swatch, if all are taken). */
export function nextFreeColour(used: Iterable<string>): string {
  const taken = new Set(Array.from(used, (c) => c.toLowerCase()));
  return CATEGORY_COLOURS.find((c) => !taken.has(c.toLowerCase())) ?? CATEGORY_COLOURS[0];
}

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
