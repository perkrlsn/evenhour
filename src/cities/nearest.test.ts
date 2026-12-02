import { describe, expect, test } from 'vitest';
import { FIXTURE } from './fixture.ts';
import { buildGrid, gridFile, gridKey } from './shards.ts';
import { nearestCity, nearLabel } from './nearest.ts';
import type { NearRow } from './shards.ts';

describe('grid cells', () => {
  test('one degree cells, floored, negative-safe', () => {
    expect(gridKey(59.33, 18.07)).toBe('59_18'); expect(gridKey(-33.9, 18.4)).toBe('-34_18'); expect(gridKey(0, 0)).toBe('0_0'); expect(gridKey(-0.01, -0.01)).toBe('-1_-1');
    expect(gridKey(59, 18)).toBe('59_18'); expect(gridKey(-90, -180)).toBe('-90_-180');
  });
  test('file name', () => { expect(gridFile('-34_18')).toBe('grid/-34_18.json'); });
  test('a city is in its own cell, and in a neighbour only if it lies within 50 km of it', () => {
    const grid = buildGrid(FIXTURE), has = (k: string, n: string) => (grid.get(k) ?? []).map(r => r[0]).includes(n);
    expect(has('59_18', 'Stockholm')).toBe(true);
    expect(has('58_17', 'Stockholm')).toBe(true);  // 0.33 deg from the southern edge and 0.07 deg from the western one
    expect(has('59_19', 'Stockholm')).toBe(false); // 0.93 deg of longitude is 52 km at this latitude
    expect(has('60_18', 'Stockholm')).toBe(false);
  });
  test('a city in the middle of a cell is in that cell only', () => {
    const grid = buildGrid({ tz: ['UTC'], admin: [''], rows: 'Midtown||XX||10.5|10.5|0|9000|' });
    expect([...grid.keys()]).toEqual(['10_10']);
  });
  test('neighbours wrap around the antimeridian', () => {
    const data = { tz: ['Pacific/Fiji'], admin: [''], rows: 'Taveuni||FJ||-16.8|179.9|0|50000|' };
    const grid = buildGrid(data); expect(grid.get('-17_179')).toBeDefined(); expect(grid.get('-17_-180')?.map(r => r[0])).toContain('Taveuni');
  });
  test('rows are slim: name, lat, lon, population', () => {
    expect(buildGrid(FIXTURE).get('59_18')!.find(r => r[0] === 'Stockholm')).toEqual(['Stockholm', 59.33, 18.07, 975000]);
  });
});

describe('nearestCity', () => {
  const rows: NearRow[] = [['Stockholm', 59.33, 18.07, 975000], ['Solna', 59.36, 18.0, 80000], ['Sundbyberg', 59.36, 17.97, 50000]];
  test('picks the closest', () => { expect(nearestCity(rows, 59.362, 17.99)?.[0]).toBe('Solna'); });
  test('nothing beyond 50 km, or for no rows', () => { expect(nearestCity(rows, 60.5, 18.07)).toBeNull(); expect(nearestCity([], 59, 18)).toBeNull(); });
  test('works across the antimeridian', () => { expect(nearestCity([['Taveuni', -16.8, -179.9, 1]], -16.8, 179.9)?.[0]).toBe('Taveuni'); });
  test('a tie goes to the bigger city', () => { expect(nearestCity([['A', 10, 10, 5], ['B', 10, 10, 50]], 10, 10)?.[0]).toBe('B'); });
  test('labels', () => { expect(nearLabel(rows[1]!)).toBe('Near Solna'); expect(nearLabel(null)).toBe('Your location'); });
});
