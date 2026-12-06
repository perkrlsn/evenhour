// Weather and snow depth for any moment, worked out from the hourly forecast. Pure: the same moment always gives the same picture.
import { FAIR } from './conditions.ts';
import type { Hour, Weather } from './conditions.ts';
import { stepSnow } from './layers.ts';

const HOUR_MS = 3_600_000, MAX_GAP_MS = 3 * HOUR_MS;

const mix = (a: number, b: number, f: number): number => a + (b - a) * f;

/** The weather at `t` (epoch ms), blended between the hours around it. Null where the forecast says nothing. */
export function weatherAt(hours: Hour[], t: number): Weather | null {
  let i = hours.length - 1;
  while (i >= 0 && hours[i]!.t > t) i--;
  if (i < 0) return null;
  const a = hours[i]!, next = hours[i + 1];
  if (!next) return t - a.t <= HOUR_MS ? { ...a.w, precipAmount: 1, fogAmount: 1 } : null;
  if (next.t - a.t > MAX_GAP_MS) return t === a.t ? { ...a.w, precipAmount: 1, fogAmount: 1 } : null;
  const f = (t - a.t) / (next.t - a.t), from = a.w, to = next.w, near = f < 0.5 ? from : to;
  let precip = near.precip, intensity = near.intensity, precipAmount = 1;
  if (from.precip !== to.precip) {
    if (from.precip === 'none') { precip = to.precip; intensity = to.intensity; precipAmount = f; }
    else if (to.precip === 'none') { precip = from.precip; intensity = from.intensity; precipAmount = 1 - f; }
    else precipAmount = Math.abs(1 - 2 * f); // rain to snow: the one fades out, then the other in
  }
  const fogAmount = mix(from.fog ? 1 : 0, to.fog ? 1 : 0, f);
  return {
    cover: mix(from.cover, to.cover, f), precip, intensity, fog: fogAmount > 0, label: near.label,
    tempC: from.tempC === null ? to.tempC : to.tempC === null ? from.tempC : mix(from.tempC, to.tempC, f),
    precipAmount, fogAmount,
  };
}

/** How much snow lies at `t`: built up and melted hour by hour from the start of the data. */
export function snowLevelAt(hours: Hour[], t: number): number {
  let level = 0;
  for (let i = 0; i < hours.length && hours[i]!.t < t; i++) {
    const { t: start, w } = hours[i]!, end = Math.min(t, hours[i + 1]?.t ?? t), known = Math.min(end, start + HOUR_MS);
    level = stepSnow(level, (known - start) / 1000, w);
    level = stepSnow(level, (end - known) / 1000, FAIR); // a gap in the data counts as dry
  }
  return level;
}

const noteDate = (t: number, tz: string): string => {
  const p: Record<string, string> = {};
  for (const x of new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short' }).formatToParts(new Date(t))) p[x.type] = x.value;
  return `${p.weekday} ${p.day} ${p.month}`;
};

/** Where the weather stops: set it beside the place when scrubbing outside the forecast. Null inside it. */
export function forecastNote(hours: Hour[], moment: number, tz: string): string | null {
  if (!hours.length || weatherAt(hours, moment)) return null;
  const first = hours[0]!.t, last = hours[hours.length - 1]!.t;
  if (moment < first) return `no weather before ${noteDate(first, tz)}`;
  if (moment > last + HOUR_MS) return `no forecast after ${noteDate(last, tz)}`;
  return null;
}
