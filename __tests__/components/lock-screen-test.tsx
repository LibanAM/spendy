import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { AppState } from 'react-native';

import { LockScreen } from '@/components/lock-screen';
import { LockProvider } from '@/lib/app-lock';

const auth = LocalAuthentication.authenticateAsync as jest.Mock;
let appStateHandler: (s: string) => void;

const open = async (saved?: object) => {
  if (saved) await AsyncStorage.setItem('spendy/lock-v1', JSON.stringify(saved));
  await render(<LockProvider><LockScreen /></LockProvider>);
  await act(async () => {});
};

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  auth.mockResolvedValue({ success: true });
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => {
    appStateHandler = fn;
    return { remove: jest.fn() };
  }) as never);
});
afterEach(() => jest.restoreAllMocks());

describe('Lock screen', () => {
  it('shows nothing when the lock is off', async () => {
    await open();
    expect(screen.queryByText('Spendy is locked')).toBeNull();
    expect(auth).not.toHaveBeenCalled();
  });

  it('asks for Face ID as soon as it appears, and goes away once unlocked', async () => {
    await open({ enabled: true });
    expect(auth).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Spendy is locked')).toBeNull(); // unlocked by the first prompt
  });

  it('stays up if you cancel, and the button asks again', async () => {
    auth.mockResolvedValueOnce({ success: false });
    await open({ enabled: true });
    expect(screen.getByText('Spendy is locked')).toBeTruthy();
    expect(screen.getByText('Your spending stays private. Unlock to see this month.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Unlock with Face ID'));
    await act(async () => {});
    expect(auth).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Spendy is locked')).toBeNull();
  });

  it('hides the numbers while the app is not in front, without a button', async () => {
    await open({ enabled: true });
    await act(async () => appStateHandler('inactive'));
    expect(screen.getByText('Spendy is locked')).toBeTruthy();
    expect(screen.queryByText('Unlock with Face ID')).toBeNull();
    await act(async () => appStateHandler('active'));
    expect(screen.queryByText('Spendy is locked')).toBeNull();
  });
});
