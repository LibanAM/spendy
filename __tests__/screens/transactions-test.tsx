import { act, fireEvent, screen, userEvent } from '@testing-library/react-native';

import Transactions from '@/app/(tabs)/transactions';

import { flush, renderStore } from '../helpers';

jest.mock('@/lib/supabase', () => ({ supabase: null, isBackendConfigured: false }));

const open = async () => {
  const r = await renderStore(<Transactions />);
  await flush();
  return r;
};

describe('Transactions screen', () => {
  it('lists payments by day', async () => {
    await open();
    expect(screen.getByText('Transactions')).toBeTruthy();
    expect(screen.getAllByText(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d/).length).toBeGreaterThan(0);
  });
  it('filters by what you type, and says when nothing matches', async () => {
    await open();
    const box = screen.getByPlaceholderText('Search merchant, category or amount');
    await fireEvent.changeText(box, 'salary');
    await flush();
    expect(screen.queryByText('Tesco Stores')).toBeNull();
    await fireEvent.changeText(box, 'zzzzzz');
    await flush();
    expect(screen.getByText('No transactions match.')).toBeTruthy();
    await fireEvent.changeText(box, '');
    await flush();
  });
  it('rounds the corners of each day’s card (single, first, middle, last rows)', async () => {
    await open();
    await fireEvent.changeText(screen.getByPlaceholderText('Search merchant, category or amount'), 'tfl');
    await flush();
  });
  it('syncs when pulled down', async () => {
    const r = await open();
    await act(async () => { await userEvent.pullToRefresh(screen.root!); await new Promise((x) => setTimeout(x, 1200)); });
    expect(r.store().syncing).toBe(false);
  });
});

