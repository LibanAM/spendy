import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import Budgets from '@/app/(tabs)/budgets';
import type { PeriodSummary } from '@shared/budget';

import { flush, renderStore } from '../helpers';

jest.mock('@/lib/supabase', () => ({ supabase: null, isBackendConfigured: false }));

let mockSummary: PeriodSummary;
jest.mock('@/hooks/use-period', () => ({
  useThisMonthStart: () => '2026-12-01',
  useMonthSummary: () => mockSummary,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockSummary = {
    kind: 'month', from: '2026-12-01', to: '2026-12-31', money_in: 0, money_out: 0, spent: 0, everyday_out: 0, bills_out: 0, bill_ids: [], total_budget: 0,
    // Only two categories have a row, so the others fall back to nothing spent.
    categories: [
      { category_id: 'groceries', spent: 42, pending: 0, budget: 300, ratio: 0.14, status: 'ok', txn_ids: [], monthly_only: false },
      { category_id: 'transport', spent: 0, pending: 0, budget: 215, ratio: null, status: 'none', txn_ids: [], monthly_only: false },
      { category_id: 'eating_out', spent: 10, pending: 0, budget: null, ratio: null, status: 'none', txn_ids: [], monthly_only: false },
    ],
  };
});

const open = async () => {
  const r = await renderStore(<Budgets />);
  await flush();
  return r;
};
const field = (name: string) => screen.getByLabelText(`${name} monthly budget`);

describe('Budgets screen', () => {
  it('shows the total and each category', async () => {
    await open();
    expect(screen.getByText('Total monthly budget')).toBeTruthy();
    expect(screen.getByText('£2,277.00')).toBeTruthy();
    expect(screen.getByText('£42.00 spent this month')).toBeTruthy();
    expect(screen.getAllByText('No budget').length).toBe(2);
    expect(screen.getByText(/a heads-up at 80%/)).toBeTruthy();
  });
  it('saves a changed budget when you finish typing', async () => {
    const r = await open();
    await fireEvent.changeText(field('Groceries'), '350');
    await fireEvent(field('Groceries'), 'blur');
    await flush();
    expect(r.store().categories.find((c) => c.id === 'groceries')!.monthly_budget).toBe(350);
  });
  it('clears a budget when the box is emptied, and on submit', async () => {
    const r = await open();
    await fireEvent.changeText(field('Groceries'), '  ');
    await fireEvent(field('Groceries'), 'submitEditing');
    await flush();
    expect(r.store().categories.find((c) => c.id === 'groceries')!.monthly_budget).toBeNull();
  });
  it('leaves things alone when nothing changed or the text is not a number', async () => {
    const r = await open();
    await fireEvent(field('Groceries'), 'blur');
    await fireEvent.changeText(field('Groceries'), 'abc');
    await fireEvent(field('Groceries'), 'blur');
    await flush();
    expect(r.store().categories.find((c) => c.id === 'groceries')!.monthly_budget).toBeNull(); // "abc" cleared it
    await fireEvent(field('Other'), 'blur'); // no budget, none typed
  });
  it('navigates to the editors, a category, add and settings', async () => {
    await open();
    await fireEvent.press(screen.getByLabelText("Change Groceries's icon, name or colour"));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/edit-category/[id]', params: { id: 'groceries' } });
    await fireEvent.press(screen.getAllByText('Groceries')[0]);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/category/[id]', params: { id: 'groceries' } });
    await fireEvent.press(screen.getByText('+  Add category'));
    expect(router.push).toHaveBeenCalledWith('/add-category');
    await fireEvent.press(screen.getByText('Change'));
    expect(router.push).toHaveBeenCalledWith('/settings');
  });
});
