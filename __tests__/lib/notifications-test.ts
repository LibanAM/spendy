const mockgetPermissionsAsync = jest.fn();
const mockrequestPermissionsAsync = jest.fn();
const mockgetExpoPushTokenAsync = jest.fn();
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: () => mockgetPermissionsAsync(),
  requestPermissionsAsync: () => mockrequestPermissionsAsync(),
  getExpoPushTokenAsync: () => mockgetExpoPushTokenAsync(),
}));
const mockDevice = { isDevice: true };
jest.mock('expo-device', () => ({ get isDevice() { return mockDevice.isDevice; } }));
const upsert = jest.fn();
let mockClient: unknown = null;
jest.mock('@/lib/supabase', () => ({ get supabase() { return mockClient; } }));

import { enablePush, pushPermission } from '@/lib/notifications';

beforeEach(() => {
  jest.clearAllMocks();
  mockDevice.isDevice = true;
  mockClient = { from: () => ({ upsert }) };
});

describe('push notifications', () => {
  it('reports the permission', async () => {
    mockgetPermissionsAsync.mockResolvedValue({ status: 'denied' });
    expect(await pushPermission()).toBe('denied');
  });
  it('asks when not yet granted, and stops if refused', async () => {
    mockgetPermissionsAsync.mockResolvedValue({ status: 'undetermined' });
    mockrequestPermissionsAsync.mockResolvedValue({ status: 'denied' });
    expect(await enablePush('u')).toBe('denied');
  });
  it('skips the token on a simulator, without a backend or a user', async () => {
    mockgetPermissionsAsync.mockResolvedValue({ status: 'granted' });
    mockDevice.isDevice = false;
    expect(await enablePush('u')).toBe('granted');
    mockDevice.isDevice = true;
    mockClient = null;
    expect(await enablePush('u')).toBe('granted');
    mockClient = { from: () => ({ upsert }) };
    expect(await enablePush(null)).toBe('granted');
    expect(mockgetExpoPushTokenAsync).not.toHaveBeenCalled();
  });
  it('saves the push token', async () => {
    mockgetPermissionsAsync.mockResolvedValue({ status: 'undetermined' });
    mockrequestPermissionsAsync.mockResolvedValue({ status: 'granted' });
    mockgetExpoPushTokenAsync.mockResolvedValue({ data: 'ExpoPush[abc]' });
    upsert.mockResolvedValue({ error: null });
    expect(await enablePush('u')).toBe('granted');
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ token: 'ExpoPush[abc]', user_id: 'u' }));
  });
  it('throws when saving fails', async () => {
    mockgetPermissionsAsync.mockResolvedValue({ status: 'granted' });
    mockgetExpoPushTokenAsync.mockResolvedValue({ data: 't' });
    upsert.mockResolvedValue({ error: { message: 'db down' } });
    await expect(enablePush('u')).rejects.toThrow('db down');
  });
});
