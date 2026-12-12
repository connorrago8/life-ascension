/** Bundles a lib/*.ts entry (with its extensionless imports) for node:test, with esbuild. */
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

export async function loadTs(rel) {
  const result = await build({
    entryPoints: [fileURLToPath(new URL(rel, import.meta.url))],
    bundle: true, write: false, format: 'esm', platform: 'node', target: 'es2022', logLevel: 'silent',
  });
  return import('data:text/javascript;charset=utf-8,' + encodeURIComponent(result.outputFiles[0].text));
}
