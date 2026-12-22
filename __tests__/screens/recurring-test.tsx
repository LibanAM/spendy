import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import RecurringDetail from '@/app/recurring/[key]';

import { fakeSupabase, flush, renderStore, type FakeSupabase } from '../helpers';

let mockFake: FakeSupabase;
jest.mock('@/lib/supabase', () => ({ get supabase() { return mockFake.client; }, isBackendConfigured: true }));

// Today is Mon 21 Dec 2026 (see jest.setup.tsx).
const txn = (id: string, date: string, amount: number, merchant: string, category = 'bills') => ({
  id, account_id: 'a', booking_date: date, amount: String(-amount), description: merchant.toUpperCase(), counterparty: null, merchant_name: merchant,
  category_id: category, is_transfer: false, pending: false, brand_domain: null,
});
const octopus = [71.2, 69.5, 72.8, 76.4, 79.6, 78].map((a, i) => txn(`o${i}`, `2026-${String(7 + i).padStart(2, '0')}-03`, a, 'Octopus Energy'));
const setting = (extra = {}) => ({ key: 'octopus energy', name: null, category_id: null, cadence: 'monthly', amount: null, next_date: null, enabled: true, amount_mode: 'average', manual: false, ...extra });
const manual = (extra = {}) => setting({ key: 'manual:1', name: 'Gym Pass', category_id: 'subscriptions', amount: '20', next_date: '2026-12-30', amount_mode: 'fixed', manual: true, ...extra });

const seed = (txns: unknown[], recurring: unknown[] = []) => {
  mockFake = fakeSupabase();
  mockFake.tables = {
    categories: { data: [{ id: 'subscriptions', name: 'Subscriptions', emoji: '📺', color: '#D2A98C', monthly_budget: null, spread_monthly: true, sort: 4, builtin: true }] }, accounts: { data: [{ id: 'a', institution: 'Lloyds', balance: null }] }, rules: { data: [] }, settings: { data: null },
    transactions: { data: txns }, recurring_payments: { data: recurring },
  };
};
const calls = (method: string) => mockFake.log.filter((l) => l[0] === 'recurring_payments' && l[1] === method);
const open = async (key: string) => {
  (globalThis as any).__params = { key };
  const r = await renderStore(<RecurringDetail />);
  await flush();
  return r;
};

beforeEach(() => {
  jest.clearAllMocks();
  seed(octopus);
});

describe('Repeating payment screen', () => {
  it('says when the payment is missing', async () => {
    await open('nope');
    expect(screen.getByText('Payment not found.')).toBeTruthy();
  });

  it('shows the next payment, its history and how the amount is worked out', async () => {
    await open('octopus energy');
    expect(screen.getByText('Octopus Energy')).toBeTruthy();
    expect(screen.getByText('About £78.00')).toBeTruthy();
    expect(screen.getByText(/Paid monthly, around the 3rd\. The amount varies between £69\.50 and £79\.60, so the forecast uses the average of the last 3 payments\./)).toBeTruthy();
    expect(screen.getByText('Last 6 payments')).toBeTruthy();
    expect(screen.getByText('Payments')).toBeTruthy();
    expect(screen.getByText(/We spotted this from 6 payments/)).toBeTruthy();
    expect(screen.getByText('Monthly')).toBeTruthy();
  });

  it('switches it off in the forecast, and back on', async () => {
    await open('octopus energy');
    await fireEvent(screen.getByLabelText('Include in forecast'), 'valueChange', false);
    await flush();
    expect(calls('upsert')[0][2]).toMatchObject({ key: 'octopus energy', enabled: false, manual: false, name: null });
    expect(screen.getByText(/It is left out of your forecast\./)).toBeTruthy();
    expect(screen.getByText('About £78.00')).toBeTruthy();
    await fireEvent(screen.getByLabelText('Include in forecast'), 'valueChange', true);
    await flush();
    expect(calls('upsert')[1][2]).toMatchObject({ enabled: true });
  });

  it('chooses how the amount is forecast', async () => {
    await open('octopus energy');
    await fireEvent.press(screen.getByText('Last payment'));
    await flush();
    expect(calls('upsert')[0][2]).toMatchObject({ amount_mode: 'last' });
    expect(screen.getByText(/the forecast uses the last payment/)).toBeTruthy();
  });

  it('describes an amount you fixed', async () => {
    seed(octopus, [setting({ amount_mode: 'fixed', amount: '80' })]);
    await open('octopus energy');
    expect(screen.getByText(/so the forecast uses the amount you set/)).toBeTruthy();
    expect(screen.getByText('£80.00')).toBeTruthy();
  });

  it('stops forecasting something that is not a repeating payment', async () => {
    await open('octopus energy');
    await fireEvent.press(screen.getByText("This isn't a repeating payment"));
    await flush();
    expect(calls('upsert')[0][2]).toMatchObject({ key: 'octopus energy', enabled: false });
    expect(router.back).toHaveBeenCalled();
  });

  it('shows one that is switched off', async () => {
    seed(octopus, [setting({ enabled: false })]);
    await open('octopus energy');
    expect(screen.getByText(/It is left out of your forecast\./)).toBeTruthy();
  });

  it('shows one you added, matched to a payment already in your bank feed', async () => {
    seed([txn('g1', '2026-12-18', 20, 'Gym Pass', 'subscriptions')], [manual()]);
    await open('manual:1');
    expect(screen.getByText('Gym Pass')).toBeTruthy();
    expect(screen.getByText('Subscriptions · added by you')).toBeTruthy();
    expect(screen.getByText('Last payment')).toBeTruthy();
    expect(screen.queryByText('Amount')).toBeNull();
    expect(screen.getByText(/ticked off for you/)).toBeTruthy();
    expect(screen.getAllByText('£20.00')).toHaveLength(2);
  });

  it('keeps everything about one you added when you switch it off', async () => {
    seed([], [manual()]);
    await open('manual:1');
    await fireEvent(screen.getByLabelText('Include in forecast'), 'valueChange', false);
    await flush();
    expect(calls('upsert')[0][2]).toMatchObject({ key: 'manual:1', name: 'Gym Pass', category_id: 'subscriptions', amount: 20, next_date: '2026-12-30', manual: true, enabled: false });
  });

  it('deletes one you added', async () => {
    seed([], [manual()]);
    await open('manual:1');
    expect(screen.queryByText('Payments')).toBeNull();
    expect(screen.queryByText(/^Last /)).toBeNull();
    await fireEvent.press(screen.getByText('Delete this payment'));
    await flush();
    expect(calls('delete')).toHaveLength(1);
    expect(router.back).toHaveBeenCalled();
  });

  it('says when nothing is due soon', async () => {
    seed([], [manual({ cadence: 'once', next_date: '2026-01-01' }), manual({ key: 'manual:2', cadence: 'once', next_date: '2026-01-01', enabled: false })]);
    await open('manual:1');
    expect(screen.getByText('Nothing due soon')).toBeTruthy();
    expect(screen.getByText('Once')).toBeTruthy();
    await open('manual:2');
    expect(screen.getAllByText('Switched off').length).toBeGreaterThan(0);
  });

  it('describes weekly payments', async () => {
    seed([], [manual({ cadence: 'weekly', next_date: '2026-12-22' })]);
    await open('manual:1');
    expect(screen.getByText('Paid weekly.')).toBeTruthy();
  });
});
