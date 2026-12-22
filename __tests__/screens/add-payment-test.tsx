import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import AddPayment from '@/app/add-payment';

import { flush, renderStore } from '../helpers';

jest.mock('@/lib/supabase', () => ({ supabase: null, isBackendConfigured: false }));

beforeEach(() => jest.clearAllMocks());

const open = async () => {
  const r = await renderStore(<AddPayment />);
  await flush();
  return r;
};

describe('Add a payment sheet', () => {
  it('needs a name, an amount and a real date before it can be saved', async () => {
    const r = await open();
    const save = () => screen.getByText('Save');
    await fireEvent.press(save());
    expect(r.store().recurring).toEqual([]);
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Vanguard ISA');
    await fireEvent.changeText(screen.getByLabelText('Amount'), '200');
    expect(screen.getByText('Type it as day/month/year.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Next payment date'), '31/02/2026');
    await fireEvent.press(save());
    expect(r.store().recurring).toEqual([]);
    await fireEvent.changeText(screen.getByLabelText('Next payment date'), '29/12/2026');
    expect(screen.getByText('Tue 29 Dec')).toBeTruthy();
  });

  it('saves a payment of your own, with how often and what kind', async () => {
    const r = await open();
    await fireEvent.changeText(screen.getByLabelText('Name'), '  Vanguard ISA ');
    await fireEvent.changeText(screen.getByLabelText('Amount'), '£200');
    await fireEvent.press(screen.getByText('Yearly'));
    await fireEvent.press(screen.getByText('Weekly'));
    await fireEvent.press(screen.getByText('Monthly'));
    await fireEvent.changeText(screen.getByLabelText('Next payment date'), '29/12/2026');
    await fireEvent.press(screen.getByText('Bills'));
    await fireEvent.press(screen.getByText('Investments'));
    await fireEvent.press(screen.getByText('Save'));
    await flush();
    const [saved] = r.store().recurring;
    expect(saved).toMatchObject({ name: 'Vanguard ISA', category_id: 'investments', cadence: 'monthly', amount: 200, next_date: '2026-12-29', enabled: true, amount_mode: 'fixed', manual: true });
    expect(saved.key).toMatch(/^manual:/);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('offers bills, subscriptions, savings and investments, and cancels', async () => {
    await open();
    for (const name of ['Bills', 'Subscriptions', 'Savings', 'Investments']) expect(screen.getByText(name)).toBeTruthy();
    await fireEvent.press(screen.getByText('Savings'));
    await fireEvent.press(screen.getByText('Cancel'));
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});
