import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import WeekView from '@/app/week/[from]';

import { flush, renderStore } from '../helpers';

jest.mock('@/lib/supabase', () => ({ supabase: null, isBackendConfigured: false }));

// Today is Monday 21 Dec 2026 (pinned in the test setup).
const open = async (from: string) => {
  (globalThis as any).__params = { from };
  const r = await renderStore(<WeekView />);
  await flush();
  return r;
};
beforeEach(() => jest.clearAllMocks());

describe('Week screen', () => {
  it('shows a past week with its chart, categories, bills and payments', async () => {
    await open('2026-12-07');
    expect(screen.getByText('Week 2 of December')).toBeTruthy();
    expect(screen.getByText('7 – 13 Dec')).toBeTruthy();
    expect(screen.getByLabelText('Everyday spending by day')).toBeTruthy();
    expect(screen.getByText('7 of 31 days of each budget')).toBeTruthy();
    expect(screen.getByText('Bills this week')).toBeTruthy();
    expect(screen.getByText(/Bills and subscriptions count against December/)).toBeTruthy();
    expect(screen.queryByText(/A spread payment shows its share/)).toBeNull();
    expect(screen.getByText('Mon')).toBeTruthy();
  });

  it('lists the bills paid, when there are some', async () => {
    await open('2026-12-01');
    expect(screen.getByText('Rent')).toBeTruthy();
    expect(screen.queryByText('No bills or subscriptions went out this week.')).toBeNull();
  });

  it('shows a spread payment as its share in the week it was paid', async () => {
    const r = await open('2026-12-07');
    const water = r.store().transactions.find((t) => t.merchant === 'Thames Water' && t.booking_date === '2026-12-08')!;
    await act(async () => { await r.store().setSpread(water.id, 12); });
    await fireEvent.press(screen.getByText(/^Show all \d+ transactions$/));
    // Once with the bills, once in the list of what happened that week.
    expect(screen.getAllByText('−£2.70')).toHaveLength(2);
    expect(screen.getAllByText('of £32.40')).toHaveLength(2);
    expect(screen.queryByText('−£32.40')).toBeNull();
    expect(screen.getByText(/A spread payment shows its share for the month here, and counts in full in the month it was paid\./)).toBeTruthy();
  });

  it('shows a later share with the bills, but not as something that happened that week', async () => {
    const r = await open('2026-12-01');
    const tax = r.store().transactions.find((t) => t.merchant === 'Council Tax' && t.booking_date === '2026-11-05')!;
    const before = screen.getByText(/^\d+ this week$/).props.children[0];
    await act(async () => { await r.store().setSpread(tax.id, 2); });
    expect(screen.getAllByText('Month 2 of 2 · paid 5 Nov')).toHaveLength(1);
    expect(screen.getByText(/^\d+ this week$/).props.children[0]).toBe(before);
  });

  it('says when no bills went out', async () => {
    await open('2026-12-21');
    expect(screen.getByText('No bills or subscriptions went out this week.')).toBeTruthy();
  });

  it('shows the current week with today highlighted', async () => {
    await open('2026-12-21');
    expect(screen.getByText('Week 4 of December')).toBeTruthy();
  });

  it('shows a future week as empty', async () => {
    await open('2026-12-28');
    expect(screen.getByText('Nothing yet this week.')).toBeTruthy();
    expect(screen.getByLabelText('Next week').props.accessibilityState?.disabled).toBe(true);
  });

  it('treats an unknown date as the first week of its month', async () => {
    await open('2026-12-03');
    expect(screen.getByText('Week 1 of December')).toBeTruthy();
  });

  it('steps between weeks, across month edges', async () => {
    await open('2026-12-07');
    await fireEvent.press(screen.getByLabelText('Previous week'));
    expect(router.setParams).toHaveBeenLastCalledWith({ from: '2026-12-01', to: '2026-12-06' });
    await fireEvent.press(screen.getByLabelText('Next week'));
    expect(router.setParams).toHaveBeenLastCalledWith({ from: '2026-12-14', to: '2026-12-20' });
    await open('2026-12-01');
    await fireEvent.press(screen.getByLabelText('Previous week'));
    expect(router.setParams).toHaveBeenLastCalledWith({ from: '2026-11-30', to: '2026-11-30' });
    await open('2026-12-28');
    await fireEvent.press(screen.getByLabelText('Next week')); // disabled: nothing happens
  });

  it('shows all the days of a long week of payments', async () => {
    await open('2026-12-07');
    const button = screen.getByText(/^Show all \d+ transactions$/);
    await fireEvent.press(button);
    expect(screen.queryByText(/^Show all/)).toBeNull();
  });

  it('opens a category', async () => {
    await open('2026-12-07');
    await fireEvent.press(screen.getByLabelText(/^Groceries, /));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/category/[id]', params: { id: 'groceries', month: '2026-12-01', from: '2026-12-07', to: '2026-12-13' } });
  });

  it('says so when no everyday budgets are set', async () => {
    const r = await open('2026-12-28');
    for (const c of r.store().categories) await act(async () => { await r.store().setBudget(c.id, null); });
    expect(screen.getByText('No everyday budgets set yet.')).toBeTruthy();
  });
});
