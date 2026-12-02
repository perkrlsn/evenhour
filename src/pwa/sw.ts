// The service worker. It only applies the decisions of cache-rules.ts: network first for the page, cache first for hashed build
// files, stale-while-revalidate for city data and icons, and it never touches anything else (the weather service included).
import { CACHE_VERSION, CITY_CACHE_MAX, PAGE_TIMEOUT_MS, assetUrlsFromCss, assetUrlsFromHtml, classify, staleCaches, trimOrder } from './cache-rules.ts';

// The few worker types we need, declared here so this file does not need the webworker lib (which clashes with the DOM lib the app uses).
interface Ev extends Event { waitUntil(p: Promise<unknown>): void }
interface FetchEv extends Ev { request: Request; respondWith(r: Response | Promise<Response>): void }
interface Scope { location: Location; skipWaiting(): Promise<void>; clients: { claim(): Promise<void> }; addEventListener(type: string, fn: (e: never) => void): void }
const sw = self as unknown as Scope;

const base = new URL('./', sw.location.href).pathname, origin = sw.location.origin;
const SHELL = `${CACHE_VERSION}-shell`, DATA = `${CACHE_VERSION}-data`;

/**
 * On a first visit the page and its files have loaded before this worker takes control, so nothing of them is cached yet. Cache them
 * now (the page, its scripts, styles, icons and the fonts), so that the app opens offline after one visit. Best effort: a failure here
 * must never stop the worker from installing.
 */
async function precache(): Promise<void> {
  const cache = await caches.open(SHELL), pageUrl = new URL('./', sw.location.href).href;
  const page = await fetch(pageUrl, { cache: 'reload' }); if (!storable(page)) return;
  await cache.put(pageUrl, page.clone());
  const files = assetUrlsFromHtml(await page.text(), pageUrl);
  for (const f of [...files]) {
    try {
      const res = await fetch(f); if (!storable(res)) continue; await cache.put(f, res.clone());
      if (f.endsWith('.css')) for (const font of assetUrlsFromCss(await res.text(), f)) { const r = await fetch(font); if (storable(r)) await cache.put(font, r); }
    } catch { /* one missing file is not a reason to skip the rest */ }
  }
}

sw.addEventListener('install', ((e: Ev) => { e.waitUntil(precache().catch(() => undefined).then(() => sw.skipWaiting())); }) as (e: never) => void);
sw.addEventListener('activate', ((e: Ev) => {
  e.waitUntil((async () => { for (const k of staleCaches(await caches.keys(), SHELL, DATA)) await caches.delete(k); await sw.clients.claim(); })());
}) as (e: never) => void);

const storable = (res: Response): boolean => res.ok && res.type === 'basic';

async function networkFirst(req: Request): Promise<Response> {
  const cache = await caches.open(SHELL);
  try {
    const res = await Promise.race([fetch(req), new Promise<never>((_, no) => setTimeout(() => no(new Error('slow')), PAGE_TIMEOUT_MS))]);
    if (storable(res)) void cache.put(new URL('./', sw.location.href).href, res.clone()); // one cached page: the app has a single entry point
    return res;
  } catch {
    const cached = (await cache.match(new URL('./', sw.location.href).href)) ?? (await cache.match(req, { ignoreSearch: true }));
    if (cached) return cached;
    return fetch(req); // nothing cached: let the browser show its own offline error
  }
}

async function cacheFirst(req: Request): Promise<Response> {
  const cache = await caches.open(SHELL), hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req); if (storable(res)) void cache.put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(req: Request): Promise<Response> {
  const cache = await caches.open(DATA), hit = await cache.match(req);
  const refresh = fetch(req).then(async res => {
    if (storable(res)) { await cache.put(req, res.clone()); for (const k of trimOrder((await cache.keys()).map(r => r.url), CITY_CACHE_MAX)) await cache.delete(k); }
    return res;
  });
  if (hit) { void refresh.catch(() => undefined); return hit; }
  return refresh;
}

sw.addEventListener('fetch', ((e: FetchEv) => {
  const r = e.request, strategy = classify({ url: r.url, method: r.method, mode: r.mode, range: r.headers.has('range') }, origin, base);
  if (strategy === 'pass') return; // not ours: the browser handles it as usual
  e.respondWith(strategy === 'network-first' ? networkFirst(r) : strategy === 'cache-first' ? cacheFirst(r) : staleWhileRevalidate(r));
}) as (e: never) => void);
