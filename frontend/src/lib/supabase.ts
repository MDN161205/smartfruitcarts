import {createClient, type SupabaseClient} from '@supabase/supabase-js';

let client: SupabaseClient | null | undefined;

/**
 * Safe Supabase client singleton supporting BOTH Realtime & Google OAuth account picking.
 * Returns null cleanly if NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY are not set.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (client !== undefined) return client;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    client = null;
    return null;
  }

  client = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
    realtime: {params: {eventsPerSecond: 5}},
  });
  return client;
}
