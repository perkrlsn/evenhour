import { createBudget } from './budget.ts';
import { cellKey, createWeatherCache, roundCell } from './cache.ts';
import type { KV } from './cache.ts';
import { parseForecast } from './conditions.ts';
import type { Forecast } from './conditions.ts';
import { WEATHER_BASE, WEATHER_ENABLED } from './config.ts';

/** Always the same URL for the same 0.1° cell, so browser and CDN caches (and a later proxy) can share answers. */
export function buildUrl(base: string, lat: number, lon: number): string {
  return `${base}?latitude=${roundCell(lat)}&longitude=${roundCell(lon)}&current=temperature_2m,weather_code,cloud_cover`
    + '&hourly=temperature_2m,weather_code,cloud_cover&past_days=1&forecast_days=2&temperature_unit=celsius&timeformat=unixtime&timezone=auto';
}

/** What a prefetch did: started a request, found the place fresh already, has to wait (try again in about ten seconds), or is not wanted now. */
export type PrefetchResult = 'started' | 'fresh' | 'later' | 'off';

export interface WeatherDeps {
  fetch: typeof fetch; kv: KV; now(): number; visible(): boolean; leaving?: () => boolean; // leaving: the page is closing, so a cut-off request is not the server's fault
  settleMs?: number; enabled?: boolean | (() => boolean); base?: string;
}
interface Req { lat: number; lon: number; key: string; cb: (f: Forecast) => void }

export function createWeatherService(deps: WeatherDeps): { request(lat: number, lon: number, cb: (f: Forecast) => void): void; prefetch(lat: number, lon: number): PrefetchResult; refreshIfStale(): void; cancel(): void } {
  const cache = createWeatherCache(deps.kv, deps.now), budget = createBudget(deps.kv, deps.now);
  const settleMs = deps.settleMs ?? 400, enabledOpt = deps.enabled ?? WEATHER_ENABLED, isEnabled = (): boolean => WEATHER_ENABLED && (typeof enabledOpt === 'function' ? enabledOpt() : enabledOpt), base = deps.base ?? WEATHER_BASE;
  let current: Req | null = null, timer: ReturnType<typeof setTimeout> | undefined;

  /** One retry, a little after the budget (or another tab's lock) frees up: only for short waits. Long backoffs are left to the next visit. */
  function retryLater(req: Req, retried: boolean): void {
    const wait = Math.max(budget.waitMs(), 3000) + 50;
    if (retried || wait > 30_000) return;
    clearTimeout(timer); timer = setTimeout(() => { void fetchNow(req, true); }, wait);
  }

  async function fetchNow(req: Req, retried = false): Promise<void> {
    if (req !== current || !isEnabled() || !deps.visible()) return;
    const hit = cache.get(req.key);
    if (retried && hit?.fresh) { req.cb(hit.forecast); return; } // another tab got there first: use its answer
    if (!budget.canRequest() || !budget.tryLock(req.key)) { retryLater(req, retried); return; }
    const got = await download(req);
    if (got && current?.key === req.key && isEnabled()) current.cb(got); // an answer for a place we have left, or with weather switched off, is kept but not shown
  }

  /** The request itself, with the budget's bookkeeping: the caller holds the lock. The answer is cached. */
  async function download(req: { lat: number; lon: number; key: string }): Promise<Forecast | null> {
    budget.recordRequest();
    try {
      const res = await deps.fetch(buildUrl(base, req.lat, req.lon));
      if (!res.ok) { budget.recordFailure(res.status === 429 ? Number(res.headers.get('Retry-After')) : null); return null; }
      const parsed = parseForecast(await res.json());
      if (!parsed) { budget.recordFailure(); return null; } // a body we cannot use counts as a failure
      cache.put(req.key, parsed); budget.recordSuccess(); return parsed;
    } catch { if (!deps.leaving?.()) budget.recordFailure(); return null; } finally { budget.unlock(req.key); }
  }

  return {
    request(lat, lon, cb) {
      clearTimeout(timer);
      const req: Req = { lat, lon, key: cellKey(lat, lon), cb }; current = req;
      const hit = cache.get(req.key);
      if (hit) cb(hit.forecast);
      if (hit?.fresh || !isEnabled()) return;
      timer = setTimeout(() => { void fetchNow(req); }, settleMs);
    },
    /** Quietly gets another place's forecast into the cache, if the budget allows right now. Never before the current place has its own. */
    prefetch(lat, lon) {
      if (!isEnabled() || !deps.visible()) return 'off';
      if (current && !cache.get(current.key)?.fresh) return 'later';
      const key = cellKey(lat, lon);
      if (cache.get(key)?.fresh) return 'fresh';
      if (!budget.canRequest() || !budget.tryLock(key)) return 'later';
      void download({ lat, lon, key }); return 'started';
    },
    refreshIfStale() {
      if (!current || !deps.visible() || !isEnabled()) return;
      const hit = cache.get(current.key);
      if (hit?.fresh) current.cb(hit.forecast); else void fetchNow(current);
    },
    cancel() { clearTimeout(timer); current = null; },
  };
}
