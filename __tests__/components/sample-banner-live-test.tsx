import { SampleBanner } from '@/components/sample-banner';

import { fakeSupabase, flush, renderStore, type FakeSupabase } from '../helpers';

let mockFake: FakeSupabase;
jest.mock('@/lib/supabase', () => ({ get supabase() { return mockFake.client; }, isBackendConfigured: true }));

it('hides the sample banner once signed in', async () => {
  mockFake = fakeSupabase();
  const r = await renderStore(<SampleBanner />);
  await flush();
  expect(r.queryByText(/Showing sample data/)).toBeNull();
});
