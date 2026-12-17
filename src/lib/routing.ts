import type { TransportMode } from "../types/travel.ts";

export interface GeoPoint {
  id: string;
  lat: number;
  lng: number;
}

export interface TravelLeg {
  minutes: number;
  km: number;
}

export type DistanceMatrix = Record<string, Record<string, TravelLeg>>;

/** Haversine distance in kilometers between two lat/lng coordinates. */
export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Estimate travel leg via Haversine + mode speed heuristics as a resilient fallback. */
export function estimateTravelLeg(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
  mode: TransportMode
): TravelLeg {
  const straightKm = haversineKm(a.lat, a.lng, b.lat, b.lng);
  const roadKm = Math.round(straightKm * 1.28 * 10) / 10;

  if (roadKm < 0.05) return { minutes: 2, km: 0.1 };

  let speedKmh = 25;
  let overheadMins = 5;

  if (mode === "walking") {
    speedKmh = 4.5;
    overheadMins = 1;
  } else if (mode === "driving") {
    speedKmh = 28;
    overheadMins = 5;
  } else {
    // transit: walking for short hops, metro/bus + wait time for longer hops
    if (roadKm <= 1.0) {
      speedKmh = 4.5;
      overheadMins = 2;
    } else {
      speedKmh = 22;
      overheadMins = 10;
    }
  }

  const minutes = Math.max(3, Math.round((roadKm / speedKmh) * 60 + overheadMins));
  return { minutes, km: roadKm };
}

/**
 * Compute all-pairs travel time & distance matrix using free OSRM public server,
 * gracefully falling back to Haversine road-factor heuristics if OSRM is unavailable.
 */
export async function computeDistanceMatrix(
  points: GeoPoint[],
  mode: TransportMode
): Promise<DistanceMatrix> {
  const matrix: DistanceMatrix = {};
  for (const p of points) {
    matrix[p.id] = {};
  }

  if (points.length <= 1) {
    if (points.length === 1) {
      matrix[points[0].id][points[0].id] = { minutes: 0, km: 0 };
    }
    return matrix;
  }

  // OSRM public demo server supports driving / foot profiles
  const osrmProfile = mode === "walking" ? "foot" : "driving";
  const coordStr = points.map((p) => `${p.lng},${p.lat}`).join(";");
  const url = `https://router.project-osrm.org/table/v1/${osrmProfile}/${coordStr}?annotations=duration,distance`;

  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(7000),
      headers: { "User-Agent": "ReelRouteTravelPlanner/0.1" },
    });

    if (res.ok) {
      const data = (await res.json()) as {
        code?: string;
        durations?: Array<Array<number | null>>;
        distances?: Array<Array<number | null>>;
      };

      if (data.code === "Ok" && data.durations && data.distances) {
        for (let i = 0; i < points.length; i++) {
          for (let j = 0; j < points.length; j++) {
            const pA = points[i];
            const pB = points[j];
            if (i === j) {
              matrix[pA.id][pB.id] = { minutes: 0, km: 0 };
              continue;
            }
            const durSec = data.durations[i]?.[j];
            const distM = data.distances[i]?.[j];
            if (durSec != null && distM != null) {
              const km = Math.round((distM / 1000) * 10) / 10;
              let minutes = Math.max(2, Math.round(durSec / 60));
              // Transit adjustment from driving duration: add transfer/wait overhead
              if (mode === "transit") {
                if (km <= 0.9) {
                  minutes = Math.max(3, Math.round((km / 4.5) * 60));
                } else {
                  minutes = Math.round(minutes * 1.25 + 8);
                }
              }
              matrix[pA.id][pB.id] = { minutes, km };
            } else {
              matrix[pA.id][pB.id] = estimateTravelLeg(pA, pB, mode);
            }
          }
        }
        return matrix;
      }
    }
  } catch {
    // Fallback below
  }

  // Resilient Haversine fallback
  for (const pA of points) {
    for (const pB of points) {
      matrix[pA.id][pB.id] =
        pA.id === pB.id
          ? { minutes: 0, km: 0 }
          : estimateTravelLeg(pA, pB, mode);
    }
  }

  return matrix;
}
