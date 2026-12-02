// Turns astronomy times into display strings in a given IANA time zone.
import type { MoonDayState, MoonTimes, SunTimes } from './astro.ts';

export interface FormattedTimes { sunrise: string; sunset: string; moonrise: string; moonset: string }

function clock(date: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
}

/** For a day with no moonrise or moonset: the next day's times, and whether the moon stays up or down all day. */
export interface MoonExtra { moonNext?: MoonTimes | null; moonState?: MoonDayState }

export function formatTimes(sun: SunTimes, moon: MoonTimes, tz: string, extra: MoonExtra = {}): FormattedTimes {
  const sunText = (d: Date | null): string => {
    if (sun.state === 'midnightSun') return 'midnight sun';
    if (sun.state === 'polarNight') return 'polar night';
    return d ? clock(d, tz) : '–';
  };
  return {
    sunrise: sunText(sun.sunrise),
    sunset: sunText(sun.sunset),
    moonrise: moonText(moon.moonrise, extra.moonNext?.moonrise ?? null, 'no moonrise'),
    moonset: moonText(moon.moonset, extra.moonNext?.moonset ?? null, 'no moonset')
  };
  // A moon rises about 50 minutes later each day (more at high latitudes), so some calendar days have no rise, or no set.
  // Say when the next one is ("01:27 +1", like an arrival time) instead of "no moonrise", which reads as "never".
  function moonText(today: Date | null, next: Date | null, none: string): string {
    if (today) return clock(today, tz);
    if (extra.moonState === 'up') return 'up all day';
    if (extra.moonState === 'down') return 'below horizon';
    return next ? `${clock(next, tz)} +1` : none;
  }
}

const PHASES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
/** fraction: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter. */
export function phaseName(fraction: number): string {
  return PHASES[Math.round(fraction * 8) % 8]!;
}
