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
 * Clean a pasted Google Maps address (e.g. "700台南市中西區民族路二段212號")
 * into progressive OSM-friendly queries: [cleaned full address, street-level fallback].
 */
export function buildAddressSearchQueries(rawAddress: string): string[] {
  const cleaned = rawAddress
    .replace(/^[\s〒]?\d{3,6}[-\s]?/, "") // strip leading TW/JP postal codes like 700 / 106-0032
    .replace(/^(台灣|臺灣|中華民國|日本)\s*/, "")
    .replace(/(\d+樓.*|B\d+.*|\d+F.*)$/i, "")
    .trim();

  if (!cleaned) return [];

  const queries = [cleaned];
  // OSM often indexes street+district even if exact house number ("212號") is missing
  const withoutNumber = cleaned
    .replace(/\d+(?:之\d+)?(?:-\d+)?號.*$/, "")
    .trim();
  if (withoutNumber && withoutNumber !== cleaned && withoutNumber.length >= 4) {
    queries.push(withoutNumber);
  }
  return Array.from(new Set(queries));
}

/**
 * 3-layer zero-cost geocoding strategy:
 * L1: Explicit address (if user pasted one) or Exact place name + destination via OSM Nominatim / Photon
 * L2: Address / street fallback or area_hint + destination via OSM (marked "approximate")
 * L3: AI-provided reference lat/lng (marked "approximate") or "unlocated"
 */
export async function resolvePlaceLocation(params: {
  name: string;
  destination: string;
  address?: string | null;
  areaHint?: string | null;
  aiLat?: number | null;
  aiLng?: number | null;
  preferAddress?: boolean;
}): Promise<GeocodeResult> {
  const {
    name,
    destination,
    address,
    areaHint,
    aiLat,
    aiLng,
    preferAddress = false,
  } = params;

  const addressQueries = address ? buildAddressSearchQueries(address) : [];

  // When user explicitly entered/updated an address, geocode the address first!
  if (preferAddress && addressQueries.length > 0) {
    for (let i = 0; i < addressQueries.length; i++) {
      const q = addressQueries[i];
      const res = (await queryNominatim(q)) || (await queryPhoton(q));
      if (res) {
        return {
          lat: res.lat,
          lng: res.lng,
          address: address || res.display_name,
          precision: i === 0 ? "exact" : "approximate",
        };
      }
    }
  }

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

  // Layer 2: Address (full & street-level) or nearby landmark/district + destination
  const secondaryCandidates = [
    ...addressQueries,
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
