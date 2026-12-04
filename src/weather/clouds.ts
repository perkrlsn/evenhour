// The cloud deck for cloudy and overcast weather: chunky pixel clouds (lit on top, dark underneath) in three layers that drift
// slowly at different speeds, plus a grey wash over the sky. All of it lives ABOVE the horizon, so the text on the sea is untouched.
import { driftPx } from '../motion.ts';

export interface Puff { x: number; y: number; w: number; h: number; shade: 0 | 1 | 2; layer: 0 | 1 | 2; id: number } // shade: 0 lit top, 1 body, 2 dark flat base; layer 0 is the lowest and nearest; id: which cloud
const hash = (i: number, k: number): number => { const s = Math.sin(i * 91.7 + k * 233.3 + 7.1) * 43758.5453; return s - Math.floor(s); };
const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

// per layer: vertical band for the cloud bases (fraction of sky height), block size (fraction of sky height), width range in blocks, drift speed (px/s), density
const LAYERS = [
  { lo: 0.6, hi: 0.95, u: 0.024, wMin: 20, wMax: 44, speed: 0.9, k: 4.6 },
  { lo: 0.4, hi: 0.75, u: 0.02, wMin: 16, wMax: 38, speed: 0.55, k: 5.5 },
  { lo: 0.15, hi: 0.55, u: 0.017, wMin: 13, wMax: 30, speed: 0.3, k: 6.6 },
] as const;

/**
 * One cloud's silhouette: a few rounded bumps of random position, width and height standing on a flat base (some clouds are low flat
 * wisps, some tall heaps). Returned as runs of whole blocks, row by row from the base up.
 */
function silhouette(id: number, nb: number, tall: number): number[] {
  const bumps = 2 + Math.floor(hash(id, 20) * 3), heights = new Array<number>(nb).fill(0);
  for (let j = 0; j < bumps; j++) {
    const centre = hash(id, 30 + j) * nb, radius = 3 + hash(id, 40 + j) * Math.min(9, nb / 2.2), peak = (0.7 + hash(id, 50 + j) * 3.3) * tall * 1.9; // blocks are fine (2 px), so shapes are measured in many of them
    for (let c = 0; c < nb; c++) heights[c] = Math.max(heights[c]!, peak * Math.sqrt(Math.max(0, 1 - ((c + 0.5 - centre) / radius) ** 2)));
  }
  // taper both ends into rounded sides (no vertical walls), keep the clouds low and wide (at most 20% as tall as wide, and never more than 7 blocks, so even the big near clouds stay low), and give them a flat base (every column at least one block high except the very ends)
  const cap = Math.max(2, Math.min(7, Math.ceil(nb * 0.2)));
  return heights.map((h, c) => {
    const taper = Math.sqrt(Math.sin(Math.PI * (c + 0.5) / nb)), v = Math.min(cap, Math.round(h * taper));
    return c === 0 || c === nb - 1 ? Math.min(v, 1) : Math.max(1, v);
  });
}

/** Clouds only start once it is properly cloudy (0.3), and fill most of the sky by overcast. */
export function cloudPuffs(cover: number, w: number, hy: number, t: number, still: boolean): Puff[] {
  const f = clamp01((cover - 0.3) / 0.7);
  if (f <= 0 || w < 8 || hy < 10) return [];
  const out: Puff[] = [];
  LAYERS.forEach((L, layer) => {
    const u = Math.min(3, Math.max(2, Math.round(hy * L.u))), maxPx = L.wMax * u, span = w + maxPx, avgPx = (L.wMin + L.wMax) / 2 * u, n = Math.max(1, Math.round(L.k * w / avgPx)); // as many places as at overcast; cover decides which are filled
    for (let i = 0; i < n; i++) {
      const id = layer * 1000 + i;
      if (hash(id, 6) >= f) continue; // clouds come and go one at a time as cover changes: the rest stay put
      const nb = L.wMin + Math.floor(hash(id, 1) * (L.wMax - L.wMin + 1)), tall = 0.8 + hash(id, 2) * 1.3;
      const cap = Math.max(1, Math.floor(hy * 0.45 / u)), heights = silhouette(id, nb, tall).map(h => Math.min(h, cap)), maxH = Math.max(...heights);
      if (maxH < 1) continue;
      const x0 = ((i + hash(id, 3) * 0.7) / n) * span, speed = L.speed * (0.8 + hash(id, 4) * 0.4);
      const x = ((x0 + (still ? 0 : driftPx(t, speed, span))) % span) - maxPx;
      const base = Math.round(Math.max(maxH * u, Math.min(hy, hy * (L.lo + hash(id, 5) * (L.hi - L.lo)))));
      for (let r = 0; r < maxH; r++) {
        const shade: 0 | 1 | 2 = r === 0 ? 2 : r >= Math.max(2, Math.round(maxH * 0.7)) ? 0 : 1;
        let c = 0;
        while (c < nb) {
          if (heights[c]! <= r) { c++; continue; }
          let e = c; while (e < nb && heights[e]! > r) e++;
          out.push({ x: Math.round(x + c * u), y: base - (r + 1) * u, w: (e - c) * u, h: u, shade, layer: layer as 0 | 1 | 2, id });
          c = e;
        }
      }
    }
  });
  return out;
}

/** How strongly the sky is washed grey: none until properly cloudy, at most 70% at overcast (the gaps between clouds are grey, not blue). */
export const WASH_MAX = 0.7;
/** How strongly the sky is washed grey: none until properly cloudy, at most 70% at overcast (the gaps between clouds are grey, not blue). */
export const deckWash = (cover: number): number => WASH_MAX * clamp01((cover - 0.3) / 0.7);
