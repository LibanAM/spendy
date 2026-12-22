import { fireEvent, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import ExportSheet from '@/app/export';

import { fakeSupabase, flush, renderStore, type FakeSupabase } from '../helpers';

let mockFake: FakeSupabase;
jest.mock('@/lib/supabase', () => ({ get supabase() { return mockFake.client; }, isBackendConfigured: true }));

const mockShare = jest.fn();
jest.mock('@/lib/export', () => ({ ...jest.requireActual('@/lib/export'), shareCsv: (...a: unknown[]) => mockShare(...a) }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));

const cat = (id: string, name: string, sort: number) => ({ id, name, emoji: '🛒', color: '#7CC4B2', monthly_budget: null, spread_monthly: false, sort, builtin: true });
const txn = (id: string, date: string, amount: string, extra = {}) => ({
  id, account_id: 'a', booking_date: date, amount, description: id, counterparty: null, merchant_name: id,
  category_id: 'groceries', is_transfer: false, pending: false, brand_domain: null, ...extra,
});

const setup = (txns: object[]) => {
  mockFake = fakeSupabase();
  mockFake.tables = {
    categories: { data: [cat('other', 'Other', 1), cat('groceries', 'Groceries', 0)] },
    transactions: { data: txns },
    accounts: { data: [{ id: 'a', institution: 'Lloyds', name: 'Current', masked_identifier: null, balance: null }] },
    rules: { data: [] },
    settings: { data: null },
  };
};
const open = async () => {
  await renderStore(<ExportSheet />);
  await flush();
};

beforeEach(() => {
  jest.clearAllMocks();
  mockShare.mockResolvedValue(undefined);
});

describe('Export sheet', () => {
  const data = () => [
    txn('Tesco', '2026-12-15', '-4.50'),
    txn('Salary', '2026-12-10', '1850'),
    txn('Boots', '2026-11-30', '-20'),
    txn('Move', '2026-12-04', '-5', { is_transfer: true, category_id: 'transfer' }),
    txn('Mystery', '2026-12-03', '-1', { category_id: 'deleted' }),
  ];

  it('shows what each range would export and exports the chosen one', async () => {
    setup(data());
    await open();
    expect(screen.getByText('December 2026 · 4 transactions')).toBeTruthy();
    expect(screen.getByText('Oct to Dec 2026 · 5 transactions')).toBeTruthy();
    expect(screen.getByText('Since your banks were linked')).toBeTruthy();
    await fireEvent.press(screen.getByText('Export 4 transactions'));
    await flush();
    const [csv, name] = mockShare.mock.calls[0];
    expect(name).toBe('spendy-2026-12.csv');
    expect(csv.split('\r\n')).toHaveLength(6);
  });
  it('switches range and can leave money in out', async () => {
    setup(data());
    await open();
    await fireEvent.press(screen.getByLabelText('Last 3 months'));
    expect(screen.getByText('Export 5 transactions')).toBeTruthy();
    await fireEvent(screen.getByLabelText('Include money in'), 'valueChange', false);
    expect(screen.getByText('Oct to Dec 2026 · 4 transactions')).toBeTruthy();
    expect(screen.getByText('Export 4 transactions')).toBeTruthy();
    expect(screen.getByText('Transfer')).toBeTruthy();
    expect(screen.getByText('Other')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Everything'));
    await fireEvent.press(screen.getByText('Export 4 transactions'));
    await flush();
    expect(mockShare.mock.calls[0][1]).toBe('spendy-all.csv');
  });
  it('says so when there is nothing to export', async () => {
    setup([]);
    await open();
    expect(screen.getByText('Nothing to export')).toBeTruthy();
    expect(screen.getByText('Nothing in this range yet.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Nothing to export'));
    expect(mockShare).not.toHaveBeenCalled();
  });
  it('uses the singular for one transaction', async () => {
    setup([txn('Tesco', '2026-12-15', '-4.50')]);
    await open();
    expect(screen.getByText('Export 1 transaction')).toBeTruthy();
  });
  it('shows progress while the file is being made', async () => {
    setup(data());
    await open();
    let during: string | null = null;
    mockShare.mockImplementationOnce(async () => {
      await new Promise((r) => setTimeout(r, 0));
      during = screen.queryByText('Making your file…') ? 'busy' : 'idle';
    });
    await fireEvent.press(screen.getByText('Export 4 transactions'));
    await flush();
    expect(during).toBe('busy');
    expect(screen.getByText('Export 4 transactions')).toBeTruthy();
  });
  it('shows an error if the file can not be shared', async () => {
    setup(data());
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await open();
    mockShare.mockRejectedValueOnce(new Error('No space left'));
    await fireEvent.press(screen.getByText('Export 4 transactions'));
    await flush();
    expect(alert).toHaveBeenCalledWith('Couldn’t export', 'No space left');
    mockShare.mockRejectedValueOnce('odd');
    await fireEvent.press(screen.getByText('Export 4 transactions'));
    await flush();
    expect(alert).toHaveBeenLastCalledWith('Couldn’t export', 'odd');
    alert.mockRestore();
  });
});
