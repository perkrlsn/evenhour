import { describe, expect, test } from 'vitest';
import { browserTz, coordsPlace, isSavedPlace, locate, parseCoords, validTz } from './place.ts';

describe('parseCoords', () => {
  test('reads "lat, lon", including signs', () => {
    expect(parseCoords('59.33, 18.07')).toEqual({ ok: true, lat: 59.33, lon: 18.07 });
    expect(parseCoords('-33.87, 151.21')).toMatchObject({ ok: true, lat: -33.87 });
    expect(parseCoords('+59, 18')).toMatchObject({ ok: true });
  });
  test('rejects out-of-range values with a message', () => {
    expect(parseCoords('95, 10')).toMatchObject({ ok: false, error: expect.stringContaining('Latitude') });
    expect(parseCoords('10, 200')).toMatchObject({ ok: false, error: expect.stringContaining('Longitude') });
  });
  test('ignores text that is not coordinates', () => {
    expect(parseCoords('abc')).toBeNull(); expect(parseCoords('')).toBeNull(); expect(parseCoords('  ')).toBeNull(); expect(parseCoords('59.33')).toBeNull();
  });
});

describe('coordsPlace', () => {
  test('finds the exact time zone for the point', async () => {
    expect((await coordsPlace(57.7, 11.9)).tz).toBe('Europe/Stockholm');
    expect((await coordsPlace(35.68, 139.69)).tz).toBe('Asia/Tokyo');
    expect((await coordsPlace(-33.87, 151.21)).tz).toBe('Australia/Sydney');
  });
  test('works for a point at sea (nautical zone) and labels it with the coordinates', async () => {
    const p = await coordsPlace(0, -30);
    expect(() => new Intl.DateTimeFormat('en', { timeZone: p.tz })).not.toThrow(); expect(p.label).toBe('0.00°, -30.00°');
  });
  test('labels with the coordinates', async () => { expect((await coordsPlace(57.7, 11.9)).label).toBe('57.70°, 11.90°'); });
});

describe('coordsPlace fallback', () => {
  test('if the lookup fails the label says which time zone is being used', async () => {
    const p = await coordsPlace(10, 20, () => Promise.reject(new Error('chunk 404')));
    expect(p.tz).toBe(browserTz()); expect(p.label).toBe(`10.00°, 20.00° · times in ${browserTz()}`);
  });
});

describe('validTz', () => {
  test('keeps a known zone and replaces an unknown one with the browser zone', () => {
    expect(validTz('Europe/Stockholm')).toBe('Europe/Stockholm'); expect(validTz('Mars/Olympus_Mons')).toBe(browserTz());
  });
});

describe('locate', () => {
  test('resolves the position from the browser', async () => {
    const geo = { getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 1.5, longitude: 2.5 } } as GeolocationPosition) } as Geolocation;
    expect(await locate(geo)).toEqual({ lat: 1.5, lon: 2.5 });
  });
  test('rejects on denial and when geolocation is missing', async () => {
    const denied = { getCurrentPosition: (_: PositionCallback, fail: PositionErrorCallback) => fail({ code: 1 } as GeolocationPositionError) } as Geolocation;
    await expect(locate(denied)).rejects.toBeTruthy(); await expect(locate(undefined)).rejects.toBeTruthy();
  });
});

describe('isSavedPlace: only trust a remembered location that is fully valid', () => {
  const ok = { lat: 57.7, lon: 11.9, tz: 'Europe/Stockholm', label: 'Gothenburg, Sweden' };
  test('accepts a good one', () => { expect(isSavedPlace(ok)).toBe(true); });
  test('rejects missing, wrong-typed, non-finite and out-of-range values', () => {
    for (const bad of [null, undefined, 'x', 5, {}, { ...ok, lat: Infinity }, { ...ok, lon: Number.NaN }, { ...ok, lat: 91 }, { ...ok, lon: -181 }, { ...ok, label: undefined }, { ...ok, label: 7 }, { ...ok, tz: 'Mars/Phobos' }, { ...ok, tz: 3 }, { lat: '57', lon: '11', tz: 'UTC', label: 'x' }])
      expect(isSavedPlace(bad), JSON.stringify(bad)).toBe(false);
  });
});
