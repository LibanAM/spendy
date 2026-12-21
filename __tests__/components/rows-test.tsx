import { fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { CategoryRow } from '@/components/category-row';
import { TxnRow, useTxnLookups } from '@/components/txn-row';
import { WeekRow } from '@/components/week-row';
import { useColours } from '@/hooks/use-theme';
import { DEFAULT_CATEGORIES } from '@/lib/categories';
import type { Transaction } from '@/lib/types';
import type { CategoryPeriod, PeriodSummary } from '@shared/budget';

import { flush, renderStore } from '../helpers';

jest.mock('@/lib/supabase', () => ({ supabase: null, isBackendConfigured: false }));

const cat = DEFAULT_CATEGORIES[0];
const row = (over: Partial<CategoryPeriod> = {}): CategoryPeriod => ({
  category_id: 'groceries', spent: 50, budget: 100, ratio: 0.5, status: 'ok', txn_ids: [], monthly_only: false, ...over,
});

describe('CategoryRow', () => {
  it('shows what is left, with its name and spend', async () => {
    const onPress = jest.fn();
    await render(<CategoryRow cat={cat} row={row()} onPress={onPress} />);
    expect(screen.getByText('£50.00 left')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Groceries, £50.00 spent of £100.00'));
    expect(onPress).toHaveBeenCalled();
  });
  it('flags warnings and overspend', async () => {
    await render(<CategoryRow cat={cat} row={row({ status: 'warning', ratio: 0.85, spent: 85 })} />);
    expect(screen.getByText(/85% used/)).toBeTruthy();
    await render(<CategoryRow cat={cat} row={row({ status: 'over', ratio: 1.2, spent: 120 })} />);
    expect(screen.getByText('£20.00 over')).toBeTruthy();
    await render(<CategoryRow cat={cat} row={row({ status: 'warning', ratio: null, spent: 80 })} />);
    await render(<CategoryRow cat={cat} row={row({ ratio: null })} />);
  });
  it('says when there is no budget', async () => {
    await render(<CategoryRow cat={cat} row={row({ budget: null, ratio: null, status: 'none' })} />);
    expect(screen.getByText('No budget set')).toBeTruthy();
    expect(screen.getByLabelText('Groceries, £50.00 spent')).toBeTruthy();
  });
});

const week = (over: Partial<PeriodSummary> = {}): PeriodSummary => ({
  kind: 'week', from: '2026-12-14', to: '2026-12-20', money_in: 0, money_out: 60, everyday_out: 60, bills_out: 0, total_budget: 100,
  categories: [row({ spent: 60 }), row({ category_id: 'bills', budget: null, spent: 0 })], ...over,
});

describe('WeekRow', () => {
  it('shows what is left in a past week', async () => {
    const onPress = jest.fn();
    await render(<WeekRow s={week()} n={3} state="past" onPress={onPress} />);
    expect(screen.getByText('£40.00 left')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/Week 3/));
    expect(onPress).toHaveBeenCalled();
  });
  it('marks the current week and shows bills paid', async () => {
    await render(<WeekRow s={week({ bills_out: 20 })} n={3} state="now" onPress={jest.fn()} />);
    expect(screen.getByText('Now')).toBeTruthy();
    expect(screen.getByText(/bills paid £20.00/)).toBeTruthy();
  });
  it('shows overspend and missing budgets', async () => {
    await render(<WeekRow s={week({ categories: [row({ spent: 130 })] })} n={3} state="past" onPress={jest.fn()} />);
    expect(screen.getByText('£30.00 over')).toBeTruthy();
    await render(<WeekRow s={week({ total_budget: 0 })} n={3} state="past" onPress={jest.fn()} />);
    expect(screen.getByText('No budgets set')).toBeTruthy();
  });
  it('describes a future week by its start', async () => {
    await render(<WeekRow s={week({ from: '2026-12-21', to: '2026-12-27' })} n={4} state="future" onPress={jest.fn()} />);
    expect(screen.getByText(/Starts Mon 21 Dec · 7 days/)).toBeTruthy();
  });
});

const t = (over: Partial<Transaction> = {}): Transaction => ({
  id: 'x1', account_id: 'acc_monzo', booking_date: '2026-12-15', amount: -4.5, description: 'COSTA', merchant: 'Costa',
  category_id: 'eating_out', is_transfer: false, pending: false, brand_domain: null, ...over,
});

describe('TxnRow', () => {
  const label = { name: 'Eating Out', emoji: '🍽️', color: '#F4A77E' };
  it('opens the payment when tapped', async () => {
    await render(<TxnRow t={t()} cat={label} bank="Monzo" />);
    expect(screen.getByText('−£4.50')).toBeTruthy();
    expect(screen.getByText('Tue 15 Dec · Eating Out · Monzo')).toBeTruthy();
    await fireEvent.press(screen.getByText('Costa'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/transaction/[id]', params: { id: 'x1' } });
  });
  it('shows pending money in, without the date', async () => {
    await render(<TxnRow t={t({ amount: 10, pending: true })} cat={label} showDate={false} />);
    expect(screen.getByText('Eating Out · Pending')).toBeTruthy();
    expect(screen.getByText('+£10.00')).toBeTruthy();
  });
  it('dims transfers', async () => {
    await render(<TxnRow t={t({ is_transfer: true })} cat={label} />);
    expect(screen.getByText('−£4.50')).toBeTruthy();
  });
});

describe('useTxnLookups', () => {
  it('finds categories and banks, with fallbacks', async () => {
    let lookups!: ReturnType<typeof useTxnLookups>;
    function Probe() {
      lookups = useTxnLookups();
      return null;
    }
    await renderStore(<Probe />);
    await flush();
    expect(lookups.category('groceries').name).toBe('Groceries');
    expect(lookups.category('income').name).toBe('Money in');
    expect(lookups.category('gone').name).toBe('Other');
    expect(lookups.bank('acc_monzo')).toBe('Monzo');
    expect(lookups.bank('nope')).toBeUndefined();
    const { result } = await renderHook(() => useColours());
    expect(result.current.accent).toBeTruthy();
  });
});
