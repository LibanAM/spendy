import { act, renderHook } from '@testing-library/react-native';

const mockU = {
  isEnabled: true,
  isUpdatePending: false,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
};
jest.mock('expo-updates', () => ({
  get isEnabled() { return mockU.isEnabled; },
  useUpdates: () => ({ isUpdatePending: mockU.isUpdatePending }),
  checkForUpdateAsync: () => mockU.checkForUpdateAsync(),
  fetchUpdateAsync: () => mockU.fetchUpdateAsync(),
  reloadAsync: () => mockU.reloadAsync(),
}));

import { AppState } from 'react-native';

import { useOtaUpdates } from '@/lib/app-updates';

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
let listener: ((s: string) => void) | undefined;
const remove = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  mockU.isEnabled = true;
  mockU.isUpdatePending = false;
  mockU.checkForUpdateAsync.mockResolvedValue({ isAvailable: false });
  mockU.fetchUpdateAsync.mockResolvedValue({});
  mockU.reloadAsync.mockResolvedValue(undefined);
  (global as any).__DEV__ = false;
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => {
    listener = fn;
    return { remove };
  }) as never);
});
afterEach(() => { (global as any).__DEV__ = true; });

describe('useOtaUpdates', () => {
  it('does nothing in development or when updates are off', async () => {
    (global as any).__DEV__ = true;
    await renderHook(() => useOtaUpdates(false));
    mockU.isEnabled = false;
    (global as any).__DEV__ = false;
    await renderHook(() => useOtaUpdates(false));
    await flush();
    expect(mockU.checkForUpdateAsync).not.toHaveBeenCalled();
  });

  it('checks on launch and downloads a new version', async () => {
    mockU.checkForUpdateAsync.mockResolvedValue({ isAvailable: true });
    const { unmount } = await renderHook(() => useOtaUpdates(false));
    await flush();
    expect(mockU.fetchUpdateAsync).toHaveBeenCalled();
    await unmount();
    expect(remove).toHaveBeenCalled();
  });

  it('checks again when the app returns to the front, one check at a time', async () => {
    let resolve!: (v: { isAvailable: boolean }) => void;
    mockU.checkForUpdateAsync.mockReturnValueOnce(new Promise((r) => { resolve = r; }));
    await renderHook(() => useOtaUpdates(false));
    listener!('active'); // first check still running: ignored
    expect(mockU.checkForUpdateAsync).toHaveBeenCalledTimes(1);
    resolve({ isAvailable: false });
    await flush();
    listener!('background'); // not active: ignored
    listener!('active');
    expect(mockU.checkForUpdateAsync).toHaveBeenCalledTimes(2);
    await flush();
  });

  it('shrugs off network errors', async () => {
    mockU.checkForUpdateAsync.mockRejectedValue(new Error('offline'));
    await renderHook(() => useOtaUpdates(false));
    await flush();
    listener!('active');
    await flush();
    expect(mockU.checkForUpdateAsync).toHaveBeenCalledTimes(2);
  });

  it('restarts at once when asked and an update is waiting', async () => {
    mockU.isUpdatePending = true;
    await renderHook(() => useOtaUpdates(true));
    await flush();
    expect(mockU.reloadAsync).toHaveBeenCalledTimes(1);
  });

  it('offers a restart otherwise, and swallows restart errors', async () => {
    mockU.isUpdatePending = true;
    mockU.reloadAsync.mockRejectedValue(new Error('x'));
    const { result } = await renderHook(() => useOtaUpdates(false));
    expect(result.current.updateReady).toBe(true);
    expect(mockU.reloadAsync).not.toHaveBeenCalled();
    await act(async () => { result.current.restart(); });
    expect(mockU.reloadAsync).toHaveBeenCalledTimes(1);
    // restartNow with a failing reload is also swallowed
    await renderHook(() => useOtaUpdates(true));
    await flush();
  });
});
