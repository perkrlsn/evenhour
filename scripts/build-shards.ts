// data/cities.json -> public/cities/<prefix>.json (one small static file per two-letter word prefix)
// and public/grid/<lat>_<lon>.json (one file per one-degree cell, for the "Near <city>" label).
// Run by `pnpm dev` and `pnpm build`; the output is generated, not committed.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { buildGrid, buildShards, gridFile, shardFile } from '../src/cities/shards.ts';
import type { CityData } from '../src/cities/shards.ts';

const root = new URL('..', import.meta.url), out = new URL('public/', root);
const data = JSON.parse(readFileSync(new URL('data/cities.json', root), 'utf8')) as CityData;
rmSync(new URL('cities/', out), { recursive: true, force: true });
mkdirSync(new URL('cities/', out), { recursive: true });

const shards = buildShards(data);
let bytes = 0;
for (const [key, rows] of shards) {
  const body = JSON.stringify(rows);
  bytes += body.length;
  writeFileSync(new URL(shardFile(key), out), body);
}
console.log(`cities: ${shards.size} shards, ${(bytes / 1e6).toFixed(1)} MB -> public/cities/`);

rmSync(new URL('grid/', out), { recursive: true, force: true });
mkdirSync(new URL('grid/', out), { recursive: true });
const grid = buildGrid(data);
let gridBytes = 0;
for (const [key, rows] of grid) { const body = JSON.stringify(rows); gridBytes += body.length; writeFileSync(new URL(gridFile(key), out), body); }
console.log(`grid: ${grid.size} cells, ${(gridBytes / 1e6).toFixed(1)} MB -> public/grid/`);
