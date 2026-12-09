import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { playtestSupabaseRef } from './playtestDeployment.mjs';
import { readServerSupabaseConfig } from './supabaseRuntimeConfig';

type PendingCookie = { name: string; value: string; options: CookieOptions };

export async function readSessionUser(request: NextRequest): Promise<{
  user: User | null;
  client?: SupabaseClient;
  pendingCookies: PendingCookie[];
  configured: boolean;
}> {
  const config = await readServerSupabaseConfig();
  if (!config) return { user: null, pendingCookies: [], configured: false };
  const { url, key: anonKey } = config;

  const pendingCookies: PendingCookie[] = [];
  const client = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(items: PendingCookie[]) {
        pendingCookies.push(...items);
      },
    },
  });

  const { data, error } = await client.auth.getUser();
  if (error || !data.user || (playtestSupabaseRef(process.env) && data.user.app_metadata.life_ascension_playtest !== true)) return { user: null, pendingCookies, configured: true };
  return { user: data.user, client, pendingCookies, configured: true };
}

export function applyPendingCookies(response: NextResponse, pendingCookies: PendingCookie[]) {
  for (const cookie of pendingCookies) {
    response.cookies.set(cookie.name, cookie.value, cookie.options);
  }
  return response;
}

function isPrefetch(request: NextRequest): boolean {
  if (request.headers.has('next-router-prefetch')) return true;
  const purpose = `${request.headers.get('purpose') ?? ''} ${request.headers.get('sec-purpose') ?? ''}`.toLowerCase();
  return purpose.includes('prefetch');
}

/** Refresh the cookie session on a real navigation. Prefetches are skipped so they cannot rotate the refresh token. */
export async function refreshSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (isPrefetch(request)) return response;

  const config = await readServerSupabaseConfig();
  if (!config) return response;
  const { url, key: anonKey } = config;

  const client = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(items: PendingCookie[]) {
        for (const { name, value } of items) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of items) response.cookies.set(name, value, options);
      },
    },
  });

  try {
    const { data } = await client.auth.getUser();
    if (data.user && playtestSupabaseRef(process.env) && data.user.app_metadata.life_ascension_playtest !== true) {
      const loginPath = request.nextUrl.pathname === '/login';
      const denied = loginPath ? response : request.nextUrl.pathname.startsWith('/api/')
        ? NextResponse.json({ error: 'Playtest account required' }, { status: 403 })
        : NextResponse.redirect(new URL('/login', request.url));
      const cookiePrefix = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
      for (const cookie of request.cookies.getAll()) {
        if (cookie.name === cookiePrefix || cookie.name.startsWith(cookiePrefix + '.')) {
          denied.cookies.set(cookie.name, '', { path: '/', maxAge: 0 });
        }
      }
      return denied;
    }
  } catch {
    return response;
  }
  return response;
}
