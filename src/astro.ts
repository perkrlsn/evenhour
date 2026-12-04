// Low-precision sun and moon astronomy (SunCalc / NOAA style). No dependencies, no network.
const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const J1970 = 2440588;
const J2000 = 2451545;
const OBLIQUITY = RAD * 23.4397;
const HORIZON = -0.833 * RAD; // refraction + semidiameter
const STEP_MS = 10 * 60_000;

export interface SkyPosition { altitude: number; azimuth: number } // radians; azimuth from north, clockwise
export interface DayWindow { start: number; end: number } // epoch ms
export type SunState = 'normal' | 'midnightSun' | 'polarNight';
export interface SunTimes { sunrise: Date | null; sunset: Date | null; state: SunState }
export interface MoonTimes { moonrise: Date | null; moonset: Date | null }
export interface MoonPhase { fraction: number; illumination: number } // fraction: 0 new, 0.5 full

interface Coords { ra: number; dec: number; dist: number }

const toDays = (date: Date): number => date.getTime() / DAY_MS - 0.5 + J1970 - J2000;

function sunCoords(d: number): Coords {
  const M = RAD * (357.5291 + 0.98560028 * d);
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + RAD * 102.9372 + Math.PI;
  return {
    dec: Math.asin(Math.sin(OBLIQUITY) * Math.sin(L)),
    ra: Math.atan2(Math.sin(L) * Math.cos(OBLIQUITY), Math.cos(L)),
    dist: 149_598_000
  };
}

function moonCoords(d: number): Coords {
  const L = RAD * (218.316 + 13.176396 * d), M = RAD * (134.963 + 13.064993 * d), F = RAD * (93.272 + 13.22935 * d);
  const l = L + RAD * 6.289 * Math.sin(M), b = RAD * 5.128 * Math.sin(F);
  return {
    ra: Math.atan2(Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY), Math.cos(l)),
    dec: Math.asin(Math.sin(b) * Math.cos(OBLIQUITY) + Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l)),
    dist: 385001 - 20905 * Math.cos(M)
  };
}

function horizontal(d: number, lat: number, lon: number, c: Coords): SkyPosition & { dist: number } {
  const phi = RAD * lat, H = RAD * (280.16 + 360.9856235 * d) + RAD * lon - c.ra;
  const altitude = Math.asin(Math.sin(phi) * Math.sin(c.dec) + Math.cos(phi) * Math.cos(c.dec) * Math.cos(H));
  const azimuth = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(c.dec) * Math.cos(phi)) + Math.PI;
  return { altitude, azimuth, dist: c.dist };
}

/** How far north (+) or south (-) of the equator the sun stands, in radians: the seasons. */
export const sunDeclination = (date: Date): number => sunCoords(toDays(date)).dec;
/** Distance to the moon in km. */
export const moonDistance = (date: Date): number => moonCoords(toDays(date)).dist;

export function sunPosition(date: Date, lat: number, lon: number): SkyPosition {
  const p = horizontal(toDays(date), lat, lon, sunCoords(toDays(date)));
  return { altitude: p.altitude, azimuth: p.azimuth };
}

export function moonPosition(date: Date, lat: number, lon: number): SkyPosition {
  const p = horizontal(toDays(date), lat, lon, moonCoords(toDays(date)));
  // Topocentric correction: the moon is close enough for parallax to matter (~1 degree).
  return { altitude: p.altitude - Math.asin(6371 / p.dist * Math.cos(p.altitude)), azimuth: p.azimuth };
}

/** Start of the local solar day (mean solar time at `lon`) containing `date`. */
function solarDayStart(date: Date, lon: number): number {
  const shifted = new Date(date.getTime() + lon / 15 * 3_600_000);
  return Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - lon / 15 * 3_600_000;
}

function bisect(altFn: (d: Date) => number, lo: number, hi: number, threshold: number): Date {
  const loUp = altFn(new Date(lo)) > threshold;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if ((altFn(new Date(mid)) > threshold) === loUp) lo = mid; else hi = mid;
  }
  return new Date((lo + hi) / 2);
}

/** Scan a day window for horizon crossings of altFn: first rise, first set, and whether it is ever up. */
function scanDay(altFn: (d: Date) => number, date: Date, lon: number, threshold: number, win?: DayWindow) {
  const start = win ? win.start : solarDayStart(date, lon), end = win ? win.end : start + DAY_MS;
  let rise: Date | null = null, set: Date | null = null, everUp = false;
  let prev = altFn(new Date(start)) - threshold;
  for (let t = start + STEP_MS; t < end + STEP_MS; t += STEP_MS) {
    if (t > end) t = end;
    const cur = altFn(new Date(t)) - threshold;
    if (cur > 0) everUp = true;
    if (prev <= 0 && cur > 0 && !rise) rise = bisect(altFn, t - STEP_MS, t, threshold);
    if (prev > 0 && cur <= 0 && !set) set = bisect(altFn, t - STEP_MS, t, threshold);
    prev = cur;
    if (t === end) break;
  }
  return { rise, set, everUp };
}

export function sunTimes(date: Date, lat: number, lon: number, win?: DayWindow): SunTimes {
  const r = scanDay(d => sunPosition(d, lat, lon).altitude, date, lon, HORIZON, win);
  let state: SunState = 'normal';
  if (!r.rise && !r.set) state = r.everUp ? 'midnightSun' : 'polarNight';
  return { sunrise: r.rise, sunset: r.set, state };
}

export function moonTimes(date: Date, lat: number, lon: number, win?: DayWindow): MoonTimes {
  const r = scanDay(d => moonPosition(d, lat, lon).altitude, date, lon, HORIZON, win);
  return { moonrise: r.rise, moonset: r.set };
}

export type MoonDayState = 'up' | 'down' | 'mixed';

/**
 * Over a day window: is the moon above the horizon the whole time ('up'), below it the whole time ('down'), or does it cross
 * ('mixed')? Near the poles the moon can stay up or down for days, and a "mixed" day can still lack a rise or a set.
 */
export function moonDayState(lat: number, lon: number, win: DayWindow): MoonDayState {
  let up = 0, total = 0;
  for (let t = win.start; t <= win.end; t += 30 * 60_000) { total++; if (moonPosition(new Date(t), lat, lon).altitude > HORIZON) up++; }
  return up === total ? 'up' : up === 0 ? 'down' : 'mixed';
}

export function moonPhase(date: Date): MoonPhase {
  const d = toDays(date), s = sunCoords(d), m = moonCoords(d);
  const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
  const inc = Math.atan2(s.dist * Math.sin(phi), m.dist - s.dist * Math.cos(phi));
  const angle = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra),
    Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
  return { fraction: 0.5 + 0.5 * inc * (angle < 0 ? -1 : 1) / Math.PI, illumination: (1 + Math.cos(inc)) / 2 };
}

/**
 * Direction the moon's lit edge points on screen for an observer: counterclockwise from screen-right, zenith up.
 * It is the position angle of the bright limb (from celestial north) minus the parallactic angle (how far celestial
 * north is tilted from the observer's zenith). This single angle flips the moon in the southern hemisphere, makes a
 * young crescent lie like a bowl in the tropics, and tilts crescents everywhere else.
 */
export function moonLimbDirection(date: Date, lat: number, lon: number): number {
  const d = toDays(date), s = sunCoords(d), m = moonCoords(d);
  const limbFromNorth = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra),
    Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
  const phi = RAD * lat, H = RAD * (280.16 + 360.9856235 * d) + RAD * lon - m.ra;
  const parallactic = Math.atan2(Math.sin(H), Math.tan(phi) * Math.cos(m.dec) - Math.sin(m.dec) * Math.cos(H));
  return limbFromNorth - parallactic + Math.PI / 2;
}

/** Which way the noon sun lies: south (PI), or north (0) when the sun is north of the observer. */
export function facing(date: Date, lat: number): number {
  return sunCoords(toDays(date)).dec > lat * RAD ? 0 : Math.PI;
}
