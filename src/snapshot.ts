// One call that gathers everything the page shows for a moment and a place.
import { facing, moonDayState, moonLimbDirection, moonPhase, moonPosition, moonTimes, sunPosition, sunTimes } from './astro.ts';
import type { DayWindow, MoonPhase, SkyPosition } from './astro.ts';
import { formatTimes } from './format.ts';
import type { FormattedTimes } from './format.ts';

/** moonLimb: which way the moon's lit edge points for this observer (see moonLimbDirection). */
export interface Snapshot { sun: SkyPosition; moon: SkyPosition; phase: MoonPhase; moonLimb: number; facing: number; times: FormattedTimes }

function secondsIntoDay(ms: number, tz: string): number {
  const p: Record<string, number> = {};
  for (const x of new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(ms)))
    p[x.type] = parseInt(x.value, 10);
  return (p.hour! * 60 + p.minute!) * 60 + p.second!;
}

function localMidnightBefore(ms: number, tz: string): number {
  let c = ms - ((ms % 1000) + 1000) % 1000;
  c -= secondsIntoDay(c, tz) * 1000;
  for (let i = 0; i < 3; i++) { // wall-clock subtraction is off by a DST shift; nudge until it reads 00:00:00
    const delta = secondsIntoDay(c, tz);
    if (delta === 0) break;
    c -= (delta > 43200 ? delta - 86400 : delta) * 1000;
  }
  return c;
}

/** The civil day (midnight to midnight in `tz`) containing `date`. 23 or 25 hours long on DST days. */
export function civilDay(date: Date, tz: string): DayWindow {
  const start = localMidnightBefore(date.getTime(), tz);
  return { start, end: localMidnightBefore(start + 36 * 3_600_000, tz) };
}

export function buildSnapshot(date: Date, lat: number, lon: number, tz: string): Snapshot {
  const day = civilDay(date, tz), moon = moonTimes(date, lat, lon, day);
  // A calendar day can have no moonrise or no moonset (the moon is ~50 min later each day). Look ahead so the page can say when.
  let extra: { moonNext?: ReturnType<typeof moonTimes>; moonState?: ReturnType<typeof moonDayState> } = {};
  if (moon.moonrise === null || moon.moonset === null) {
    const state = moonDayState(lat, lon, day);
    extra = { moonState: state, ...(state === 'mixed' ? { moonNext: moonTimes(date, lat, lon, civilDay(new Date(day.end + 3_600_000), tz)) } : {}) };
  }
  return {
    sun: sunPosition(date, lat, lon),
    moon: moonPosition(date, lat, lon),
    phase: moonPhase(date),
    moonLimb: moonLimbDirection(date, lat, lon),
    facing: facing(date, lat),
    times: formatTimes(sunTimes(date, lat, lon, day), moon, tz, extra)
  };
}
