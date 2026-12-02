import { describe, expect, test } from 'vitest';
import { REFLECTION_TAIL } from './limits.ts';
import { reflectionAlpha } from './reflection.ts';

describe('reflectionAlpha: the body\'s reflection fades out before the text and stays under the tail cap behind it', () => {
  test('strong at the horizon, gone as a column by the time the text starts', () => {
    expect(reflectionAlpha(0, 0.3, 1)).toBeGreaterThan(0.7);
    expect(reflectionAlpha(0.3, 0.3, 1)).toBeLessThanOrEqual(REFLECTION_TAIL);
  });
  test('behind the text it is never above the tail cap x strength, in any layout (including when the text starts right under the horizon)', () => {
    for (const textFrac of [0.02, 0.04, 0.08, 0.15, 0.3, 0.6, 0.9]) for (let f = textFrac; f <= 1; f += 0.01)
      expect(reflectionAlpha(f, textFrac, 1), `textFrac ${textFrac} f ${f}`).toBeLessThanOrEqual(REFLECTION_TAIL + 1e-9);
  });
  test('scales with strength and is never negative', () => {
    expect(reflectionAlpha(0.01, 0.3, 0.8)).toBeCloseTo(0.8 * reflectionAlpha(0.01, 0.3, 1), 9);
    for (let f = 0; f <= 1; f += 0.05) expect(reflectionAlpha(f, 0.3, 1)).toBeGreaterThanOrEqual(0);
  });
  test('is monotonically non-increasing down the sea', () => {
    let prev = Infinity; for (let f = 0; f <= 1; f += 0.01) { const a = reflectionAlpha(f, 0.3, 1); expect(a).toBeLessThanOrEqual(prev + 1e-12); prev = a; }
  });
});
