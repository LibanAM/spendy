// Stands in for npm:@supabase/supabase-js@2 (the Edge Functions import it the Deno way).
export const createClient = jest.fn(() => (globalThis as any).__db);
export type SupabaseClient = unknown;
