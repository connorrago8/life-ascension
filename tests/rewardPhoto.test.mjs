import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  detectImageType, fitWithin, isRewardPhotoPath, parseRewardForInstance, prepareRewardPhoto,
  REWARD_PHOTO_UPLOAD_MAX_BYTES, stripJpegMetadata,
} from '../lib/rewardPhoto.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const text = (value) => Buffer.from(value, 'latin1');

function jpegWithMetadata() {
  const exif = Buffer.concat([text('Exif\0\0II*\0'), text('GPSLatitude=41.8781N;Make=SyntheticCam')]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (exif.length + 2) >> 8, (exif.length + 2) & 255]), exif]);
  const comment = Buffer.concat([Buffer.from([0xff, 0xfe, 0, 11]), text('a comment')]);
  const jfif = Buffer.from([0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  const scan = Buffer.from([0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 0x12, 0x34, 0xff, 0xd9]);
  return new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xd8]), jfif, app1, comment, scan]));
}

test('photo type comes from the bytes, not the name or declared type', () => {
  assert.equal(detectImageType(jpegWithMetadata()), 'image/jpeg');
  assert.equal(detectImageType(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0])), 'image/png');
  assert.equal(detectImageType(new Uint8Array(Buffer.concat([text('RIFF'), Buffer.alloc(4), text('WEBPVP8 ')]))), 'image/webp');
  assert.equal(detectImageType(new Uint8Array(text('not an image at all'))), null);
  assert.equal(detectImageType(new Uint8Array(text('<svg onload=alert(1)>'))), null);
  assert.equal(detectImageType(new Uint8Array(text('%PDF-1.7'))), null);
});

test('uploads drop EXIF, GPS and comments but keep the picture', () => {
  const source = jpegWithMetadata();
  assert.ok(Buffer.from(source).includes('GPSLatitude'));
  const out = prepareRewardPhoto(source);
  assert.equal(out.ok, true);
  assert.equal(out.type, 'image/jpeg');
  assert.equal(out.ext, 'jpg');
  const bytes = Buffer.from(out.bytes);
  assert.equal(bytes.includes('GPSLatitude'), false);
  assert.equal(bytes.includes('Exif'), false);
  assert.equal(bytes.includes('a comment'), false);
  assert.equal(bytes.includes('JFIF'), true);
  assert.deepEqual([...bytes.slice(-4)], [0x12, 0x34, 0xff, 0xd9]);
});

test('non images, empty files, broken jpegs and oversized files are rejected', () => {
  assert.equal(prepareRewardPhoto(new Uint8Array(text('hello'))).status, 415);
  assert.equal(prepareRewardPhoto(new Uint8Array()).status, 400);
  assert.equal(prepareRewardPhoto(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 1, 2])).status, 422);
  const big = new Uint8Array(REWARD_PHOTO_UPLOAD_MAX_BYTES + 1);
  big.set([0xff, 0xd8, 0xff]);
  assert.equal(prepareRewardPhoto(big).status, 413);
  assert.equal(stripJpegMetadata(new Uint8Array([1, 2, 3, 4])), null);
});

test('storage paths are an owner folder and a random file name only', () => {
  const uid = '00000000-0000-0000-0000-00000000fa01';
  const file = 'aaaaaaaa-0000-4000-8000-000000000001';
  assert.equal(isRewardPhotoPath(`${uid}/${file}.jpg`), true);
  assert.equal(isRewardPhotoPath(`${uid}/${file}.png`), true);
  assert.equal(isRewardPhotoPath(`${uid}/../${file}.jpg`), false);
  assert.equal(isRewardPhotoPath(`${uid}/${file}.svg`), false);
  assert.equal(isRewardPhotoPath(`${file}.jpg`), false);
  assert.equal(isRewardPhotoPath(null), false);
});

test('browser shrink keeps the longest edge in bounds and never enlarges', () => {
  assert.deepEqual(fitWithin(4000, 3000, 2048), { width: 2048, height: 1536 });
  assert.deepEqual(fitWithin(3000, 4000, 2048), { width: 1536, height: 2048 });
  assert.deepEqual(fitWithin(800, 600, 2048), { width: 800, height: 600 });
});

test('a locked reward carries no words, id or photo flag', () => {
  assert.deepEqual(parseRewardForInstance({ state: 'locked', body: 'secret', id: 'x', hasPhoto: true }), { state: 'locked' });
  assert.deepEqual(parseRewardForInstance(null), { state: 'none' });
  assert.deepEqual(parseRewardForInstance({ state: 'earned', id: 'r1', body: '', hasPhoto: true }), { state: 'earned', id: 'r1', body: '', hasPhoto: true });
  assert.deepEqual(parseRewardForInstance({ state: 'offered', id: 'r1', body: 'x' }), { state: 'none' });
});

test('the photo route runs as the signed in person and never uses the service role', () => {
  const route = read('app/api/companion/reward-photo/route.ts');
  assert.doesNotMatch(route, /service.?role|createServiceRoleClient|supabaseAdmin/i);
  assert.match(route, /rpc\('companion_reward_photo_path'/);
  assert.match(route, /createSignedUrl\(path, REWARD_PHOTO_URL_SECONDS\)/);
  assert.match(route, /prepareRewardPhoto/);
  assert.match(route, /private, no-store/);
  assert.match(route, /status: 401|, 401\)/);
});

test('the recipient card and history never ask for a photo before the server allows it', () => {
  const card = read('components/rewards/IzzyReward.tsx');
  assert.match(card, /companion_reward_for_instance/);
  assert.match(card, /state === 'locked'/);
  // Locked branch must not render a photo.
  const locked = card.slice(card.indexOf("reward.state === 'locked'"), card.indexOf('const visible'));
  assert.doesNotMatch(locked, /RewardPhotoView|<img|hasPhoto/);
  assert.match(read('components/quests/PersonalQuestBoard.tsx'), /<IzzyReward instanceId=\{instance\.id\}/);
  assert.match(read('app/(app)/more/rewards/page.tsx'), /<RewardHistory \/>/);
});

test('the picker is for the sender and previews locally', () => {
  const picker = read('components/rewards/RewardPhotoPicker.tsx');
  assert.match(picker, /URL\.createObjectURL/);
  assert.match(picker, /Replace photo/);
  assert.match(picker, /Remove photo/);
  assert.match(read('app/(app)/izzy/quests/page.tsx'), /p_photo_path: photo\?\.path \?\? null/);
});

test('migration: private bucket, owner-or-completed-recipient reads, no public access, reversible', () => {
  const sql = read('supabase/migrations/202612090020_reward_photos.sql');
  const down = read('supabase/rollbacks/202612090020_reward_photos_down.sql');
  assert.match(sql, /'reward-photos', 'reward-photos', false, 10485760/);
  assert.match(sql, /create policy reward_photos_read on storage\.objects for select to authenticated/);
  assert.match(sql, /\(storage\.foldername\(name\)\)\[1\] = \(select auth\.uid\(\)\)::text\s+or public\.reward_photo_readable\(name\)/);
  assert.match(sql, /r\.status in \('earned', 'fulfilled'\)/);
  assert.match(sql, /q\.to_user = \(select auth\.uid\(\)\)/);
  assert.doesNotMatch(sql, /\bto (anon|public)\b|set public = true|values \(.reward-photos., .reward-photos., true/);
  assert.match(sql, /before delete on public\.companion_quests/);
  assert.match(down, /drop policy if exists reward_photos_read/);
  assert.match(down, /drop column if exists photo_path/);
  assert.match(down, /companion_send_quest_v2\(text, text, date, text, text, text, uuid\)/);
  const smoke = read('tests/sql/reward_photo_smoke.sql');
  assert.match(smoke, /outsider sees no file/);
  assert.match(smoke, /recipient sees no file/);
  assert.match(smoke, /outsider still blind after completion/);
});
