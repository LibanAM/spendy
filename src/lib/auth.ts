import * as AppleAuthentication from 'expo-apple-authentication';

import { supabase } from './supabase';

/** Sign in with Apple, then hand Apple's token to Supabase Auth. */
export async function signInWithApple(): Promise<void> {
  if (!supabase) throw new Error('Backend not set up yet');
  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
  });
  if (!credential.identityToken) throw new Error('Apple did not return a sign-in token');
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  await supabase?.auth.signOut();
}
