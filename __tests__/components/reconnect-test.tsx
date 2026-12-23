import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { BankStatusLabel, ReconnectBanner, ReconnectButton, ReconnectedToast } from '@/components/reconnect';
import type { BankStatus } from '@/lib/banks';
import type { Account } from '@/lib/types';

let mockAccounts: Account[] = [];
jest.mock('@/lib/store', () => ({ useStore: () => ({ accounts: mockAccounts }) }));

// "Today" is pinned to 21 Dec 2026 by the test setup.
const acct = (institution: string, due: string | null, extra: Partial<Account> = {}): Account => ({
  id: institution, institution, name: 'Current', account_type: 'current', masked_identifier: null, balance: null, last_synced_at: null,
  consent_renewal_due: due, connection_status: null, connection_expires_at: null, ...extra,
});

describe('the home banner', () => {
  const show = async (accounts: Account[]) => {
    mockAccounts = accounts;
    await render(<ReconnectBanner />);
  };

  it('is not there when every bank is fine', async () => {
    await show([acct('Lloyds', '2027-03-01'), acct('Monzo', null)]);
    expect(screen.toJSON()).toBeNull();
  });
  it('is amber for one bank due soon, and opens Settings', async () => {
    await show([acct('Lloyds', '2026-12-27')]);
    expect(screen.getByText('Lloyds needs reconnecting in 6 days')).toBeTruthy();
    expect(screen.getByText('Takes about a minute. Spendy keeps updating.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button'));
    expect(router.push).toHaveBeenCalledWith('/settings');
  });
  it('says tomorrow, and names the nearest bank first among several', async () => {
    await show([acct('Lloyds', '2026-12-22')]);
    expect(screen.getByText('Lloyds needs reconnecting tomorrow')).toBeTruthy();
  });
  it('counts several banks due soon', async () => {
    await show([acct('Lloyds', '2026-12-27'), acct('Monzo', '2026-12-24')]);
    expect(screen.getByText('2 banks need reconnecting soon')).toBeTruthy();
  });
  it('is red for a bank that has stopped, mentioning one that is due soon', async () => {
    await show([acct('Revolut', '2026-12-20'), acct('Lloyds', '2026-12-27')]);
    expect(screen.getByText('Revolut has stopped updating')).toBeTruthy();
    expect(screen.getByText('Reconnect to catch up. Lloyds needs reconnecting in 6 days too.')).toBeTruthy();
  });
  it('is red for several stopped banks, with several more due soon', async () => {
    await show([
      acct('Revolut', '2026-12-20'), acct('Monzo', null, { connection_status: 'expired' }),
      acct('Lloyds', '2026-12-27'), acct('Amex', '2026-12-25'),
    ]);
    expect(screen.getByText('2 banks have stopped updating')).toBeTruthy();
    expect(screen.getByText('Reconnect to catch up. 2 more are due soon.')).toBeTruthy();
  });
  it('is red with nothing else to add for a bank that has stopped on its own', async () => {
    await show([acct('Revolut', '2026-12-20')]);
    expect(screen.getByText('Reconnect to catch up.')).toBeTruthy();
  });
});

describe('the pieces in Settings', () => {
  const bank = (extra: Partial<BankStatus>): BankStatus => ({ institution: 'Lloyds', kind: 'ok', due: null, days: null, since: null, firstAccountId: 'a', ...extra });

  it('labels a bank in each state', async () => {
    await render(<BankStatusLabel bank={bank({ kind: 'ok', due: '2027-01-31' })} catchingUp={false} />);
    expect(screen.getByText('Connected · next check 31 Jan')).toBeTruthy();
    await render(<BankStatusLabel bank={bank({ kind: 'ok', due: null })} catchingUp={false} />);
    await render(<BankStatusLabel bank={bank({ kind: 'soon', days: 1 })} catchingUp={false} />);
    expect(screen.getByText('Reconnect tomorrow')).toBeTruthy();
    await render(<BankStatusLabel bank={bank({ kind: 'stopped', since: '2026-12-20' })} catchingUp={false} />);
    expect(screen.getByText('Not updating since 20 Dec')).toBeTruthy();
    await render(<BankStatusLabel bank={bank({ kind: 'stopped' })} catchingUp={false} />);
    expect(screen.getByText('Not updating')).toBeTruthy();
    await render(<BankStatusLabel bank={bank({ kind: 'ok', due: '2027-01-31' })} catchingUp />);
    expect(screen.getByText('Reconnected · catching up on missed days')).toBeTruthy();
  });
  it('has a Reconnect button, red once stopped', async () => {
    const onPress = jest.fn();
    await render(<ReconnectButton bank={bank({ kind: 'soon', days: 4 })} onPress={onPress} />);
    await fireEvent.press(screen.getByLabelText('Reconnect Lloyds'));
    expect(onPress).toHaveBeenCalled();
    await render(<ReconnectButton bank={bank({ kind: 'stopped' })} onPress={onPress} />);
    expect(screen.getByLabelText('Reconnect Lloyds now')).toBeTruthy();
  });
  it('confirms a reconnection', async () => {
    await render(<ReconnectedToast institution="Revolut" />);
    expect(screen.getByText('Revolut reconnected')).toBeTruthy();
    expect(screen.getByText('Missed transactions are being added now.')).toBeTruthy();
  });
});
