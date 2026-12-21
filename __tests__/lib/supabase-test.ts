describe('supabase client', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
    jest.resetModules();
  });

  it('is off until the backend is configured', () => {
    delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    const m = require('@/lib/supabase');
    expect(m.supabase).toBeNull();
    expect(m.isBackendConfigured).toBe(false);
  });

  it('creates a client when both settings exist', () => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon';
    const m = require('@/lib/supabase');
    expect(m.supabase).not.toBeNull();
    expect(m.isBackendConfigured).toBe(true);
  });
});
