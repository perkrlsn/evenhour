import { describe, expect, test } from 'vitest';
import { shouldCycle } from './cycle.ts';

const ready = { ambient: true, count: 2, sinceSwitchMs: 60_000, sinceTouchMs: 300_000, hidden: false };
describe('shouldCycle', () => {
  test('a minute on each place, in ambient mode, with two or more places, after five untouched minutes', () => { expect(shouldCycle(ready)).toBe(true); expect(shouldCycle({ ...ready, count: 6 })).toBe(true); });
  test('never otherwise', () => {
    for (const o of [{ ambient: false }, { count: 1 }, { count: 0 }, { sinceSwitchMs: 59_999 }, { sinceTouchMs: 299_999 }, { hidden: true }]) expect(shouldCycle({ ...ready, ...o }), JSON.stringify(o)).toBe(false);
  });
});
