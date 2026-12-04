import { describe, expect, test } from 'vitest';
import { FAIR } from './conditions.ts';
import type { Hour, Weather } from './conditions.ts';
import { SNOW_ROWS_MAX } from './layers.ts';
import { snowLevelAt, weatherAt } from './timeline.ts';

const H = 3_600_000;
const W = (o: Partial<Weather>): Weather => ({ ...FAIR, ...o });
const hours = (...ws: Partial<Weather>[]): Hour[] => ws.map((o, i) => ({ t: i * H, w: W(o) }));
const snow = { precip: 'snow', intensity: 2, label: 'Snow' } as const, rain = { precip: 'rain', intensity: 2, label: 'Rain' } as const;

describe('weatherAt', () => {
  test('cover and temperature change gradually', () => {
    const w = weatherAt(hours({ cover: 0.2, tempC: 0 }, { cover: 1, tempC: 4 }), H / 2)!;
    expect(w.cover).toBeCloseTo(0.6); expect(w.tempC).toBeCloseTo(2);
  });
  test('snow fades in and out', () => {
    expect(weatherAt(hours({}, snow), H / 4)).toMatchObject({ precip: 'snow', precipAmount: 0.25, label: 'Clear' });
    expect(weatherAt(hours(snow, {}), H / 4)).toMatchObject({ precip: 'snow', precipAmount: 0.75, label: 'Snow' });
    expect(weatherAt(hours(snow, snow), H / 4)).toMatchObject({ precip: 'snow', precipAmount: 1 });
  });
  test('rain turns to snow through nothing', () => {
    expect(weatherAt(hours(rain, snow), H / 4)).toMatchObject({ precip: 'rain', precipAmount: 0.5 });
    expect(weatherAt(hours(rain, snow), 3 * H / 4)).toMatchObject({ precip: 'snow', precipAmount: 0.5 });
  });
  test('fog fades the same way', () => {
    expect(weatherAt(hours({}, { fog: true, label: 'Fog' }), 3 * H / 4)).toMatchObject({ fog: true, fogAmount: 0.75, label: 'Fog' });
  });
  test('a missing temperature takes the one that exists', () => { expect(weatherAt(hours({ tempC: null }, { tempC: 4 }), H / 2)!.tempC).toBe(4); });
  test('outside the data there is no weather', () => {
    const h: Hour[] = [{ t: 0, w: FAIR }, { t: 5 * H, w: FAIR }];
    for (const t of [-1, 2 * H, 6 * H + 1]) expect(weatherAt(h, t)).toBeNull();
    expect(weatherAt(h, 5 * H + H / 2)).not.toBeNull(); expect(weatherAt([], 0)).toBeNull();
  });
});

describe('snowLevelAt', () => {
  const h = hours(snow, snow, snow, {}, {}, {});
  test('builds over snowy hours and melts over dry ones', () => {
    expect(snowLevelAt(h, 0)).toBe(0);
    expect(snowLevelAt(h, H / 2)).toBeGreaterThan(0); expect(snowLevelAt(h, H / 2)).toBeLessThan(SNOW_ROWS_MAX);
    expect(snowLevelAt(h, 2 * H)).toBeGreaterThan(snowLevelAt(h, H));
    expect(snowLevelAt(h, 5 * H)).toBeLessThan(snowLevelAt(h, 3 * H)); expect(snowLevelAt(h, 5 * H)).toBeGreaterThan(0); // it lingers
  });
  test('the same moment always gives the same depth', () => { expect(snowLevelAt(h, 4 * H)).toBe(snowLevelAt(h, 4 * H)); });
  test('no data, no snow', () => { expect(snowLevelAt([], H)).toBe(0); expect(snowLevelAt(h, -H)).toBe(0); });
});
