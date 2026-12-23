import { act, screen, userEvent } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import Budgets from '@/app/(tabs)/budgets';
import CategoryScreen from '@/app/category/[id]';
import MoneyFlow from '@/app/money/[kind]';
import Upcoming from '@/app/upcoming';
import WeekView from '@/app/week/[from]';

import { fakeSupabase, flush, renderStore, type FakeSupabase } from '../helpers';

let mockFake: FakeSupabase;
jest.mock('@/lib/supabase', () => ({ get supabase() { return mockFake.client; }, isBackendConfigured: true }));

beforeEach(() => {
  mockFake = fakeSupabase();
  mockFake.tables = { categories: { data: [{ id: 'groceries', name: 'Groceries', emoji: '🛒', color: '#6a994e', monthly_budget: '200', spread_monthly: false, sort: 0, builtin: true }] } };
  jest.clearAllMocks();
});

// The screen's own scroll view (the first host ScrollView in the tree).
const scroller = () => screen.container.queryAll((n: any) => String(n.type).includes('ScrollView'))[0];

const screens: [string, ReactElement, Record<string, string>][] = [
  ['Budgets', <Budgets />, {}],
  ['Upcoming', <Upcoming />, {}],
  ['Money in', <MoneyFlow />, { kind: 'in' }],
  ['Week', <WeekView />, { from: '2026-12-07' }],
  ['Category', <CategoryScreen />, { id: 'groceries' }],
];

describe('Swipe down to sync', () => {
  it.each(screens)('%s asks for a sync when pulled down', async (_name, element, params) => {
    (globalThis as any).__params = params;
    await renderStore(element);
    await flush();
    mockFake.invoke.mockClear();
    await act(async () => { await userEvent.pullToRefresh(scroller()); await flush(); });
    expect(mockFake.invoke).toHaveBeenCalledWith('sync', { body: { source: 'app' } });
  });
});
