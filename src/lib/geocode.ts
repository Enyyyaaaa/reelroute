import type { GeoPrecision } from "../types/travel.ts";

export interface GeocodeResult {
  lat: number | null;
  lng: number | null;
  address: string | null;
  precision: GeoPrecision;
}

const USER_AGENT = "ReelRouteTravelPlanner/0.1 (student-final-project)";

async function queryNominatim(query: string): Promise<{
  lat: number;
  lng: number;
  display_name: string;
} | null> {
  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", query);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "1");
    url.searchParams.set("accept-language", "zh-TW,en");

    const res = await fetch(url.toString(), {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{
      lat: string;
      lon: string;
      display_name: string;
    }>;
    if (!data.length) return null;
    return {
      lat: Number(data[0].lat),
      lng: Number(data[0].lon),
      display_name: data[0].display_name,
    };
  } catch {
    return null;
  }
}

async function queryPhoton(query: string): Promise<{
  lat: number;
  lng: number;
  display_name: string;
} | null> {
  try {
    const url = new URL("https://photon.komoot.io/api/");
    url.searchParams.set("q", query);
    url.searchParams.set("limit", "1");

    const res = await fetch(url.toString(), {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      features?: Array<{
        geometry: { coordinates: [number, number] };
        properties: {
          name?: string;
          street?: string;
          city?: string;
          country?: string;
        };
      }>;
    };
    const first = data.features?.[0];
    if (!first) return null;
    const [lng, lat] = first.geometry.coordinates;
    const parts = [
      first.properties.country,
      first.properties.city,
      first.properties.street,
      first.properties.name,
    ].filter(Boolean);
    return {
      lat,
      lng,
      display_name: parts.join(" "),
    };
  } catch {
    return null;
  }
}

/**
 * 3-layer zero-cost geocoding strategy:
 * L1: Exact place name + destination via OSM Nominatim / Photon
 * L2: Address or area_hint + destination via OSM (marked "approximate")
 * L3: AI-provided reference lat/lng (marked "approximate") or "unlocated"
 */
export async function resolvePlaceLocation(params: {
  name: string;
  destination: string;
  address?: string | null;
  areaHint?: string | null;
  aiLat?: number | null;
  aiLng?: number | null;
}): Promise<GeocodeResult> {
  const { name, destination, address, areaHint, aiLat, aiLng } = params;

  // Layer 1: Place name + destination
  const primaryQuery = `${name} ${destination}`.trim();
  const l1Nom = await queryNominatim(primaryQuery);
  if (l1Nom) {
    return {
      lat: l1Nom.lat,
      lng: l1Nom.lng,
      address: address || l1Nom.display_name,
      precision: "exact",
    };
  }

  const l1Photon = await queryPhoton(primaryQuery);
  if (l1Photon) {
    return {
      lat: l1Photon.lat,
      lng: l1Photon.lng,
      address: address || l1Photon.display_name,
      precision: "exact",
    };
  }

  // Layer 2: Address or nearby landmark/district + destination
  const secondaryCandidates = [
    address ? `${address}` : "",
    areaHint ? `${areaHint} ${destination}` : "",
  ].filter((q) => q.trim().length > 0);

  for (const q of secondaryCandidates) {
    const res = (await queryNominatim(q)) || (await queryPhoton(q));
    if (res) {
      return {
        lat: res.lat,
        lng: res.lng,
        address: address || res.display_name,
        precision: "approximate",
      };
    }
  }

  // Layer 3: AI reference coordinates if plausible
  if (
    typeof aiLat === "number" &&
    typeof aiLng === "number" &&
    Math.abs(aiLat) <= 90 &&
    Math.abs(aiLng) <= 180 &&
    !(aiLat === 0 && aiLng === 0)
  ) {
    return {
      lat: aiLat,
      lng: aiLng,
      address: address || areaHint || null,
      precision: "approximate",
    };
  }

  return {
    lat: null,
    lng: null,
    address: address || areaHint || null,
    precision: "unlocated",
  };
}
