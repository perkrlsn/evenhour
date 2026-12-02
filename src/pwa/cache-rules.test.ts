import { describe, expect, test } from 'vitest';
import { CACHE_VERSION, CITY_CACHE_MAX, PAGE_TIMEOUT_MS, assetUrlsFromCss, assetUrlsFromHtml, classify, staleCaches, trimOrder } from './cache-rules.ts';

const ORIGIN = 'https://perkrlsn.github.io', BASE = '/evenhour/';
const get = (path: string, extra: Record<string, unknown> = {}) => classify({ url: ORIGIN + path, method: 'GET', ...extra }, ORIGIN, BASE);

describe('classify', () => {
  test('page loads: network first, so a new deploy shows up on the next online open', () => {
    expect(get('/evenhour/', { mode: 'navigate' })).toBe('network-first'); expect(get('/evenhour/?at=2026-06-21T12:00:00Z', { mode: 'navigate' })).toBe('network-first');
  });
  test('hashed build files and fonts: cache first (their names change with every build)', () => {
    for (const p of ['/evenhour/assets/index-DNx_v8Em.js', '/evenhour/assets/index-abc.css', '/evenhour/assets/tiny5-latin-400-normal-xyz.woff2']) expect(get(p)).toBe('cache-first');
  });
  test('city and grid files and the time-zone chunk: stale while revalidate (the tz chunk beats the generic assets rule)', () => {
    for (const p of ['/evenhour/cities/ab.json', '/evenhour/grid/59_17.json', '/evenhour/grid/-34_18.json', '/evenhour/assets/tz-BSMGEowN.js']) expect(get(p)).toBe('stale-while-revalidate');
    expect(get('/evenhour/cities/ab.json?x=1')).toBe('stale-while-revalidate');
  });
  test('icons, favicon and manifest: stale while revalidate', () => {
    for (const p of ['/evenhour/favicon.svg', '/evenhour/manifest.webmanifest', '/evenhour/icon-192.png', '/evenhour/apple-touch-icon.png']) expect(get(p)).toBe('stale-while-revalidate');
  });
  test('never touches another origin (the weather service), non-GET requests, or range requests', () => {
    expect(classify({ url: 'https://api.open-meteo.com/v1/forecast?latitude=59.3', method: 'GET' }, ORIGIN, BASE)).toBe('pass');
    expect(get('/evenhour/cities/ab.json', { method: 'POST' })).toBe('pass'); expect(get('/evenhour/assets/index-abc.js', { range: true })).toBe('pass');
  });
  test('unknown paths and garbage are not handled', () => { expect(get('/evenhour/something-else')).toBe('pass'); expect(classify({ url: 'not a url', method: 'GET' }, ORIGIN, BASE)).toBe('pass'); expect(get('/other-app/assets/x.js')).toBe('pass'); });
  test('works when the site is served from the root', () => {
    expect(classify({ url: ORIGIN + '/assets/index-abc.js', method: 'GET' }, ORIGIN, '/')).toBe('cache-first'); expect(classify({ url: ORIGIN + '/cities/ab.json', method: 'GET' }, ORIGIN, '/')).toBe('stale-while-revalidate');
  });
});

describe('trimOrder and constants', () => {
  test('returns the oldest keys beyond the limit', () => { expect(trimOrder(['a', 'b', 'c', 'd'], 2)).toEqual(['a', 'b']); expect(trimOrder(['a'], 5)).toEqual([]); expect(trimOrder([], 0)).toEqual([]); });
  test('sensible limits', () => { expect(CITY_CACHE_MAX).toBe(300); expect(PAGE_TIMEOUT_MS).toBe(3000); expect(CACHE_VERSION).toMatch(/^evenhour-/); });
});

describe('review fixes', () => {
  test('only the app page itself is a page: opening a file under the site directly in a tab is not cached as the page', () => {
    for (const p of ['/evenhour/manifest.webmanifest', '/evenhour/cities/ab.json', '/evenhour/assets/main-abc.js', '/evenhour/anything']) expect(get(p, { mode: 'navigate' })).toBe('pass');
    expect(get('/evenhour/index.html', { mode: 'navigate' })).toBe('network-first'); expect(get('/evenhour/?at=2026-06-21T12:00:00Z', { mode: 'navigate' })).toBe('network-first');
    expect(classify({ url: ORIGIN + '/', method: 'GET', mode: 'navigate' }, ORIGIN, '/')).toBe('network-first');
  });
  test('old caches are cleared only if they are ours: another app on the same host keeps its caches', () => {
    expect(staleCaches(['evenhour-v0-shell', 'evenhour-v1-shell', 'evenhour-v1-data', 'other-app-cache', 'workbox-precache-v2'], 'evenhour-v1-shell', 'evenhour-v1-data')).toEqual(['evenhour-v0-shell']);
  });
  test('the page and its files can be found in the HTML, so a first visit can cache them for offline use', () => {
    const html = '<link rel="icon" href="./favicon.svg"><script type="module" crossorigin src="./assets/main-Bc03IhzU.js"></script><link rel="stylesheet" crossorigin href="./assets/main-CKGcxK4u.css"><link rel="manifest" href="./manifest.webmanifest"><script src="https://elsewhere.example/x.js"></script>';
    expect(assetUrlsFromHtml(html, ORIGIN + '/evenhour/')).toEqual([ORIGIN + '/evenhour/favicon.svg', ORIGIN + '/evenhour/assets/main-Bc03IhzU.js', ORIGIN + '/evenhour/assets/main-CKGcxK4u.css', ORIGIN + '/evenhour/manifest.webmanifest']);
  });
  test('fonts are found in the stylesheet', () => {
    const css = '@font-face{src:url(./tiny5-latin-400-normal-BsIaeAHC.woff2) format("woff2"),url("./tiny5-latin-400-normal-x.woff") format("woff")}body{background:url(data:image/png;base64,AAAA)}';
    expect(assetUrlsFromCss(css, ORIGIN + '/evenhour/assets/main-CKGcxK4u.css')).toEqual([ORIGIN + '/evenhour/assets/tiny5-latin-400-normal-BsIaeAHC.woff2', ORIGIN + '/evenhour/assets/tiny5-latin-400-normal-x.woff']);
  });
});
