#!/usr/bin/env node
/**
 * Decode art/izzy-v1/png-base64/*.png.b64 into PNG files.
 * Usage:
 *   node art/izzy-v1/scripts/decode-pngs.mjs
 *   node art/izzy-v1/scripts/decode-pngs.mjs public/sprites/izzy
 * Default output: art/izzy-v1/png next to this package.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'png-base64');
const dest = process.argv[2] ? process.argv[2] : join(root, 'png');

await mkdir(dest, { recursive: true });
const names = (await readdir(src)).filter((name) => name.endsWith('.png.b64')).sort();
if (names.length === 0) {
  throw new Error(`No .png.b64 files in ${src}`);
}
for (const name of names) {
  const raw = (await readFile(join(src, name), 'utf8')).replace(/\s+/g, '');
  const out = name.replace(/\.b64$/, '');
  await writeFile(join(dest, out), Buffer.from(raw, 'base64'));
}
console.log(`Decoded ${names.length} PNGs into ${dest}`);
