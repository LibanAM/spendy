import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent } from '@testing-library/react-native';
import { router } from 'expo-router';

import { SampleBanner } from '@/components/sample-banner';

import { fakeSupabase, flush, renderStore, type FakeSupabase } from '../helpers';

let mockFake: FakeSupabase;
jest.mock('@/lib/supabase', () => ({ get supabase() { return mockFake.client; }, isBackendConfigured: true }));

beforeEach(async () => {
  await AsyncStorage.clear();
  mockFake = fakeSupabase();
});

it('says demo mode is on, even though you are signed in, and opens Settings to turn it off', async () => {
  await AsyncStorage.setItem('spendy/demo-v1', 'true');
  const r = await renderStore(<SampleBanner />);
  await flush();
  expect(r.getByText('DEMO')).toBeTruthy();
  expect(r.getByText(/Showing made-up data/)).toBeTruthy();
  expect(r.queryByText(/Showing sample data/)).toBeNull();
  await fireEvent.press(r.getByText('Turn off'));
  expect(router.push).toHaveBeenCalledWith('/settings');
});

it('says nothing when demo mode is off and you are signed in', async () => {
  const r = await renderStore(<SampleBanner />);
  await flush();
  expect(r.queryByText('DEMO')).toBeNull();
});
