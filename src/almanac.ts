// What is special about a day in a place, if anything. Computed on the device; one event a day, the rarest first.
import { moonDistance, moonPhase, sunDeclination, sunTimes } from './astro.ts';
import { formatClock } from './clock.ts';
import { nextPhase } from './moon.ts';
import { civilDay } from './snapshot.ts';

export interface AlmanacEvent { line: string; text: string }

const HOUR = 3_600_000, DAY = 24 * HOUR, HALF_MONTH = 14.77 * DAY, CLOSE_KM = 367_000;

/** Month (1-12) and day of each shower's best night, and the latitudes it is worth mentioning at. */
const SHOWERS = [
  { name: 'Geminids', month: 12, day: 13, from: -40, to: 90 },
  { name: 'Perseids', month: 8, day: 12, from: 0, to: 90 },
  { name: 'Quadrantids', month: 1, day: 3, from: 0, to: 90 },
  { name: 'Eta Aquariids', month: 5, day: 5, from: -90, to: 0 },
] as const;

export function almanac(date: Date, lat: number, lon: number, tz: string): AlmanacEvent | null {
  const today = civilDay(date, tz), before = civilDay(new Date(today.start - 12 * HOUR), tz), after = civilDay(new Date(today.end + 12 * HOUR), tz);
  const noon = (d: { start: number }): Date => new Date(d.start + 12 * HOUR);
  const sun = (d: { start: number; end: number }) => sunTimes(noon(d), lat, lon, d);
  const south = lat < 0;

  // midnight sun and polar night: the first and the last day
  const now = sun(today), yesterday = sun(before), tomorrow = sun(after);
  if (now.state !== 'normal') {
    const name = now.state === 'midnightSun' ? 'Midnight sun' : 'Polar night';
    const text = now.state === 'midnightSun' ? 'the sun stays above the horizon all night' : 'the sun stays below the horizon all day';
    if (yesterday.state !== now.state) return { line: `${name} begins`, text: `From today ${text}.` };
    if (tomorrow.state !== now.state) return { line: `${name} ends`, text: `Today is the last day ${text}.` };
  }

  // solstices: the sun is furthest north or south
  const [a, b, c] = [before, today, after].map(d => sunDeclination(noon(d))) as [number, number, number];
  const northmost = b > a && b >= c, southmost = b < a && b <= c;
  if (northmost || southmost) {
    return northmost !== south
      ? { line: 'Longest day this year', text: 'The sun climbs its highest. From tomorrow the days slowly get shorter.' }
      : { line: 'Shortest day this year', text: 'The sun stays its lowest. From tomorrow the light slowly returns.' };
  }

  // the full moon of tonight: from this noon to the next
  const nightStart = noon(today), full = nextPhase(nightStart, 'full'), isFull = full.getTime() < noon(after).getTime();
  const equinoxMoon = Date.UTC(full.getUTCFullYear(), south ? 2 : 8, south ? 20 : 23);
  if (isFull && Math.abs(full.getTime() - equinoxMoon) < HALF_MONTH)
    return { line: 'Harvest moon tonight', text: 'The full moon nearest the autumn equinox. It rises soon after sunset several evenings in a row.' };

  if ((sunDeclination(new Date(today.start)) < 0) !== (sunDeclination(new Date(today.end)) < 0))
    return { line: 'Day and night equal', text: 'The equinox: the sun rises almost due east and sets almost due west.' };

  const [, month, day] = new Intl.DateTimeFormat('sv-SE', { timeZone: tz }).format(noon(today)).split('-').map(Number) as [number, number, number];
  const shower = SHOWERS.find(s => s.month === month && s.day === day && lat >= s.from && lat <= s.to);
  if (shower) {
    const bright = moonPhase(new Date(today.end)).illumination > 0.7 ? ' A bright moon will hide the fainter ones.' : '';
    return { line: `${shower.name} tonight`, text: `A meteor shower. Find a dark place and watch the sky for shooting stars.${bright}` };
  }

  if (isFull) return moonDistance(full) < CLOSE_KM
    ? { line: 'Big full moon tonight', text: 'The moon is full and unusually close, so a little larger and brighter than most.' }
    : { line: 'Full moon tonight', text: 'It rises around sunset and is up all night.' };

  // the evenings getting lighter: the first sunset at or after a whole hour
  if (now.sunrise && now.sunset && yesterday.sunrise && yesterday.sunset) {
    const longer = (now.sunset.getTime() - now.sunrise.getTime()) - (yesterday.sunset.getTime() - yesterday.sunrise.getTime());
    const clock = formatClock(now.sunset, tz).time, hour = clock.slice(0, 2), last = formatClock(yesterday.sunset, tz).time.slice(0, 2);
    if (longer >= 60_000 && Number(hour) === Number(last) + 1)
      return { line: `Light until ${hour}:00`, text: `The sun sets at ${clock} today, up past ${hour}:00 for the first time in months.` };
  }
  return null;
}
