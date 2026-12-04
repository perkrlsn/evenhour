import { describe, expect, test } from 'vitest';
import { almanac } from './almanac.ts';

type Place = readonly [lat: number, lon: number, tz: string];
const STOCKHOLM: Place = [59.33, 18.07, 'Europe/Stockholm'], SYDNEY: Place = [-33.87, 151.21, 'Australia/Sydney'];
const KIRUNA: Place = [67.86, 20.23, 'Europe/Stockholm'], QUITO: Place = [-0.18, -78.47, 'America/Guayaquil'];
const DAY = 86_400_000;

const date = (ms: number, tz: string): string => new Intl.DateTimeFormat('sv-SE', { timeZone: tz }).format(ms);
const at = (day: string, [lat, lon, tz]: Place) => almanac(new Date(`${day}T12:00:00Z`.replace('12:00', lon > 100 ? '02:00' : lon < -50 ? '17:00' : '11:00')), lat, lon, tz);
/** [local date, line] for every day with an event, inclusive. */
function lines(from: string, to: string, [lat, lon, tz]: Place): [string, string][] {
  const out: [string, string][] = [];
  for (let t = Date.parse(`${from}T12:00:00Z`) - lon / 15 * 3_600_000; date(t, tz) <= to; t += DAY) {
    const e = almanac(new Date(t), lat, lon, tz);
    if (e) out.push([date(t, tz), e.line]);
  }
  return out;
}
const days = (all: [string, string][], line: string): string[] => all.filter(([, l]) => l === line).map(([d]) => d);

describe('almanac', () => {
  test('meteor shower, shortest day and a close full moon in a Stockholm December', () => {
    const dec = lines('2026-12-01', '2026-12-31', STOCKHOLM);
    expect(days(dec, 'Geminids tonight')).toEqual(['2026-12-13']);
    const shortest = days(dec, 'Shortest day this year'); expect(shortest).toHaveLength(1); expect(shortest[0]! >= '2026-12-20' && shortest[0]! <= '2026-12-23').toBe(true);
    expect(days(dec, 'Big full moon tonight')).toEqual(['2026-12-23']);
    expect(days(dec, 'Full moon tonight')).toEqual([]);
  });
  test('an ordinary full moon, and an ordinary day', () => {
    expect(at('2026-05-30', STOCKHOLM)?.line).toBe('Full moon tonight');
    expect(at('2026-12-04', STOCKHOLM)).toBeNull();
  });
  test('equinox, harvest moon and showers follow the hemisphere', () => {
    expect(days(lines('2027-03-18', '2027-03-23', STOCKHOLM), 'Day and night equal')).toHaveLength(1);
    expect(days(lines('2026-09-20', '2026-09-30', STOCKHOLM), 'Harvest moon tonight')).toHaveLength(1);
    expect(days(lines('2026-03-28', '2026-04-06', SYDNEY), 'Harvest moon tonight')).toHaveLength(1);
    expect(days(lines('2026-12-20', '2026-12-23', SYDNEY), 'Longest day this year')).toHaveLength(1);
    expect(at('2026-08-12', STOCKHOLM)?.line).toBe('Perseids tonight');
    expect(at('2026-08-12', SYDNEY)?.line).not.toBe('Perseids tonight');
  });
  test('solstices and equinoxes fall on their real dates', () => {
    const got = lines('2026-01-01', '2028-12-31', STOCKHOLM).filter(([, l]) => /^(Shortest|Longest|Day and)/.test(l)).map(([d]) => d);
    expect(got).toEqual(['2026-03-20', '2026-06-21', '2026-09-23', '2026-12-21', '2027-03-20', '2027-06-21', '2027-09-23', '2027-12-22', '2028-03-20', '2028-06-20', '2028-09-22', '2028-12-21']);
  }, 60_000);
  test('midnight sun and polar night begin and end once', () => {
    const summer = lines('2026-05-01', '2026-07-31', KIRUNA), winter = lines('2026-11-25', '2027-01-20', KIRUNA);
    for (const [all, name] of [[summer, 'Midnight sun'], [winter, 'Polar night']] as const) for (const edge of ['begins', 'ends']) expect(days(all, `${name} ${edge}`), `${name} ${edge}`).toHaveLength(1);
  });
  test('light until a round hour, once per hour, only while the days lengthen', () => {
    const spring = lines('2026-12-25', '2027-04-30', STOCKHOLM).map(([, l]) => l).filter(l => l.startsWith('Light until'));
    expect(spring).toContain('Light until 16:00'); expect(new Set(spring).size).toBe(spring.length);
    expect(lines('2026-09-01', '2026-12-15', STOCKHOLM).filter(([, l]) => l.startsWith('Light'))).toEqual([]);
    expect(lines('2026-01-01', '2026-12-31', QUITO).filter(([, l]) => l.startsWith('Light'))).toEqual([]);
  });
  test('every line fits the phone and says something', () => {
    for (const [lat, lon, tz] of [STOCKHOLM, SYDNEY, KIRUNA, QUITO]) for (let t = Date.parse('2026-01-01T11:00:00Z'); t < Date.parse('2028-01-01T00:00:00Z'); t += DAY) {
      const e = almanac(new Date(t), lat, lon, tz);
      if (e) { expect(e.line.length, e.line).toBeLessThanOrEqual(23); expect(e.text.length).toBeGreaterThan(0); }
    }
  }, 60_000);
  test('a bright moon is mentioned with a shower', () => {
    const e = at('2027-12-13', STOCKHOLM)!; expect(e.line).toBe('Geminids tonight'); expect(e.text.toLowerCase()).toContain('moon');
    expect(at('2026-12-13', STOCKHOLM)!.text.toLowerCase()).not.toContain('moon');
  });
});
