import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { prepareRewardPhoto } from '../../../../lib/rewardPhoto';
import { parseScorecard } from '../../../../lib/golf/scorecard';
import { readServerSupabaseConfig } from '../../../../lib/supabaseRuntimeConfig';
import { applyPendingCookies, readSessionUser } from '../../../../lib/supabaseServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BUCKET = 'golf-scorecards';
const URL_SECONDS = 60;
const NO_STORE = { 'Cache-Control': 'private, no-store' };
const UUID = /^[0-9a-f-]{36}$/i;
const PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

type Session = Awaited<ReturnType<typeof readSessionUser>>;

function reply(session: Session, body: Record<string, unknown>, status = 200) {
  return applyPendingCookies(NextResponse.json(body, { status, headers: NO_STORE }), session.pendingCookies);
}

/** Every call runs as the signed-in person, so Storage and database policies make the final decision. */
async function open(request: NextRequest) {
  const session = await readSessionUser(request);
  if (!session.user) return { session, error: reply(session, { error: 'Sign-in required' }, 401) } as const;
  const config = await readServerSupabaseConfig();
  if (!config) return { session, error: reply(session, { error: 'Storage is not configured' }, 503) } as const;
  const client = createServerClient(config.url, config.key, {
    cookies: { getAll: () => request.cookies.getAll(), setAll: () => undefined },
  });
  return { session, client, user: session.user } as const;
}

/** Upload a scorecard photo (metadata stripped), try to read it, and save a private draft round for review. */
export async function POST(request: NextRequest) {
  const ctx = await open(request);
  if ('error' in ctx) return ctx.error;
  const { session, client, user } = ctx;
  let photo: FormDataEntryValue | null = null;
  try { photo = (await request.formData()).get('photo'); } catch { /* Handled below. */ }
  if (!(photo instanceof File)) return reply(session, { error: 'Choose a photo.' }, 400);
  const prepared = prepareRewardPhoto(new Uint8Array(await photo.arrayBuffer()));
  if (!prepared.ok) return reply(session, { error: prepared.error }, prepared.status);
  const path = user.id + '/' + randomUUID() + '.' + prepared.ext;
  const uploaded = await client.storage.from(BUCKET).upload(path, prepared.bytes, { contentType: prepared.type, upsert: false, cacheControl: '0' });
  if (uploaded.error) return reply(session, { error: 'The photo could not be saved.' }, 502);
  const parsed = await parseScorecard({ bytes: prepared.bytes, type: prepared.type });
  const draft = { ...parsed.draft, parser: parsed.parser, parse_status: parsed.status, parse_note: parsed.note };
  const created = await client.rpc('golf_create_draft', { p_photo_path: path, p_draft: draft });
  if (created.error || typeof created.data !== 'string') {
    await client.storage.from(BUCKET).remove([path]);
    const forbidden = created.error?.code === '42501';
    return reply(session, { error: forbidden ? 'Golf mode is owner-only.' : created.error?.message || 'The draft could not be saved.' }, forbidden ? 403 : 400);
  }
  return reply(session, { id: created.data, parseStatus: parsed.status, note: parsed.note });
}

/** A short-lived link to your own scorecard photo. RLS hides everyone else's rounds and files. */
export async function GET(request: NextRequest) {
  const ctx = await open(request);
  if ('error' in ctx) return ctx.error;
  const { session, client } = ctx;
  const id = request.nextUrl.searchParams.get('round') ?? '';
  const missing = () => reply(session, { error: 'Not available' }, 404);
  if (!UUID.test(id)) return missing();
  const row = await client.from('golf_rounds').select('photo_path').eq('id', id).maybeSingle();
  const path = (row.data as { photo_path?: string | null } | null)?.photo_path;
  if (row.error || typeof path !== 'string' || !PATH.test(path)) return missing();
  const signed = await client.storage.from(BUCKET).createSignedUrl(path, URL_SECONDS);
  if (signed.error || !signed.data?.signedUrl) return missing();
  return reply(session, { url: signed.data.signedUrl, expiresIn: URL_SECONDS });
}

/** Discard an unsaved draft and its photo. Saved rounds are never deleted here. */
export async function DELETE(request: NextRequest) {
  const ctx = await open(request);
  if ('error' in ctx) return ctx.error;
  const { session, client, user } = ctx;
  const id = request.nextUrl.searchParams.get('round') ?? '';
  if (!UUID.test(id)) return reply(session, { error: 'Not available' }, 404);
  const discarded = await client.rpc('golf_discard_draft', { p_id: id });
  if (discarded.error) return reply(session, { error: 'The draft could not be discarded.' }, 400);
  const path = discarded.data as string | null;
  if (typeof path === 'string' && PATH.test(path) && path.split('/')[0] === user.id) {
    await client.storage.from(BUCKET).remove([path]);
  }
  return reply(session, { discarded: Boolean(path) });
}
