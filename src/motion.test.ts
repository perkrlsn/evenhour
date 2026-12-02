import { describe, expect, test } from 'vitest';
import { driftPx, periodicNoise, shimmerAlpha, twinkle, wobble } from './motion.ts';

describe('periodicNoise', () => {
  test('stays within 0..1, is deterministic, and differs between seeds', () => {
    for (let x = 0; x < 200; x += 0.7) { const v = periodicNoise(x, 64, 3); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    expect(periodicNoise(10, 64, 3)).toBe(periodicNoise(10, 64, 3)); expect(periodicNoise(10, 64, 3)).not.toBe(periodicNoise(10, 64, 4));
  });
  test('repeats exactly every `period`, so a scrolling layer wraps without a seam', () => {
    for (const period of [20, 64, 150]) for (let x = 0; x < period; x += 3) expect(periodicNoise(x + period, period, 5)).toBeCloseTo(periodicNoise(x, period, 5), 9);
  });
  test('is smooth: neighbouring columns do not jump', () => {
    for (let x = 0; x < 100; x++) expect(Math.abs(periodicNoise(x + 1, 100, 7) - periodicNoise(x, 100, 7))).toBeLessThan(0.35);
  });
  test('has real variety (not nearly flat)', () => {
    const vs = Array.from({ length: 100 }, (_, x) => periodicNoise(x, 100, 9)); expect(Math.max(...vs) - Math.min(...vs)).toBeGreaterThan(0.5);
  });
});

describe('driftPx: whole-pixel steps, wrapping', () => {
  test('starts at 0, moves in whole pixels at the given speed, and wraps', () => {
    expect(driftPx(0, 0.5, 100)).toBe(0); expect(driftPx(1.9, 0.5, 100)).toBe(0); expect(driftPx(2, 0.5, 100)).toBe(1); expect(driftPx(10, 0.5, 100)).toBe(5);
    expect(driftPx(200, 0.5, 100)).toBe(0); expect(driftPx(210, 0.5, 100)).toBe(5);
  });
  test('is always an integer in [0, wrap), even for negative time', () => {
    for (let t = -50; t < 500; t += 7.3) { const d = driftPx(t, 0.8, 37); expect(Number.isInteger(d)).toBe(true); expect(d).toBeGreaterThanOrEqual(0); expect(d).toBeLessThan(37); }
  });
});

describe('twinkle: stars breathe, they do not blink', () => {
  test('brightness stays between 55% and 100%, in a few discrete steps', () => {
    const seen = new Set<number>();
    for (let t = 0; t < 60; t += 0.1) { const v = twinkle(t, 0.3, 6); expect(v).toBeGreaterThanOrEqual(0.55 - 1e-9); expect(v).toBeLessThanOrEqual(1 + 1e-9); seen.add(Math.round(v * 1000)); }
    expect(seen.size).toBeGreaterThanOrEqual(3); expect(seen.size).toBeLessThanOrEqual(5);
  });
  test('is periodic and varies with phase, so stars are out of step with each other', () => {
    expect(twinkle(2, 0.1, 6)).toBe(twinkle(8, 0.1, 6));
    const vals = new Set([0, 0.2, 0.4, 0.6, 0.8].map(ph => twinkle(1.5, ph, 6))); expect(vals.size).toBeGreaterThan(1);
  });
  test('changes slowly: no star jumps from dimmest to brightest within half a second', () => {
    for (let t = 0; t < 30; t += 0.25) expect(Math.abs(twinkle(t + 0.5, 0.2, 7) - twinkle(t, 0.2, 7))).toBeLessThan(0.45);
  });
});

describe('shimmerAlpha: never brighter than its maximum (the text contrast is checked against that maximum)', () => {
  test('always within [35% of max, max]', () => {
    for (const max of [0.12, 0.06]) for (let t = 0; t < 120; t += 0.37) for (const ph of [0, 0.25, 0.5, 0.9]) {
      const a = shimmerAlpha(t, ph, 8, max); expect(a).toBeLessThanOrEqual(max + 1e-12); expect(a).toBeGreaterThanOrEqual(0.35 * max - 1e-12);
    }
  });
  test('actually moves over time', () => {
    const vs = new Set(Array.from({ length: 40 }, (_, i) => shimmerAlpha(i * 0.5, 0.2, 8, 0.12).toFixed(5))); expect(vs.size).toBeGreaterThan(2);
  });
});

describe('wobble: the reflection sways a pixel or two', () => {
  test('an integer within ±2 px at any depth', () => {
    for (let t = 0; t < 120; t += 0.3) for (let y = 0; y < 60; y += 5) for (const d of [0, 0.5, 1]) { const w = wobble(t, y, d); expect(Number.isInteger(w)).toBe(true); expect(Math.abs(w)).toBeLessThanOrEqual(2); }
  });
  test('sways more with depth, and slowly (no more than 1 px per quarter second)', () => {
    let near = 0, far = 0; for (let t = 0; t < 60; t += 0.25) { near = Math.max(near, Math.abs(wobble(t, 10, 0.05))); far = Math.max(far, Math.abs(wobble(t, 10, 1))); }
    expect(far).toBeGreaterThanOrEqual(near); expect(far).toBeGreaterThanOrEqual(2);
    for (let t = 0; t < 60; t += 0.25) expect(Math.abs(wobble(t + 0.25, 12, 1) - wobble(t, 12, 1))).toBeLessThanOrEqual(1);
  });
});
