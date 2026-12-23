import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';

import ThisMonth from '@/app/(tabs)/index';
import type { CategoryPeriod, PeriodSummary } from '@shared/budget';

import { flush, renderStore } from '../helpers';

jest.mock('@/lib/supabase', () => ({ supabase: null, isBackendConfigured: false }));

let mockSummary: PeriodSummary;
jest.mock('@/hooks/use-period', () => {
  const actual = jest.requireActual('@shared/week');
  return {
    useThisMonthStart: () => '2026-12-01',
    useMonthSummary: () => mockSummary,
    useWeeksOfMonth: (start: string) =>
      actual.weeksOfMonth(start).map((w: { from: string; to: string }) => ({
        kind: 'week', ...w, money_in: 0, money_out: 0, everyday_out: 0, bills_out: 0, bill_ids: [], total_budget: 0, categories: [],
      })),
  };
});

let mockForecast: any;
jest.mock('@/hooks/use-upcoming', () => ({ useUpcoming: () => mockForecast }));
const noForecast = () => ({ items: [], upcoming: [], totals: { total: 0, spending: 0, set_aside: 0 }, byCategory: [], paid: { list: [], total: 0 } });
const due = (name: string, date: string, key = name, category_id = 'bills', amount = 10) => ({ key, name, category_id, date, amount, approx: false, late: false });

const row = (id: string, spent: number, budget: number | null, status: CategoryPeriod['status'] = 'ok', ratio: number | null = budget ? spent / budget : null): CategoryPeriod =>
  ({ category_id: id, spent, budget, ratio, status, txn_ids: [], monthly_only: false });
const summary = (categories: CategoryPeriod[]): PeriodSummary => ({
  kind: 'month', from: '2026-12-01', to: '2026-12-31', money_in: 0, money_out: 0, everyday_out: 0, bills_out: 0, bill_ids: [], total_budget: 100, categories,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockForecast = noForecast();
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
  it('says when a spread payment leaves the weeks and the month apart', async () => {
    await open();
    expect(screen.queryByText(/^Weeks show a spread payment/)).toBeNull();
    mockSummary = { ...summary([row('groceries', 50, 100)]), money_out: 550 };
    await open();
    expect(screen.getByText('Weeks show a spread payment as its monthly share, so they add up to £550.00 less than the month.')).toBeTruthy();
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
  it('shows what is still to come, and what it leaves for everyday spending', async () => {
    mockSummary = summary([row('groceries', 50, 100)]);
    mockForecast = {
      ...noForecast(),
      upcoming: [due('PureGym', '2026-12-22'), due('ISA', '2026-12-29', 'isa', 'investments', 200)],
      totals: { total: 210, spending: 10, set_aside: 200 },
      byCategory: [{ category_id: 'groceries', spent: 50, due: 10, forecast: 60, budget: 100, over: 0 }],
    };
    await open();
    expect(screen.getByText('Still to come')).toBeTruthy();
    expect(screen.getByText('£210.00')).toBeTruthy();
    expect(screen.getByText(/£40.00 of your budget is left for everyday spending/)).toBeTruthy();
    expect(screen.getByText('£10.00 still due · £40.00 to spare')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^PureGym, /));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/recurring/[key]', params: { key: 'PureGym' } });
    await fireEvent.press(screen.getByLabelText('See all upcoming payments'));
    expect(router.push).toHaveBeenCalledWith('/upcoming');
  });
  it('warns before a category goes over because of a payment still due', async () => {
    mockSummary = summary([row('groceries', 90, 100, 'warning')]);
    mockForecast = {
      ...noForecast(),
      upcoming: [due('Insurance', '2026-12-29')],
      totals: { total: 10, spending: 10, set_aside: 0 },
      byCategory: [{ category_id: 'groceries', spent: 90, due: 10, forecast: 100, budget: 100, over: 0 }],
    };
    await open();
    expect(screen.getByText("Groceries is at 90% of this month's budget")).toBeTruthy();
    mockForecast.byCategory = [{ category_id: 'groceries', spent: 90, due: 30, forecast: 120, budget: 100, over: 20 }];
    await open();
    expect(screen.getByText('Groceries is on course to go £20.00 over by the end of the month')).toBeTruthy();
    mockSummary = summary([row('groceries', 90, 100, 'warning'), row('transport', 90, 100, 'warning')]);
    mockForecast.byCategory.push({ category_id: 'transport', spent: 90, due: 30, forecast: 120, budget: 100, over: 20 });
    await open();
    expect(screen.getByText('2 categories are on course to go over budget')).toBeTruthy();
  });
  it('says so when the bills take you over budget, and copes with no budgets', async () => {
    mockSummary = summary([row('groceries', 95, 100, 'warning')]);
    mockForecast = {
      ...noForecast(),
      upcoming: [due('Insurance', '2026-12-29', 'ins', 'bills', 30)],
      totals: { total: 30, spending: 30, set_aside: 0 },
      byCategory: [{ category_id: 'groceries', spent: 95, due: 30, forecast: 125, budget: 100, over: 25 }],
    };
    await open();
    expect(screen.getByText(/which takes you £25.00 over budget/)).toBeTruthy();
    mockSummary = { ...summary([row('groceries', 5, null)]), total_budget: 0 };
    mockForecast = { ...mockForecast, byCategory: [] };
    await open();
    expect(screen.getByText(/£30.00 of bills and subscriptions\./)).toBeTruthy();
  });
  it('does not show still-to-come for a past month', async () => {
    mockForecast = { ...noForecast(), upcoming: [due('PureGym', '2026-12-22')], totals: { total: 10, spending: 10, set_aside: 0 } };
    await open();
    expect(screen.getByText('Still to come')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Previous month'));
    expect(screen.queryByText('Still to come')).toBeNull();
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
