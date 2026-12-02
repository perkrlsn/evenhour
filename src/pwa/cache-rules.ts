// Which requests the service worker may answer from a cache, and how. Pure, so it can be tested; sw.ts only applies the answer.
export type Strategy = 'network-first' | 'cache-first' | 'stale-while-revalidate' | 'pass';

export const CACHE_VERSION = 'evenhour-v1';   // bump to throw every cached file away on the next visit
export const CITY_CACHE_MAX = 300;            // city and grid files kept for offline use; the least recently used go first
export const PAGE_TIMEOUT_MS = 3000;          // how long a page load waits for the network before showing the cached page

export interface Req { url: string; method: string; mode?: string; range?: boolean }

export function classify(req: Req, origin: string, base: string): Strategy {
  if (req.method !== 'GET' || req.range) return 'pass';
  let url: URL;
  try { url = new URL(req.url); } catch { return 'pass'; }
  if (url.origin !== origin || !url.pathname.startsWith(base)) return 'pass'; // another site (the weather service) or another app on the same host
  const path = url.pathname.slice(base.length);
  if (req.mode === 'navigate') return path === '' || path === 'index.html' ? 'network-first' : 'pass'; // the app page: a new deploy shows up on the next online open. Opening some other file in a tab must not replace the cached page
  if (/^(cities|grid)\//.test(path) || /^assets\/tz-[^/]*\.js$/.test(path)) return 'stale-while-revalidate';
  if (/^assets\/[^/]+\.(js|css|woff2?)$/.test(path)) return 'cache-first'; // hashed file names: they never change
  if (/^(favicon\.svg|manifest\.webmanifest|[\w-]*icon[\w-]*\.png)$/.test(path)) return 'stale-while-revalidate';
  return 'pass';
}

/** Given cache keys oldest first, the ones to delete so that at most `max` remain. */
export const trimOrder = (keys: string[], max: number): string[] => keys.slice(0, Math.max(0, keys.length - max));

/** The old cache names to delete when a new worker activates: only ours (the host is shared with other apps), and not the current ones. */
export const staleCaches = (keys: string[], shell: string, data: string): string[] => keys.filter(k => k.startsWith('evenhour-') && k !== shell && k !== data);

const resolve = (ref: string, from: string): string | null => { try { const u = new URL(ref, from); return u.origin === new URL(from).origin ? u.href : null; } catch { return null; } };

/** Same-origin files the page loads (scripts, styles, icons, manifest), from its HTML, so that a first visit can cache them for offline use. */
export function assetUrlsFromHtml(html: string, pageUrl: string): string[] {
  const out: string[] = [];
  for (const tag of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
    const m = /\b(?:src|href)="([^"]+)"/i.exec(tag[0]); if (!m) continue;
    const u = resolve(m[1]!, pageUrl); if (u && !out.includes(u)) out.push(u);
  }
  return out;
}

/** Same-origin files a stylesheet loads (the fonts), skipping inline data. */
export function assetUrlsFromCss(css: string, cssUrl: string): string[] {
  const out: string[] = [];
  for (const m of css.matchAll(/url\(\s*["']?([^)"']+)["']?\s*\)/g)) { if (m[1]!.startsWith('data:')) continue; const u = resolve(m[1]!, cssUrl); if (u && !out.includes(u)) out.push(u); }
  return out;
}
