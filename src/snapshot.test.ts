import { describe, expect, test } from 'vitest';
import { sunTimes } from './astro.ts';
import { buildSnapshot, civilDay } from './snapshot.ts';

describe('buildSnapshot', () => {
  test('Stockholm solstice noon has the sun up, sunrise 03:31', () => {
    const s = buildSnapshot(new Date('2026-06-21T10:50:00Z'), 59.3293, 18.0686, 'Europe/Stockholm');
    expect(s.sun.altitude).toBeGreaterThan(0); expect(s.times.sunrise).toBe('03:31');
  });
  test('carries the direction of the moon\'s lit edge for this place', () => {
    const north = buildSnapshot(new Date('2026-12-17T16:00:00Z'), 59.33, 18.07, 'Europe/Stockholm'), south = buildSnapshot(new Date('2026-12-17T10:00:00Z'), -33.87, 151.21, 'Australia/Sydney');
    expect(Math.cos(north.moonLimb)).toBeGreaterThan(0.3); expect(Math.cos(south.moonLimb)).toBeLessThan(-0.3);
  });
  test('Stockholm winter midnight has the sun down', () => {
    expect(buildSnapshot(new Date('2026-12-21T23:00:00Z'), 59.3293, 18.0686, 'Europe/Stockholm').sun.altitude).toBeLessThan(0);
  });
  test('carries moon, phase and polar text', () => {
    const s = buildSnapshot(new Date('2026-06-21T12:00:00Z'), 69.6492, 18.9553, 'Europe/Oslo');
    expect(s.times.sunrise).toBe('midnight sun'); expect(typeof s.phase.fraction).toBe('number'); expect(typeof s.moon.altitude).toBe('number');
  });
  test('just after Madrid midnight shows times from the new civil day, and carries facing', () => {
    const d = new Date('2026-07-01T22:30:00Z'), s = buildSnapshot(d, 40.42, -3.7, 'Europe/Madrid');
    const rise = sunTimes(d, 40.42, -3.7, civilDay(d, 'Europe/Madrid')).sunrise!;
    expect(s.times.sunrise).toBe(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(rise));
    expect([0, Math.PI]).toContain(s.facing);
  });
});

describe('Kiruna on 2 Dec 2026: the moon rose at 23:30 yesterday and next rises at 01:27 tomorrow', () => {
  test('the page says so instead of "no moonrise"', () => {
    const s = buildSnapshot(new Date('2026-12-02T13:07:00Z'), 67.86, 20.23, 'Europe/Stockholm');
    expect(s.times.moonrise).toBe('01:27 +1'); expect(s.times.moonset).toBe('12:33');
  });
  test('a place near the pole on a day the moon never sets says "up all day"', () => {
    let found = false;
    for (let i = 0; i < 30 && !found; i++) { const t = buildSnapshot(new Date(Date.UTC(2026, 11, 1 + i, 12)), 78.22, 15.65, 'Arctic/Longyearbyen').times; if (t.moonrise === 'up all day') { found = true; expect(t.moonset).toBe('up all day'); } }
    expect(found).toBe(true);
  });
});

describe('civilDay', () => {
  test('Madrid just after midnight starts the civil day at 22:00Z', () => {
    expect(civilDay(new Date('2026-07-01T22:30:00Z'), 'Europe/Madrid')).toEqual({ start: Date.UTC(2026, 6, 1, 22), end: Date.UTC(2026, 6, 2, 22) });
  });
  test('spring-forward day is 23 hours long, autumn day 25', () => {
    const a = civilDay(new Date('2026-03-29T12:00:00Z'), 'Europe/Stockholm'), b = civilDay(new Date('2026-10-25T12:00:00Z'), 'Europe/Stockholm');
    expect((a.end - a.start) / 3_600_000).toBe(23); expect((b.end - b.start) / 3_600_000).toBe(25);
  });
});
