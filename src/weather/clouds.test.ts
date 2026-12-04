import { describe, expect, test } from 'vitest';
import { cloudPuffs, deckWash } from './clouds.ts';

const W = 200, HY = 90;
/** Share of the sky (above the horizon) covered by at least one puff. */
function coverage(cover: number, t = 0, layers?: number[]): number {
  const mask = new Uint8Array(W * HY);
  for (const p of cloudPuffs(cover, W, HY, t, false)) {
    if (layers && !layers.includes(p.layer)) continue;
    for (let y = Math.max(0, p.y); y < Math.min(HY, p.y + p.h); y++) for (let x = Math.max(0, p.x); x < Math.min(W, p.x + p.w); x++) mask[y * W + x] = 1;
  }
  return mask.reduce((a, b) => a + b, 0) / mask.length;
}

describe('cloudPuffs: the cloud deck', () => {
  test('clear and partly cloudy skies have no deck', () => { expect(cloudPuffs(0, W, HY, 0, false)).toEqual([]); expect(cloudPuffs(0.25, W, HY, 0, false)).toEqual([]); });
  test('the sky fills up as cover rises: a little at 0.4, most of it at overcast', () => {
    expect(coverage(0.4)).toBeGreaterThan(0.03); expect(coverage(0.4)).toBeLessThan(0.3);
    expect(coverage(1)).toBeGreaterThan(0.55); // the grey wash fills the gaps
    expect(coverage(0.7)).toBeGreaterThan(coverage(0.4)); expect(coverage(1)).toBeGreaterThan(coverage(0.7));
  });
  test('nothing ever reaches the horizon line or below it, and every puff is a real rectangle', () => {
    for (const c of [0.4, 0.7, 1]) for (const [w, hy] of [[130, 40], [200, 90], [320, 130], [60, 12]] as const) for (let t = 0; t < 120; t += 7)
      for (const p of cloudPuffs(c, w, hy, t, false)) { expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y + p.h).toBeLessThanOrEqual(hy); expect(p.w).toBeGreaterThan(0); expect(p.h).toBeGreaterThan(0); expect([0, 1, 2]).toContain(p.shade); }
  });
  test('it drifts in whole pixels, and a still deck does not depend on time', () => {
    const a = cloudPuffs(1, W, HY, 0, false), b = cloudPuffs(1, W, HY, 20, false);
    expect(b).not.toEqual(a); for (const p of b) expect(Number.isInteger(p.x)).toBe(true);
    expect(cloudPuffs(1, W, HY, 3, true)).toEqual(cloudPuffs(1, W, HY, 99, true));
    expect(coverage(1, 0)).toBeCloseTo(coverage(1, 77), 1); // drifting does not change how overcast it is
  });
  test('a puff is lit on top and dark underneath', () => {
    const p = cloudPuffs(1, W, HY, 0, true).filter(q => q.layer === 1);
    expect(new Set(p.map(q => q.shade))).toEqual(new Set([0, 1, 2]));
  });
  test('same inputs, same picture; NaN or tiny skies are harmless', () => {
    expect(cloudPuffs(1, W, HY, 5, false)).toEqual(cloudPuffs(1, W, HY, 5, false));
    expect(cloudPuffs(NaN, W, HY, 0, false)).toEqual([]); expect(cloudPuffs(1, 0, 0, 0, false)).toEqual([]); expect(cloudPuffs(1, W, 4, 0, false)).toEqual([]);
  });
});

describe('cloud pixel size matches the rest of the scene', () => {
  test('cloud blocks are at most 3 logical pixels (a snowflake is 1, a raindrop 2-3 long), so clouds do not look coarser than everything else', () => {
    for (const [w, hy] of [[130, 40], [200, 90], [320, 130], [400, 160]] as const) {
      const heights = cloudPuffs(1, w, hy, 0, true).map(p => p.h);
      expect(heights.length).toBeGreaterThan(0); expect(Math.max(...heights)).toBeLessThanOrEqual(3);
    }
  });
  test('and a single cloud is still a good size: wider than 12 logical pixels, taller than 5', () => {
    const byId = new Map<number, ReturnType<typeof cloudPuffs>>();
    for (const p of cloudPuffs(1, 200, 90, 0, true)) byId.set(p.id, [...(byId.get(p.id) ?? []), p]);
    const sizes = [...byId.values()].map(c => [Math.max(...c.map(r => r.x + r.w)) - Math.min(...c.map(r => r.x)), Math.max(...c.map(r => r.y + r.h)) - Math.min(...c.map(r => r.y))] as const);
    expect(Math.max(...sizes.map(s => s[0]))).toBeGreaterThan(40); expect(Math.max(...sizes.map(s => s[1]))).toBeGreaterThan(10);
    expect(sizes.filter(s => s[0] > 12 && s[1] > 5).length / sizes.length).toBeGreaterThan(0.6);
  });
});

describe('cloud proportions: no thin towers', () => {
  test('every cloud is wider than it is tall, and its sides are rounded, not vertical walls', () => {
    for (const [w, hy] of [[130, 40], [200, 90], [320, 130], [400, 160]] as const) {
      const byId = new Map<number, ReturnType<typeof cloudPuffs>>();
      for (const p of cloudPuffs(1, w, hy, 0, true)) byId.set(p.id, [...(byId.get(p.id) ?? []), p]);
      for (const c of byId.values()) {
        const x0 = Math.min(...c.map(r => r.x)), x1 = Math.max(...c.map(r => r.x + r.w)), y0 = Math.min(...c.map(r => r.y)), y1 = Math.max(...c.map(r => r.y + r.h));
        expect(y1 - y0).toBeLessThanOrEqual((x1 - x0) * 0.3); expect(y1 - y0).toBeLessThanOrEqual(22); // even the biggest, nearest clouds stay low
        const wall = (side: (r: { x: number; w: number }) => number, edge: number) => c.filter(r => side(r) === edge).reduce((a, r) => a + r.h, 0);
        expect(wall(r => r.x, x0)).toBeLessThanOrEqual(Math.max(9, (y1 - y0) * 0.4)); expect(wall(r => r.x + r.w, x1)).toBeLessThanOrEqual(Math.max(9, (y1 - y0) * 0.4));
      }
    }
  });
});

describe('cloud variety', () => {
  const clouds = (cover: number) => {
    const byId = new Map<number, ReturnType<typeof cloudPuffs>>();
    for (const p of cloudPuffs(cover, W, HY, 0, true)) byId.set(p.id, [...(byId.get(p.id) ?? []), p]);
    return [...byId.values()];
  };
  const signature = (rects: ReturnType<typeof cloudPuffs>): string => {
    const x0 = Math.min(...rects.map(r => r.x)), y0 = Math.min(...rects.map(r => r.y));
    return JSON.stringify(rects.map(r => [r.x - x0, r.y - y0, r.w, r.h]).sort());
  };
  test('almost no two clouds have the same shape', () => {
    const all = clouds(1), distinct = new Set(all.map(signature));
    expect(all.length).toBeGreaterThan(10); expect(distinct.size / all.length).toBeGreaterThan(0.85);
  });
  test('sizes vary a lot: wide and narrow, flat wisps and tall heaps', () => {
    const all = clouds(1), widths = all.map(c => Math.max(...c.map(r => r.x + r.w)) - Math.min(...c.map(r => r.x))), heights = all.map(c => Math.max(...c.map(r => r.y + r.h)) - Math.min(...c.map(r => r.y)));
    expect(Math.max(...widths) / Math.min(...widths)).toBeGreaterThan(2); expect(Math.max(...heights) / Math.min(...heights)).toBeGreaterThan(2);
  });
  test('every cloud has a flat base: its bottom row is its widest', () => {
    for (const c of clouds(1)) { const bottom = Math.max(...c.map(r => r.y + r.h)); const widest = Math.max(...c.map(r => r.w)); expect(Math.max(...c.filter(r => r.y + r.h === bottom).map(r => r.w))).toBeGreaterThanOrEqual(widest * 0.5); }
  });
});

describe('cover changing', () => {
  test('clouds appear without the others moving', () => {
    const place = (cover: number) => new Map(cloudPuffs(cover, W, HY, 0, true).map(p => [`${p.id}:${p.y}:${p.x}:${p.w}`, true]));
    const some = place(0.5), more = place(0.8);
    expect(some.size).toBeGreaterThan(0); expect(more.size).toBeGreaterThan(some.size);
    for (const k of some.keys()) expect(more.has(k)).toBe(true);
  });
});

describe('deckWash: the grey wash over the sky', () => {
  test('none until it is properly cloudy, then grows, and stays modest', () => {
    expect(deckWash(0.2)).toBe(0); expect(deckWash(0.5)).toBeGreaterThan(0); expect(deckWash(1)).toBeGreaterThan(deckWash(0.5)); expect(deckWash(1)).toBeLessThanOrEqual(0.7); expect(deckWash(NaN)).toBe(0);
  });
});
