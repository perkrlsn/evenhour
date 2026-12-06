import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { KV } from './cache.ts';
import type { Weather } from './conditions.ts';
import { buildUrl, createWeatherService } from './service.ts';

const memory = (): KV => { const d: Record<string, string> = {}; return { getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };
const ok = (code = 3, cloud = 90, temp = 3.4) => new Response(JSON.stringify({ current: { weather_code: code, cloud_cover: cloud, temperature_2m: temp } }), { status: 200 });
let clock = 0, visible = true;
let leaving = false;
const make = (over: { fetch?: typeof fetch; kv?: KV; enabled?: boolean } = {}) => {
  const fetchMock = vi.fn(over.fetch ?? (async () => ok()));
  const svc = createWeatherService({ fetch: fetchMock as unknown as typeof fetch, kv: over.kv ?? memory(), now: () => clock, visible: () => visible, leaving: () => leaving, enabled: over.enabled ?? true, base: 'https://x.test/f' });
  return { svc, fetchMock };
};
const settle = () => vi.advanceTimersByTimeAsync(500);

beforeEach(() => { vi.useFakeTimers(); clock = 0; visible = true; leaving = false; });
afterEach(() => vi.useRealTimers());

test('the URL has a fixed parameter order and rounded coordinates', () => {
  expect(buildUrl('https://x.test/f', 59.3349, 18.0551)).toBe('https://x.test/f?latitude=59.3&longitude=18.1&current=temperature_2m,weather_code,cloud_cover&hourly=temperature_2m,weather_code,cloud_cover&past_days=1&forecast_days=2&temperature_unit=celsius&timeformat=unixtime&timezone=auto');
});

describe('fetching', () => {
  test('a first visit fetches once after the settle delay and delivers the weather', async () => {
    const { svc, fetchMock } = make(); const got: Weather[] = [];
    svc.request(59.33, 18.05, f => got.push(f.current));
    expect(fetchMock).not.toHaveBeenCalled(); await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1); expect(got).toHaveLength(1); expect(got[0]).toMatchObject({ label: 'Overcast', tempC: 3.4 });
  });
  test('a fresh cache hit delivers at once and never fetches', async () => {
    const kv = memory(); const a = make({ kv }); a.svc.request(59.33, 18.05, () => {}); await settle();
    clock = 20 * 60_000; const b = make({ kv }); const got: Weather[] = []; b.svc.request(59.34, 18.08, f => got.push(f.current)); await settle();
    expect(got).toHaveLength(1); expect(b.fetchMock).not.toHaveBeenCalled();
  });
  test('stale data is shown first, then replaced by a fresh fetch', async () => {
    const kv = memory(); const a = make({ kv }); a.svc.request(59.3, 18.1, () => {}); await settle();
    clock = 61 * 60_000; const b = make({ kv, fetch: async () => ok(0, 0, 9) }); const got: Weather[] = []; b.svc.request(59.3, 18.1, f => got.push(f.current)); await settle();
    expect(got.map(w => w.tempC)).toEqual([3.4, 9]); expect(b.fetchMock).toHaveBeenCalledTimes(1);
  });
  test('rapid switching fetches only the place it settled on', async () => {
    const { svc, fetchMock } = make();
    svc.request(10, 10, () => {}); await vi.advanceTimersByTimeAsync(100); svc.request(20, 20, () => {}); await vi.advanceTimersByTimeAsync(100); svc.request(30, 30, () => {}); await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1); expect(String(fetchMock.mock.calls[0]![0])).toContain('latitude=30');
  });
  test('a late answer for an earlier place is cached but not delivered', async () => {
    let release: (r: Response) => void = () => {}; const slow = new Promise<Response>(r => { release = r; });
    const { svc, fetchMock } = make({ fetch: (() => slow) as unknown as typeof fetch }); const got: Weather[] = [];
    svc.request(10, 10, f => got.push(f.current)); await settle(); expect(fetchMock).toHaveBeenCalledTimes(1);
    svc.request(50, 50, f => got.push(f.current)); release(ok(0, 0, 1)); await settle();
    expect(got.filter(w => w.tempC === 1)).toHaveLength(0);
  });
});

describe('review fixes', () => {
  test('a place picked just after another is retried once the 10 s gap has passed, not dropped', async () => {
    const { svc, fetchMock } = make(); const got: Weather[] = [];
    svc.request(10, 10, () => {}); await settle(); expect(fetchMock).toHaveBeenCalledTimes(1);
    clock = 5000; svc.request(50, 50, f => got.push(f.current)); await vi.advanceTimersByTimeAsync(500); expect(fetchMock).toHaveBeenCalledTimes(1);
    clock = 11_000; await vi.advanceTimersByTimeAsync(6000); expect(fetchMock).toHaveBeenCalledTimes(2); expect(got).toHaveLength(1);
  });
  test('it does not wait for long backoffs: those are left to the next visit or return to the tab', async () => {
    const { svc, fetchMock } = make({ fetch: async () => new Response('', { status: 500 }) });
    svc.request(1, 1, () => {}); await settle(); clock = 20_000; svc.request(2, 2, () => {}); await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  test('a second tab that was blocked takes the first tab\'s fresh answer instead of fetching again', async () => {
    const kv = memory(); const a = make({ kv }), b = make({ kv }); const got: Weather[] = [];
    a.svc.request(59.3, 18.1, () => {}); b.svc.request(59.3, 18.1, f => got.push(f.current));
    await settle(); clock = 11_000; await vi.advanceTimersByTimeAsync(11_000);
    expect(a.fetchMock.mock.calls.length + b.fetchMock.mock.calls.length).toBe(1); expect(got).toHaveLength(1);
  });
  test('weather switched off while a request is in flight is not delivered', async () => {
    let on = true, release: (r: Response) => void = () => {}; const slow = new Promise<Response>(r => { release = r; });
    const svc = createWeatherService({ fetch: (() => slow) as unknown as typeof fetch, kv: memory(), now: () => clock, visible: () => true, enabled: () => on, base: 'https://x.test/f' });
    const got: Weather[] = []; svc.request(1, 1, f => got.push(f.current)); await settle(); on = false; release(ok()); await settle();
    expect(got).toHaveLength(0);
  });
  test('cancel drops the current place: a late answer is cached but not delivered', async () => {
    let release: (r: Response) => void = () => {}; const slow = new Promise<Response>(r => { release = r; });
    const svc = createWeatherService({ fetch: (() => slow) as unknown as typeof fetch, kv: memory(), now: () => clock, visible: () => true, base: 'https://x.test/f' });
    const got: Weather[] = []; svc.request(1, 1, f => got.push(f.current)); await settle(); svc.cancel(); release(ok()); await settle();
    expect(got).toHaveLength(0);
  });
});

describe('safeties', () => {
  test('a hidden tab never fetches; coming back to a stale place fetches once', async () => {
    visible = false; const { svc, fetchMock } = make(); svc.request(59.3, 18.1, () => {}); await settle(); expect(fetchMock).not.toHaveBeenCalled();
    visible = true; svc.refreshIfStale(); await settle(); expect(fetchMock).toHaveBeenCalledTimes(1);
    svc.refreshIfStale(); await settle(); expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  test('disabled means no requests at all', async () => {
    const { svc, fetchMock } = make({ enabled: false }); svc.request(59.3, 18.1, () => {}); await settle(); svc.refreshIfStale(); await settle();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  test('429 with Retry-After blocks further requests for that long', async () => {
    const { svc, fetchMock } = make({ fetch: async () => new Response('', { status: 429, headers: { 'Retry-After': '900' } }) });
    svc.request(1, 1, () => {}); await settle(); expect(fetchMock).toHaveBeenCalledTimes(1);
    clock = 14 * 60_000; svc.request(2, 2, () => {}); await settle(); expect(fetchMock).toHaveBeenCalledTimes(1);
    clock = 15 * 60_000 + 1; svc.request(2, 2, () => {}); await settle(); expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  test('a network error keeps stale data and does not throw', async () => {
    const kv = memory(); const a = make({ kv }); a.svc.request(59.3, 18.1, () => {}); await settle();
    clock = 61 * 60_000; const b = make({ kv, fetch: async () => { throw new Error('offline'); } }); const got: Weather[] = [];
    b.svc.request(59.3, 18.1, f => got.push(f.current)); await settle(); expect(got).toHaveLength(1); expect(got[0]!.tempC).toBe(3.4);
  });
  test('a request cut off because the page is closing or reloading does not start a backoff', async () => {
    const kv = memory(); const a = make({ kv, fetch: async () => { leaving = true; throw new TypeError('Load failed'); } });
    a.svc.request(1, 1, () => {}); await settle(); leaving = false; clock = 11_000;
    const b = make({ kv }); b.svc.request(2, 2, () => {}); await settle(); expect(b.fetchMock).toHaveBeenCalledTimes(1);
  });
  test('an unusable body is a failure: nothing cached, nothing delivered, and a backoff starts', async () => {
    const { svc, fetchMock } = make({ fetch: async () => new Response('<html>', { status: 200 }) }); const got: Weather[] = [];
    svc.request(1, 1, f => got.push(f.current)); await settle(); expect(got).toHaveLength(0);
    clock = 60_000; svc.request(2, 2, () => {}); await settle(); expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  test('two tabs sharing storage make one request between them', async () => {
    const kv = memory(); const a = make({ kv }), b = make({ kv });
    a.svc.request(59.3, 18.1, () => {}); b.svc.request(59.3, 18.1, () => {}); await settle();
    expect(a.fetchMock.mock.calls.length + b.fetchMock.mock.calls.length).toBe(1);
  });
  test('the request budget stops a burst of different places', async () => {
    const { svc, fetchMock } = make();
    for (let i = 0; i < 5; i++) { svc.request(i * 5, i * 5, () => {}); await settle(); clock += 2000; }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('prefetch: the other places', () => {
  const tick = () => vi.advanceTimersByTimeAsync(0);
  test('says what it did, so the page knows whether to try again soon', async () => {
    const { svc } = make();
    svc.request(59.3, 18.1, () => {}); expect(svc.prefetch(35.7, 139.7)).toBe('later'); // the current place has no forecast yet
    await settle(); expect(svc.prefetch(35.7, 139.7)).toBe('later'); // the 10 s gap since its request
    clock = 11_000; expect(svc.prefetch(35.7, 139.7)).toBe('started'); await tick();
    expect(svc.prefetch(35.7, 139.7)).toBe('fresh'); expect(svc.prefetch(59.3, 18.1)).toBe('fresh');
    const off = make({ enabled: false }); expect(off.svc.prefetch(1, 1)).toBe('off');
    visible = false; expect(svc.prefetch(10, 10)).toBe('off'); visible = true;
  });
  test('fetches a place with nothing cached, keeps it, and a later request delivers it without fetching', async () => {
    const kv = memory(), a = make({ kv }); a.svc.prefetch(35.7, 139.7); await tick(); expect(a.fetchMock).toHaveBeenCalledTimes(1);
    const b = make({ kv }); const got: Weather[] = []; b.svc.request(35.7, 139.7, f => got.push(f.current)); await settle();
    expect(got).toHaveLength(1); expect(b.fetchMock).not.toHaveBeenCalled();
  });
  test('nothing for a fresh place, a hidden tab, weather switched off, or a busy budget', async () => {
    const kv = memory(); const a = make({ kv }); a.svc.prefetch(35.7, 139.7); await tick();
    a.svc.prefetch(20, 20); await tick(); expect(a.fetchMock).toHaveBeenCalledTimes(1); // 10 s gap not over: skipped, no throw
    clock = 11_000; a.svc.prefetch(35.7, 139.7); await tick(); expect(a.fetchMock).toHaveBeenCalledTimes(1); // fresh
    visible = false; a.svc.prefetch(10, 10); await tick(); visible = true; expect(a.fetchMock).toHaveBeenCalledTimes(1);
    const off = make({ enabled: false }); off.svc.prefetch(1, 1); await tick(); expect(off.fetchMock).not.toHaveBeenCalled();
  });
  test('it never calls the current place\'s callback or takes its place', async () => {
    const { svc } = make(); const got: Weather[] = [];
    svc.request(59.3, 18.1, f => got.push(f.current)); await settle(); expect(got).toHaveLength(1);
    clock = 11_000; svc.prefetch(35.7, 139.7); await tick(); expect(got).toHaveLength(1);
  });
  test('it waits while the current place has no fresh forecast, so it never delays it', async () => {
    const { svc, fetchMock } = make(); svc.request(59.3, 18.1, () => {}); svc.prefetch(35.7, 139.7); await tick();
    expect(fetchMock).not.toHaveBeenCalled(); await settle(); expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]![0])).toContain('latitude=59.3');
  });
  test('a place asked for just after a prefetch still gets its forecast, once the 10 s gap has passed', async () => {
    const { svc, fetchMock } = make(); svc.request(59.3, 18.1, () => {}); await settle();
    clock = 11_000; expect(svc.prefetch(35.7, 139.7)).toBe('started'); await tick();
    const got: Weather[] = []; clock = 12_000; svc.request(-33.9, 151.2, f => got.push(f.current)); await vi.advanceTimersByTimeAsync(500);
    expect(fetchMock).toHaveBeenCalledTimes(2); expect(got).toHaveLength(0); // waiting for the gap, not dropped
    clock = 22_000; await vi.advanceTimersByTimeAsync(10_000); expect(fetchMock).toHaveBeenCalledTimes(3); expect(got).toHaveLength(1); // the retry waits for the gap (about 9 s here)
  });
  test('six places in a row cost one request, then one every 10 seconds', async () => {
    const { svc, fetchMock } = make();
    for (let i = 0; i < 6; i++) svc.prefetch(i * 10, i * 10); await tick(); expect(fetchMock).toHaveBeenCalledTimes(1);
    for (let i = 1; i < 6; i++) { clock += 10_000; svc.prefetch(i * 10, i * 10); await tick(); }
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });
  test('a failure starts the usual backoff', async () => {
    const { svc, fetchMock } = make({ fetch: async () => new Response('', { status: 500 }) }); svc.prefetch(1, 1); await tick(); clock = 60_000; svc.prefetch(2, 2); await tick();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
