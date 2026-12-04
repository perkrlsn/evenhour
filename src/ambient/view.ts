// What ambient mode shows: sizes, the one line about the sun, night dimming and a slow drift against burn-in. All pure.
import { sunTimes } from '../astro.ts';
import { formatClock } from '../clock.ts';
import { lowestReadable, mix } from '../color.ts';
import { DIM_MIN, textPalette, textZoneBackgrounds } from '../palette.ts';
import type { Tonal } from '../palette.ts';
import { civilDay } from '../snapshot.ts';

/** More sky than the ordinary page; sideways phones need the room below. */
export const ambientHorizon = (height: number): number => (height <= 520 ? 0.55 : 0.66);

const eights = (v: number): number => Math.floor(v / 8) * 8;

/** Type sizes in px (multiples of 8 keep the pixel fonts crisp). The clock is as large as the width and the sea allow. */
export function ambientSizes(width: number, height: number): { clock: number; line: number; gap: number } {
  const room = (1 - ambientHorizon(height)) * height - 8, gap = Math.max(8, Math.round(room * 0.08));
  let clock = Math.max(32, eights(Math.min(width * 0.9 / 4, room * 0.55 / 1.4)));
  const lineFor = (c: number): number => Math.max(16, eights(Math.min(c / 3, width / 18)));
  while (clock > 32 && gap + clock * 1.4 + lineFor(clock) * 5 > room) clock -= 8; // clock with its margin, place, date and the last line
  return { clock, line: lineFor(clock), gap };
}

/** "Sunrise 08:34" or "Sunset 15:26", whichever comes next; empty where neither happens today or tomorrow. */
export function nextSunLine(now: Date, lat: number, lon: number, tz: string): string {
  const today = civilDay(now, tz), tomorrow = civilDay(new Date(today.end + 3_600_000), tz);
  for (const day of [today, tomorrow]) {
    const s = sunTimes(new Date(day.start + 12 * 3_600_000), lat, lon, day);
    const next = ([['Sunrise', s.sunrise], ['Sunset', s.sunset]] as const)
      .flatMap(([name, at]) => (at && at.getTime() > now.getTime() ? [{ name, at }] : []))
      .sort((a, b) => a.at.getTime() - b.at.getTime())[0];
    if (next) return `${next.name} ${formatClock(next.at, tz).time}`;
  }
  return '';
}

/** 0 while the sun is up, 1 from 6 degrees below the horizon, smooth in between. */
export function nightLevel(sunAltitude: number): number {
  const t = Math.max(0, Math.min(1, -sunAltitude / (6 * Math.PI / 180)));
  return t * t * (3 - 2 * t) || 0;
}

export const NIGHT_MAX = 0.5; // the most the sky and water are darkened

/** Text for the darkened water: toward the dimmest colour that is still AAA, so every step on the way passes too. */
export function nightText(t: Tonal, textFrac: number, level: number): { fg: string; dim: string } {
  const p = textPalette(t, textFrac), dark = textZoneBackgrounds(t, textFrac).map(b => mix(b, '#000000', level * NIGHT_MAX));
  const low = lowestReadable(p.fg, dark, DIM_MIN);
  return { fg: mix(p.fg, low, level), dim: mix(p.dim, low, level) };
}

const DRIFT = [[0, 0], [6, 4], [-4, 8], [-8, -2], [2, -8], [8, -4], [-6, 6], [4, 2]] as const;
/** Where the text sits, in px from its place: moves every five minutes. */
export function burnInOffset(ms: number): { x: number; y: number } {
  const [x, y] = DRIFT[Math.floor(ms / 300_000) % DRIFT.length]!;
  return { x, y };
}
