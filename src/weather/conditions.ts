// Turns Open-Meteo's answer into the few things the scene and the place line need. Never throws: anything unusable is fair weather.

export type Precip = 'none' | 'rain' | 'snow';
export interface Weather {
  cover: number;                  // 0..1 cloud cover
  precip: Precip;
  intensity: 0 | 1 | 2 | 3;       // none, light, moderate, heavy
  fog: boolean;
  label: string;
  tempC: number | null;
}

export const FAIR: Weather = { cover: 0.2, precip: 'none', intensity: 0, fog: false, label: 'Clear', tempC: null };

type Kind = { label: string; precip?: Precip; intensity?: 1 | 2 | 3; fog?: boolean };
const rain = (label: string, intensity: 1 | 2 | 3): Kind => ({ label, precip: 'rain', intensity });
const snow = (label: string, intensity: 1 | 2 | 3): Kind => ({ label, precip: 'snow', intensity });
const KINDS: Record<number, Kind> = {
  0: { label: 'Clear' }, 1: { label: 'Mostly clear' }, 2: { label: 'Partly cloudy' }, 3: { label: 'Overcast' },
  45: { label: 'Fog', fog: true }, 48: { label: 'Fog', fog: true },
  51: rain('Drizzle', 1), 53: rain('Drizzle', 1), 55: rain('Drizzle', 2), 56: rain('Freezing drizzle', 1), 57: rain('Freezing drizzle', 2),
  61: rain('Light rain', 1), 63: rain('Rain', 2), 65: rain('Heavy rain', 3), 66: rain('Freezing rain', 2), 67: rain('Freezing rain', 3),
  71: snow('Light snow', 1), 73: snow('Snow', 2), 75: snow('Heavy snow', 3), 77: snow('Snow grains', 1),
  80: rain('Showers', 1), 81: rain('Showers', 2), 82: rain('Heavy showers', 3), 85: snow('Snow showers', 2), 86: snow('Heavy snow showers', 3),
  95: rain('Thunderstorm', 3), 96: rain('Thunderstorm', 3), 99: rain('Thunderstorm', 3),
};

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function fromOpenMeteo(raw: unknown): Weather {
  const cur = (raw as { current?: Record<string, unknown> } | null | undefined)?.current;
  if (typeof cur !== 'object' || cur === null) return FAIR;
  const code = num(cur.weather_code), kind = code === null ? undefined : KINDS[code];
  if (!kind) return FAIR;
  const cloud = num(cur.cloud_cover);
  return {
    cover: cloud === null ? FAIR.cover : Math.min(1, Math.max(0, cloud / 100)),
    precip: kind.precip ?? 'none', intensity: kind.intensity ?? 0, fog: kind.fog === true, label: kind.label,
    tempC: num(cur.temperature_2m),
  };
}

export function formatTemp(tempC: number | null, unit: 'C' | 'F'): string {
  if (tempC === null) return '';
  const v = Math.round(unit === 'F' ? tempC * 9 / 5 + 32 : tempC);
  return `${v === 0 ? 0 : v}°${unit}`;
}

export const summary = (w: Weather, unit: 'C' | 'F'): string => [w.label, formatTemp(w.tempC, unit)].filter(Boolean).join(' · ');

const US_ZONES = /^(America\/(New_York|Chicago|Denver|Phoenix|Los_Angeles|Anchorage|Detroit|Boise|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak|Menominee|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+)|Pacific\/Honolulu)$/;
/** Celsius unless the language region AND the device's time zone both say a Fahrenheit country: many browsers elsewhere are set to English (US). */
export function usesFahrenheit(locale: string, timeZone: string): boolean {
  const region = locale.split(/[-_]/)[1]?.toUpperCase();
  return (region === 'US' && US_ZONES.test(timeZone)) || (region === 'LR' && timeZone === 'Africa/Monrovia');
}
