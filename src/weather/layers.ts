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
    out.push({ x: Math.min(width, Math.max(0, Math.floor(hash(i, 2) * width) + sway)), y, len, alpha: Math.min(PRECIP_MAX, (rain ? 0.28 : 0.5) + hash(i, 7) * 0.2) });
  }
  return out;
}

export const SNOW_ROWS_MAX = 4; // the deepest the ridge gets, in logical pixel rows

/**
 * Snow lying on the ground, as a still ridge along the horizon, one height per column. `level` is how much has built up (in rows,
 * 0..SNOW_ROWS_MAX). Each column has its own fixed threshold, so as the level rises the ridge fills in column by column: a dusting
 * first lands on some columns only, then spreads, then thickens. A column never loses snow while the level only rises.
 */
export function snowColumns(level: number, cols: number): number[] {
  const l = Number.isFinite(level) ? Math.max(0, Math.min(SNOW_ROWS_MAX, level)) : 0;
  return Array.from({ length: cols }, (_, c) => (l >= SNOW_ROWS_MAX ? SNOW_ROWS_MAX : Math.min(SNOW_ROWS_MAX, Math.floor(l + hash(c, 9)))));
}

const SNOW_RATE = [0, 1 / 90, 1 / 45, 1 / 25]; // rows per second while it snows: light, moderate, heavy (a visible change in minutes)
const MELT_RATE = 1 / 300;                    // rows per second when it is not snowing: it lingers for a while

/** How the build-up changes over `dtSec` seconds. Snow adds on; with no snowfall it melts away slowly. */
export function stepSnow(level: number, dtSec: number, w: Weather): number {
  const l = Number.isFinite(level) ? level : 0, dt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
  const next = w.precip === 'snow' ? l + dt * SNOW_RATE[w.intensity]! : l - dt * MELT_RATE;
  return Math.max(0, Math.min(SNOW_ROWS_MAX, next));
}

export const fogAlpha = (w: Weather): number => (w.fog ? FOG_MAX : 0);

/** How much cloud dims the sun and moon (0 in clear weather). */
export function bodyDim(w: Weather): number {
  const c = Math.max(0, Math.min(1, w.cover)), cloud = DIM_MAX * Math.max(0, c - 0.3) / 0.7;
  return Math.min(DIM_MAX, w.fog ? Math.max(cloud, DIM_MAX * 0.8) : cloud);
}
