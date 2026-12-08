import { fitWithin, REWARD_PHOTO_MAX_EDGE, REWARD_PHOTO_PICK_MAX_BYTES, REWARD_PHOTO_UPLOAD_MAX_BYTES } from './rewardPhoto.ts';

/** Browser only. Redraws a camera roll photo as a JPEG so location and camera details never leave the phone. */
export async function shrinkRewardPhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Choose a photo.');
  if (file.size > REWARD_PHOTO_PICK_MAX_BYTES) throw new Error('That photo is too large.');
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions)
    .catch(() => { throw new Error('That file is not a photo this phone can open.'); });
  const size = fitWithin(bitmap.width, bitmap.height, REWARD_PHOTO_MAX_EDGE);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot prepare photos.');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, size.width, size.height);
  context.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close?.();
  for (const quality of [0.86, 0.72, 0.58]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= REWARD_PHOTO_UPLOAD_MAX_BYTES) return blob;
  }
  throw new Error('That photo is too large.');
}

/** Upload a prepared photo. The file stays hidden until the quest is finished. */
export async function uploadRewardPhoto(blob: Blob): Promise<string> {
  const body = new FormData();
  body.set('photo', blob, 'reward.jpg');
  const response = await fetch('/api/companion/reward-photo', { method: 'POST', body });
  const payload = await response.json().catch(() => ({})) as { path?: string; error?: string };
  if (!response.ok || !payload.path) throw new Error(payload.error || 'The photo was not saved.');
  return payload.path;
}

/** Delete one unattached upload, then anything else queued for removal. Never throws. */
export async function discardRewardPhoto(path?: string): Promise<void> {
  try {
    const query = path ? `?path=${encodeURIComponent(path)}` : '';
    await fetch(`/api/companion/reward-photo${query}`, { method: 'DELETE' });
  } catch { /* A later sweep removes it. */ }
}

export async function fetchRewardPhotoUrl(rewardId: string): Promise<string | null> {
  try {
    const response = await fetch(`/api/companion/reward-photo?reward=${encodeURIComponent(rewardId)}`, { cache: 'no-store' });
    if (!response.ok) return null;
    const payload = await response.json() as { url?: string };
    return payload.url ?? null;
  } catch { return null; }
}
