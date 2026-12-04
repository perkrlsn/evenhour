// What the weather adds to the scene. Everything here lives ABOVE the horizon (the text sits on the sea), is a pure function of
// time so it can be frozen, and is capped by the numbers in limits.ts.
import { DIM_MAX, FOG_MAX, PRECIP_MAX } from '../limits.ts';
import { driftPx } from '../motion.ts';
import type { Weather } from './conditions.ts';

export interface Particle { x: number; y: number; len: number; alpha: number }

const hash = (i: number, k: number): number => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const PER_100_PX = [0, 18, 42, 80];  // particles per 100 logical px of width, by intensity (none, light, moderate, heavy)

/**
 * Rain streaks or snowflakes at time `t`, all inside 0..horizonY. `still` gives a fixed, sparser picture for reduced motion.
 * Rain is a vertical 2-3 px streak falling fast; snow is a single pixel drifting slowly, swaying at most one pixel.
 */
export function precipParticles(w: Weather, width: number, horizonY: number, t: number, still: boolean): Particle[] {
  if (w.precip === 'none' || w.intensity === 0 || horizonY < 6 || width < 1) return [];
  const rain = w.precip === 'rain', n = Math.round(width / 100 * PER_100_PX[w.intensity]! * (still ? 0.5 : 1)), out: Particle[] = [];
  for (let i = 0; i < n; i++) {
    const len = rain ? 2 + Math.floor(hash(i, 3) * 2) : 1, fall = Math.max(1, horizonY - len), speed = rain ? 38 + hash(i, 4) * 26 : 5 + hash(i, 4) * 6;
    const y = (Math.floor(hash(i, 1) * fall) + (still ? 0 : driftPx(t, speed, fall))) % fall;
    const sway = rain || still ? 0 : Math.round(Math.sin(t * (0.5 + hash(i, 5)) + hash(i, 6) * 6.28));
    out.push({ x: Math.min(width, Math.max(0, Math.floor(hash(i, 2) * width) + sway)), y, len, alpha: Math.min(PRECIP_MAX, (rain ? 0.28 : 0.5) + hash(i, 7) * 0.2) * (w.precipAmount ?? 1) });
  }
  return out;
}

export const SNOW_ROWS_MAX = 4;  // the most that builds up (the units of `level`)
export const SNOW_UP_MAX = 8;    // the tallest a drift stands above the horizon, in logical pixel rows
export const SNOW_DOWN_MAX = 3;  // the furthest it hangs over the edge

/** Smooth 0..1 noise along the horizon: random values every `span` columns, eased in between. Does not depend on the width. */
function drift(x: number, span: number, seed: number): number {
  const i = Math.floor(x / span), f = x / span - i, e = f * f * (3 - 2 * f);
  return hash(i, seed) * (1 - e) + hash(i + 1, seed) * e;
}

/**
 * Snow lying on the ground, one entry per pixel column: `up` rows above the horizon, `down` rows hanging over the edge (from the
 * horizon row downwards). `level` is how much has built up (0..SNOW_ROWS_MAX). Broad drifts with smaller lumps on them and a few bare hollows: a dusting
 * lands on the drift tops first, then spreads and thickens, and the biggest drifts sag over the edge. A column never loses snow
 * while the level only rises. `maxDown` keeps the overhang clear of whatever is written below.
 */
export function snowDrift(level: number, cols: number, maxDown: number = SNOW_DOWN_MAX): { up: number[]; down: number[] } {
  const l = Number.isFinite(level) ? Math.max(0, Math.min(SNOW_ROWS_MAX, level)) : 0;
  const limit = Math.max(0, Math.min(SNOW_DOWN_MAX, Math.floor(maxDown)));
  const up = Array.from({ length: cols }, (_, c) => {
    const n = 0.65 * drift(c, 27, 9) + 0.35 * drift(c, 9, 10), shape = Math.max(0, Math.min(1, (n - 0.5) * 1.5 + 0.5)); // stretched, so there are real hollows and mounds
    const rows = l * 2.3 * Math.pow(shape, 1.5) + 0.8 * hash(c >> 2, 11) + 0.1 * l / SNOW_ROWS_MAX; // a little roughness, four columns at a time
    return l === 0 ? 0 : Math.max(0, Math.min(SNOW_UP_MAX, Math.floor(rows)));
  });
  const down = up.map((rows, c) => {
    const sag = Math.max(0, drift(c, 9, 12) - 0.5) * 8 * Math.max(0, l - 1.5) / (SNOW_ROWS_MAX - 1.5);
    return rows >= 2 ? Math.min(limit, Math.floor(sag)) : 0;
  });
  return { up, down };
}

const SNOW_RATE = [0, 1 / 3600, 2 / 3600, 3 / 3600]; // rows per second while it snows: light, moderate, heavy (one to three rows an hour)
const MELT_RATE = 1 / (3 * 3600);                    // rows per second when it is not snowing: a deep cover lasts half a day

/** How the build-up changes over `dtSec` seconds. Snow adds on; with no snowfall it melts away slowly. */
export function stepSnow(level: number, dtSec: number, w: Weather): number {
  const l = Number.isFinite(level) ? level : 0, dt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
  const next = w.precip === 'snow' ? l + dt * SNOW_RATE[w.intensity]! : l - dt * MELT_RATE;
  return Math.max(0, Math.min(SNOW_ROWS_MAX, next));
}

export const fogAlpha = (w: Weather): number => (w.fog ? FOG_MAX * (w.fogAmount ?? 1) : 0);

/** How much cloud dims the sun and moon (0 in clear weather). */
export function bodyDim(w: Weather): number {
  const c = Math.max(0, Math.min(1, w.cover)), cloud = DIM_MAX * Math.max(0, c - 0.3) / 0.7;
  return Math.min(DIM_MAX, w.fog ? Math.max(cloud, DIM_MAX * 0.8 * (w.fogAmount ?? 1)) : cloud);
}
