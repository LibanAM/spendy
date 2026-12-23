import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import CategoryDetail from '@/app/category/[id]';

import { flush, renderStore } from '../helpers';

jest.mock('@/lib/supabase', () => ({ supabase: null, isBackendConfigured: false }));

const params = (p: object) => { (globalThis as any).__params = p; };
const open = async (p: object) => {
  params(p);
  const r = await renderStore(<CategoryDetail />);
  await flush();
  return r;
};
beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear(); // each test starts from the untouched sample data
});

describe('Category screen', () => {
  it('says when the category does not exist', async () => {
    await open({ id: 'nope' });
    expect(screen.getByText('Category not found.')).toBeTruthy();
  });

  it('shows this month with a budget, the weeks and the trend', async () => {
    await open({ id: 'groceries' });
    expect(screen.getByText('Groceries')).toBeTruthy();
    expect(screen.getByText('December 2026')).toBeTruthy();
    expect(screen.getByText('Week by week')).toBeTruthy();
    expect(screen.getByText('Last 6 months')).toBeTruthy();
    expect(screen.getByText(/to go/)).toBeTruthy();
    expect(screen.getByText(/% used/)).toBeTruthy();
    expect(screen.getByText('Line: that week’s share')).toBeTruthy();
  });

  it('opened from a week, covers just that week', async () => {
    await open({ id: 'groceries', month: '2026-12-01', from: '2026-12-07', to: '2026-12-13' });
    expect(screen.getByText('7 – 13 Dec')).toBeTruthy();
    expect(screen.queryByText('December 2026')).toBeNull();
    expect(screen.getByText(/^of £[\d,.]+ this week$/)).toBeTruthy();
    expect(screen.getByText(/^\d+ this week$/)).toBeTruthy();
    expect(screen.queryByText(/to go/)).toBeNull();
  });

  it('opened from a week, says so when the category has no budget', async () => {
    const r = await open({ id: 'groceries', month: '2026-12-01', from: '2026-12-07', to: '2026-12-13' });
    await act(async () => { await r.store().setBudget('groceries', null); });
    expect(screen.getByText('No weekly share')).toBeTruthy();
  });

  it('opened from a week with no spending, says so', async () => {
    await open({ id: 'groceries', month: '2026-12-01', from: '2026-12-28', to: '2026-12-31' });
    expect(screen.getByText('Nothing spent here this week.')).toBeTruthy();
  });

  it('shows a past month, from the month or the week it was opened from', async () => {
    await open({ id: 'groceries', month: '2026-10-01' });
    expect(screen.getByText('October 2026')).toBeTruthy();
    expect(screen.queryByText(/to go/)).toBeNull();
    await open({ id: 'groceries', week: '2026-09-14' });
    expect(screen.getByText('September 2026')).toBeTruthy();
  });

  it('lists five payments and then all of them', async () => {
    await open({ id: 'groceries', month: '2026-10-01' });
    const before = screen.getAllByText(/^(Tesco Stores|Sainsbury's|Lidl)$/).length;
    expect(before).toBe(5);
    await fireEvent.press(screen.getByText(/^Show all \d+$/));
    expect(screen.getAllByText(/^(Tesco Stores|Sainsbury's|Lidl)$/).length).toBeGreaterThan(5);
    expect(screen.queryByText(/^Show all/)).toBeNull();
  });

  it('shows categories without a budget, and monthly bills', async () => {
    await open({ id: 'other' });
    expect(screen.getByText('No monthly budget')).toBeTruthy();
    expect(screen.getByText('Not set')).toBeTruthy();
    expect(screen.queryByText('Line: that week’s share')).toBeNull();
    await open({ id: 'bills' });
    expect(screen.getByText(/A monthly bill/)).toBeTruthy();
    expect(screen.queryByText('Line: that week’s share')).toBeNull();
  });

  it('counts a spread payment in full in its month, and says what weeks show', async () => {
    const r = await open({ id: 'bills' });
    expect(screen.queryByText(/^Weeks show a spread payment/)).toBeNull();
    const water = r.store().transactions.find((t) => t.merchant === 'Thames Water' && t.booking_date === '2026-12-08')!;
    await act(async () => { await r.store().setSpread(water.id, 12); });
    expect(screen.getByText('Includes all £32.40 of Thames Water')).toBeTruthy();
    expect(screen.getByText('It counts in full in the month you paid it. Weeks show £2.70 a month of it, until November 2027.')).toBeTruthy();
    expect(screen.getByText('−£32.40')).toBeTruthy();
    expect(screen.getByText('over 12 months')).toBeTruthy();
    expect(screen.getByText('Weeks show a spread payment as its monthly share, so they add up to £29.70 less than the month.')).toBeTruthy();
    expect(screen.queryByText('Spread from earlier')).toBeNull();
  });

  it('says why an everyday category’s weeks leave a spread payment out', async () => {
    const r = await open({ id: 'shopping' });
    expect(screen.queryByText(/listed with each week’s bills/)).toBeNull();
    const amazon = r.store().transactions.find((t) => t.merchant === 'Amazon' && t.booking_date.startsWith('2026-12'))!;
    await act(async () => { await r.store().setSpread(amazon.id, 3); });
    expect(screen.getByText('Spread payments are listed with each week’s bills, so they aren’t in these bars.')).toBeTruthy();
    expect(screen.queryByText(/^Weeks show a spread payment/)).toBeNull();
  });

  it('counts nothing in a later month, but shows the share in its week', async () => {
    const r = await open({ id: 'bills' });
    const tax = r.store().transactions.find((t) => t.merchant === 'Council Tax' && t.booking_date === '2026-11-05')!;
    await act(async () => { await r.store().setSpread(tax.id, 2); });
    expect(screen.getByText('Weeks show a spread payment as its monthly share, so they add up to £60.50 more than the month.')).toBeTruthy();
    expect(screen.queryByText('Spread from earlier')).toBeNull();

    const week = await open({ id: 'bills', month: '2026-12-01', from: '2026-12-01', to: '2026-12-06' });
    await act(async () => { await week.store().setSpread(tax.id, 2); });
    expect(screen.getByText('Spread from earlier')).toBeTruthy();
    expect(screen.getByText('1 payment')).toBeTruthy();
    expect(screen.getByText('Month 2 of 2 · paid 5 Nov')).toBeTruthy();
    const rent = week.store().transactions.find((t) => t.merchant === 'Rent' && t.booking_date === '2026-11-01')!;
    await act(async () => { await week.store().setSpread(rent.id, 6); });
    expect(screen.getByText('2 payments')).toBeTruthy();
  });

  it('says when nothing was spent', async () => {
    const r = await open({ id: 'groceries' });
    let made: any;
    await act(async () => { made = await r.store().addCategory({ name: 'Pets', emoji: '🐶', color: '#111', monthly_budget: 50 }); });
    await open({ id: made.id });
    expect(screen.getByText('Nothing spent here this month.')).toBeTruthy();
    expect(screen.getByText(/Under budget every month since/)).toBeTruthy();
  });

  it('flags a category that is over, and one close to its budget', async () => {
    const r = await open({ id: 'groceries', month: '2026-10-01' });
    await act(async () => { await r.store().setBudget('groceries', 1); });
    expect(screen.getByText(/over$/)).toBeTruthy();
    expect(screen.getByText(/Over budget in \d of the last 6 months/)).toBeTruthy();
    // Roughly 90% of what was spent in October.
    const spent = Number(screen.getAllByText(/^£[\d,]+\.\d\d$/)[0].props.children.slice(1).replace(',', ''));
    await act(async () => { await r.store().setBudget('groceries', Math.round(spent / 0.9)); });
    expect(screen.getByText(/% used/)).toBeTruthy();
  });

  it('copes with a budget of zero', async () => {
    const r = await open({ id: 'groceries' });
    await act(async () => { await r.store().setBudget('groceries', 0); });
    expect(screen.getByText('0% used')).toBeTruthy();
  });

  it('opens the editors and the weeks', async () => {
    await open({ id: 'groceries' });
    await fireEvent.press(screen.getByLabelText('Change icon, name or colour'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/edit-category/[id]', params: { id: 'groceries' } });
    await fireEvent.press(screen.getAllByLabelText(/^\d+ to \d+: /)[0]);
    expect(router.push).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/week/[from]' }));
    // The header's Edit link is rendered through the screen options.
    const header = screen.getByTestId('stack-screen').props.options.headerRight();
    await act(async () => { header.props.onPress(); });
    expect(router.push).toHaveBeenCalledTimes(3);
  });

  it('edits the monthly budget', async () => {
    const r = await open({ id: 'groceries' });
    const start = async () => { await fireEvent.press(screen.getByText('  Edit')); return screen.getByLabelText('Groceries monthly budget'); };
    let input = await start();
    await fireEvent.changeText(input, '321');
    await fireEvent.press(screen.getByText('Save'));
    await flush();
    expect(r.store().categories.find((c) => c.id === 'groceries')!.monthly_budget).toBe(321);
    input = await start();
    await fireEvent.changeText(input, '  ');
    await fireEvent(input, 'blur');
    await flush();
    expect(r.store().categories.find((c) => c.id === 'groceries')!.monthly_budget).toBeNull();
    input = await start(); // started from "Not set"
    await fireEvent.changeText(input, '12');
    await fireEvent(input, 'submitEditing');
    await flush();
    expect(r.store().categories.find((c) => c.id === 'groceries')!.monthly_budget).toBe(12);
  });
});
