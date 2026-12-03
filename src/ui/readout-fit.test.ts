import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { horizonFraction } from '../scene.ts';

const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');

/** The big-screen text tiers: each `(min-width) and (min-height)` block and the sizes it sets. */
const tiers = [...css.matchAll(/@media \(min-width: (\d+)px\) and \(min-height: (\d+)px\) \{ :root \{([^}]*)\}/g)].map(m => ({
  minHeight: Number(m[2]),
  size: (name: string): number => Number(new RegExp(`--${name}:\\s*(\\d+)px`).exec(m[3]!)?.[1] ?? (name === 'icon' ? 22 : 16))
}));

describe('the readout fits under the horizon', () => {
  test('there are big-screen tiers to check', () => { expect(tiers.length).toBeGreaterThanOrEqual(3); });
  test.each(tiers)('at the shortest window of the tier starting at $minHeight px', ({ minHeight, size }) => {
    const place = size('t-place'), clock = size('t-clock'), time = size('t-time');
    const height = size('gap')
      + 1.5 * place                                        // place line
      + 1.4 * clock                                        // clock and its margin
      + 1.5 * 0.8 * place                                  // date
      + 0.7 * time + 1.5 * size('t-label') + 1.65 * time   // the four times
      + 0.8 * time + 2.2 * size('t-prose');                // moon phase line
    expect(height).toBeLessThanOrEqual(minHeight * (1 - horizonFraction(minHeight)));
  });
});
