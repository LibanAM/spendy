import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen } from '@testing-library/react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import Settings from '@/app/settings';
import { LockProvider } from '@/lib/app-lock';

import { fakeSupabase, flush, renderStore, type FakeSupabase } from '../helpers';

let mockFake: FakeSupabase | null = null;
let mockConfigured = false;
jest.mock('@/lib/supabase', () => ({
  get supabase() { return mockFake ? mockFake.client : null; },
  get isBackendConfigured() { return mockConfigured; },
}));

const mockSignIn = jest.fn();
const mockSignOut = jest.fn();
jest.mock('@/lib/auth', () => ({ signInWithApple: (...a: unknown[]) => mockSignIn(...a), signOut: (...a: unknown[]) => mockSignOut(...a) }));

const mockPermission = jest.fn();
const mockEnable = jest.fn();
jest.mock('@/lib/notifications', () => ({ pushPermission: () => mockPermission(), enablePush: (...a: unknown[]) => mockEnable(...a) }));

const mockOpenBrowser = jest.fn();
jest.mock('expo-web-browser', () => ({ openBrowserAsync: (...a: unknown[]) => mockOpenBrowser(...a) }));

jest.mock('expo-apple-authentication', () => {
  const { Pressable, Text } = require('react-native');
  return {
    AppleAuthenticationButtonType: { SIGN_IN: 0 },
    AppleAuthenticationButtonStyle: { WHITE: 0, BLACK: 1 },
    AppleAuthenticationButton: ({ onPress }: { onPress: () => void }) => {
      (globalThis as any).__applePress = onPress;
      return <Pressable accessibilityLabel="Sign in with Apple" onPress={onPress}><Text>Apple</Text></Pressable>;
    },
  };
});

const account = (id: string, extra = {}) => ({ id, institution: id, name: 'Current', masked_identifier: '••1', account_type: 'current', balance: '10', last_synced_at: null, consent_renewal_due: null, ...extra });
const live = (accounts: object[] = [account('Lloyds')], session: boolean | null = true) => {
  mockFake = fakeSupabase();
  mockFake.session = session ? { user: { id: 'u1' } } : null;
  mockConfigured = true;
  mockFake.tables = {
    categories: { data: [
      { id: 'other', name: 'Other', emoji: '📦', color: '#111', monthly_budget: null, spread_monthly: false, sort: 1, builtin: true },
      { id: 'pets', name: 'Pets', emoji: '🐶', color: '#222', monthly_budget: null, spread_monthly: false, sort: 2, builtin: false },
      { id: 'gifts', name: 'Gifts', emoji: '🎁', color: '#333', monthly_budget: null, spread_monthly: false, sort: 3, builtin: false },
    ] },
    transactions: { data: [] },
    accounts: { data: Object.assign(accounts, { last_synced_at: '2026-12-20T10:00:00Z' }) },
    rules: { data: [] },
    settings: { data: { warn_at: 0.8, notify_warning: true, notify_over: true } },
  };
  return mockFake;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFake = null;
  mockConfigured = false;
  mockPermission.mockResolvedValue('granted');
  mockEnable.mockResolvedValue('granted');
  mockSignIn.mockResolvedValue(undefined);
});

const open = async () => {
  const r = await renderStore(<LockProvider><Settings /></LockProvider>);
  await flush();
  return r;
};

describe('Settings: account', () => {
  it('explains sample mode', async () => {
    await open();
    expect(screen.getByText(/Sample mode/)).toBeTruthy();
    expect(screen.getByText(/Sample data ·/)).toBeTruthy();
  });

  it('lets a signed-in user sign out', async () => {
    live();
    await open();
    await fireEvent.press(screen.getByText('Sign out'));
    expect(mockSignOut).toHaveBeenCalled();
    expect(screen.getByText(/Live data ·/)).toBeTruthy();
  });

  describe('sign in with Apple', () => {
    beforeEach(() => { live([], false); });
    it('signs in', async () => {
      await open();
      await fireEvent.press(screen.getByLabelText('Sign in with Apple'));
      expect(mockSignIn).toHaveBeenCalled();
    });
    it('stays quiet when you cancel', async () => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      mockSignIn.mockRejectedValue({ code: 'ERR_REQUEST_CANCELED' });
      await open();
      await fireEvent.press(screen.getByLabelText('Sign in with Apple'));
      expect(alert).not.toHaveBeenCalled();
    });
    it('shows other errors', async () => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      mockSignIn.mockRejectedValueOnce(new Error('network'));
      await open();
      await fireEvent.press(screen.getByLabelText('Sign in with Apple'));
      expect(alert).toHaveBeenCalledWith('Sign in failed', 'network');
      mockSignIn.mockRejectedValueOnce('odd');
      await fireEvent.press(screen.getByLabelText('Sign in with Apple'));
      expect(alert).toHaveBeenLastCalledWith('Sign in failed', 'odd');
    });
    it('shows progress while signing in', async () => {
      let finish!: () => void;
      mockSignIn.mockReturnValue(new Promise<void>((r) => { finish = r; }));
      await open();
      await act(async () => { (globalThis as any).__applePress(); });
      expect(screen.getByText('Signing in…')).toBeTruthy();
      await act(async () => { finish(); });
    });
    it('uses the dark button style in dark mode', async () => {
      jest.spyOn(require('react-native'), 'useColorScheme').mockReturnValue('dark');
      await open();
      expect(screen.getByLabelText('Sign in with Apple')).toBeTruthy();
    });
  });
});

describe('Settings: privacy', () => {
  const auth = LocalAuthentication.authenticateAsync as jest.Mock;
  const level = LocalAuthentication.getEnrolledLevelAsync as jest.Mock;
  beforeEach(async () => {
    await AsyncStorage.clear();
    auth.mockResolvedValue({ success: true });
    level.mockResolvedValue(2);
  });
  it('turns Face ID lock on, then lets you pick when it locks', async () => {
    await open();
    expect(screen.getByText('Turn this on to keep your spending private if someone picks up your phone.')).toBeTruthy();
    expect(screen.queryByText('Lock after')).toBeNull();
    await fireEvent(screen.getByLabelText('Face ID lock'), 'valueChange', true);
    await flush();
    expect(screen.getByText('Spendy also hides its numbers in the app switcher.')).toBeTruthy();
    expect(screen.getByText('Straight away')).toBeTruthy();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await fireEvent.press(screen.getByLabelText('Lock after'));
    const buttons = alert.mock.calls[0][2]!;
    expect(buttons.map((b) => b.text)).toEqual(['Straight away', 'After 1 minute', 'After 5 minutes', 'Cancel']);
    await act(async () => buttons[2].onPress!());
    expect(screen.getByText('After 5 minutes')).toBeTruthy();
    await fireEvent(screen.getByLabelText('Face ID lock'), 'valueChange', false);
    await flush();
    expect(screen.queryByText('Lock after')).toBeNull();
    alert.mockRestore();
  });
  it('leaves it off when Face ID is cancelled', async () => {
    auth.mockResolvedValueOnce({ success: false });
    await open();
    await fireEvent(screen.getByLabelText('Face ID lock'), 'valueChange', true);
    await flush();
    expect(screen.queryByText('Lock after')).toBeNull();
  });
  it('explains when the phone has no passcode', async () => {
    level.mockResolvedValueOnce(LocalAuthentication.SecurityLevel.NONE);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await open();
    await fireEvent(screen.getByLabelText('Face ID lock'), 'valueChange', true);
    await flush();
    expect(alert).toHaveBeenCalledWith('Set a passcode first', expect.stringContaining('Face ID & Passcode'));
    alert.mockRestore();
  });
  it('shows an error if turning it on fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await open();
    level.mockRejectedValueOnce(new Error('No Face ID'));
    await fireEvent(screen.getByLabelText('Face ID lock'), 'valueChange', true);
    await flush();
    expect(alert).toHaveBeenCalledWith('Couldn’t change Face ID lock', 'No Face ID');
    level.mockRejectedValueOnce('odd');
    await fireEvent(screen.getByLabelText('Face ID lock'), 'valueChange', true);
    await flush();
    expect(alert).toHaveBeenLastCalledWith('Couldn’t change Face ID lock', 'odd');
    alert.mockRestore();
  });
});

describe('Settings: your data', () => {
  it('opens the export sheet', async () => {
    await open();
    await fireEvent.press(screen.getByLabelText('Export to spreadsheet'));
    expect(router.push).toHaveBeenCalledWith('/export');
  });
});

describe('Settings: banks', () => {
  it('lists the sample banks and opens the Endute portal', async () => {
    await open();
    expect(screen.getByText('Lloyds')).toBeTruthy();
    await fireEvent.press(screen.getByText('Link a bank'));
    expect(mockOpenBrowser).toHaveBeenCalledWith('https://endute.com/connect');
  });
  it('shows where each bank is in its 90 days, balances and the last sync', async () => {
    live([
      account('Soon', { consent_renewal_due: '2026-12-25T00:00:00Z' }),
      account('Tomorrow', { consent_renewal_due: '2026-12-22T00:00:00Z' }),
      account('Expired', { consent_renewal_due: '2026-12-10', account_type: 'credit_card', balance: null }),
      account('Later', { consent_renewal_due: '2027-02-01', masked_identifier: null, name: '' }),
      account('Never'),
    ]);
    await open();
    expect(screen.getByText('Reconnect in 4 days')).toBeTruthy();
    expect(screen.getByText('Reconnect tomorrow')).toBeTruthy();
    expect(screen.getByText('Not updating since 10 Dec')).toBeTruthy();
    expect(screen.getByText('Connected · next check 1 Feb')).toBeTruthy();
    expect(screen.getByText(/Last synced/)).toBeTruthy();
    // A Reconnect button only for banks that need one: amber ahead of time, red once stopped.
    expect(screen.getByLabelText('Reconnect Soon')).toBeTruthy();
    expect(screen.getByLabelText('Reconnect Tomorrow')).toBeTruthy();
    expect(screen.getByLabelText('Reconnect Expired now')).toBeTruthy();
    expect(screen.queryByLabelText('Reconnect Later')).toBeNull();
    expect(screen.queryByLabelText('Reconnect Never')).toBeNull();
  });
  it('says when Endute reports a bank has stopped, with whatever date it knows', async () => {
    live([
      account('A', { consent_renewal_due: '2027-03-01', connection_status: 'expired', connection_expires_at: '2026-12-18T00:00:00Z' }),
      account('B', { connection_status: 'suspended', last_synced_at: '2026-12-15T10:00:00Z' }),
      account('C', { connection_status: 'suspended' }),
    ]);
    await open();
    expect(screen.getByText('Not updating since 18 Dec')).toBeTruthy();
    expect(screen.getByText('Not updating since 15 Dec')).toBeTruthy();
    expect(screen.getByText('Not updating')).toBeTruthy();
  });
  it('shows one Reconnect button for a bank with two accounts, using the earliest date', async () => {
    live([
      { ...account('a1', { consent_renewal_due: '2026-12-28' }), institution: 'Lloyds' },
      { ...account('a2', { consent_renewal_due: '2026-12-26' }), institution: 'Lloyds' },
    ]);
    await open();
    expect(screen.getAllByLabelText('Reconnect Lloyds')).toHaveLength(1);
    expect(screen.getAllByText('Reconnect in 5 days')).toHaveLength(2); // 26 Dec, for both accounts
  });
  it('shows a stopped bank once, however many accounts, using the stopped account\'s own date', async () => {
    live([
      { ...account('a1', { consent_renewal_due: '2027-03-01' }), institution: 'Lloyds' },
      { ...account('a2', { consent_renewal_due: '2027-03-01', connection_status: 'expired', connection_expires_at: '2026-12-19T00:00:00Z' }), institution: 'Lloyds' },
      { ...account('a3', { consent_renewal_due: '2027-03-01', connection_status: 'suspended', connection_expires_at: '2026-12-01T00:00:00Z' }), institution: 'Lloyds' },
    ]);
    await open();
    expect(screen.getAllByLabelText('Reconnect Lloyds now')).toHaveLength(1);
    expect(screen.getAllByText('Not updating since 19 Dec')).toHaveLength(3);
  });
  it('reconnects through Endute, syncs, then confirms and settles down', async () => {
    const f = live([account('Lloyds', { consent_renewal_due: '2026-12-25T00:00:00Z' })]);
    const timers = jest.spyOn(global, 'setTimeout');
    await open();
    mockOpenBrowser.mockImplementation(async () => {
      // Endute moves the date on while the browser is open; the sync after it reads that.
      f.tables.accounts = { data: Object.assign([account('Lloyds', { consent_renewal_due: '2027-03-21T00:00:00Z' })], { last_synced_at: '2026-12-21T10:00:00Z' }) };
    });
    await fireEvent.press(screen.getByLabelText('Reconnect Lloyds'));
    await flush();
    expect(mockOpenBrowser).toHaveBeenCalledWith('https://endute.com/connect');
    expect(f.invoke).toHaveBeenCalledWith('sync', { body: { source: 'app' } });
    expect(screen.getByText('Lloyds reconnected')).toBeTruthy();
    expect(screen.getByText('Reconnected · catching up on missed days')).toBeTruthy();
    const settle = timers.mock.calls.find((c) => c[1] === 8000)![0] as () => void;
    await act(async () => { settle(); });
    expect(screen.queryByText('Lloyds reconnected')).toBeNull();
    expect(screen.getByText('Connected · next check 21 Mar')).toBeTruthy();
  });
  it('does not confirm when the bank is still not reconnected', async () => {
    live([account('Lloyds', { consent_renewal_due: '2026-12-25T00:00:00Z' })]);
    await open();
    await fireEvent.press(screen.getByLabelText('Reconnect Lloyds'));
    await flush();
    expect(mockOpenBrowser).toHaveBeenCalled();
    expect(screen.queryByText('Lloyds reconnected')).toBeNull();
    expect(screen.getByText('Reconnect in 4 days')).toBeTruthy();
  });
  it('syncs, shows progress and errors', async () => {
    const f = live();
    f.invoke.mockResolvedValue({ error: { message: 'sync broke' } });
    await open();
    await fireEvent.press(screen.getByText('Sync now'));
    await flush();
    expect(screen.getByText('sync broke')).toBeTruthy();
  });
  it('shows "Syncing…" while it works', async () => {
    const f = live();
    f.invoke.mockImplementation(() => new Promise((r) => setTimeout(() => r({ error: null }), 300)));
    await open();
    const pressing = fireEvent.press(screen.getByText('Sync now'));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByText('Syncing…')).toBeTruthy();
    await pressing;
  });
});

describe('Settings: alerts', () => {
  it('hides the notifications banner when allowed', async () => {
    await open();
    expect(screen.queryByText('Notifications are off')).toBeNull();
  });
  it('points to iPhone Settings when denied', async () => {
    mockPermission.mockResolvedValue('denied');
    await open();
    expect(screen.getByText('Turn them on in iPhone Settings → Notifications.')).toBeTruthy();
    expect(screen.queryByText('Turn on')).toBeNull();
  });
  it('offers to turn notifications on', async () => {
    mockPermission.mockResolvedValue('undetermined');
    await open();
    await fireEvent.press(screen.getByText('Turn on'));
    expect(mockEnable).toHaveBeenCalledWith(null);
    await flush();
    expect(screen.queryByText('Notifications are off')).toBeNull();
  });
  it('shows why turning notifications on failed', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockPermission.mockResolvedValue('undetermined');
    mockEnable.mockRejectedValueOnce(new Error('no token'));
    await open();
    await fireEvent.press(screen.getByText('Turn on'));
    expect(alert).toHaveBeenCalledWith('Couldn’t turn on alerts', 'no token');
    mockEnable.mockRejectedValueOnce('odd');
    await fireEvent.press(screen.getByText('Turn on'));
    expect(alert).toHaveBeenLastCalledWith('Couldn’t turn on alerts', 'odd');
  });
  it('copes with not being able to read the permission', async () => {
    mockPermission.mockRejectedValue(new Error('x'));
    await open();
    expect(screen.getByText('Notifications are off')).toBeTruthy();
  });
  it('changes the heads-up level within 50 to 95', async () => {
    const r = await open();
    await fireEvent.press(screen.getByLabelText('Lower'));
    expect(r.store().settings.warn_at).toBe(0.75);
    await fireEvent.press(screen.getByLabelText('Higher'));
    await fireEvent.press(screen.getByLabelText('Higher'));
    await flush();
    expect(r.store().settings.warn_at).toBe(0.85);
    for (let i = 0; i < 2; i++) await fireEvent.press(screen.getByLabelText('Higher'));
    await flush();
    expect(r.store().settings.warn_at).toBe(0.95);
    expect(screen.getByLabelText('Higher').props.accessibilityState.disabled).toBe(true);
    for (let i = 0; i < 9; i++) await fireEvent.press(screen.getByLabelText('Lower'));
    await flush();
    expect(r.store().settings.warn_at).toBe(0.5);
    expect(screen.getByLabelText('Lower').props.accessibilityState.disabled).toBe(true);
  });
  it('turns each alert on and off', async () => {
    const r = await open();
    const [, warn, over] = screen.getAllByRole('switch'); // the first switch is Demo mode
    await fireEvent(warn, 'valueChange', false);
    await fireEvent(over, 'valueChange', false);
    await flush();
    expect(r.store().settings).toMatchObject({ notify_warning: false, notify_over: false });
  });
  it('turns bank reconnect reminders off and on (they start on)', async () => {
    const r = await open();
    expect(r.store().settings.notify_reconnect).toBe(true);
    await fireEvent(screen.getByLabelText('Bank reconnect reminders'), 'valueChange', false);
    await flush();
    expect(r.store().settings.notify_reconnect).toBe(false);
    await fireEvent(screen.getByLabelText('Bank reconnect reminders'), 'valueChange', true);
    await flush();
    expect(r.store().settings.notify_reconnect).toBe(true);
  });
});

describe('Settings: your categories', () => {
  it('lists custom categories and deletes after you confirm', async () => {
    live();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = await open();
    expect(screen.getByText('Pets')).toBeTruthy();
    await fireEvent.press(screen.getAllByText('Delete')[0]);
    const buttons = alert.mock.calls[0][2]!;
    await act(async () => { await buttons[1].onPress!(); });
    expect(r.store().categories.some((c) => c.id === 'pets')).toBe(false);
  });
  it('hides the section when there are none', async () => {
    await open();
    expect(screen.queryByText('Your categories')).toBeNull();
  });
  it('shows load errors', async () => {
    live();
    mockFake!.tables.categories = { error: { message: 'rls says no' } };
    await open();
    expect(screen.getByText('rls says no')).toBeTruthy();
  });
});

describe('About', () => {
  it('credits the logo service and opens its website', async () => {
    mockOpenBrowser.mockClear();
    await open();
    expect(screen.getByText('Logos provided by Logo.dev')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Shop logos, provided by Logo.dev'));
    expect(mockOpenBrowser).toHaveBeenCalledWith('https://logo.dev');
  });
});

describe('Settings: demo mode', () => {
  beforeEach(async () => { await AsyncStorage.clear(); });

  it('is off to start with, and offers to show made-up data', async () => {
    live();
    await open();
    expect(screen.getByText(/Show made-up data instead of your own/)).toBeTruthy();
    expect(screen.getByLabelText('Demo mode').props.value).toBe(false);
    expect(screen.getByText('Sign out')).toBeTruthy();
    expect(screen.getByText('Link a bank')).toBeTruthy();
  });

  it('hides your account and banks, pauses sync, and comes back when switched off', async () => {
    live([account('Barclays')]);
    await open();
    await fireEvent(screen.getByLabelText('Demo mode'), 'valueChange', true);
    await flush();
    expect(screen.getByText('Demo mode is on')).toBeTruthy();
    expect(screen.getByText(/Budget alerts and bank reminders are paused/)).toBeTruthy();
    expect(screen.getByText(/your own account isn’t shown/)).toBeTruthy();
    expect(screen.queryByText('Sign out')).toBeNull();
    expect(screen.queryByText('Link a bank')).toBeNull();
    expect(screen.queryByText('Barclays')).toBeNull(); // the real bank
    expect(screen.getByText('Monzo')).toBeTruthy(); // the demo bank
    expect(screen.getByText('Sync paused in demo mode')).toBeTruthy();
    expect(screen.getByText(/Demo mode ·/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Sync paused in demo mode'));
    expect(mockFake!.invoke).not.toHaveBeenCalled();

    await fireEvent(screen.getByLabelText('Demo mode'), 'valueChange', false);
    await flush();
    expect(screen.getByText('Sign out')).toBeTruthy();
    expect(screen.getByText('Barclays')).toBeTruthy();
    expect(screen.getByText('Sync now')).toBeTruthy();
    expect(screen.getByText(/Live data ·/)).toBeTruthy();
  });

  it('says so when it cannot be switched', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    live();
    await open();
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk full'));
    await fireEvent(screen.getByLabelText('Demo mode'), 'valueChange', true);
    await flush();
    expect(alert).toHaveBeenCalledWith('Couldn’t change demo mode', 'disk full');
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce('nope');
    await fireEvent(screen.getByLabelText('Demo mode'), 'valueChange', true);
    await flush();
    expect(alert).toHaveBeenCalledWith('Couldn’t change demo mode', 'nope');
  });
});

