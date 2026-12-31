import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// The app renders a "database not connected" screen instead of crashing when
// the connection settings are absent (e.g. a fresh checkout without .env).
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        // Supabase auth stores the session under a fixed storage key; when the
        // project URL changes the old token points at the wrong project, so
        // scope the key to the project ref to avoid cross-project sessions.
        storageKey: `avron360-auth-${new URL(supabaseUrl!).hostname.split('.')[0]}`,
      },
    })
  : (null as unknown as SupabaseClient);
