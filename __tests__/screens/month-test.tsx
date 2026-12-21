import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';

import ThisMonth from '@/app/(tabs)/index';
import type { CategoryPeriod, PeriodSummary } from '@shared/budget';

import { flush, renderStore } from '../helpers';

jest.mock('@/lib/supabase', () => ({ supabase: null, isBackendConfigured: false }));
jest.mock('@shared/week', () => ({ ...jest.requireActual('@shared/week'), todayLondon: () => '2026-12-21' }));

let mockSummary: PeriodSummary;
jest.mock('@/hooks/use-period', () => {
  const actual = jest.requireActual('@shared/week');
  return {
    useThisMonthStart: () => '2026-12-01',
    useMonthSummary: () => mockSummary,
    useWeeksOfMonth: (start: string) =>
      actual.weeksOfMonth(start).map((w: { from: string; to: string }) => ({
        kind: 'week', ...w, money_in: 0, money_out: 0, everyday_out: 0, bills_out: 0, total_budget: 0, categories: [],
      })),
  };
});

const row = (id: string, spent: number, budget: number | null, status: CategoryPeriod['status'] = 'ok', ratio: number | null = budget ? spent / budget : null): CategoryPeriod =>
  ({ category_id: id, spent, budget, ratio, status, txn_ids: [], monthly_only: false });
const summary = (categories: CategoryPeriod[]): PeriodSummary => ({
  kind: 'month', from: '2026-12-01', to: '2026-12-31', money_in: 0, money_out: 0, everyday_out: 0, bills_out: 0, total_budget: 100, categories,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockSummary = summary([row('groceries', 50, 100), row('eating_out', 10, null), row('transport', 0, null)]);
});

const open = async () => {
  const r = await renderStore(<ThisMonth />);
  await flush();
  return r;
};

describe('This month screen', () => {
  it('shows the month, weeks and categories', async () => {
    await open();
    expect(screen.getByText('This month')).toBeTruthy();
    expect(screen.getByText('December 2026')).toBeTruthy();
    expect(screen.getByText('Groceries')).toBeTruthy();
    expect(screen.getByText('Eating Out')).toBeTruthy();
    expect(screen.getByText('Nothing spent on Transport.')).toBeTruthy();
    expect(screen.getByText('Week 5')).toBeTruthy();
    expect(screen.getByText(/Showing sample data/)).toBeTruthy();
  });
  it('hides the quiet-categories note when every category has something', async () => {
    mockSummary = summary([row('groceries', 50, 100)]);
    await open();
    expect(screen.queryByText(/Nothing spent on/)).toBeNull();
  });
  it('warns about overspend and near-misses', async () => {
    mockSummary = summary([row('groceries', 150, 100, 'over')]);
    await open();
    expect(screen.getByText("Groceries is over this month's budget")).toBeTruthy();
    mockSummary = summary([row('groceries', 150, 100, 'over'), row('transport', 150, 100, 'over')]);
    await open();
    expect(screen.getByText('2 categories are over budget')).toBeTruthy();
    mockSummary = summary([row('groceries', 85, 100, 'warning')]);
    await open();
    expect(screen.getByText("Groceries is at 85% of this month's budget")).toBeTruthy();
    mockSummary = summary([row('groceries', 85, 100, 'warning'), row('transport', 90, 100, 'warning', null)]);
    await open();
    expect(screen.getByText('2 categories are close to their budget')).toBeTruthy();
    mockSummary = summary([row('groceries', 85, 100, 'warning', null)]);
    await open();
    expect(screen.getByText("Groceries is at 0% of this month's budget")).toBeTruthy();
  });
  it('moves between months', async () => {
    await open();
    await fireEvent.press(screen.getByLabelText('Previous month'));
    expect(screen.getByText('Looking back')).toBeTruthy();
    expect(screen.getByText('November 2026')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Next month'));
    expect(screen.getByText('This month')).toBeTruthy();
  });
  it('opens settings, weeks, categories and the budgets tab', async () => {
    await open();
    await fireEvent.press(screen.getByLabelText('Settings'));
    expect(router.push).toHaveBeenCalledWith('/settings');
    await fireEvent.press(screen.getByLabelText(/^Week 2,/));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/week/[from]', params: { from: '2026-12-07', to: '2026-12-13' } });
    await fireEvent.press(screen.getByLabelText(/^Groceries, /));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/category/[id]', params: { id: 'groceries', month: '2026-12-01' } });
    await fireEvent.press(screen.getByText('Edit budgets'));
    expect(router.navigate).toHaveBeenCalledWith('/budgets');
  });
  it('shows a refresh error, and refreshing again clears it', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk full'));
    await open();
    expect(screen.getByText('Couldn’t refresh: disk full')).toBeTruthy();
    const scroll = screen.root!;
    await act(async () => { await userEvent.pullToRefresh(scroll); await new Promise((x) => setTimeout(x, 1200)); });
    expect(screen.queryByText(/Couldn’t refresh/)).toBeNull();
  });
});
