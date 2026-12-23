import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import UpcomingScreen from '@/app/upcoming';

import { fakeSupabase, flush, renderStore, type FakeSupabase } from '../helpers';

let mockFake: FakeSupabase | null = null;
jest.mock('@/lib/supabase', () => ({ get supabase() { return mockFake?.client ?? null; }, isBackendConfigured: true }));

// Today is Mon 21 Dec 2026 (see jest.setup.tsx); the sample data has bills, savings and an ISA.
beforeEach(() => {
  jest.clearAllMocks();
  mockFake = null;
});

const open = async () => {
  const r = await renderStore(<UpcomingScreen />);
  await flush();
  return r;
};

describe('Upcoming screen', () => {
  it('lists what is still due this month by week, with totals and the budget check', async () => {
    await open();
    expect(screen.getByText('Still to come in December')).toBeTruthy();
    expect(screen.getByText('£463.98')).toBeTruthy();
    expect(screen.getByText('5 payments')).toBeTruthy();
    expect(screen.getByText('£113.98')).toBeTruthy();
    expect(screen.getByText('£350.00')).toBeTruthy();
    expect(screen.getByText('This week · 21 – 27 Dec')).toBeTruthy();
    expect(screen.getByText('28 – 31 Dec')).toBeTruthy();
    expect(screen.getByText('Vanguard ISA')).toBeTruthy();
    expect(screen.getByText('Against your budgets')).toBeTruthy();
    expect(screen.getByText('£48.40 over by the end of the month')).toBeTruthy();
    expect(screen.getByText('£1.04 to spare by the end of the month')).toBeTruthy();
    expect(screen.getByText(/never count against a budget/)).toBeTruthy();
  });

  it('switches to next month', async () => {
    await open();
    await fireEvent.press(screen.getByText('Next month'));
    expect(screen.getByText('Expected in January')).toBeTruthy();
    expect(screen.queryByText('Paid so far')).toBeNull();
    expect(screen.getByText('Rent')).toBeTruthy();
    await fireEvent.press(screen.getByText('This month'));
    expect(screen.getByText('Still to come in December')).toBeTruthy();
  });

  it('leaves room next month for the shares of payments you have spread', async () => {
    const r = await open();
    const water = r.store().transactions.find((t) => t.merchant === 'Thames Water' && t.booking_date === '2026-12-08')!;
    await fireEvent.press(screen.getByText('Next month'));
    expect(screen.queryByText(/you’ve spread/)).toBeNull();
    await act(async () => { await r.store().setSpread(water.id, 12); });
    expect(screen.getByText(/by the end of the month · includes £2\.70 you’ve spread$/)).toBeTruthy();
  });

  it('shows what has been paid so far, opening and closing the list', async () => {
    await open();
    expect(screen.getByText(/payments · £/)).toBeTruthy();
    expect(screen.queryByText('Council Tax')).toBeNull();
    await fireEvent.press(screen.getByText('Paid so far'));
    expect(screen.getByText('Council Tax')).toBeTruthy();
    await fireEvent.press(screen.getByText('Paid so far'));
    expect(screen.queryByText('Council Tax')).toBeNull();
  });

  it('opens a payment and the add sheet', async () => {
    await open();
    await fireEvent.press(screen.getByLabelText(/^PureGym, /));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/recurring/[key]', params: { key: 'puregym' } });
    await fireEvent.press(screen.getByLabelText('Add a payment'));
    expect(router.push).toHaveBeenCalledWith('/add-payment');
  });

  it('says so when nothing is due, and counts a single payment', async () => {
    mockFake = fakeSupabase();
    mockFake.tables = {
      categories: { data: [] }, transactions: { data: [] }, accounts: { data: [] }, rules: { data: [] }, settings: { data: null },
      recurring_payments: { data: [{ key: 'manual:1', name: 'Pot', category_id: 'savings', cadence: 'monthly', amount: '50', next_date: '2026-12-30', enabled: true, amount_mode: 'fixed', manual: true }] },
    };
    await open();
    expect(screen.getByText('1 payment')).toBeTruthy();
    expect(screen.queryByText('Against your budgets')).toBeNull();
    expect(screen.queryByText('Paid so far')).toBeNull();
    await fireEvent.press(screen.getByText('Next month'));
    expect(screen.getByText('Pot')).toBeTruthy();
    mockFake.tables.recurring_payments = { data: [] };
  });

  it('counts a single payment made so far', async () => {
    mockFake = fakeSupabase();
    const t = (id: string, date: string) => ({ id, account_id: 'a', booking_date: date, amount: '-78', description: 'OCTOPUS', counterparty: null, merchant_name: 'Octopus Energy', category_id: 'bills', is_transfer: false, pending: false, brand_domain: null });
    mockFake.tables = {
      categories: { data: [] }, accounts: { data: [] }, rules: { data: [] }, settings: { data: null }, recurring_payments: { data: [] },
      transactions: { data: [t('a', '2026-10-03'), t('b', '2026-11-03'), t('c', '2026-12-03')] },
    };
    await open();
    expect(screen.getByText('1 payment · £78.00')).toBeTruthy();
  });

  it('shows an empty month', async () => {
    mockFake = fakeSupabase();
    mockFake.tables = { categories: { data: [] }, transactions: { data: [] }, accounts: { data: [] }, rules: { data: [] }, settings: { data: null }, recurring_payments: { data: [] } };
    await open();
    expect(screen.getByText('Nothing else is due in December.')).toBeTruthy();
    expect(screen.getByText('0 payments')).toBeTruthy();
  });
});
