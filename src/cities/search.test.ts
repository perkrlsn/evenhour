import { describe, expect, test, vi } from 'vitest';
import { FIXTURE } from './fixture.ts';
import { createCitySearch } from './search.ts';
import type { FetchShard } from './search.ts';
import { buildShards, shardFile } from './shards.ts';

const shards = buildShards(FIXTURE);
const files = new Map([...shards].map(([k, rows]) => [shardFile(k), rows]));
const memoryFetch = (): FetchShard => vi.fn(async (file: string) => files.get(file) ?? []);
const make = (fetchShard: FetchShard = memoryFetch()) => ({ fetchShard, ...createCitySearch({ fetchShard }) });
const names = async (q: string, n?: number) => (await make().search(q, n)).map(r => `${r.name}:${r.cc}`);

describe('search matching', () => {
  test('is accent- and case-insensitive', async () => {
    expect((await names('malmo'))[0]).toBe('Malmö:SE'); expect((await names('MALMÖ'))[0]).toBe('Malmö:SE');
    expect((await names('lodz'))[0]).toBe('Łódź:PL'); expect((await names('saint-et'))[0]).toBe('Saint-Étienne:FR');
  });
  test('finds a city by a bundled alternate name', async () => {
    expect((await names('Göteborg'))[0]).toBe('Gothenburg:SE'); expect((await names('goteb'))[0]).toBe('Gothenburg:SE');
  });
  test('ranks prefix matches by population', async () => {
    expect(await names('port')).toEqual(['Portland:US', 'Portland:US']);
    expect((await make().search('port'))[0]!.admin).toBe('Oregon');
  });
  test('matches the start of any word, prefix matches first', async () => {
    expect((await names('york'))[0]).toBe('New York:US'); expect((await names('new y'))[0]).toBe('New York:US');
    expect((await names('new'))[0]).toBe('New York:US');
  });
  test('narrows by country, country code or region after a comma', async () => {
    expect(await names('paris, us')).toEqual(['Paris:US']); expect(await names('paris, fr')).toEqual(['Paris:FR']);
    expect(await names('paris, texas')).toEqual(['Paris:US']); expect(await names('paris, france')).toEqual(['Paris:FR']);
  });
  test('returns nothing for too-short or unknown input and respects the limit', async () => {
    expect(await names('')).toEqual([]); expect(await names('p')).toEqual([]); expect(await names('zzzz')).toEqual([]);
    expect(await names('po', 1)).toHaveLength(1);
  });
  test('results carry label, coordinates and time zone', async () => {
    const r = (await make().search('gothenburg'))[0]!;
    expect(r.label).toBe('Gothenburg, Sweden'); expect(r).toMatchObject({ tz: 'Europe/Stockholm', lat: 57.71, lon: 11.97 });
    expect((await make().search('portland'))[0]!.label).toBe('Portland, Oregon, United States');
  });
});

describe('search of names with a one-letter first word', () => {
  test('"a c" and "a coruña" find A Coruña', async () => {
    expect((await names('a c'))[0]).toBe('A Coruña:ES'); expect((await names('a coruña'))[0]).toBe('A Coruña:ES'); expect((await names('coruna'))[0]).toBe('A Coruña:ES');
  });
});

describe('search loading', () => {
  test('fetches only the one shard for the query, and caches it', async () => {
    const s = make();
    await s.search('port'); await s.search('portland'); await s.search('pol');
    expect(s.fetchShard).toHaveBeenCalledTimes(1); expect(s.fetchShard).toHaveBeenCalledWith('cities/po.json');
  });
  test('a failed fetch rejects, and the next search retries', async () => {
    let fail = true;
    const fetchShard: FetchShard = async file => { if (fail) throw new Error('offline'); return files.get(file) ?? []; };
    const s = createCitySearch({ fetchShard });
    await expect(s.search('port')).rejects.toThrow('offline');
    fail = false; expect((await s.search('port')).length).toBe(2);
  });
  test('an aborted search rejects with AbortError and does not poison the shared fetch', async () => {
    const s = make(), ctl = new AbortController();
    const aborted = s.search('port', 8, ctl.signal); ctl.abort();
    await expect(aborted).rejects.toMatchObject({ name: 'AbortError' });
    expect((await s.search('port')).length).toBe(2); expect(s.fetchShard).toHaveBeenCalledTimes(1);
  });
  test('a prefix nobody has returns no results without error', async () => {
    expect(await names('qx')).toEqual([]);
  });
});
