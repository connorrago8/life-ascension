import { createBrowserClient } from '@supabase/ssr';

// @supabase/ssr stores the session in cookies (persistSession, auto-refresh, 400-day max-age).
// middleware.ts refreshes that cookie on each navigation so the home-screen app stays signed in.
export function supabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  if (process.env.NEXT_PUBLIC_QUIET_DAYS_TEST_PROXY === '1' && typeof window !== 'undefined') {
    return createBrowserClient(`${window.location.origin}/quiet-days-test-api`, key, {
      cookieOptions: { name: `sb-${new URL(url).hostname.split('.')[0]}-auth-token` },
    });
  }
  return createBrowserClient(url, key);
}
