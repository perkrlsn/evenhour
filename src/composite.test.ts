import { describe, expect, test } from 'vitest';
import { contrast, mix } from './color.ts';
import { BLACK_DROP, REFLECTION_TAIL, SHIMMER_MAX, WHITE_LIFT } from './limits.ts';
import { readySea, textPalette, tonal } from './palette.ts';
import { reflectionAlpha } from './reflection.ts';

const D = Math.PI / 180;

describe('the layers behind the text, composited exactly as drawScene paints them', () => {
  test('the caps are defined together and cannot add up to more than the lift the contrast is checked against', () => {
    expect(SHIMMER_MAX + REFLECTION_TAIL * (1 - SHIMMER_MAX)).toBeLessThanOrEqual(WHITE_LIFT + 1e-9); // shimmer under a reflection, stacked
    expect(BLACK_DROP).toBeGreaterThan(0);
  });

  test('text stays AAA on every stacked combination (shimmer at its peak under a reflection), at the real text positions, all through the day and night', () => {
    // Real layouts put the readout very close under the horizon: textFrac is about 0.02 to 0.07, not the 0.2 to 0.6 other tests use.
    let worstFg = 99, worstDim = 99;
    for (let alt = -30; alt <= 60; alt += 3) for (const textFrac of [0.02, 0.03, 0.047, 0.062, 0.1, 0.2, 0.4]) {
      const t = tonal(alt * D), p = textPalette(t, textFrac);
      for (let f = textFrac; f <= 1.0001; f += (1 - textFrac) / 12) {
        const sea = readySea(t, Math.min(1, f), textFrac), shimmer = SHIMMER_MAX * (1 - Math.min(1, f) * 0.5);
        const r = reflectionAlpha(Math.min(1, f), textFrac, 1);
        for (const refl of [t.sun, '#eef0ff', '#ffffff']) {
          const stacked = mix(mix(sea, '#ffffff', shimmer), refl, r), reflOnly = mix(sea, refl, r), shimmerOnly = mix(sea, '#ffffff', shimmer);
          for (const bg of [stacked, reflOnly, shimmerOnly, mix(sea, '#000000', BLACK_DROP)]) { worstFg = Math.min(worstFg, contrast(p.fg, bg)); worstDim = Math.min(worstDim, contrast(p.dim, bg)); }
        }
      }
    }
    expect(worstFg).toBeGreaterThanOrEqual(7); expect(worstDim).toBeGreaterThanOrEqual(7);
  });
});
