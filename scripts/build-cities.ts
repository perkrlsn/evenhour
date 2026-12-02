// Rebuild data/cities.json from GeoNames dumps (https://www.geonames.org, CC BY 4.0). Rarely needed.
//   curl -O https://download.geonames.org/export/dump/cities5000.zip   (unzip it)
//   curl -O https://download.geonames.org/export/dump/admin1CodesASCII.txt
//   node scripts/build-cities.ts cities5000.txt admin1CodesASCII.txt
import { readFileSync, writeFileSync } from 'node:fs';
import { fold } from '../src/cities/shards.ts';

const [citiesFile, admin1File] = process.argv.slice(2);
if (!citiesFile || !admin1File) { console.error('usage: node scripts/build-cities.ts <cities5000.txt> <admin1CodesASCII.txt>'); process.exit(1); }

const admin: Record<string, string> = {};
for (const l of readFileSync(admin1File, 'utf8').split('\n')) { const p = l.split('\t'); if (p[0]) admin[p[0]] = p[2] || p[1]!; }

const tzs: string[] = [], adm: string[] = [];
const tzIdx = new Map<string, number>(), admIdx = new Map<string, number>();
const idx = (list: string[], map: Map<string, number>, v: string): number => map.get(v) ?? (map.set(v, list.push(v) - 1), list.length - 1);

const rows: string[] = [];
for (const l of readFileSync(citiesFile, 'utf8').split('\n')) {
  const p = l.split('\t');
  if (p.length < 18) continue;
  const [, name, ascii, alts, lat, lon, , , cc, , a1, , , , pop, , , tz] = p as string[];
  const a1name = admin[cc + '.' + a1] || '';
  const popN = parseInt(pop!, 10) || 0;
  const known = new Set([fold(name!), fold(ascii!)]);
  let extra: string[] = [];
  if (popN >= 100000) { // bigger cities carry a few Latin alternate names ("Goteborg" for Gothenburg)
    extra = [...new Set(alts!.split(',')
      .filter(a => /^[\p{L}][\p{L} '.-]{2,23}$/u.test(a) && fold(a)[0] === fold(name!)[0])
      .map(fold))]
      .filter(a => !known.has(a) && /^[a-z][a-z '.-]*$/.test(a))
      .sort((x, y) => x.length - y.length).slice(0, 8);
  }
  rows.push([name, ascii === name || fold(name!) === fold(ascii!) ? '' : ascii, cc, a1name ? idx(adm, admIdx, a1name) : '',
    (+lat!).toFixed(2), (+lon!).toFixed(2), idx(tzs, tzIdx, tz!), popN, extra.join(';')].join('|'));
}
writeFileSync(new URL('../data/cities.json', import.meta.url), JSON.stringify({ tz: tzs, admin: adm, rows: rows.join('\n') }));
console.log(`wrote data/cities.json: ${rows.length} cities`);
