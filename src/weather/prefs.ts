import type { KV } from './cache.ts';
import { usesFahrenheit } from './conditions.ts';

export interface Prefs { enabled: boolean; unit: 'C' | 'F'; unitChosen?: true } // unitChosen: the person picked the unit; otherwise it follows the default
const KEY = 'daylight.weather.prefs';

export function loadPrefs(kv: KV, locale: string, timeZone: string): Prefs {
  let raw: { enabled?: unknown; unit?: unknown; unitChosen?: unknown } = {};
  try { const p: unknown = JSON.parse(kv.getItem(KEY) ?? 'null'); if (typeof p === 'object' && p !== null && !Array.isArray(p)) raw = p; } catch { /* defaults */ }
  const enabled = typeof raw.enabled === 'boolean' ? raw.enabled : true;
  if (raw.unitChosen === true && (raw.unit === 'C' || raw.unit === 'F')) return { enabled, unit: raw.unit, unitChosen: true };
  return { enabled, unit: usesFahrenheit(locale, timeZone) ? 'F' : 'C' };
}
export function savePrefs(kv: KV, p: Prefs): void { try { kv.setItem(KEY, JSON.stringify(p.unitChosen ? p : { enabled: p.enabled })); } catch { /* private mode: just don't remember */ } }
