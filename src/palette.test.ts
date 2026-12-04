import { describe, expect, test } from 'vitest';
import { contrast, luminance, parse } from './color.ts';
import { DIM_MIN, horizonColor, moonVisibility, readySea, seaColor, skyAt, skyColor, textPalette, textZoneBackgrounds, tonal } from './palette.ts';

const D = Math.PI / 180;

describe('tonal', () => {
  test('top and horizon follow the existing time-of-day ramps', () => {
    for (const a of [-30, -8, -1, 0, 5, 20, 60]) { expect(tonal(a * D).top).toBe(skyColor(a * D)); expect(tonal(a * D).horizon).toBe(horizonColor(a * D)); }
  });
  test('the sun colour goes from pale yellow at noon to deep red at the horizon', () => {
    expect(luminance(tonal(60 * D).sun)).toBeGreaterThan(luminance(tonal(0 * D).sun));
    const [r, g] = [1, 3].map(i => parseInt(tonal(0 * D).sun.slice(i, i + 2), 16)); expect(r).toBeGreaterThan(g + 40); // orange/red, not yellow
  });
  test('cloud tints shift with the time of day (light by day, coral at sunset, dark at night)', () => {
    expect(luminance(tonal(40 * D).farTint)).toBeGreaterThan(luminance(tonal(0.5 * D).farTint));
    expect(luminance(tonal(0.5 * D).farTint)).toBeGreaterThan(luminance(tonal(-30 * D).farTint));
  });
});

describe('sea', () => {
  const t = tonal(0.5 * D);
  test('a smooth gradient from the horizon down', () => { expect(seaColor(t, 0)).toBe(t.waterTop); expect(seaColor(t, 1)).toBe(t.waterBottom); });
  test('is untouched at the horizon and eased into an AAA-reachable tone by where the text starts', () => {
    expect(readySea(t, 0, 0.4)).toBe(seaColor(t, 0));
    for (const f of [0.4, 0.7, 1]) expect(Math.max(contrast(readySea(t, f, 0.4), '#000000'), contrast(readySea(t, f, 0.4), '#ffffff'))).toBeGreaterThanOrEqual(8);
  });
});

describe('text colours are AAA over everything that can be behind them', () => {
  test('fg, dim and icon colours, at every sun altitude, for several text positions', () => {
    let worstFg = 99, worstDim = 99;
    for (let alt = -30; alt <= 60; alt += 1) for (const textFrac of [0.2, 0.4, 0.6]) {
      const t = tonal(alt * D), p = textPalette(t, textFrac), bgs = textZoneBackgrounds(t, textFrac);
      for (const b of bgs) { worstFg = Math.min(worstFg, contrast(p.fg, b)); worstDim = Math.min(worstDim, contrast(p.dim, b)); }
    }
    expect(worstFg).toBeGreaterThanOrEqual(7); expect(worstDim).toBeGreaterThanOrEqual(7);
  });
  test('dim text is dimmer than the main text (never brighter), on the same side', () => {
    for (const alt of [-30, -5, 0.5, 5, 40]) {
      const t = tonal(alt * D), p = textPalette(t, 0.4), bgs = textZoneBackgrounds(t, 0.4);
      expect(contrast(p.dim, bgs[0]!)).toBeLessThanOrEqual(contrast(p.fg, bgs[0]!) + 1e-6);
    }
  });
  test('the text has the scene hue, not plain black or white, when it can', () => {
    const p = textPalette(tonal(0.5 * D), 0.4);
    expect(p.fg).not.toBe('#000000'); expect(p.fg).not.toBe('#ffffff');
  });
  test('the text is light all day', () => { for (let alt = -30; alt <= 60; alt += 3) expect(luminance(textPalette(tonal(alt * D), 0.4).fg), `alt ${alt}`).toBeGreaterThan(0.6); });
  test('dim text has a safety margin above AAA, because real pixels differ a little from the sampled ones', () => {
    expect(DIM_MIN).toBeGreaterThanOrEqual(7.3);
    for (let alt = -30; alt <= 60; alt += 3) {
      const t = tonal(alt * D), p = textPalette(t, 0.3);
      for (const b of textZoneBackgrounds(t, 0.3)) expect(contrast(p.dim, b), `alt ${alt}`).toBeGreaterThanOrEqual(7.3 - 1e-6);
    }
  });
  test('the icon reaches 4.5:1 against the sky it sits on in normal layouts, and 3:1 (the WCAG bar for icons) even when its corner spans a tall slice of changing sky', () => {
    for (const [cornerFrac, need] of [[0.1, 4.5], [0.2, 4.5], [0.35, 3]] as const) for (let alt = -30; alt <= 60; alt += 3) {
      const t = tonal(alt * D), icon = textPalette(t, 0.4, cornerFrac).icon;
      for (let k = 0; k <= 8; k++) expect(contrast(icon, skyAt(t, cornerFrac * k / 8)), `alt ${alt} corner ${cornerFrac} k ${k}`).toBeGreaterThanOrEqual(need);
    }
  });
});

describe('moonVisibility: the moon in daylight is a pale ghost', () => {
  const D = Math.PI / 180;
  test('solid at night, faint in full daylight with its dark side almost gone', () => {
    expect(moonVisibility(-30 * D)).toEqual({ lit: 1, dark: 1 });
    const noon = moonVisibility(50 * D); expect(noon.lit).toBeLessThanOrEqual(0.55); expect(noon.lit).toBeGreaterThan(0.3); expect(noon.dark).toBeLessThanOrEqual(0.15);
  });
  test('fades smoothly and never brightens as the sun climbs', () => {
    let prev = moonVisibility(-30 * D);
    for (let a = -30; a <= 60; a += 1) { const v = moonVisibility(a * D); expect(v.lit).toBeLessThanOrEqual(prev.lit + 1e-9); expect(v.dark).toBeLessThanOrEqual(prev.dark + 1e-9); expect(prev.lit - v.lit).toBeLessThan(0.08); prev = v; }
  });
  test('twilight sits between the two, and garbage input is harmless', () => {
    const tw = moonVisibility(2 * D); expect(tw.lit).toBeLessThan(1); expect(tw.lit).toBeGreaterThan(moonVisibility(50 * D).lit);
    expect(moonVisibility(NaN)).toEqual({ lit: 1, dark: 1 });
  });
});

describe('nothing jumps as the sun moves', () => {
  const step = (a: string, b: string): number => Math.max(...parse(a).map((v, i) => Math.abs(v - parse(b)[i]!)));
  test('text and water change by a few shades at a time, at any height of the sun', () => {
    for (const textFrac of [0.05, 0.3, 0.6]) for (let alt = -20; alt < 40; alt += 0.1) {
      const at = (a: number): string[] => { const t = tonal(a * D), p = textPalette(t, textFrac); return [p.fg, p.dim, ...[0, 0.1, 0.4, 0.7, 1].map(f => readySea(t, f, textFrac))]; };
      const now = at(alt), next = at(alt + 0.1);
      now.forEach((c, i) => expect(step(c, next[i]!), `alt ${alt} colour ${i}`).toBeLessThanOrEqual(6));
    }
  }, 60_000);
  test('the water lights up gradually with the sun, and stays blue by day', () => {
    const water = (alt: number): string => readySea(tonal(alt * D), 0.4, 0.3);
    let prev = 0; for (const alt of [-20, 5, 12, 30]) { const l = luminance(water(alt)); expect(l, `alt ${alt}`).toBeGreaterThanOrEqual(prev); prev = l; }
    expect(luminance(water(30))).toBeGreaterThan(luminance(water(-20)) * 2);
    const [r, , b] = parse(water(30)); expect(b).toBeGreaterThan(r * 2.5);
  });
});
