const mockSignInAsync = jest.fn();
jest.mock('expo-apple-authentication', () => ({
  signInAsync: (...a: unknown[]) => mockSignInAsync(...a),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}));
const signInWithIdToken = jest.fn();
const signOutFn = jest.fn();
let mockClient: unknown = null;
jest.mock('@/lib/supabase', () => ({ get supabase() { return mockClient; } }));

import { signInWithApple, signOut } from '@/lib/auth';

beforeEach(() => jest.clearAllMocks());

describe('signInWithApple', () => {
  it('needs the backend', async () => {
    mockClient = null;
    await expect(signInWithApple()).rejects.toThrow('Backend not set up yet');
  });
  it('needs a token from Apple', async () => {
    mockClient = { auth: { signInWithIdToken } };
    mockSignInAsync.mockResolvedValue({ identityToken: null });
    await expect(signInWithApple()).rejects.toThrow('Apple did not return a sign-in token');
  });
  it('passes the token to Supabase', async () => {
    mockClient = { auth: { signInWithIdToken } };
    mockSignInAsync.mockResolvedValue({ identityToken: 'tok' });
    signInWithIdToken.mockResolvedValue({ error: null });
    await signInWithApple();
    expect(signInWithIdToken).toHaveBeenCalledWith({ provider: 'apple', token: 'tok' });
  });
  it('throws Supabase errors', async () => {
    mockClient = { auth: { signInWithIdToken } };
    mockSignInAsync.mockResolvedValue({ identityToken: 'tok' });
    signInWithIdToken.mockResolvedValue({ error: new Error('bad') });
    await expect(signInWithApple()).rejects.toThrow('bad');
  });
});

describe('signOut', () => {
  it('signs out when there is a backend, and does nothing without one', async () => {
    mockClient = { auth: { signOut: signOutFn } };
    await signOut();
    expect(signOutFn).toHaveBeenCalled();
    mockClient = null;
    await expect(signOut()).resolves.toBeUndefined();
  });
});
