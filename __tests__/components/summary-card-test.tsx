import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Text } from 'react-native';

import { SummaryCard } from '@/components/summary-card';
import { DEFAULT_CATEGORIES } from '@/lib/categories';
import type { CategoryPeriod, PeriodSummary } from '@shared/budget';

const row = (id: string, spent: number, budget: number | null, status: CategoryPeriod['status'] = 'ok'): CategoryPeriod => ({
  category_id: id, spent, pending: 0, budget, ratio: budget ? spent / budget : null, status, txn_ids: [], monthly_only: false,
});
const summary = (over: Partial<PeriodSummary> = {}): PeriodSummary => ({
  kind: 'month', from: '2026-12-01', to: '2026-12-31', money_in: 2000, money_out: 700, spent: 700, everyday_out: 700, bills_out: 0, bill_ids: [], total_budget: 1000,
  categories: [row('groceries', 300, 400), row('bills', 400, 600), row('unknown', 0, 0), row('mystery', 5, 10), row('nobudget', 9, null)], ...over,
});

describe('SummaryCard', () => {
  it('shows the month with money left, days to go and its footer', async () => {
    await render(<SummaryCard s={summary()} categories={DEFAULT_CATEGORIES} daysLeft={10}><Text>extra</Text></SummaryCard>);
    expect(screen.getByText('Spent this month')).toBeTruthy();
    expect(screen.getAllByText('£700.00').length).toBe(2); // the big number and the Money out half
    expect(screen.getByText('of £1,000.00')).toBeTruthy();
    expect(screen.getByText('£295.00 left · 10 days to go')).toBeTruthy();
    expect(screen.getByText('71% used')).toBeTruthy();
    expect(screen.getByText('extra')).toBeTruthy();
    expect(screen.getByText('£2,000.00')).toBeTruthy();
  });
  it('counts a share of a spread payment as spent, and all of it as money out', async () => {
    await render(<SummaryCard s={summary({ money_out: 1250 })} categories={DEFAULT_CATEGORIES} />);
    expect(screen.getByText('£700.00')).toBeTruthy();
    expect(screen.getByLabelText('Money out £1,250.00. Show all.')).toBeTruthy();
  });
  it('opens the lists behind Money in and Money out', async () => {
    await render(<SummaryCard s={summary()} categories={DEFAULT_CATEGORIES} />);
    await fireEvent.press(screen.getByLabelText('Money in £2,000.00. Show all.'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/money/[kind]', params: { kind: 'in', month: '2026-12-01' } });
    await fireEvent.press(screen.getByLabelText('Money out £700.00. Show all.'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/money/[kind]', params: { kind: 'out', month: '2026-12-01' } });
  });
  it('shows overspend in a past month', async () => {
    await render(<SummaryCard s={summary({ money_out: 1100, categories: [row('groceries', 1100, 1000, 'over')] })} categories={DEFAULT_CATEGORIES} daysLeft={null} />);
    expect(screen.getByText('£100.00 over')).toBeTruthy();
  });
  it('handles no budgets', async () => {
    await render(<SummaryCard s={summary({ total_budget: 0, categories: [] })} categories={DEFAULT_CATEGORIES} />);
    expect(screen.getByText('No budgets set yet')).toBeTruthy();
    await render(<SummaryCard s={summary({ total_budget: 0, money_out: 0, categories: [row('groceries', 0, 10)] })} categories={DEFAULT_CATEGORIES} />);
  });
  it('shows a week without the footer, counting categories over', async () => {
    const week = summary({ kind: 'week', everyday_out: 150, categories: [row('groceries', 150, 100, 'over'), row('bills', 90, 100, 'over'), row('health', 5, 100)] });
    await render(<SummaryCard s={week} categories={DEFAULT_CATEGORIES} />);
    expect(screen.getByText('Everyday spending')).toBeTruthy();
    expect(screen.getByText(/2 categories over/)).toBeTruthy();
    expect(screen.queryByText('Money in')).toBeNull();
    await render(<SummaryCard s={summary({ kind: 'week', categories: [row('groceries', 150, 100, 'over')] })} categories={DEFAULT_CATEGORIES} />);
    expect(screen.getByText(/1 category over/)).toBeTruthy();
    await render(<SummaryCard s={summary({ kind: 'week', categories: [row('groceries', 5, 100)] })} categories={DEFAULT_CATEGORIES} />);
  });
});
