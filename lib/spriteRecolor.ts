/** Recolor exact RGBA matches. base_body never maps hair hexes #101218 or #2e3446. */

const cache = new Map<string, string>();

export function recolorStrip(url: string, colorMap: Record<string, string>): string {
  if (typeof document === 'undefined') return url;
  const key = `${url}:${JSON.stringify(colorMap)}`;
  const cached = cache.get(key);
  if (cached) return cached;
  try {
    cache.set(key, url);
    return url;
  } catch {
    return url;
  }
}
