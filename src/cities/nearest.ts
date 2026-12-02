import type { NearRow } from './shards.ts';

const R_KM = 6371, RAD = Math.PI / 180;
function km(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = (lat2 - lat1) * RAD, dLon = (lon2 - lon1) * RAD;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLon / 2) ** 2; // haversine: right across the antimeridian too
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** The closest city within `maxKm` (a tie goes to the bigger one), or null. */
export function nearestCity(rows: NearRow[], lat: number, lon: number, maxKm = 50): NearRow | null {
  let best: NearRow | null = null, bestKm = Infinity;
  for (const r of rows) {
    const d = km(lat, lon, r[1], r[2]);
    if (d <= maxKm && (d < bestKm - 1e-9 || (Math.abs(d - bestKm) <= 1e-9 && best !== null && r[3] > best[3]))) { best = r; bestKm = d; }
  }
  return best;
}

export const nearLabel = (row: NearRow | null): string => (row ? `Near ${row[0]}` : 'Your location');
