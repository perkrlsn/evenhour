// Splitting the compact city data into small static files, one per two-letter word prefix.
// Shared by the build script (writes the files) and the browser search (decides which file to fetch).

/** data/cities.json: rows are "name|ascii|cc|adminIdx|lat|lon|tzIdx|pop|alt1;alt2" separated by newlines. */
export interface CityData { tz: string[]; admin: string[]; rows: string }
/** One city as stored in a shard: name, ASCII name (or ''), country code, region name (or ''), lat, lon, tz, population, ';'-joined folded alternates. */
export type CityRow = [name: string, ascii: string, cc: string, admin: string, lat: number, lon: number, tz: string, pop: number, alts: string];

const WORD_SPLIT = /[ -]/;
const chars = (s: string): string[] => Array.from(s);

/** Lowercase and strip accents, so "Göteborg" and "goteborg" compare equal. */
export const fold = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** All searchable (folded) names of a city: name, ASCII name, alternates. */
export function rowKeys(row: CityRow): string[] {
  const keys = [fold(row[0])];
  if (row[1] && fold(row[1]) !== keys[0]) keys.push(fold(row[1]));
  if (row[8]) keys.push(...row[8].split(';').filter(Boolean));
  return keys;
}

const prefix2 = (word: string): string => chars(word).slice(0, 2).join('');

/** Which shard answers this query: its first two characters (before any ", region"), or null if it is too short to tell. */
export function shardKey(query: string): string | null {
  const q = fold(query.split(',')[0]!).trim();
  return chars(q).length < 2 ? null : prefix2(q);
}

/** Safe file name for a shard key: [a-z0-9] kept, anything else as _<hex codepoint>_. */
export function shardFile(key: string): string {
  return 'cities/' + chars(key).map(c => /[a-z0-9]/.test(c) ? c : `_${c.codePointAt(0)!.toString(16)}_`).join('') + '.json';
}

export function parseRows(data: CityData): CityRow[] {
  return data.rows.split('\n').filter(Boolean).map(line => {
    const f = line.split('|');
    return [f[0]!, f[1]!, f[2]!, f[3] === '' ? '' : data.admin[+f[3]!]!, +f[4]!, +f[5]!, data.tz[+f[6]!]!, +f[7]!, f[8] ?? ''];
  });
}

/**
 * A city goes into the shard of the first two characters of every word of every one of its names, and of the
 * first two characters of the name itself (so "A Coruña" is reachable from "a c", where the first word has one letter).
 */
export function buildShards(data: CityData): Map<string, CityRow[]> {
  const shards = new Map<string, CityRow[]>();
  for (const row of parseRows(data)) {
    const prefixes = new Set<string>();
    for (const key of rowKeys(row)) {
      if (chars(key).length >= 2) prefixes.add(prefix2(key));
      for (const word of key.split(WORD_SPLIT)) if (chars(word).length >= 2) prefixes.add(prefix2(word));
    }
    for (const p of prefixes) { const list = shards.get(p); if (list) list.push(row); else shards.set(p, [row]); }
  }
  return shards;
}

// ---- "Near <city>": a coarse grid of one-degree cells, one small static file each ----------------------------------
/** What the nearest-city lookup needs: name, lat, lon, population. */
export type NearRow = [name: string, lat: number, lon: number, pop: number];
const REACH_DEG = 0.46; // 50 km is 0.45 degrees of latitude

export const gridKey = (lat: number, lon: number): string => `${Math.floor(lat)}_${Math.floor(lon)}`;
export const gridFile = (key: string): string => `grid/${key}.json`;

/** Each city goes into its own cell, and into a neighbouring cell too if it lies within 50 km of that cell: so the nearest city is found even from the edge of a cell. */
export function buildGrid(data: CityData): Map<string, NearRow[]> {
  const grid = new Map<string, NearRow[]>();
  const add = (la: number, lo: number, row: NearRow): void => {
    if (la < -90 || la > 89) return;
    const key = `${la}_${((lo + 180) % 360 + 360) % 360 - 180}`, list = grid.get(key);
    if (list) list.push(row); else grid.set(key, [row]);
  };
  for (const r of parseRows(data)) {
    const row: NearRow = [r[0], r[4], r[5], r[7]], la = Math.floor(r[4]), lo = Math.floor(r[5]);
    const lonReach = REACH_DEG / Math.max(0.05, Math.cos(r[4] * Math.PI / 180)); // a degree of longitude is shorter away from the equator
    const dys = [0, ...(r[4] - la <= REACH_DEG ? [-1] : []), ...(la + 1 - r[4] <= REACH_DEG ? [1] : [])];
    const dxs = [0, ...(r[5] - lo <= lonReach ? [-1] : []), ...(lo + 1 - r[5] <= lonReach ? [1] : [])];
    for (const dy of dys) for (const dx of dxs) add(la + dy, lo + dx, row);
  }
  return grid;
}
