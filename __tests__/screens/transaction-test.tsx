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
    await fireEvent(screen.getAllByRole('switch')[1], 'valueChange', true);
    await flush();
    expect(r.store().transactions.find((t) => t.id === 'out')!.is_transfer).toBe(true);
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
  it('closes with Done', async () => {
    await open('out');
    await fireEvent.press(screen.getByText('Done'));
    expect(router.back).toHaveBeenCalled();
  });
});
