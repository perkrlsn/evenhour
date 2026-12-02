// Where the viewer is: typed coordinates or browser geolocation. (City search lives in cities/.)
export interface Place { lat: number; lon: number; tz: string; label: string }
export type Coords = { ok: true; lat: number; lon: number } | { ok: false; error: string };

const COORDS = /^\s*([+-]?\d+(?:\.\d+)?)\s*[,;\s]\s*([+-]?\d+(?:\.\d+)?)\s*$/;

/** null when the text does not look like coordinates; otherwise the parsed (and range-checked) pair. */
export function parseCoords(text: string): Coords | null {
  const m = COORDS.exec(text);
  if (!m) return null;
  const lat = parseFloat(m[1]!), lon = parseFloat(m[2]!);
  if (lat < -90 || lat > 90) return { ok: false, error: 'Latitude must be between -90 and 90.' };
  if (lon < -180 || lon > 180) return { ok: false, error: 'Longitude must be between -180 and 180.' };
  return { ok: true, lat, lon };
}

export const browserTz = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The zone itself if this browser knows it (older ICU lacks newer zones like Europe/Kyiv), else the browser's zone. */
export function validTz(tz: string): string {
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return tz; } catch { return browserTz(); }
}

/** A remembered location is used only if every field is sane (finite, in range, known time zone). */
export function isSavedPlace(x: unknown): x is Place {
  if (typeof x !== 'object' || x === null) return false;
  const p = x as Record<string, unknown>;
  if (typeof p.lat !== 'number' || typeof p.lon !== 'number' || typeof p.label !== 'string' || typeof p.tz !== 'string') return false;
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: p.tz }); return true; } catch { return false; }
}

const defaultLookup = async (lat: number, lon: number): Promise<string> => (await import('@photostructure/tz-lookup')).default(lat, lon);

/**
 * A place for raw coordinates, with the exact time zone from an offline polygon lookup (loaded on first use).
 * If the lookup cannot run (e.g. its chunk fails to load) the browser's zone is used and the label says so.
 */
export async function coordsPlace(lat: number, lon: number, lookup: (lat: number, lon: number) => Promise<string> = defaultLookup): Promise<Place> {
  const coords = `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
  try {
    const tz = await lookup(lat, lon);
    if (validTz(tz) === tz) return { lat, lon, tz, label: coords };
  } catch { /* fall through to the browser zone */ }
  const tz = browserTz();
  return { lat, lon, tz, label: `${coords} · times in ${tz}` };
}

/** The browser's position, or a rejection if it is denied or unavailable. */
export function locate(geo: Geolocation | undefined): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!geo?.getCurrentPosition) return reject(new Error('Geolocation is unavailable.'));
    geo.getCurrentPosition(pos => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }), err => reject(err ?? new Error('Location denied.')), { timeout: 10_000, maximumAge: 600_000 });
  });
}
