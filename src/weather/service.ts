import { createBudget } from './budget.ts';
import { cellKey, createWeatherCache, roundCell } from './cache.ts';
import type { KV } from './cache.ts';
import { FAIR, fromOpenMeteo } from './conditions.ts';
import type { Weather } from './conditions.ts';
import { WEATHER_BASE, WEATHER_ENABLED } from './config.ts';

/** Always the same URL for the same 0.1° cell, so browser and CDN caches (and a later proxy) can share answers. */
export function buildUrl(base: string, lat: number, lon: number): string {
  return `${base}?latitude=${roundCell(lat)}&longitude=${roundCell(lon)}&current=temperature_2m,weather_code,cloud_cover`
    + '&hourly=temperature_2m,weather_code,cloud_cover&forecast_days=2&temperature_unit=celsius&timezone=auto';
}

export interface WeatherDeps {
  fetch: typeof fetch; kv: KV; now(): number; visible(): boolean; leaving?: () => boolean; // leaving: the page is closing, so a cut-off request is not the server's fault
  settleMs?: number; enabled?: boolean | (() => boolean); base?: string;
}
interface Req { lat: number; lon: number; key: string; cb: (w: Weather) => void }

export function createWeatherService(deps: WeatherDeps): { request(lat: number, lon: number, cb: (w: Weather) => void): void; refreshIfStale(): void; cancel(): void } {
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
    if (retried && hit?.fresh) { req.cb(hit.weather); return; } // another tab got there first: use its answer
    if (!budget.canRequest() || !budget.tryLock(req.key)) { retryLater(req, retried); return; }
    budget.recordRequest();
    let w: Weather | null = null;
    try {
      const res = await deps.fetch(buildUrl(base, req.lat, req.lon));
      if (!res.ok) { budget.recordFailure(res.status === 429 ? Number(res.headers.get('Retry-After')) : null); return; }
      const parsed = fromOpenMeteo(await res.json());
      if (parsed === FAIR) { budget.recordFailure(); return; } // a body we cannot use counts as a failure
      cache.put(req.key, parsed); budget.recordSuccess(); w = parsed;
    } catch { if (!deps.leaving?.()) budget.recordFailure(); } finally { budget.unlock(req.key); }
    if (w && current?.key === req.key && isEnabled()) current.cb(w); // an answer for a place we have left, or with weather switched off, is kept but not shown
  }

  return {
    request(lat, lon, cb) {
      clearTimeout(timer);
      const req: Req = { lat, lon, key: cellKey(lat, lon), cb }; current = req;
      const hit = cache.get(req.key);
      if (hit) cb(hit.weather);
      if (hit?.fresh || !isEnabled()) return;
      timer = setTimeout(() => { void fetchNow(req); }, settleMs);
    },
    refreshIfStale() {
      if (!current || !deps.visible() || !isEnabled()) return;
      const hit = cache.get(current.key);
      if (hit?.fresh) current.cb(hit.weather); else void fetchNow(current);
    },
    cancel() { clearTimeout(timer); current = null; },
  };
}
