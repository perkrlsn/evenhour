import { describe, expect, test } from 'vitest';
import { contrast, mix } from '../color.ts';
import { textZoneBackgrounds, tonal } from '../palette.ts';
import { NIGHT_MAX, ambientHorizon, ambientSizes, burnInOffset, nextSunLine, nightLevel, nightText } from './view.ts';

const D = Math.PI / 180;

describe('sizes', () => {
  test('everything fits under the horizon and across the screen', () => {
    for (const [w, h] of [[320, 568], [373, 750], [844, 390], [1024, 768], [1400, 800], [1920, 1080], [3424, 1228], [3840, 2160]] as const) {
      const s = ambientSizes(w, h), at = `${w}x${h}`;
      expect(s.gap + s.clock * 1.4 + s.line * 5, at).toBeLessThanOrEqual((1 - ambientHorizon(h)) * h - 8);
      expect(s.clock * 4, at).toBeLessThanOrEqual(w * 0.9); expect(s.line, at).toBeGreaterThanOrEqual(16);
      expect(s.clock % 8, at).toBe(0); expect(s.line % 8, at).toBe(0);
      if (h >= 750) expect(s.clock, at).toBeGreaterThanOrEqual(64);
      if (h >= 750 && w >= 1000) expect(s.line, at).toBeGreaterThanOrEqual(24); // read from across a room
    }
  });
});

describe('the next sunrise or sunset', () => {
  const line = (iso: string, lat = 59.33, lon = 18.07) => nextSunLine(new Date(iso), lat, lon, 'Europe/Stockholm');
  test('whichever comes next, tomorrow if need be', () => {
    expect(line('2026-12-04T05:00:00Z')).toMatch(/^Sunrise 08:\d\d$/);
    expect(line('2026-12-04T11:00:00Z')).toMatch(/^Sunset 1[45]:\d\d$/);
    expect(line('2026-12-04T20:00:00Z')).toMatch(/^Sunrise 08:\d\d$/);
  });
  test('nothing in the polar night', () => { expect(line('2026-12-21T11:00:00Z', 67.86, 20.23)).toBe(''); });
});

describe('night', () => {
  test('dims gradually as the sun goes under', () => {
    expect([5, 0].map(a => nightLevel(a * D))).toEqual([0, 0]); expect([-6, -30].map(a => nightLevel(a * D))).toEqual([1, 1]);
    expect(nightLevel(-3 * D)).toBeGreaterThan(0); expect(nightLevel(-3 * D)).toBeLessThan(1);
    let prev = 0; for (let a = 2; a >= -10; a -= 0.25) { expect(nightLevel(a * D)).toBeGreaterThanOrEqual(prev); prev = nightLevel(a * D); }
  });
  test('the dimmed text stays AAA over the darkened water', () => {
    for (let alt = -30; alt <= 60; alt += 3) for (const level of [0, 0.5, 1]) {
      const t = tonal(alt * D), c = nightText(t, 0.2, level);
      for (const b of textZoneBackgrounds(t, 0.2)) for (const text of [c.fg, c.dim]) expect(contrast(text, mix(b, '#000000', level * NIGHT_MAX)), `alt ${alt} level ${level}`).toBeGreaterThanOrEqual(7);
    }
  }, 30_000);
  test('and is darker than by day', () => { const t = tonal(-30 * D); expect(contrast(nightText(t, 0.2, 1).fg, '#000000')).toBeLessThan(contrast(nightText(t, 0.2, 0).fg, '#000000')); });
});

describe('burn-in movement', () => {
  const M = 60_000;
  test('small, still for five minutes, then somewhere else', () => {
    for (let i = 0; i < 100; i++) { const o = burnInOffset(i * 5 * M); expect(Math.abs(o.x)).toBeLessThanOrEqual(8); expect(Math.abs(o.y)).toBeLessThanOrEqual(8); }
    expect(burnInOffset(0)).toEqual(burnInOffset(5 * M - 1)); expect(burnInOffset(0)).not.toEqual(burnInOffset(5 * M));
    expect(new Set(Array.from({ length: 12 }, (_, i) => JSON.stringify(burnInOffset(i * 5 * M)))).size).toBeGreaterThanOrEqual(4);
  });
});
