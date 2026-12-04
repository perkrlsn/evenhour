import { describe, expect, test } from 'vitest';
import { FAIR, formatTemp, fromOpenMeteo, parseForecast, summary, usesFahrenheit } from './conditions.ts';

const cur = (c: Record<string, unknown>) => ({ current: c });

describe('fromOpenMeteo', () => {
  test('clear sky takes its cover from cloud_cover', () => {
    const w = fromOpenMeteo(cur({ weather_code: 0, cloud_cover: 10, temperature_2m: 3.4 }));
    expect(w.cover).toBeCloseTo(0.1); expect(w.label).toBe('Clear'); expect(w.tempC).toBe(3.4); expect(w.precip).toBe('none');
  });
  test('overcast', () => {
    const w = fromOpenMeteo(cur({ weather_code: 3, cloud_cover: 100 }));
    expect(w.label).toBe('Overcast'); expect(w.cover).toBe(1);
  });
  test('fog codes', () => {
    for (const code of [45, 48]) { const w = fromOpenMeteo(cur({ weather_code: code, cloud_cover: 100 })); expect(w.fog).toBe(true); expect(w.label).toBe('Fog'); }
  });
  test('rain intensities', () => {
    expect(fromOpenMeteo(cur({ weather_code: 61 })).intensity).toBe(1);
    expect(fromOpenMeteo(cur({ weather_code: 63 })).intensity).toBe(2);
    expect(fromOpenMeteo(cur({ weather_code: 65 }))).toMatchObject({ precip: 'rain', intensity: 3 });
    expect(fromOpenMeteo(cur({ weather_code: 53 }))).toMatchObject({ precip: 'rain', intensity: 1 });
    expect(fromOpenMeteo(cur({ weather_code: 81 }))).toMatchObject({ precip: 'rain' });
  });
  test('snow intensities', () => {
    expect(fromOpenMeteo(cur({ weather_code: 71 }))).toMatchObject({ precip: 'snow', intensity: 1 });
    expect(fromOpenMeteo(cur({ weather_code: 73 })).intensity).toBe(2);
    expect(fromOpenMeteo(cur({ weather_code: 75 })).intensity).toBe(3);
    expect(fromOpenMeteo(cur({ weather_code: 77 })).precip).toBe('snow');
    expect(fromOpenMeteo(cur({ weather_code: 86 })).precip).toBe('snow');
  });
  test('thunderstorm is heavy rain', () => {
    expect(fromOpenMeteo(cur({ weather_code: 95 }))).toMatchObject({ precip: 'rain', intensity: 3, label: 'Thunderstorm' });
  });
  test('anything unusable is fair weather', () => {
    for (const raw of [null, undefined, {}, 'x', 5, cur({ weather_code: 123 }), cur({}), { current: null }]) expect(fromOpenMeteo(raw)).toEqual(FAIR);
  });
  test('cover is clamped to 0..1', () => {
    expect(fromOpenMeteo(cur({ weather_code: 3, cloud_cover: 250 })).cover).toBe(1);
    expect(fromOpenMeteo(cur({ weather_code: 3, cloud_cover: -5 })).cover).toBe(0);
  });
});

describe('temperature', () => {
  test('formats and converts', () => {
    expect(formatTemp(3.4, 'C')).toBe('3°C'); expect(formatTemp(0, 'F')).toBe('32°F'); expect(formatTemp(37, 'F')).toBe('99°F');
    expect(formatTemp(-0.4, 'C')).toBe('0°C'); expect(formatTemp(null, 'C')).toBe('');
  });
  test('summary joins label and temperature', () => {
    expect(summary({ ...FAIR, label: 'Overcast', tempC: 3 }, 'C')).toBe('Overcast, 3°C');
    expect(summary({ ...FAIR, label: 'Snow', tempC: -2 }, 'C')).toBe('Snow, -2°C'); // no dash-like dot before the number: it read as a minus sign
    expect(summary({ ...FAIR, label: 'Overcast', tempC: null }, 'C')).toBe('Overcast');
  });
  test('Fahrenheit only when the language region AND the time zone are both in a Fahrenheit country', () => {
    for (const tz of ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu', 'America/Indiana/Indianapolis', 'America/Detroit']) expect(usesFahrenheit('en-US', tz)).toBe(true);
    expect(usesFahrenheit('es-US', 'America/Chicago')).toBe(true); expect(usesFahrenheit('en-LR', 'Africa/Monrovia')).toBe(true);
  });
  test('an English (US) browser outside the US gets Celsius, as does everyone else', () => {
    for (const tz of ['Europe/Stockholm', 'Europe/London', 'Asia/Tokyo', 'America/Toronto', 'America/Mexico_City', 'America/Sao_Paulo', 'UTC', '']) expect(usesFahrenheit('en-US', tz)).toBe(false);
    for (const [locale, tz] of [['sv-SE', 'America/New_York'], ['en-GB', 'America/New_York'], ['en', 'America/Chicago'], ['', 'America/Chicago'], ['my-MM', 'Asia/Yangon']] as const) expect(usesFahrenheit(locale, tz)).toBe(false);
  });
});

describe('parseForecast', () => {
  const current = { weather_code: 3, cloud_cover: 90, temperature_2m: 3 };
  const hourly = (o: Record<string, unknown[]>) => parseForecast({ current, hourly: o })!.hours;
  test('hours carry their time in milliseconds', () => {
    const h = hourly({ time: [3600, 7200], weather_code: [0, 73], cloud_cover: [10, 100], temperature_2m: [1, -2] });
    expect(h.map(x => x.t)).toEqual([3_600_000, 7_200_000]); expect(h[1]!.w).toMatchObject({ label: 'Snow', precip: 'snow', tempC: -2, cover: 1 });
  });
  test('an hour that cannot be used is left out', () => {
    const h = hourly({ time: [3600, 7200, 10800, null], weather_code: [null, 999, 0, 0], cloud_cover: [1, 1, null, 1], temperature_2m: [1, 1, null, 1] });
    expect(h).toHaveLength(1); expect(h[0]!.w.tempC).toBeNull(); expect(h[0]!.w.cover).toBe(FAIR.cover);
  });
  test('no hourly block means no hours; an unusable answer is null', () => {
    expect(parseForecast({ current })!.hours).toEqual([]); expect(parseForecast({})).toBeNull();
  });
});
