import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import TransactionSheet from '@/app/transaction/[id]';

import { fakeSupabase, flush, renderStore, type FakeSupabase } from '../helpers';

let mockFake: FakeSupabase;
jest.mock('@/lib/supabase', () => ({ get supabase() { return mockFake.client; }, isBackendConfigured: true }));

const cat = (id: string, sort: number) => ({ id, name: id === 'groceries' ? 'Groceries' : 'Other', emoji: '🛒', color: '#7CC4B2', monthly_budget: null, spread_monthly: false, sort, builtin: true });
const txn = (id: string, extra = {}) => ({
  id, account_id: 'a', booking_date: '2026-12-15', amount: '-4.50', description: 'COSTA 12', counterparty: null, merchant_name: 'Costa',
  category_id: 'other', is_transfer: false, pending: false, brand_domain: null, ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockFake = fakeSupabase();
  mockFake.tables = {
    categories: { data: [cat('other', 1), cat('groceries', 0)] },
    transactions: {
      data: [
        txn('out'),
        txn('in', { amount: '100', merchant_name: 'Salary' }),
        txn('transfer', { is_transfer: true, category_id: 'transfer' }),
        txn('lost', { account_id: 'zzz', pending: true, category_id: 'groceries' }),
      ],
    },
    accounts: { data: [{ id: 'a', institution: 'Lloyds', masked_identifier: null, balance: null }] },
    rules: { data: [] },
    settings: { data: null },
  };
});

const open = async (id: string) => {
  (globalThis as any).__params = { id };
  const r = await renderStore(<TransactionSheet />);
  await flush();
  return r;
};

describe('Transaction sheet', () => {
  it('says when the payment is missing', async () => {
    await open('nope');
    expect(screen.getByText('Transaction not found.')).toBeTruthy();
  });
  it('moves a payment to another category, with or without remembering', async () => {
    const r = await open('out');
    expect(screen.getByText('Always use this for Costa')).toBeTruthy();
    await fireEvent.press(screen.getByText('Groceries'));
    await flush();
    expect(r.store().transactions.find((t) => t.id === 'out')!.category_id).toBe('groceries');
    expect(router.back).toHaveBeenCalledTimes(1);
    await fireEvent(screen.getAllByRole('switch')[0], 'valueChange', false);
    await fireEvent.press(screen.getByText('Other'));
    await flush();
    expect(router.back).toHaveBeenCalledTimes(2);
  });
  it('sets a payment aside as savings or investments, and shows which is chosen', async () => {
    const r = await open('out');
    expect(screen.getByText('Set aside')).toBeTruthy();
    expect(screen.getByText(/isn’t spending/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Investments'));
    await flush();
    expect(r.store().transactions.find((t) => t.id === 'out')!.category_id).toBe('investments');
    expect(router.back).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByText('Savings'));
    await flush();
    expect(r.store().transactions.find((t) => t.id === 'out')!.category_id).toBe('savings');
  });
  it('marks a payment as a transfer', async () => {
    const r = await open('out');
    await fireEvent(screen.getAllByRole('switch').at(-1)!, 'valueChange', true);
    await flush();
    expect(r.store().transactions.find((t) => t.id === 'out')!.is_transfer).toBe(true);
  });
  it('offers "always" once a payment is a transfer, and remembers it', async () => {
    const r = await open('out');
    expect(screen.queryByText(/Always do this for/)).toBeNull();
    await fireEvent(screen.getAllByRole('switch').at(-1)!, 'valueChange', true);
    await flush();
    expect(screen.getByText('Always do this for Costa')).toBeTruthy();
    expect(r.store().rules.some((x) => x.category_id === 'transfer')).toBe(true);
    await fireEvent(screen.getAllByRole('switch').at(-1)!, 'valueChange', false);
    await flush();
    expect(r.store().rules.some((x) => x.category_id === 'transfer')).toBe(false);
  });
  it('shows money in and transfers without category choices', async () => {
    await open('in');
    expect(screen.queryByText('Category')).toBeNull();
    expect(screen.getByText('+£100.00')).toBeTruthy();
    await open('transfer');
    expect(screen.queryByText('Category')).toBeNull();
  });
  it('copes with an unknown bank and shows pending', async () => {
    await open('lost');
    expect(screen.getByText(/Pending/)).toBeTruthy();
  });
  describe('spreading a payment', () => {
    const spread = (r: Awaited<ReturnType<typeof open>>) => r.store().transactions.find((t) => t.id === 'yearly')!.spread_months;
    const start = async (extra = {}) => {
      mockFake.tables.transactions = { data: [txn('yearly', { booking_date: '2026-12-07', amount: '-600', merchant_name: 'Admiral', ...extra })] };
      return open('yearly');
    };

    it('switches on at 12 months, shows the monthly share, and switches off', async () => {
      const r = await start({ spread_months: null });
      expect(screen.queryByText('Number of months')).toBeNull();
      await fireEvent(screen.getByLabelText('Spread across months'), 'valueChange', true);
      expect(spread(r)).toBe(12);
      expect(screen.getByText('£50.00 a month')).toBeTruthy();
      expect(screen.getByText('12 months')).toBeTruthy();
      expect(screen.getByText('Dec 2026 (paid)')).toBeTruthy();
      expect(screen.getByText('Nov 2027')).toBeTruthy();
      expect(screen.getByText(/^Other counts £50\.00 a month from December, instead of £600\.00 all at once\. Money out still shows the full £600\.00/)).toBeTruthy();
      await fireEvent(screen.getByLabelText('Spread across months'), 'valueChange', false);
      expect(spread(r)).toBeNull();
      expect(screen.queryByText('£50.00 a month')).toBeNull();
    });

    it('takes 3 or 6 months, with odd pennies in the first', async () => {
      const r = await start({ amount: '-100', spread_months: 12 });
      await fireEvent.press(screen.getByText('3'));
      expect(spread(r)).toBe(3);
      expect(screen.getByText('£33.33 a month')).toBeTruthy();
      expect(screen.getByText('3 months, with £33.34 in the first')).toBeTruthy();
    });

    it('takes your own number of months, kept between 2 and 60', async () => {
      const r = await start({ spread_months: 12 });
      expect(screen.queryByLabelText('Number of months')).toBeNull();
      await fireEvent.press(screen.getByText('Custom'));
      const field = () => screen.getByLabelText('Number of months');
      const type = async (n: string, how: 'blur' | 'submitEditing' = 'blur') => { await fireEvent.changeText(field(), n); await fireEvent(field(), how); };
      await type('18');
      expect(spread(r)).toBe(18);
      expect(field().props.placeholder).toBe('18');
      expect(screen.getByText('May 2028')).toBeTruthy();
      await type('1', 'submitEditing');
      expect(spread(r)).toBe(2);
      await type('99');
      expect(spread(r)).toBe(60);
      await type(''); // left empty: nothing changes
      expect(spread(r)).toBe(60);
      await fireEvent.press(screen.getByText('6'));
      expect(spread(r)).toBe(6);
      expect(screen.queryByLabelText('Number of months')).toBeNull();
    });

    it('opens on your own number when you chose one before', async () => {
      await start({ spread_months: 18 });
      expect(screen.getByLabelText('Number of months').props.placeholder).toBe('18');
    });

    it('works on a pending payment too, and says it stays on', async () => {
      const r = await start({ pending: true });
      expect(screen.queryByText(/stays on when the payment clears/)).toBeNull();
      await fireEvent(screen.getByLabelText('Spread across months'), 'valueChange', true);
      expect(spread(r)).toBe(12);
      expect(mockFake.log).toContainEqual(['transactions', 'update', { spread_months: 12 }]);
      expect(screen.getByText('Dec 2026 (pending)')).toBeTruthy();
      expect(screen.getByText('Other counts £50.00 a month from December, instead of £600.00 all at once. Money out still shows the full £600.00. This stays on when the payment clears, unless the final amount is very different.')).toBeTruthy();
    });

    it('is only for spending', async () => {
      await start({ category_id: 'savings' });
      expect(screen.queryByText('Spread across months')).toBeNull();
      await open('in');
      expect(screen.queryByText('Spread across months')).toBeNull();
    });
  });

  it('closes with Done', async () => {
    await open('out');
    await fireEvent.press(screen.getByText('Done'));
    expect(router.back).toHaveBeenCalled();
  });
});
