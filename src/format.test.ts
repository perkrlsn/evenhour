import { describe, expect, test } from 'vitest';
import type { MoonTimes, SunTimes } from './astro.ts';
import { formatTimes, phaseName } from './format.ts';

const SUN: SunTimes = { sunrise: new Date('2026-06-21T01:32:00Z'), sunset: new Date('2026-06-21T20:06:00Z'), state: 'normal' };
const NO_MOON: MoonTimes = { moonrise: null, moonset: null };

describe('formatTimes: a day with no moonrise or moonset', () => {
  const next = { moonrise: new Date('2026-12-03T00:27:00Z'), moonset: new Date('2026-12-03T11:15:00Z') };
  test('shows the next one marked +1, the way arrival times are, so it does not read as "never rises"', () => {
    const f = formatTimes(SUN, { moonrise: null, moonset: new Date('2026-12-02T11:33:00Z') }, 'Europe/Stockholm', { moonNext: next, moonState: 'mixed' });
    expect(f.moonrise).toBe('01:27 +1'); expect(f.moonset).toBe('12:33');
    const g = formatTimes(SUN, { moonrise: new Date('2026-12-02T22:00:00Z'), moonset: null }, 'Europe/Stockholm', { moonNext: next, moonState: 'mixed' });
    expect(g.moonset).toBe('12:15 +1');
  });
  test('when the moon is up all day, or down all day, it says that', () => {
    expect(formatTimes(SUN, { moonrise: null, moonset: null }, 'UTC', { moonState: 'up' })).toMatchObject({ moonrise: 'up all day', moonset: 'up all day' });
    expect(formatTimes(SUN, { moonrise: null, moonset: null }, 'UTC', { moonState: 'down' })).toMatchObject({ moonrise: 'below horizon', moonset: 'below horizon' });
  });
  test('with nothing known it falls back to the plain words', () => {
    expect(formatTimes(SUN, { moonrise: null, moonset: null }, 'UTC')).toMatchObject({ moonrise: 'no moonrise', moonset: 'no moonset' });
  });
  test('a real time today always wins over the next-day one', () => {
    const f = formatTimes(SUN, { moonrise: new Date('2026-12-02T20:00:00Z'), moonset: new Date('2026-12-02T09:00:00Z') }, 'UTC', { moonNext: next, moonState: 'mixed' });
    expect(f).toMatchObject({ moonrise: '20:00', moonset: '09:00' });
  });
});

describe('formatTimes', () => {
  test('shows HH:MM in the given time zone', () => {
    const f = formatTimes(SUN, { moonrise: new Date('2026-06-21T22:00:00Z'), moonset: new Date('2026-06-21T07:30:00Z') }, 'Europe/Stockholm');
    expect(f).toEqual({ sunrise: '03:32', sunset: '22:06', moonrise: '00:00', moonset: '09:30' });
  });
  test('honors the time zone', () => { expect(formatTimes(SUN, NO_MOON, 'America/New_York').sunrise).toBe('21:32'); });
  test('midnight sun and polar night', () => {
    expect(formatTimes({ sunrise: null, sunset: null, state: 'midnightSun' }, NO_MOON, 'UTC')).toMatchObject({ sunrise: 'midnight sun', sunset: 'midnight sun' });
    expect(formatTimes({ sunrise: null, sunset: null, state: 'polarNight' }, NO_MOON, 'UTC')).toMatchObject({ sunrise: 'polar night', sunset: 'polar night' });
  });
  test('null moon times', () => { expect(formatTimes(SUN, NO_MOON, 'UTC')).toMatchObject({ moonrise: 'no moonrise', moonset: 'no moonset' }); });
  test('a missing sunset on a normal day shows a dash', () => {
    expect(formatTimes({ sunrise: SUN.sunrise, sunset: null, state: 'normal' }, NO_MOON, 'UTC').sunset).toBe('–');
  });
});

test('phaseName covers the lunar cycle', () => {
  const names: Array<[number, string]> = [[0, 'New moon'], [0.99, 'New moon'], [0.25, 'First quarter'], [0.5, 'Full moon'], [0.75, 'Last quarter'], [0.12, 'Waxing crescent'], [0.62, 'Waning gibbous']];
  for (const [f, n] of names) expect(phaseName(f)).toBe(n);
});
