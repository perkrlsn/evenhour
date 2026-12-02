import { FAIR } from './conditions.ts';
import type { Weather } from './conditions.ts';

export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void }

const TTL_MS = 30 * 60_000, MAX_PLACES = 20, STORAGE_KEY = 'daylight.weather.v1';

/** Nearest 0.1 degree (about 11 km): everyone in the same cell shares one cached answer. */
export const roundCell = (v: number): number => { const r = Math.round(v * 10) / 10; return r === 0 ? 0 : r; };
export const cellKey = (lat: number, lon: number): string => `${roundCell(lat)},${roundCell(lon)}`;

interface Entry { k: string; at: number; w: Weather }
const valid = (e: unknown): e is Entry => {
  const x = e as Entry | null;
  return typeof x === 'object' && x !== null && typeof x.k === 'string' && typeof x.at === 'number' && typeof x.w === 'object' && x.w !== null;
};

export function createWeatherCache(kv: KV, now: () => number): {
  get(key: string): { weather: Weather; fresh: boolean } | null;
  put(key: string, w: Weather): void;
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
      return e ? { weather: { ...FAIR, ...e.w }, fresh: now() - e.at < TTL_MS } : null;
    },
    put(key, w) {
      entries = load() ?? entries;
      entries = [...entries.filter(x => x.k !== key), { k: key, at: now(), w }].slice(-MAX_PLACES);
      try { kv.setItem(STORAGE_KEY, JSON.stringify({ entries })); } catch { /* storage full or blocked: keep the in-memory copy */ }
    },
  };
}
