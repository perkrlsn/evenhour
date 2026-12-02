import { describe, expect, test } from 'vitest';
import { cellKey, createWeatherCache, roundCell } from './cache.ts';
import type { KV } from './cache.ts';
import { FAIR } from './conditions.ts';

const memory = (init: Record<string, string> = {}): KV & { data: Record<string, string> } => {
  const data = { ...init };
  return { data, getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
};
const MIN = 60_000;

describe('cells', () => {
  test('round to 0.1 without float noise', () => {
    expect(roundCell(59.3349)).toBe(59.3); expect(roundCell(18.0551)).toBe(18.1); expect(roundCell(-33.949)).toBe(-33.9); expect(roundCell(0.04)).toBe(0);
  });
  test('nearby places share a key; far ones do not', () => {
    expect(cellKey(59.3349, 18.0551)).toBe(cellKey(59.3401, 18.0992)); expect(cellKey(59.33, 18.05)).not.toBe(cellKey(59.45, 18.05));
    expect(cellKey(59.3349, 18.0551)).toBe('59.3,18.1');
  });
});

describe('cache', () => {
  test('fresh within 30 minutes, then stale but still returned', () => {
    let t = 0; const c = createWeatherCache(memory(), () => t);
    c.put('a', { ...FAIR, label: 'X' });
    t = 29 * MIN; expect(c.get('a')).toMatchObject({ fresh: true, weather: { label: 'X' } });
    t = 31 * MIN; expect(c.get('a')).toMatchObject({ fresh: false, weather: { label: 'X' } });
    expect(c.get('missing')).toBeNull();
  });
  test('keeps only the newest 20 places', () => {
    const c = createWeatherCache(memory(), () => 0);
    for (let i = 0; i < 21; i++) c.put(`k${i}`, FAIR);
    expect(c.get('k0')).toBeNull(); expect(c.get('k1')).not.toBeNull(); expect(c.get('k20')).not.toBeNull();
  });
  test('re-putting a place makes it newest', () => {
    const c = createWeatherCache(memory(), () => 0);
    for (let i = 0; i < 20; i++) c.put(`k${i}`, FAIR);
    c.put('k0', FAIR); c.put('new', FAIR);
    expect(c.get('k0')).not.toBeNull(); expect(c.get('k1')).toBeNull();
  });
  test('persists across instances', () => {
    const kv = memory(); createWeatherCache(kv, () => 0).put('a', FAIR);
    expect(createWeatherCache(kv, () => 0).get('a')).not.toBeNull();
  });
  test('corrupt or foreign storage is ignored', () => {
    for (const bad of ['not json', '{"a":1}', '[1,2]', 'null', '{"entries":"x"}', '{"entries":[{"k":1}]}']) {
      const c = createWeatherCache(memory({ 'daylight.weather.v1': bad }), () => 0);
      expect(c.get('a')).toBeNull(); expect(() => c.put('a', FAIR)).not.toThrow(); expect(c.get('a')).not.toBeNull();
    }
  });
  test('a full storage does not throw', () => {
    const kv: KV = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
    const c = createWeatherCache(kv, () => 0); expect(() => c.put('a', FAIR)).not.toThrow(); expect(c.get('a')).not.toBeNull();
  });
});
