// Supabase connection. The publishable key is meant to be public: it only allows
// what the database's row level security policies allow.
// Override with VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY in a .env file.
export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://grnxmkuacmbdloqzeyjl.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_vzOc3w-EIuiYG-sQiYh96g_JRabDXLm';
