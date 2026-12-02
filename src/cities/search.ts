// City search over static shard files: fetch the one small file for what was typed, then match and rank locally.
import { fold, rowKeys, shardFile, shardKey } from './shards.ts';
import type { CityRow } from './shards.ts';

export interface CityResult { name: string; cc: string; admin: string; label: string; lat: number; lon: number; tz: string }
/** Returns the rows of one shard file ([] if it does not exist). Throws on network or parse errors. */
export type FetchShard = (file: string) => Promise<CityRow[]>;

interface Parsed { row: CityRow; keys: string[]; country: string }
const SHOW_ADMIN = new Set(['US', 'CA', 'AU', 'IN', 'BR', 'MX', 'CN', 'RU']);
let regionNames: Intl.DisplayNames | null | undefined;
function countryName(cc: string): string {
  try { regionNames ??= new Intl.DisplayNames(['en'], { type: 'region' }); return regionNames.of(cc) ?? cc; } catch { return cc; } // old browsers: show the code
}

/** 0: a name starts with the query; 1: a word inside a name does; -1: no match. */
function tier(keys: string[], q: string): number {
  let best = -1;
  for (const k of keys) {
    if (k.startsWith(q)) return 0;
    if (best < 0 && (k.includes(' ' + q) || k.includes('-' + q))) best = 1;
  }
  return best;
}

const label = (r: CityRow): string => r[0] + (r[3] && SHOW_ADMIN.has(r[2]) ? ', ' + r[3] : '') + ', ' + countryName(r[2]);

export function createCitySearch({ fetchShard }: { fetchShard: FetchShard }) {
  const cache = new Map<string, Promise<Parsed[]>>();

  function load(file: string): Promise<Parsed[]> {
    let p = cache.get(file);
    if (!p) {
      p = fetchShard(file).then(rows => rows.map(row => ({ row, keys: rowKeys(row), country: fold(countryName(row[2])) })));
      cache.set(file, p);
      p.catch(() => cache.delete(file)); // a failed fetch is retried on the next search
    }
    return p;
  }

  async function search(query: string, limit = 8, signal?: AbortSignal): Promise<CityResult[]> {
    const key = shardKey(query);
    if (!key) return [];
    const [namePart, regionPart = ''] = fold(query).split(',');
    const q = namePart!.trim(), region = regionPart.trim();
    const list = await load(shardFile(key));
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const hits: Array<{ p: Parsed; t: number }> = [];
    for (const p of list) {
      const t = tier(p.keys, q);
      if (t < 0) continue;
      if (region && !(p.country.startsWith(region) || p.row[2].toLowerCase() === region || (p.row[3] !== '' && fold(p.row[3]).startsWith(region)))) continue;
      hits.push({ p, t });
    }
    hits.sort((a, b) => a.t - b.t || b.p.row[7] - a.p.row[7]);
    return hits.slice(0, limit).map(({ p: { row } }) => ({ name: row[0], cc: row[2], admin: row[3], label: label(row), lat: row[4], lon: row[5], tz: row[6] }));
  }

  return { search };
}
