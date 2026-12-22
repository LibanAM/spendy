import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render } from '@testing-library/react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { AppState } from 'react-native';

import { LockProvider, useLock } from '@/lib/app-lock';

const auth = LocalAuthentication.authenticateAsync as jest.Mock;
const level = LocalAuthentication.getEnrolledLevelAsync as jest.Mock;

let appStateHandler: (s: string) => void;
const removeListener = jest.fn();
let now = 1_000_000;

let lock!: ReturnType<typeof useLock>;
function Probe() {
  lock = useLock();
  return null;
}
const open = async () => {
  await render(<LockProvider><Probe /></LockProvider>);
  await act(async () => {});
};
const go = (s: string) => act(async () => appStateHandler(s));
const saved = () => AsyncStorage.getItem('spendy/lock-v1').then((r) => (r ? JSON.parse(r) : null));

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  auth.mockResolvedValue({ success: true });
  level.mockResolvedValue(2);
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => {
    appStateHandler = fn;
    return { remove: removeListener };
  }) as never);
  jest.spyOn(Date, 'now').mockImplementation(() => now);
});
afterEach(() => jest.restoreAllMocks());

describe('app lock', () => {
  it('is off by default', async () => {
    await open();
    expect(lock).toEqual(expect.objectContaining({ ready: true, enabled: false, after: 0, locked: false, covered: false }));
  });

  it('starts locked when it was on, and unlocks with Face ID', async () => {
    await AsyncStorage.setItem('spendy/lock-v1', JSON.stringify({ enabled: true, after: 60 }));
    await open();
    expect(lock).toEqual(expect.objectContaining({ enabled: true, after: 60, locked: true }));
    auth.mockResolvedValueOnce({ success: false });
    await act(async () => { expect(await lock.unlock()).toBe(false); });
    expect(lock.locked).toBe(true);
    await act(async () => { expect(await lock.unlock()).toBe(true); });
    expect(lock.locked).toBe(false);
    expect(auth).toHaveBeenLastCalledWith(expect.objectContaining({ promptMessage: 'Unlock Spendy' }));
  });

  it('stays locked if Face ID throws, and does not open two prompts at once', async () => {
    await AsyncStorage.setItem('spendy/lock-v1', JSON.stringify({ enabled: true }));
    await open();
    auth.mockRejectedValueOnce(new Error('boom'));
    await act(async () => { expect(await lock.unlock()).toBe(false); });
    expect(lock.locked).toBe(true);
    let release!: (v: { success: boolean }) => void;
    auth.mockReturnValueOnce(new Promise((r) => { release = r; }));
    let first!: Promise<boolean>;
    await act(async () => { first = lock.unlock(); });
    await act(async () => { expect(await lock.unlock()).toBe(false); });
    expect(auth).toHaveBeenCalledTimes(2);
    await act(async () => { release({ success: true }); await first; });
    expect(lock.locked).toBe(false);
  });

  it('falls back to defaults when the saved choice can not be read', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('nope'));
    await open();
    expect(lock).toEqual(expect.objectContaining({ ready: true, enabled: false, locked: false }));
    await AsyncStorage.setItem('spendy/lock-v1', '{}');
  });

  it('turns on after a successful Face ID check, and saves it', async () => {
    await open();
    await act(async () => { expect(await lock.setEnabled(true)).toBe('ok'); });
    expect(lock).toEqual(expect.objectContaining({ enabled: true, locked: false }));
    expect(await saved()).toEqual({ enabled: true, after: 0 });
    await act(async () => { await lock.setAfter(300); });
    expect(lock.after).toBe(300);
    expect(await saved()).toEqual({ enabled: true, after: 300 });
    await act(async () => { expect(await lock.setEnabled(false)).toBe('ok'); });
    expect(lock.enabled).toBe(false);
    expect(await saved()).toEqual({ enabled: false, after: 300 });
  });

  it('does not turn on when the check is cancelled or the phone has no passcode', async () => {
    await open();
    auth.mockResolvedValueOnce({ success: false });
    await act(async () => { expect(await lock.setEnabled(true)).toBe('cancelled'); });
    expect(lock.enabled).toBe(false);
    level.mockResolvedValueOnce(LocalAuthentication.SecurityLevel.NONE);
    await act(async () => { expect(await lock.setEnabled(true)).toBe('unavailable'); });
    expect(lock.enabled).toBe(false);
    expect(await saved()).toBeNull();
  });

  it('keeps working if the choice can not be saved', async () => {
    await open();
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
    await act(async () => { expect(await lock.setEnabled(true)).toBe('ok'); });
    expect(lock.enabled).toBe(true);
  });

  it('locks when you come back after the chosen time', async () => {
    await AsyncStorage.setItem('spendy/lock-v1', JSON.stringify({ enabled: true, after: 60 }));
    await open();
    await act(async () => { await lock.unlock(); });
    await go('background');
    now += 30_000;
    await go('active');
    expect(lock.locked).toBe(false);
    await go('background');
    now += 61_000;
    await go('active');
    expect(lock.locked).toBe(true);
  });

  it('locks straight away when the time is zero, but not for a quick glance at Control Centre', async () => {
    await AsyncStorage.setItem('spendy/lock-v1', JSON.stringify({ enabled: true, after: 0 }));
    await open();
    await act(async () => { await lock.unlock(); });
    await go('inactive');
    await go('active');
    expect(lock.locked).toBe(false);
    await go('background');
    await go('active');
    expect(lock.locked).toBe(true);
  });

  it('never locks when it is off', async () => {
    await open();
    await go('background');
    now += 999_000;
    await go('active');
    expect(lock.locked).toBe(false);
  });

  it('covers the screen while the app is not in front, only when it is on', async () => {
    await open();
    await go('inactive');
    expect(lock.covered).toBe(false);
    await go('active');
    await act(async () => { await lock.setEnabled(true); });
    await go('inactive');
    expect(lock.covered).toBe(true);
    await go('active');
    expect(lock.covered).toBe(false);
  });

  it('stops listening when it goes away', async () => {
    const r = await render(<LockProvider><Probe /></LockProvider>);
    await r.unmount();
    expect(removeListener).toHaveBeenCalled();
  });

  it('must be used inside the provider', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(render(<Probe />)).rejects.toThrow('useLock outside LockProvider');
    spy.mockRestore();
  });
});
