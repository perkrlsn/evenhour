import { describe, expect, test } from 'vitest';
import { bankLevels, maxHeight, nearBankAlpha, bankCover } from './banks.ts';

describe('bankLevels: the low cloud banks along the horizon', () => {
  test('in fair weather they are low, so the sun and moon stay mostly visible while setting', () => {
    for (const hy of [52, 95, 140, 200]) {
      const { far, near } = bankLevels(hy, 0.2);
      expect(maxHeight(far)).toBeLessThanOrEqual(0.12 * hy + 1e-9); expect(maxHeight(near)).toBeLessThanOrEqual(0.08 * hy + 1e-9);
    }
  });
  test('the near bank (in front of the sun) is lower than the far bank (behind it)', () => {
    const { far, near } = bankLevels(95, 0.2); expect(maxHeight(near)).toBeLessThan(maxHeight(far));
  });
  test('more cloud cover means taller banks (weather will drive this), and clear sky is still non-negative', () => {
    const clear = bankLevels(95, 0), fair = bankLevels(95, 0.2), over = bankLevels(95, 0.9);
    expect(maxHeight(over.far)).toBeGreaterThan(maxHeight(fair.far)); expect(maxHeight(fair.far)).toBeGreaterThan(maxHeight(clear.far));
    for (const b of [clear.far, clear.near]) { expect(b.base).toBeGreaterThan(0); expect(b.amp).toBeGreaterThan(0); }
  });
  test('an overcast sky is allowed to fill much more of the horizon', () => { expect(maxHeight(bankLevels(95, 0.9).far)).toBeGreaterThan(0.18 * 95); });
});

describe('nearBankAlpha: the bank in front of the sun is haze you can see the sun through, not a wall', () => {
  test('in fair weather it is at most about half opaque, so a setting sun glows through it', () => {
    expect(nearBankAlpha(0.2)).toBeLessThanOrEqual(0.55); expect(nearBankAlpha(0)).toBeLessThanOrEqual(0.45);
  });
  test('it thickens with cloud cover and is nearly solid under heavy overcast, never above 1', () => {
    expect(nearBankAlpha(0.5)).toBeGreaterThan(nearBankAlpha(0.2)); expect(nearBankAlpha(0.9)).toBeGreaterThanOrEqual(0.75); expect(nearBankAlpha(1)).toBeLessThanOrEqual(1);
  });
  test('stays a valid alpha for any cover value', () => { for (const c of [-1, 0, 0.5, 1, 2]) { const a = nearBankAlpha(c); expect(a).toBeGreaterThanOrEqual(0); expect(a).toBeLessThanOrEqual(1); } });
});

describe('bankCover', () => {
  test('overcast weather does not make the banks tall again: the cover that drives them is capped low', () => {
    expect(bankCover(1)).toBeLessThanOrEqual(0.3); expect(bankCover(0.1)).toBe(0.1); expect(bankCover(-1)).toBe(0); expect(bankCover(NaN)).toBe(0);
  });
});
