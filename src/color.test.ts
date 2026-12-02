import { describe, expect, test } from 'vitest';
import { aaaReady, aaaReadyFor, contrast, lowestReadable, luminance, mix, readableOn } from './color.ts';

describe('luminance and contrast (WCAG 2.x)', () => {
  test('black, white and a known mid grey', () => {
    expect(luminance('#000000')).toBe(0); expect(luminance('#ffffff')).toBeCloseTo(1, 5); expect(luminance('#777777')).toBeCloseTo(0.184, 2);
  });
  test('the well-known ratios', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 3);
    expect(contrast('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 1);   // the classic AA-passing grey on white
    expect(contrast('#ffffff', '#767676')).toBe(contrast('#767676', '#ffffff')); // symmetric
  });
});

describe('mix', () => { test('interpolates channels', () => { expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080'); expect(mix('#102030', '#102030', 0.7)).toBe('#102030'); }); });

describe('aaaReady: nudge a background until black or white text can reach the ratio', () => {
  test('leaves backgrounds that already work', () => {
    expect(aaaReady('#0b1026')).toBe('#0b1026'); expect(aaaReady('#f4f8ff')).toBe('#f4f8ff');
  });
  test('a mid-tone background (where neither black nor white reaches 7:1) is moved to the nearest workable side', () => {
    for (const bg of ['#d8705a', '#4f86d0', '#808080', '#8a4f7a', '#3f86df']) {
      expect(Math.max(contrast(bg, '#000000'), contrast(bg, '#ffffff')), `${bg} before`).toBeLessThan(7);
      const fixed = aaaReady(bg);
      expect(Math.max(contrast(fixed, '#000000'), contrast(fixed, '#ffffff')), `${bg} after`).toBeGreaterThanOrEqual(7);
    }
  });
  test('moves by the least amount (a near-workable colour barely changes)', () => {
    const a = aaaReady('#6a6a6a'), b = '#6a6a6a';
    expect(contrast(a, b)).toBeLessThan(1.6);
  });
  test('honours a stricter minimum', () => {
    const fixed = aaaReady('#6a6a6a', 9); expect(Math.max(contrast(fixed, '#000000'), contrast(fixed, '#ffffff'))).toBeGreaterThanOrEqual(9);
  });
});

describe('aaaReadyFor: backgrounds that are not flat', () => {
  const shimmer = (c: string): string[] => [c, mix(c, '#ffffff', 0.12), mix(c, '#000000', 0.12)];
  test('every variant of the result can carry white text, or every one can carry black', () => {
    for (const bg of ['#0b1026', '#1a2150', '#4f86c8', '#d8705a', '#a6d2f3', '#6a6a6a']) {
      const fixed = aaaReadyFor(bg, shimmer), vs = shimmer(fixed);
      expect(vs.every(v => contrast(v, '#ffffff') >= 7) || vs.every(v => contrast(v, '#000000') >= 7), bg).toBe(true);
    }
  });
  test('needs a bigger push than a flat background does, because the variants must also pass', () => {
    const bg = '#4a4a5a'; // fine flat, but the lightened shimmer variant would not carry white text
    expect(aaaReady(bg)).toBe(bg); expect(aaaReadyFor(bg, shimmer)).not.toBe(bg);
  });
});

describe('aaaReadyFor with a forced side', () => {
  test("'dark' always pushes darker (white text), 'light' always lighter (black text), even where the other side is nearer", () => {
    const bg = '#6a6a6a'; // mid grey: the darker side is nearer (see aaaReady)
    const dark = aaaReadyFor(bg, c => [c], 7, 'dark'), light = aaaReadyFor(bg, c => [c], 7, 'light');
    expect(contrast(dark, '#ffffff')).toBeGreaterThanOrEqual(7); expect(luminance(dark)).toBeLessThan(luminance(bg));
    expect(contrast(light, '#000000')).toBeGreaterThanOrEqual(7); expect(luminance(light)).toBeGreaterThan(luminance(bg));
  });
  test('a background already fine for that side is returned unchanged', () => {
    expect(aaaReadyFor('#0b1026', c => [c], 7, 'dark')).toBe('#0b1026'); expect(aaaReadyFor('#f4f8ff', c => [c], 7, 'light')).toBe('#f4f8ff');
  });
});

describe('readableOn: the scene-tinted colour that reaches the ratio against every background', () => {
  test('on a dark background it lightens the tint, and keeps the hue', () => {
    const fg = readableOn(['#0b1026', '#141a3a'], '#8a4f7a');
    expect(contrast(fg, '#0b1026')).toBeGreaterThanOrEqual(7); expect(contrast(fg, '#141a3a')).toBeGreaterThanOrEqual(7);
    expect(luminance(fg)).toBeGreaterThan(luminance('#8a4f7a'));
    const [r, g, b] = [1, 3, 5].map(i => parseInt(fg.slice(i, i + 2), 16)); expect(r).toBeGreaterThan(g); expect(b).toBeGreaterThan(g); // still purple-ish
  });
  test('on a light background it darkens the tint', () => {
    const fg = readableOn(['#e8f1fb'], '#4f86d0');
    expect(contrast(fg, '#e8f1fb')).toBeGreaterThanOrEqual(7); expect(luminance(fg)).toBeLessThan(luminance('#4f86d0'));
  });
  test('every one of several backgrounds is satisfied (worst case wins)', () => {
    const bgs = ['#0a0e22', '#1a2150', '#242b63'], fg = readableOn(bgs, '#5a6cc0');
    for (const b of bgs) expect(contrast(fg, b)).toBeGreaterThanOrEqual(7);
  });
  test('uses the smallest shift that works (a tint that already passes is returned unchanged)', () => {
    expect(readableOn(['#000000'], '#e0e0ff')).toBe('#e0e0ff');
  });
});

describe('lowestReadable: the dimmest colour that still reaches the ratio', () => {
  test('is between the background and the full-strength colour, and still passes', () => {
    const bgs = ['#0b1026', '#141a3a'], fg = readableOn(bgs, '#aab0d6'), dim = lowestReadable(fg, bgs);
    for (const b of bgs) expect(contrast(dim, b)).toBeGreaterThanOrEqual(7);
    expect(contrast(dim, '#0b1026')).toBeLessThanOrEqual(contrast(fg, '#0b1026') + 1e-9);
  });
  test('when the full-strength colour only just passes, dim equals it', () => {
    const bgs = ['#101010'], fg = readableOn(bgs, '#303030'), dim = lowestReadable(fg, bgs);
    expect(Math.abs(contrast(dim, bgs[0]!) - contrast(fg, bgs[0]!))).toBeLessThan(0.3);
  });
});
