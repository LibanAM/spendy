import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';

import { supabase } from './supabase';

export type PushState = 'granted' | 'denied' | 'undetermined';

export async function pushPermission(): Promise<PushState> {
  const { status } = await Notifications.getPermissionsAsync();
  return status as PushState;
}

/**
 * Ask for permission, get this phone's Expo push token and save it to the
 * backend so the sync job can send overspend alerts.
 */
export async function enablePush(userId: string | null): Promise<PushState> {
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return status as PushState;
  if (!Device.isDevice || !supabase || !userId) return 'granted'; // simulator or sample mode
  const { data: token } = await Notifications.getExpoPushTokenAsync();
  const { error } = await supabase.from('device_tokens').upsert({ token, user_id: userId, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  return 'granted';
}
