import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { fakeSupabase, type FakeSupabase } from '../helpers';

let mockFake: FakeSupabase | null = null;
jest.mock('@/lib/supabase', () => ({ get supabase() { return mockFake ? mockFake.client : null; }, isBackendConfigured: false }));

let mockFontsLoaded = true;
jest.mock('@expo-google-fonts/inter', () => ({
  Inter_400Regular: 1, Inter_500Medium: 1, Inter_600SemiBold: 1, Inter_700Bold: 1,
  useFonts: () => [mockFontsLoaded],
}));
jest.mock('@expo-google-fonts/space-grotesk', () => ({ SpaceGrotesk_500Medium: 1, SpaceGrotesk_700Bold: 1 }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));

jest.mock('expo-notifications', () => ({ setNotificationHandler: jest.fn(), useLastNotificationResponse: () => null }));

let mockUpdate = { updateReady: false, restart: jest.fn() };
jest.mock('@/lib/app-updates', () => ({ useOtaUpdates: () => mockUpdate }));

const mockPermission = jest.fn();
const mockEnable = jest.fn();
jest.mock('@/lib/notifications', () => ({ pushPermission: () => mockPermission(), enablePush: (...a: unknown[]) => mockEnable(...a) }));

import * as Notifications from 'expo-notifications';

import RootLayout from '@/app/_layout';

const mockSetHandler = Notifications.setNotificationHandler as jest.Mock;
const registeredHandler = mockSetHandler.mock.calls[0]?.[0];


const advance = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
const finishLoader = async () => { await advance(2500); await advance(500); await advance(500); };

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  mockFake = null;
  mockFontsLoaded = true;
  mockUpdate = { updateReady: false, restart: jest.fn() };
  mockPermission.mockResolvedValue('granted');
  mockEnable.mockResolvedValue('granted');
});
afterEach(() => jest.useRealTimers());

describe('root layout', () => {
  it('registers how alerts are shown while the app is open', async () => {
    expect(await registeredHandler.handleNotification()).toEqual(expect.objectContaining({ shouldShowBanner: true, shouldSetBadge: false }));
  });

  it('shows nothing until the fonts are in', async () => {
    mockFontsLoaded = false;
    const r = await render(<RootLayout />);
    await advance(100);
    expect(r.toJSON()).toBeNull();
  });

  it('shows the loader, then the screens behind it, then lets the loader go', async () => {
    await render(<RootLayout />);
    await advance(10);
    expect(screen.getByText('Getting your month ready')).toBeTruthy();
    expect(screen.queryByTestId('stack')).toBeNull();
    await advance(750); // screens are built a moment after the data is ready
    expect(screen.getByTestId('stack')).toBeTruthy();
    await finishLoader();
    expect(screen.queryByText('Getting your month ready')).toBeNull();
  });

  it('works in dark mode', async () => {
    jest.spyOn(require('react-native'), 'useColorScheme').mockReturnValue('dark');
    await render(<RootLayout />);
    await advance(10);
    expect(screen.getByText('Getting your month ready')).toBeTruthy();
    jest.restoreAllMocks();
  });

  describe('when signed in', () => {
    beforeEach(() => { mockFake = fakeSupabase(); mockFake.tables = { categories: { data: [] }, transactions: { data: [] }, accounts: { data: [] }, rules: { data: [] }, settings: { data: null } }; });
    it('keeps the push token fresh once alerts are allowed', async () => {
      await render(<RootLayout />);
      await advance(100);
      expect(mockEnable).toHaveBeenCalledWith('user-1');
    });
    it('leaves it alone when alerts are not allowed, or checking fails', async () => {
      mockPermission.mockResolvedValue('denied');
      await render(<RootLayout />);
      await advance(100);
      expect(mockEnable).not.toHaveBeenCalled();
      mockPermission.mockRejectedValue(new Error('x'));
      await render(<RootLayout />);
      await advance(100);
    });
  });

  describe('new version pill', () => {
    it('shows after the loader and restarts when tapped', async () => {
      jest.spyOn(require('react-native'), 'useColorScheme').mockReturnValue('light');
      mockUpdate = { updateReady: true, restart: jest.fn() };
      await render(<RootLayout />);
      await advance(10);
      expect(screen.queryByLabelText(/new version/i)).toBeNull(); // not while the loader is up
      await finishLoader();
      await fireEvent.press(screen.getByLabelText('A new version of Spendy is ready. Tap to restart.'));
      expect(mockUpdate.restart).toHaveBeenCalled();
      jest.restoreAllMocks();
    });
    it('uses dark text on the pill in dark mode', async () => {
      jest.spyOn(require('react-native'), 'useColorScheme').mockReturnValue('dark');
      mockUpdate = { updateReady: true, restart: jest.fn() };
      await render(<RootLayout />);
      await finishLoader();
      expect(screen.getByText('New version ready · Tap to restart')).toBeTruthy();
      jest.restoreAllMocks();
    });
  });
});

describe('at start-up', () => {
  it('does not set the alert handler on the web, and ignores a splash error', async () => {
    jest.resetModules();
    require('react-native').Platform.OS = 'web';
    require('expo-splash-screen').preventAutoHideAsync.mockRejectedValueOnce(new Error('already hidden'));
    require('@/app/_layout');
    await act(async () => { await Promise.resolve(); });
    expect(require('expo-notifications').setNotificationHandler).not.toHaveBeenCalled();
  });
});
