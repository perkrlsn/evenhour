import { describe, expect, test } from 'vitest';
import { facing, moonDayState, moonLimbDirection, moonPhase, moonPosition, moonTimes, sunPosition, sunTimes } from './astro.ts';
import type { SkyPosition } from './astro.ts';

const STO = { lat: 59.3293, lon: 18.0686 }, TROMSO = { lat: 69.6492, lon: 18.9553 };
const utc = (s: string): Date => new Date(s);
const minutes = (a: Date, b: Date): number => Math.abs(a.getTime() - b.getTime()) / 60000;
const deg = (r: number): number => r * 180 / Math.PI;

describe('sunTimes', () => {
  test('Stockholm solstice sunrise 01:32Z and sunset 20:06Z (±4 min)', () => {
    const t = sunTimes(utc('2026-06-21T12:00:00Z'), STO.lat, STO.lon);
    expect(t.state).toBe('normal');
    expect(minutes(t.sunrise!, utc('2026-06-21T01:32:00Z'))).toBeLessThanOrEqual(4);
    expect(minutes(t.sunset!, utc('2026-06-21T20:06:00Z'))).toBeLessThanOrEqual(4);
  });
  test('Tromsø: midnight sun in June, polar night in December', () => {
    const june = sunTimes(utc('2026-06-21T12:00:00Z'), TROMSO.lat, TROMSO.lon);
    expect(june).toMatchObject({ state: 'midnightSun', sunrise: null, sunset: null });
    expect(sunTimes(utc('2026-12-21T12:00:00Z'), TROMSO.lat, TROMSO.lon)).toMatchObject({ state: 'polarNight', sunrise: null });
  });
  test('honors an explicit day window (Madrid civil 2 Jul)', () => {
    const start = Date.UTC(2026, 6, 1, 22, 0), end = start + 86_400_000;
    const t = sunTimes(utc('2026-07-01T22:30:00Z'), 40.42, -3.7, { start, end });
    for (const d of [t.sunrise!, t.sunset!]) { expect(d.getTime()).toBeGreaterThanOrEqual(start); expect(d.getTime()).toBeLessThan(end); }
  });
});

describe('sunPosition', () => {
  test('Stockholm solstice solar noon: altitude ~54°, due south', () => {
    const p = sunPosition(utc('2026-06-21T10:50:00Z'), STO.lat, STO.lon);
    expect(Math.abs(deg(p.altitude) - 54)).toBeLessThanOrEqual(1);
    expect(Math.abs(deg(p.azimuth) - 180)).toBeLessThanOrEqual(3);
  });
  test('Stockholm winter midnight is below the horizon', () => {
    expect(sunPosition(utc('2026-12-21T23:00:00Z'), STO.lat, STO.lon).altitude).toBeLessThan(0);
  });
});

describe('moonPhase', () => {
  test('new moon 2026-01-18 and full moon 2026-01-03', () => {
    const f = moonPhase(utc('2026-01-18T19:52:00Z')).fraction;
    expect(f < 0.02 || f > 0.98).toBe(true);
    expect(Math.abs(moonPhase(utc('2026-01-03T10:03:00Z')).fraction - 0.5)).toBeLessThanOrEqual(0.02);
  });
  test('illumination is ~1 at full and ~0 at new', () => {
    expect(moonPhase(utc('2026-01-03T10:03:00Z')).illumination).toBeCloseTo(1, 1);
    expect(moonPhase(utc('2026-01-18T19:52:00Z')).illumination).toBeCloseTo(0, 1);
  });
});

describe('moonTimes', () => {
  test('rise and set lie on the horizon and the moon climbs after rising', () => {
    const t = moonTimes(utc('2026-03-10T12:00:00Z'), STO.lat, STO.lon);
    expect(t.moonrise && t.moonset).toBeTruthy();
    for (const when of [t.moonrise!, t.moonset!]) expect(Math.abs(moonPosition(when, STO.lat, STO.lon).altitude + 0.0145)).toBeLessThan(0.01);
    const later = new Date(t.moonrise!.getTime() + 30 * 60000);
    expect(moonPosition(later, STO.lat, STO.lon).altitude).toBeGreaterThan(moonPosition(t.moonrise!, STO.lat, STO.lon).altitude);
  });
  test('at high latitude rise/set can be missing but is never an invalid date', () => {
    let sawNull = false;
    for (let i = 0; i < 30; i++) {
      const t = moonTimes(new Date(Date.UTC(2026, 2, 1 + i, 12)), 78, 15);
      for (const x of [t.moonrise, t.moonset]) { if (x === null) sawNull = true; else expect(Number.isNaN(x.getTime())).toBe(false); }
    }
    expect(sawNull).toBe(true);
  });
  test('honors an explicit day window', () => {
    const start = Date.UTC(2026, 6, 3, 22, 0), end = start + 86_400_000;
    const t = moonTimes(utc('2026-07-03T22:30:00Z'), 40.42, -3.7, { start, end });
    for (const x of [t.moonrise, t.moonset]) if (x) { expect(x.getTime()).toBeGreaterThanOrEqual(start); expect(x.getTime()).toBeLessThan(end); }
  });
});

test('facing: Sydney in December faces north, Stockholm in June faces south', () => {
  expect(facing(utc('2026-12-02T00:00:00Z'), -33.87)).toBe(0);
  expect(facing(utc('2026-06-21T12:00:00Z'), 59.33)).toBe(Math.PI);
});

// Direction of the lit edge of the moon as seen from a place, counterclockwise from screen-right with zenith up.
describe('moonLimbDirection', () => {
  const up = (iso: string, lat: number, lon: number): void => { expect(moonPosition(utc(iso), lat, lon).altitude, `moon up at ${iso}`).toBeGreaterThan(0.05); };
  const dir = (iso: string, lat: number, lon: number) => { const t = moonLimbDirection(utc(iso), lat, lon); return { cos: Math.cos(t), sin: Math.sin(t) }; };

  test('waxing moon in the evening: lit on the right in Stockholm, on the left in Sydney', () => {
    up('2026-12-17T16:00:00Z', STO.lat, STO.lon); up('2026-12-17T10:00:00Z', -33.87, 151.21);
    expect(dir('2026-12-17T16:00:00Z', STO.lat, STO.lon).cos).toBeGreaterThan(0.3);
    expect(dir('2026-12-17T10:00:00Z', -33.87, 151.21).cos).toBeLessThan(-0.3);
  });
  test('waning moon in the morning: lit on the left in Stockholm, on the right in Sydney', () => {
    up('2026-12-02T05:00:00Z', STO.lat, STO.lon); up('2026-12-01T22:00:00Z', -33.87, 151.21);
    expect(dir('2026-12-02T05:00:00Z', STO.lat, STO.lon).cos).toBeLessThan(-0.3);
    expect(dir('2026-12-01T22:00:00Z', -33.87, 151.21).cos).toBeGreaterThan(0.3);
  });
  test('a young crescent after sunset in the tropics lies like a bowl: its lit edge faces down toward the buried sun', () => {
    up('2026-12-12T10:30:00Z', 1.35, 103.82);
    expect(dir('2026-12-12T10:30:00Z', 1.35, 103.82).sin).toBeLessThan(-0.5);
  });
  test('is a finite angle everywhere, including the poles', () => {
    for (const [lat, lon] of [[90, 0], [-90, 0], [0, 180], [78, 15]] as const) expect(Number.isFinite(moonLimbDirection(utc('2026-12-12T10:30:00Z'), lat, lon))).toBe(true);
  });
});

// Independent check of moonLimbDirection: the lit edge must point toward the sun. From the sun's and the moon's plain
// altitude/azimuth, the on-screen direction from the moon to the sun is the great-circle bearing at the moon, measured
// from "up" (toward the zenith), turning toward increasing azimuth (to the viewer's right).
describe('moonLimbDirection points at the sun', () => {
  function towardSun(moon: SkyPosition, sun: SkyPosition): number { // counterclockwise from screen-right, y up
    const dAz = sun.azimuth - moon.azimuth;
    const bearing = Math.atan2(Math.sin(dAz) * Math.cos(sun.altitude),
      Math.cos(moon.altitude) * Math.sin(sun.altitude) - Math.sin(moon.altitude) * Math.cos(sun.altitude) * Math.cos(dAz));
    return Math.PI / 2 - bearing;
  }
  const angleBetween = (p: number, q: number): number => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q)));

  test('Pretoria at 13:14 on 2 Dec 2026: sun near the zenith, last-quarter moon on the horizon, lit edge up', () => {
    const when = utc('2026-12-02T11:14:00Z'), lat = -25.75, lon = 28.19;
    const sun = sunPosition(when, lat, lon), moon = moonPosition(when, lat, lon), limb = moonLimbDirection(when, lat, lon);
    expect(deg(sun.altitude)).toBeGreaterThan(70); expect(Math.abs(deg(moon.altitude))).toBeLessThan(5);
    expect(Math.sin(limb)).toBeGreaterThan(0.9); // lit edge points straight up, toward the sun
    expect(deg(angleBetween(limb, towardSun(moon, sun)))).toBeLessThan(5);
  });
  test('agrees within a few degrees for many places and moments (northern, southern, tropics, high latitudes)', () => {
    let checked = 0;
    for (const [lat, lon] of [[59.33, 18.07], [-33.87, 151.21], [1.35, 103.82], [-25.75, 28.19], [40.71, -74.01], [-54.8, -68.3], [64.15, -21.94], [-1.29, 36.82]] as const) {
      for (let i = 0; i < 40; i++) {
        const when = new Date(Date.UTC(2026, 0, 1) + i * 8.3 * 86_400_000 + i * 7 * 3_600_000);
        const sun = sunPosition(when, lat, lon), moon = moonPosition(when, lat, lon);
        if (moon.altitude > 80 * Math.PI / 180) continue; // the bearing is ill-conditioned right at the zenith
        const sep = Math.acos(Math.sin(moon.altitude) * Math.sin(sun.altitude) + Math.cos(moon.altitude) * Math.cos(sun.altitude) * Math.cos(sun.azimuth - moon.azimuth));
        // Near the sun (thin crescent) or opposite it (full moon) the direction to the sun is ill-conditioned: the moon's ~1° parallax
        // swings this check's bearing by several degrees, and the lit edge hardly shows there anyway. Check the phases where it does.
        if (sep < 45 * Math.PI / 180 || sep > 135 * Math.PI / 180) continue;
        expect(deg(angleBetween(moonLimbDirection(when, lat, lon), towardSun(moon, sun))), `${lat},${lon} ${when.toISOString()}`).toBeLessThan(4);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(150);
  });
});

describe('moonDayState: is the moon up for the whole day, down for the whole day, or crossing the horizon?', () => {
  test('a normal day at Kiruna, even one with no moonrise, is mixed (it sets that day)', () => {
    const start = Date.UTC(2026, 11, 1, 23), win = { start, end: start + 86_400_000 }; // Kiruna civil 2 Dec
    expect(moonDayState(67.86, 20.23, win)).toBe('mixed');
  });
  test('near the pole the moon is circumpolar for some days of the month and gone for others', () => {
    const states = new Set<string>();
    for (let i = 0; i < 30; i++) { const start = Date.UTC(2026, 11, 1 + i); states.add(moonDayState(78.22, 15.65, { start, end: start + 86_400_000 })); }
    expect(states.has('up')).toBe(true); expect(states.has('down')).toBe(true); expect(states.has('mixed')).toBe(true);
  });
  test('at the equator it is always mixed', () => {
    for (let i = 0; i < 30; i++) { const start = Date.UTC(2026, 11, 1 + i); expect(moonDayState(0, 20, { start, end: start + 86_400_000 })).toBe('mixed'); }
  });
});
