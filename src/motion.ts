// Slow, stepped, bounded motion for the scene. Everything here is a pure function of time `t` (seconds): the scene
// can be drawn at any moment, frozen for tests, or paused. Movement is whole logical pixels and brightness changes in a
// few discrete steps, which keeps the pixel-art feel; amplitudes are capped because the text colours are checked
// against those caps (see palette.ts and reflection.ts).

const TAU = Math.PI * 2;
const FREQ = [1, 2, 3, 5];
const AMP = [1, 0.6, 0.45, 0.25];
const NORM = AMP.reduce((a, b) => a + b, 0);

const phaseOf = (seed: number, k: number): number => { const s = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return (s - Math.floor(s)) * TAU; };

/** Smooth noise in 0..1 that repeats exactly every `period` (an integer), so a scrolling layer wraps without a seam. */
export function periodicNoise(x: number, period: number, seed: number): number {
  let v = 0;
  for (let k = 0; k < FREQ.length; k++) v += AMP[k]! * Math.sin(TAU * FREQ[k]! * x / period + phaseOf(seed, k));
  return 0.5 + 0.5 * v / NORM;
}

/** How far a layer moving at `speed` logical px/s has drifted: whole pixels, wrapped into [0, wrap). */
export function driftPx(t: number, speed: number, wrap: number): number {
  return ((Math.floor(t * speed) % wrap) + wrap) % wrap;
}

/** 0..1 breathing, quantised to five steps (so it reads as pixel art, not a fade). */
function breathe(t: number, phase: number, period: number): number {
  return Math.round((0.5 + 0.5 * Math.sin(TAU * (t / period + phase))) * 4) / 4;
}

/** Star brightness multiplier: 55% to 100%, in a few steps. Give each star its own phase and period. */
export function twinkle(t: number, phase: number, period: number): number {
  return 0.55 + 0.45 * breathe(t, phase, period);
}

/** Alpha for one water shimmer streak: between 35% of `max` and `max`, never above `max`. */
export function shimmerAlpha(t: number, phase: number, period: number, max: number): number {
  return max * (0.35 + 0.65 * breathe(t, phase, period));
}

/** Sideways sway of a reflection row, in whole pixels: at most ±2, more with depth (0 at the horizon, 1 at the bottom), slow. */
export function wobble(t: number, y: number, depth: number): number {
  return Math.round((0.5 + 1.5 * depth) * Math.sin(TAU * (t / 9 + y * 0.07))) || 0;
}
