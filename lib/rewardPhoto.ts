import { imageStillHasExif, stripImageMeta } from './stripImageMeta.ts';

/** Hidden photo rewards. Pure helpers shared by the upload route, the browser, and tests. */

export const REWARD_PHOTO_BUCKET = 'reward-photos';
/** Storage bucket cap. */
export const REWARD_PHOTO_BUCKET_MAX_BYTES = 10 * 1024 * 1024;
/** Largest file the upload route accepts. Vercel rejects request bodies over 4.5 MB, and the browser shrinks photos well below this. */
export const REWARD_PHOTO_UPLOAD_MAX_BYTES = 4_400_000;
/** Largest camera roll file the browser will try to shrink. */
export const REWARD_PHOTO_PICK_MAX_BYTES = 25 * 1024 * 1024;
export const REWARD_PHOTO_MAX_EDGE = 2048;
export const REWARD_PHOTO_URL_SECONDS = 60;

export type RewardPhotoType = 'image/jpeg' | 'image/png' | 'image/webp';
const EXT: Record<RewardPhotoType, 'jpg' | 'png' | 'webp'> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export type PreparedRewardPhoto =
  | { ok: true; bytes: Uint8Array; type: RewardPhotoType; ext: 'jpg' | 'png' | 'webp' }
  | { ok: false; status: number; error: string };

export const REWARD_PHOTO_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

export function isRewardPhotoPath(path: unknown): path is string {
  return typeof path === 'string' && REWARD_PHOTO_PATH.test(path);
}

/** Decide the real type from the first bytes. The name and the declared type are never trusted. */
export function detectImageType(bytes: Uint8Array): RewardPhotoType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  const png = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length >= 8 && png.every((value, index) => bytes[index] === value)) return 'image/png';
  const tag = (at: number) => String.fromCharCode(...Array.from(bytes.slice(at, at + 4)));
  if (bytes.length >= 12 && tag(0) === 'RIFF' && tag(8) === 'WEBP') return 'image/webp';
  return null;
}

/** Drop every APPn block except JFIF/Adobe color info, and comments. Returns null when the file is not a well formed JPEG. */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const parts: Uint8Array[] = [bytes.slice(0, 2)];
  let offset = 2;
  let sawScan = false;
  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    if (marker === 0xff) { offset += 1; continue; }
    if (marker === 0xda) { parts.push(bytes.slice(offset)); sawScan = true; break; }
    if (marker === 0xd9) { parts.push(bytes.slice(offset)); break; }
    if (offset + 4 > bytes.length) return null;
    const size = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (size < 2 || offset + 2 + size > bytes.length) return null;
    const keep = !((marker >= 0xe1 && marker <= 0xef && marker !== 0xee) || marker === 0xfe);
    if (keep) parts.push(bytes.slice(offset, offset + 2 + size));
    offset += 2 + size;
  }
  if (!sawScan) return null;
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let cursor = 0;
  for (const part of parts) { out.set(part, cursor); cursor += part.length; }
  return out;
}

/** Validate and clean an uploaded photo. Rejects non images and files over the cap; removes EXIF, GPS, and text blocks. */
export function prepareRewardPhoto(input: Uint8Array, limit = REWARD_PHOTO_UPLOAD_MAX_BYTES): PreparedRewardPhoto {
  if (input.length < 1) return { ok: false, status: 400, error: 'Choose a photo.' };
  if (input.length > limit) return { ok: false, status: 413, error: 'That photo is too large.' };
  const type = detectImageType(input);
  if (!type) return { ok: false, status: 415, error: 'Use a JPEG, PNG, or WebP photo.' };
  let clean: Uint8Array | null;
  if (type === 'image/jpeg') clean = stripJpegMetadata(input);
  else clean = stripImageMeta(input, type);
  if (!clean || imageStillHasExif(clean)) return { ok: false, status: 422, error: 'That photo could not be cleaned.' };
  return { ok: true, bytes: clean, type, ext: EXT[type] };
}

/** Size to draw a photo at so its longest edge fits, never enlarging it. */
export function fitWithin(width: number, height: number, maxEdge = REWARD_PHOTO_MAX_EDGE): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (!(longest > maxEdge)) return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  const scale = maxEdge / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** What the recipient may know about one reward. A locked reward is only its quest instance. */
export type RewardState = {
  instanceId: string;
  state: 'locked' | 'earned' | 'fulfilled';
  id?: string;
  body?: string;
  hasPhoto?: boolean;
  earnedAt?: string | null;
  questTitle?: string;
};

export function parseRewardStates(value: unknown): Record<string, RewardState> {
  const out: Record<string, RewardState> = {};
  if (!Array.isArray(value)) return out;
  for (const raw of value as Record<string, unknown>[]) {
    const instanceId = typeof raw?.instanceId === 'string' ? raw.instanceId : null;
    if (!instanceId) continue;
    if (raw.state === 'locked') { out[instanceId] = { instanceId, state: 'locked' }; continue; }
    if ((raw.state === 'earned' || raw.state === 'fulfilled') && typeof raw.id === 'string') {
      out[instanceId] = {
        instanceId, state: raw.state, id: raw.id, body: typeof raw.body === 'string' ? raw.body : '',
        hasPhoto: raw.hasPhoto === true, earnedAt: typeof raw.earnedAt === 'string' ? raw.earnedAt : null,
        questTitle: typeof raw.questTitle === 'string' ? raw.questTitle : undefined,
      };
    }
  }
  return out;
}

const FRESH_MS = 48 * 60 * 60 * 1000;

/** The reward to reveal now: one that just opened after being locked in this session, or opened in the last two days and never shown. */
export function newlyEarned(
  states: Record<string, RewardState>, wasLocked: ReadonlySet<string>, seen: readonly string[], now: number,
): RewardState | null {
  const rows = Object.values(states).filter((row) => row.state !== 'locked' && row.id && !seen.includes(row.id));
  const fresh = rows.filter((row) => wasLocked.has(row.instanceId) || (row.earnedAt && now - Date.parse(row.earnedAt) < FRESH_MS));
  fresh.sort((a, b) => Date.parse(b.earnedAt ?? '') - Date.parse(a.earnedAt ?? ''));
  return fresh[0] ?? null;
}
