import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import {
  isRewardPhotoPath, prepareRewardPhoto, REWARD_PHOTO_BUCKET, REWARD_PHOTO_URL_SECONDS,
} from '../../../../lib/rewardPhoto';
import { quietDaysTestEnabled } from '../../../../lib/finance/quietDaysTest';
import { readServerSupabaseConfig } from '../../../../lib/supabaseRuntimeConfig';
import { applyPendingCookies, readSessionUser } from '../../../../lib/supabaseServer';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store' };
const UUID = /^[0-9a-f-]{36}$/i;

type Session = Awaited<ReturnType<typeof readSessionUser>>;

function reply(session: Session, body: Record<string, unknown>, status = 200) {
  return applyPendingCookies(NextResponse.json(body, { status, headers: NO_STORE }), session.pendingCookies);
}

/** Every call runs as the signed in person, so Storage and database policies make the final decision. */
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

/** Upload one photo for a reward that has not been attached yet. */
export async function POST(request: NextRequest) {
  const ctx = await open(request);
  if ('error' in ctx) return ctx.error;
  const { session, client, user } = ctx;
  let photo: FormDataEntryValue | null = null;
  try { photo = (await request.formData()).get('photo'); } catch { /* Handled below. */ }
  if (!(photo instanceof File)) return reply(session, { error: 'Choose a photo.' }, 400);
  const prepared = prepareRewardPhoto(new Uint8Array(await photo.arrayBuffer()));
  if (!prepared.ok) return reply(session, { error: prepared.error }, prepared.status);
  const path = `${user.id}/${randomUUID()}.${prepared.ext}`;
  const uploaded = await client.storage.from(REWARD_PHOTO_BUCKET).upload(path, prepared.bytes, {
    contentType: prepared.type, upsert: false, cacheControl: '0',
  });
  if (uploaded.error) return reply(session, { error: 'The photo could not be saved.' }, 502);
  return reply(session, { path });
}

/** A short lived link to a photo. Only the person who hid it, or the recipient once the quest is done, can get one. */
export async function GET(request: NextRequest) {
  const ctx = await open(request);
  if ('error' in ctx) return ctx.error;
  const { session, client } = ctx;
  const reward = request.nextUrl.searchParams.get('reward') ?? '';
  const missing = () => reply(session, { error: 'Not available' }, 404);
  if (!UUID.test(reward)) return missing();
  const resolved = await client.rpc('companion_reward_photo_path', { p_reward: reward });
  const path = resolved.data as string | null;
  if (resolved.error || !isRewardPhotoPath(path)) return missing();
  const signed = await client.storage.from(REWARD_PHOTO_BUCKET).createSignedUrl(path, REWARD_PHOTO_URL_SECONDS);
  if (signed.error || !signed.data?.signedUrl) return missing();
  let url = signed.data.signedUrl;
  if (quietDaysTestEnabled()) {
    const signedUrl = new URL(url);
    if (!signedUrl.pathname.startsWith('/storage/v1/object/sign/reward-photos/')) return missing();
    url = '/quiet-days-test-api' + signedUrl.pathname + signedUrl.search;
  }
  return reply(session, { url, expiresIn: REWARD_PHOTO_URL_SECONDS });
}

/** Delete an upload that was never attached (`?path=`), then remove everything queued for deletion. */
export async function DELETE(request: NextRequest) {
  const ctx = await open(request);
  if ('error' in ctx) return ctx.error;
  const { session, client, user } = ctx;
  const bucket = client.storage.from(REWARD_PHOTO_BUCKET);
  const path = request.nextUrl.searchParams.get('path');
  if (path) {
    if (!isRewardPhotoPath(path) || path.split('/')[0] !== user.id) return reply(session, { error: 'Not available' }, 404);
    const used = await client.from('companion_rewards').select('id').eq('photo_path', path).maybeSingle();
    if (used.data) return reply(session, { error: 'That photo is still in use.' }, 409);
    await bucket.remove([path]);
  }
  const queued = await client.rpc('companion_reward_photo_sweep');
  const paths = ((queued.data as string[] | null) ?? []).filter((item) => isRewardPhotoPath(item) && item.split('/')[0] === user.id);
  if (paths.length > 0) await bucket.remove(paths);
  return reply(session, { removed: paths.length + (path ? 1 : 0) });
}
