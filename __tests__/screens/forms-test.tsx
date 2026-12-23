import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import AddCategory from '@/app/add-category';
import EditCategory from '@/app/edit-category/[id]';
import MoneyFlow from '@/app/money/[kind]';
import { addMonths, monthStart, todayLondon } from '@shared/week';

import { flush, renderStore } from '../helpers';

jest.mock('@/lib/supabase', () => ({ supabase: null, isBackendConfigured: false }));

const params = (p: object | undefined) => { (globalThis as any).__params = p; };
beforeEach(() => { jest.clearAllMocks(); params(undefined); });

describe('AddCategory', () => {
  it('adds a category and goes back', async () => {
    const r = await renderStore(<AddCategory />);
    await flush();
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Pets');
    await fireEvent.press(screen.getByText('Add category'));
    await flush();
    expect(r.store().categories.some((c) => c.name === 'Pets')).toBe(true);
    expect(router.back).toHaveBeenCalled();
  });
});

describe('EditCategory', () => {
  it('says when the category is gone', async () => {
    params({ id: 'nope' });
    await renderStore(<EditCategory />);
    await flush();
    expect(screen.getByText('Category not found.')).toBeTruthy();
  });
  it('saves changes and goes back', async () => {
    params({ id: 'bills' });
    const r = await renderStore(<EditCategory />);
    await flush();
    await fireEvent.changeText(screen.getByLabelText('Name'), 'House');
    await fireEvent.press(screen.getByText('Save'));
    await flush();
    expect(r.store().categories.find((c) => c.id === 'bills')!.name).toBe('House');
    expect(router.back).toHaveBeenCalled();
  });
  it('deletes after you confirm, returning to the month', async () => {
    params({ id: 'health' });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = await renderStore(<EditCategory />);
    await flush();
    await fireEvent.press(screen.getByText('Delete category'));
    await act(async () => { alert.mock.calls[0][2]![1].onPress!(); await new Promise((x) => setTimeout(x, 0)); });
    expect(router.dismissTo).toHaveBeenCalledWith('/');
    expect(r.store().categories.some((c) => c.id === 'health')).toBe(false);
  });
  it('cannot delete Other', async () => {
    params({ id: 'other' });
    await renderStore(<EditCategory />);
    await flush();
    expect(screen.queryByText('Delete category')).toBeNull();
  });
});

describe('MoneyFlow', () => {
  it('lists the payments out for a month', async () => {
    params({ kind: 'out', month: monthStart(todayLondon()) });
    await renderStore(<MoneyFlow />);
    await flush();
    expect(screen.getByText('Money out')).toBeTruthy();
    expect(screen.getByText(/payments · transfers between your own accounts are left out/)).toBeTruthy();
    expect(screen.getByText('Tap a payment to see it or move it to another category.')).toBeTruthy();
  });
  it('keeps a spread payment at its full amount, and says so', async () => {
    params({ kind: 'out', month: monthStart(todayLondon()) });
    const r = await renderStore(<MoneyFlow />);
    await flush();
    expect(screen.queryByText(/you’ve spread across months/)).toBeNull();
    const rent = r.store().transactions.find((t) => t.merchant === 'Rent')!;
    await act(async () => { await r.store().setSpread(rent.id, 12); });
    expect(screen.getByText('−£650.00')).toBeTruthy();
    expect(screen.getByText('Includes £650.00 you’ve spread across months. Spent counts only this month’s share of it.')).toBeTruthy();
  });
  it('sorts by size when asked, and back to newest', async () => {
    params({ kind: 'out', month: monthStart(todayLondon()) });
    await renderStore(<MoneyFlow />);
    await flush();
    const amounts = () => screen.getAllByText(/^−?£[\d,]+\.\d\d$/).map((n) => Number(String(n.props.children).replace(/[^\d.]/g, ''))).slice(1);
    const newest = amounts();
    await fireEvent.press(screen.getByText('Largest'));
    const largest = amounts();
    expect(largest).toEqual([...largest].sort((a, b) => b - a));
    expect(largest).not.toEqual(newest);
    await fireEvent.press(screen.getByText('Newest'));
    expect(amounts()).toEqual(newest);
  });
  it('lists the payments in, defaulting to this month', async () => {
    params({ kind: 'in' });
    await renderStore(<MoneyFlow />);
    await flush();
    expect(screen.getByText('Money in')).toBeTruthy();
  });
  it('says so when nothing happened that month', async () => {
    params({ kind: 'in', month: '2020-01-01' });
    await renderStore(<MoneyFlow />);
    await flush();
    expect(screen.getByText('Nothing came in this month.')).toBeTruthy();
    expect(screen.getByText('0 payments')).toBeTruthy();
    params({ kind: 'sideways', month: '2020-01-01' });
    await renderStore(<MoneyFlow />);
    await flush();
    expect(screen.getByText('Nothing went out this month.')).toBeTruthy();
  });
  it('says "1 payment" for a single one', async () => {
    // The sample data has one salary a month.
    params({ kind: 'in', month: monthStart(addMonths(todayLondon(), -1)) });
    await renderStore(<MoneyFlow />);
    await flush();
    expect(screen.getByText('1 payment')).toBeTruthy();
  });
});
