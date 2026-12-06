// The places you keep (up to six) and which one is shown. Pure apart from reading and writing storage.
import { isSavedPlace } from './place.ts';
import type { Place } from './place.ts';
import type { KV } from './weather/cache.ts';

export interface NamedPlace extends Place { name?: string }
export interface Places { list: NamedPlace[]; current: number }

export const MAX_PLACES = 6;
const NAME_MAX = 24, KEY = 'daylight.places', OLD_KEY = 'daylight.loc';

const cleanName = (n: unknown): string | undefined => { const s = typeof n === 'string' ? n.trim().slice(0, NAME_MAX).trim() : ''; return s || undefined; };
function clean(x: unknown): NamedPlace | null {
  if (!isSavedPlace(x)) return null;
  const { lat, lon, tz, label } = x, name = cleanName((x as NamedPlace).name);
  return name ? { lat, lon, tz, label, name } : { lat, lon, tz, label };
}
const inRange = (current: unknown, length: number): number => (typeof current === 'number' && Number.isInteger(current) ? Math.max(0, Math.min(length - 1, current)) : 0);
const read = (kv: KV, key: string): unknown => { try { return JSON.parse(kv.getItem(key) ?? 'null') as unknown; } catch { return null; } };

/** What was saved, or null when nothing usable is. A single place saved by an older version becomes the first. */
export function loadPlaces(kv: KV): Places | null {
  const saved = read(kv, KEY) as { list?: unknown; current?: unknown } | null;
  const list = Array.isArray(saved?.list) ? (saved!.list as unknown[]).map(clean).filter((p): p is NamedPlace => p !== null).slice(0, MAX_PLACES) : [];
  if (list.length) return { list, current: inRange(saved!.current, list.length) };
  const old = clean(read(kv, OLD_KEY));
  return old ? { list: [old], current: 0 } : null;
}

export function savePlaces(kv: KV, p: Places): void { try { kv.setItem(KEY, JSON.stringify(p)); } catch { /* storage blocked: it just will not be remembered */ } }

export function addPlace(p: Places, place: NamedPlace): Places {
  const added = clean(place);
  if (!added || p.list.length >= MAX_PLACES) return p;
  return { list: [...p.list, added], current: p.list.length };
}

export function removePlace(p: Places, index: number): Places {
  if (p.list.length <= 1 || !Number.isInteger(index) || index < 0 || index >= p.list.length) return p;
  const list = p.list.filter((_, i) => i !== index);
  return { list, current: index < p.current ? p.current - 1 : Math.min(p.current, list.length - 1) };
}

export const selectPlace = (p: Places, index: number): Places => (Number.isInteger(index) && index >= 0 && index < p.list.length ? { ...p, current: index } : p);
export const stepPlace = (p: Places, dir: -1 | 1): Places => ({ ...p, current: (p.current + dir + p.list.length) % p.list.length });

export function replaceCurrent(p: Places, place: Place): Places {
  const { lat, lon, tz, label } = place;
  return { ...p, list: p.list.map((x, i) => (i === p.current ? { lat, lon, tz, label } : x)) };
}

/** What the place line says: "Mum · Sapporo" with a name, otherwise the label. */
export function placeLine(p: NamedPlace): string {
  const name = cleanName(p.name);
  return name ? `${name} · ${p.label.split(',')[0]!.trim()}` : p.label;
}
