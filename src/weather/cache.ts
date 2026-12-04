import { FAIR } from './conditions.ts';
import type { Forecast, Hour, Weather } from './conditions.ts';

export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void }

const TTL_MS = 60 * 60_000, MAX_PLACES = 20, STORAGE_KEY = 'daylight.weather.v1';

/** Nearest 0.1 degree (about 11 km): everyone in the same cell shares one cached answer. */
export const roundCell = (v: number): number => { const r = Math.round(v * 10) / 10; return r === 0 ? 0 : r; };
export const cellKey = (lat: number, lon: number): string => `${roundCell(lat)},${roundCell(lon)}`;

interface Entry { k: string; at: number; w: Weather; h?: Hour[] } // h is missing in entries stored before hours were kept
const validHour = (h: unknown): h is Hour => { const x = h as Hour | null; return typeof x === 'object' && x !== null && typeof x.t === 'number' && typeof x.w === 'object' && x.w !== null; };
const valid = (e: unknown): e is Entry => {
  const x = e as Entry | null;
  return typeof x === 'object' && x !== null && typeof x.k === 'string' && typeof x.at === 'number' && typeof x.w === 'object' && x.w !== null;
};

export function createWeatherCache(kv: KV, now: () => number): {
  get(key: string): { forecast: Forecast; fresh: boolean } | null;
  put(key: string, f: Forecast): void;
} {
  const load = (): Entry[] | null => { // null: nothing usable in storage, so keep what we hold in memory
    try {
      const raw = JSON.parse(kv.getItem(STORAGE_KEY) ?? 'null') as { entries?: unknown } | null;
      return Array.isArray(raw?.entries) ? raw.entries.filter(valid) : null;
    } catch { return null; }
  };
  let entries: Entry[] = load() ?? [];
  return {
    get(key) {
      entries = load() ?? entries; // another tab may have stored newer data
      const e = entries.find(x => x.k === key);
      if (!e) return null;
      const kept = Array.isArray(e.h), hours = kept ? e.h!.filter(validHour).map(x => ({ t: x.t, w: { ...FAIR, ...x.w } })) : [];
      return { forecast: { current: { ...FAIR, ...e.w }, hours }, fresh: kept && now() - e.at < TTL_MS };
    },
    put(key, f) {
      entries = load() ?? entries;
      entries = [...entries.filter(x => x.k !== key), { k: key, at: now(), w: f.current, h: f.hours }].slice(-MAX_PLACES);
      try { kv.setItem(STORAGE_KEY, JSON.stringify({ entries })); } catch { /* storage full or blocked: keep the in-memory copy */ }
    },
  };
}
