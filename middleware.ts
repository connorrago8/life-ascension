import { NextResponse, type NextRequest } from 'next/server';
import { refreshSession } from './lib/supabaseServer';

export async function middleware(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_QUIET_DAYS_TEST_PROXY === '1' && request.nextUrl.pathname.startsWith('/quiet-days-test-api/')) {
    return NextResponse.next();
  }
  // Sample preview and read-only QA probe must not refresh or write an auth session.
  if (request.nextUrl.pathname === '/api/qa-isolation' ||
      request.nextUrl.pathname === '/preview' || request.nextUrl.pathname.startsWith('/preview/')) {
    return NextResponse.next();
  }
  // The local-only QA fixture must never contact auth or Supabase in development.
  // Its page independently returns notFound() outside development.
  if (process.env.NODE_ENV === 'development' && request.nextUrl.pathname === '/qa/quest-progress') {
    return NextResponse.next();
  }
  return refreshSession(request);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
