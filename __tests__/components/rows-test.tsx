import { fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { CategoryRow } from '@/components/category-row';
import { StillToCome } from '@/components/still-to-come';
import { UpcomingRow } from '@/components/upcoming-row';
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
  category_id: 'groceries', spent: 50, pending: 0, budget: 100, ratio: 0.5, status: 'ok', txn_ids: [], monthly_only: false, ...over,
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
  it('shows payments still due and where the category will end up', async () => {
    const f = (over = {}) => ({ category_id: 'groceries', spent: 50, due: 20, forecast: 70, budget: 100, over: 0, ...over });
    await render(<CategoryRow cat={cat} row={row()} forecast={f()} />);
    expect(screen.getByText('£20.00 still due · £30.00 to spare')).toBeTruthy();
    await render(<CategoryRow cat={cat} row={row({ spent: 90, ratio: 0.9, status: 'warning' })} forecast={f({ spent: 90, due: 25, forecast: 115, over: 15 })} />);
    expect(screen.getByText('£25.00 still due · £15.00 over by month end')).toBeTruthy();
    await render(<CategoryRow cat={cat} row={row({ spent: 120, ratio: 1.2, status: 'over' })} forecast={f({ spent: 120, due: 10, forecast: 130, over: 30 })} />);
    expect(screen.getByText('£20.00 over · £10.00 still due')).toBeTruthy();
    await render(<CategoryRow cat={cat} row={row({ budget: null, ratio: null, status: 'none' })} forecast={f()} />);
    expect(screen.getAllByText('No budget set').length).toBeGreaterThan(0);
  });
  it('shows what is pending as a darker end of the bar and in the note', async () => {
    await render(<CategoryRow cat={cat} row={row({ pending: 20 })} />);
    expect(screen.getByText('£50.00 left · £20.00 pending')).toBeTruthy();
    expect(screen.getByTestId('bar-pending')).toBeTruthy();
    expect(screen.getByLabelText('Groceries, £50.00 spent of £100.00, £20.00 pending')).toBeTruthy();
    await render(<CategoryRow cat={cat} row={row({ spent: 120, ratio: 1.2, status: 'over', pending: 25 })} />);
    expect(screen.getByText('£20.00 over · £25.00 pending')).toBeTruthy();
  });
  it('leads the forecast note with what is pending', async () => {
    const f = { category_id: 'groceries', spent: 50, due: 20, forecast: 70, budget: 100, over: 0 };
    await render(<CategoryRow cat={cat} row={row({ pending: 12 })} forecast={f} />);
    expect(screen.getByText('£12.00 pending · £20.00 still due · £30.00 to spare')).toBeTruthy();
  });
  it('shows no pending part when nothing is pending', async () => {
    await render(<CategoryRow cat={cat} row={row()} />);
    expect(screen.queryByTestId('bar-pending')).toBeNull();
  });
  it('says when there is no budget', async () => {
    await render(<CategoryRow cat={cat} row={row({ budget: null, ratio: null, status: 'none' })} />);
    expect(screen.getByText('No budget set')).toBeTruthy();
    expect(screen.getByLabelText('Groceries, £50.00 spent')).toBeTruthy();
  });
});

const week = (over: Partial<PeriodSummary> = {}): PeriodSummary => ({
  kind: 'week', from: '2026-12-14', to: '2026-12-20', money_in: 0, money_out: 60, spent: 60, everyday_out: 60, bills_out: 0, bill_ids: [], total_budget: 100,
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
  it('marks the current week and shows its bills', async () => {
    await render(<WeekRow s={week({ bills_out: 20 })} n={3} state="now" onPress={jest.fn()} />);
    expect(screen.getByText('Now')).toBeTruthy();
    expect(screen.getByText('£40.00 left · bills £20.00')).toBeTruthy();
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
  it('marks a payment spread over several months, keeping its full amount', async () => {
    await render(<TxnRow t={t({ amount: -600, merchant: 'Admiral', spread_months: 12 })} cat={label} />);
    expect(screen.getByText('−£600.00')).toBeTruthy();
    expect(screen.getByText('over 12 months')).toBeTruthy();
    expect(screen.getByText('Tue 15 Dec · Eating Out')).toBeTruthy();
  });
  it('shows one share of a spread payment, and what it is a share of', async () => {
    const share = { ...t({ amount: -50, booking_date: '2027-01-01', merchant: 'Admiral', spread_months: 12 }), share: { n: 2, of: 12, total: 600, paid: '2026-12-07' } };
    await render(<TxnRow t={share} cat={label} bank="Lloyds" />);
    expect(screen.getByText('Spread')).toBeTruthy();
    expect(screen.getByText('−£50.00')).toBeTruthy();
    expect(screen.getByText('of £600.00')).toBeTruthy();
    expect(screen.getByText('Month 2 of 12 · paid 7 Dec')).toBeTruthy();
    await fireEvent.press(screen.getByText('Admiral'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/transaction/[id]', params: { id: 'x1' } });
  });
  it('says when a spread payment is still pending', async () => {
    const share = { ...t({ amount: -50, booking_date: '2026-12-07', spread_months: 12, pending: true }), share: { n: 1, of: 12, total: 600, paid: '2026-12-07' } };
    await render(<TxnRow t={share} cat={label} />);
    expect(screen.getByText('Month 1 of 12 · 7 Dec · Pending')).toBeTruthy();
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

const up = (over = {}) => ({ key: 'k', name: 'Octopus', category_id: 'bills', date: '2026-12-22', amount: 78, approx: false, late: false, ...over });
const label = { name: 'Bills', emoji: '💡', color: '#B3A6E0' };

describe('UpcomingRow', () => {
  it('shows who, when and how much', async () => {
    const onPress = jest.fn();
    await render(<UpcomingRow u={up()} cat={label} onPress={onPress} />);
    expect(screen.getByText('Tue 22 Dec · Bills')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Octopus, Tue 22 Dec, £78.00'));
    expect(onPress).toHaveBeenCalled();
  });
  it('marks estimates and payments running late', async () => {
    await render(<UpcomingRow u={up({ approx: true, late: true })} cat={label} onPress={jest.fn()} />);
    expect(screen.getByText('About £78.00')).toBeTruthy();
    expect(screen.getByText('Tue 22 Dec · Bills · running late')).toBeTruthy();
  });
});

describe('StillToCome', () => {
  const props = { upcoming: [up()], spending: 78, setAside: 0, left: 100, category: () => label, onOpen: jest.fn(), onSeeAll: jest.fn() };
  it('counts one payment, and says only what applies', async () => {
    await render(<StillToCome {...props} />);
    expect(screen.getByText('1 payment')).toBeTruthy();
    expect(screen.getByText('£78.00 of bills and subscriptions, so £100.00 of your budget is left for everyday spending.')).toBeTruthy();
    await render(<StillToCome {...props} spending={0} setAside={200} />);
    expect(screen.getByText('£200.00 goes to savings and investments.')).toBeTruthy();
  });
});
