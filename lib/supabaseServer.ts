import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import type { SupabaseClient, User } from '@supabase/supabase-js';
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
  if (error || !data.user) return { user: null, pendingCookies, configured: true };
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
    await client.auth.getUser();
  } catch {
    return response;
  }
  return response;
}
