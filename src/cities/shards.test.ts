import { describe, expect, test } from 'vitest';
import { FIXTURE } from './fixture.ts';
import { buildShards, fold, rowKeys, shardFile, shardKey } from './shards.ts';

describe('fold', () => {
  test('lowercases and strips accents', () => { expect(fold('Göteborg')).toBe('goteborg'); expect(fold('SÃO')).toBe('sao'); });
});

describe('shardKey', () => {
  test('uses the first two characters of the query', () => {
    expect(shardKey('ne')).toBe('ne'); expect(shardKey('New Y')).toBe('ne'); expect(shardKey('  göt ')).toBe('go');
  });
  test('needs two characters to start; a short first word keeps its separator ("a c" -> "a ")', () => {
    expect(shardKey('')).toBeNull(); expect(shardKey('a')).toBeNull(); expect(shardKey(' a')).toBeNull();
    expect(shardKey('a c')).toBe('a '); expect(shardKey('i-n')).toBe('i-');
  });
  test('ignores a ", region" suffix', () => { expect(shardKey('paris, tx')).toBe('pa'); });
});

describe('shardFile', () => {
  test('is a safe, lowercase file name', () => {
    expect(shardFile('ab')).toBe('cities/ab.json');
    expect(shardFile('ł0')).toBe('cities/_142_0.json');
    expect(shardFile("o'")).toMatch(/^cities\/[a-z0-9_]+\.json$/);
  });
  test('is injective for different keys', () => { expect(shardFile('o_')).not.toBe(shardFile("o'")); });
});

describe('buildShards', () => {
  const shards = buildShards(FIXTURE);
  const names = (key: string): string[] => (shards.get(key) ?? []).map(r => r[0]);

  test('puts a city in the shard of every word of every name', () => {
    expect(names('ne')).toEqual(expect.arrayContaining(['New York', 'Newcastle'])); // New …, Newcastle
    expect(names('yo')).toContain('New York');                                         // …York
    expect(names('sa')).toContain('Saint-Étienne'); expect(names('et')).toContain('Saint-Étienne'); // hyphenated words
    expect(names('go')).toContain('Gothenburg'); expect(names('gu')).not.toContain('Gothenburg');
    expect(names('lo')).toContain('Łódź');                                              // via the ASCII name "Lodz"
  });
  test('every prefix (2+ chars) of every word of every key finds its city shard', () => {
    const rows = FIXTURE.rows.split('\n').length;
    let checked = 0;
    for (const [, list] of shards) for (const row of list) {
      for (const key of rowKeys(row)) for (const word of key.split(/[ -]/)) for (let n = 2; n <= word.length; n++) {
        const k = shardKey(word.slice(0, n))!; checked++;
        expect(shards.get(k)).toContain(row);
      }
    }
    expect(checked).toBeGreaterThan(rows);
  });
  test('a name whose first word is one character is reachable from its first two characters', () => {
    expect(names('a ')).toContain('A Coruña'); expect(names('co')).toContain('A Coruña');
  });
  test('every prefix (2+ chars) of every name, including ones spanning a space or hyphen, finds its city shard', () => {
    let checked = 0;
    for (const [, list] of shards) for (const row of list) for (const key of rowKeys(row)) for (let n = 2; n <= key.length; n++) {
      if (key.slice(0, n).trim().length < 2) continue; // a query is trimmed, so "a " is just "a" (too short to search)
      const k = shardKey(key.slice(0, n))!; checked++;
      expect(shards.get(k), `${key.slice(0, n)} -> ${k}`).toContain(row);
    }
    expect(checked).toBeGreaterThan(100);
  });
  test('rows carry resolved time zone and region names', () => {
    const g = (shards.get('go') ?? []).find(r => r[0] === 'Gothenburg')!;
    expect(g).toEqual(['Gothenburg', '', 'SE', 'Västra Götaland', 57.71, 11.97, 'Europe/Stockholm', 608462, 'goteborg;gothembourg']);
  });
});
