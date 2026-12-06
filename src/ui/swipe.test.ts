import { describe, expect, test } from 'vitest';
import { isPlaceSwipe } from './swipe.ts';

describe('isPlaceSwipe', () => {
  test('a leftward swipe goes to the next place, a rightward one to the previous', () => { expect(isPlaceSwipe(-60, 10)).toBe(1); expect(isPlaceSwipe(60, -5)).toBe(-1); });
  test('short, steep or vertical movements are not swipes', () => { for (const [dx, dy] of [[47, 0], [-47, 0], [60, 50], [-60, 45], [0, 80], [0, 0]] as const) expect(isPlaceSwipe(dx, dy), `${dx},${dy}`).toBe(0); });
});
