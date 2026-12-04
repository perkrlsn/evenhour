// The scene's colours for any sun altitude, and text colours that are AAA (7:1) over what is really behind them.
import { BLACK_DROP, WHITE_LIFT } from './limits.ts';
import { AAA, aaaReadyFor, mix, readableOn, lowestReadable } from './color.ts';

const RAD = Math.PI / 180;
type Stop = readonly [deg: number, color: string];
// Sun altitude (deg) -> colour. Overhead sky goes deep blue; the horizon is where the warm glow lives.
const SKY_STOPS: Stop[] = [[-18, '#0b1026'], [-6, '#1b2050'], [-1, '#34437f'], [6, '#4f86d0'], [30, '#3f86df']];
const HORIZON_STOPS: Stop[] = [[-18, '#101733'], [-8, '#2a2f66'], [-3, '#8a4f7a'], [0, '#e8845a'], [4, '#f4b27a'], [10, '#b5d8f2'], [30, '#a6d2f3']];
const SUN_STOPS: Stop[] = [[-4, '#c2413f'], [0, '#f0704f'], [4, '#ffb45e'], [10, '#ffe58a'], [30, '#fff6c2']];

function ramp(stops: Stop[], sunAltitude: number): string {
  const deg = sunAltitude / RAD;
  if (deg <= stops[0]![0]) return stops[0]![1];
  for (let i = 1; i < stops.length; i++) {
    const p = stops[i - 1]!, q = stops[i]!;
    if (deg <= q[0]) return mix(p[1], q[1], (deg - p[0]) / (q[0] - p[0]));
  }
  return stops[stops.length - 1]![1];
}
export const skyColor = (sunAltitude: number): string => ramp(SKY_STOPS, sunAltitude);
export const horizonColor = (sunAltitude: number): string => ramp(HORIZON_STOPS, sunAltitude);

/** Text is held a little above AAA, so real pixels that differ slightly from the sampled ones still pass. */
export const DIM_MIN = AAA + 0.3;
/** The water behind the text is prepared to this ratio against white: a little over DIM_MIN, and no more, so it can stay bright. */
const SEA_READY = AAA + 0.8;
// the water behind the text in daylight, near and far down; brighter than text allows, so it is dimmed just enough
const DAY_WATER_TOP = '#1a74d2', DAY_WATER_BOTTOM = '#0c3a73';

/** The sky at height yFrac (0 at the top, 1 at the horizon): the band colour the scene draws. */
export const skyAt = (t: { top: string; horizon: string }, yFrac: number): string => mix(t.top, t.horizon, Math.pow(Math.max(0, Math.min(1, yFrac)), 1.25));

const smooth = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** All the scene's colours for one sun altitude, as one tonal family. */
/**
 * How solid the moon is for a given sun altitude (radians): fully solid at night, and a pale ghost in full daylight, as in the real sky,
 * where it is only a faint lit edge against the blue. `lit` is the opacity of its bright side, `dark` of its unlit side (nearly gone by day).
 */
export function moonVisibility(sunAltitude: number): { lit: number; dark: number } {
  if (!Number.isFinite(sunAltitude)) return { lit: 1, dark: 1 };
  const d = smooth(-4, 12, sunAltitude / RAD);
  return { lit: 1 - 0.55 * d, dark: 1 - 0.9 * d };
}

export interface Tonal { top: string; horizon: string; sun: string; farTint: string; nearTint: string; waterTop: string; waterBottom: string; daylight: number }

export function tonal(sunAltitude: number): Tonal {
  const deg = sunAltitude / RAD, dayW = smooth(4, 14, deg), nightW = 1 - smooth(-14, -4, deg);
  const tint = (day: string, sunset: string, night: string): string => mix(mix(sunset, day, dayW), night, nightW);
  const top = skyColor(sunAltitude), horizon = horizonColor(sunAltitude);
  return {
    top, horizon, sun: ramp(SUN_STOPS, sunAltitude),
    farTint: tint('#ffffff', '#f58a6b', '#3b4786'), nearTint: tint('#7f96bd', '#a83f5a', '#080c1f'),
    waterTop: mix(horizon, tint('#4f86c8', '#c8505a', '#1a2150'), 0.55), waterBottom: mix(top, '#000000', 0.15),
    daylight: smooth(-4, 20, deg)
  };
}

/** The sea at depth f (0 at the horizon, 1 at the bottom of the canvas). */
export const seaColor = (t: Tonal, f: number): string => mix(t.waterTop, t.waterBottom, Math.pow(f, 0.8));

// What can sit on top of the sea where the text is: shimmer streaks (at most SHIMMER_MAX white) and the body's reflection (at
// most REFLECTION_TAIL), possibly crossing each other, or a shadow. limits.ts keeps their sum within WHITE_LIFT, and the
// drawing code never exceeds those alphas inside the text zone.
const seaVariants = (c: string): string[] => [c, mix(c, '#ffffff', WHITE_LIFT), mix(c, '#000000', BLACK_DROP)];

/**
 * The sea as drawn: its natural colour near the horizon, easing (by where the text starts, `textFrac`) into water that white
 * text reaches AAA on, even over the shimmer and reflection. It lights up gradually as the sun climbs. The text is always light:
 * a switch to dark text on pale water would have to jump, since halfway between neither can be read.
 */
export function readySea(t: Tonal, f: number, textFrac: number): string {
  const natural = seaColor(t, f), lit = mix(natural, mix(DAY_WATER_TOP, DAY_WATER_BOTTOM, f), t.daylight);
  const ready = aaaReadyFor(lit, seaVariants, SEA_READY, 'dark');
  return mix(natural, ready, smooth(0, Math.max(0.02, textFrac), f));
}

/** Every colour that can appear behind the text (sampled down the text zone, with shimmer, reflection and shadow). */
export function textZoneBackgrounds(t: Tonal, textFrac: number): string[] {
  const out: string[] = [];
  for (let k = 0; k <= 9; k++) out.push(...seaVariants(readySea(t, textFrac + (1 - textFrac) * k / 9, textFrac)));
  return out;
}

export interface TextPalette { fg: string; dim: string; line: string; icon: string }

/**
 * Text colours in the scene's own hue, each the smallest shift from the horizon colour that reaches 7:1 against the
 * worst background in the text zone. `dim` is the dimmest colour that still does. `icon` (the cog, over the sky) reaches 4.5:1
 * against the sky across the corner it sits in (`cornerFrac` of the sky's height).
 */
export function textPalette(t: Tonal, textFrac: number, cornerFrac = 0.2): TextPalette {
  const bgs = textZoneBackgrounds(t, textFrac), fg = readableOn(bgs, t.horizon, DIM_MIN), dim = lowestReadable(fg, bgs, DIM_MIN);
  // The cog sits in the top-right corner: the sky changes down its height, so it must work against all of it.
  const corner = Array.from({ length: 9 }, (_, k) => skyAt(t, cornerFrac * k / 8));
  return { fg, dim, line: fg, icon: readableOn(corner, t.horizon, 4.7) };
}
