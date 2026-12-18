---
name: free-map-and-hybrid-ai-planner
description: >-
  Implement an interactive zero-cost Leaflet + OpenStreetMap visualization, 3-layer
  free geocoding with manual pin relocation, and a hybrid deterministic + LLM route
  and schedule planner (OSRM distance matrix + opening-hours/closed-day validation +
  Gemini sequencing). Use for any location-based app such as travel planners, food
  maps, exhibition hopping, campus guides, or local event itineraries.
---

# Zero-Cost Interactive Map & Hybrid AI Route Planner

Build accurate location visualization and conflict-free route planning **without Google Maps Platform billing or credit cards**, while preventing LLM scheduling hallucinations.

## Step 1: Zero-Cost Interactive Map (Leaflet + OpenStreetMap)

1. **Avoid React peer-dependency conflicts**: Use vanilla `leaflet` directly inside a client component (`TravelMap.tsx`) loaded via `next/dynamic(..., { ssr: false })`, importing `"leaflet/dist/leaflet.css"` in `layout.tsx`.
2. **Reliable Free Tile Layer**:
   - Prefer standard OpenStreetMap tiles: `https://tile.openstreetmap.org/{z}/{x}/{y}.png` (do not assume third-party CDN basemaps like CartoDB will remain unblocked across all networks).
3. **Custom Pins & Controls**:
   - Render crisp inline SVG icons inside `L.divIcon` (matching Lucide strokes — never raw emojis) colored by category in Pool mode, and numbered day-colored pins connected by dashed `L.polyline` routes in Schedule mode.
   - Include a floating **"Fit All / 總覽全部"** button (`map.fitBounds`) and an interactive **Click-to-Relocate** mode (`crosshair` cursor + explicit cancel banner) so users can fix any imprecise pin with one click.
   - Include a direct `https://www.google.com/maps/search/?api=1&query=...` verification/navigation link on every card and map popup (free, no API key).

## Step 2: 3-Layer Zero-Cost Geocoding (`resolvePlaceLocation`)

OpenStreetMap may miss brand-new alleys or pop-up stalls, so degrade gracefully across 3 tiers:
1. **L1 (`exact`)**: Query OSM Nominatim (`format=jsonv2&accept-language=zh-TW,en`), falling back to Komoot Photon (`photon.komoot.io/api/`), with `"{name} {destination}"`. Always set a descriptive `User-Agent` and 6s timeout.
2. **L2 (`approximate`)**: Retry Nominatim/Photon using extracted `address` or `area_hint + destination` (e.g., district or nearest transit station).
3. **L3 (`approximate` / `unlocated`)**: Use plausible AI-provided reference `lat`/`lng` (rejecting `(0, 0)`), or mark `unlocated` with a visible UI badge prompting one-click map relocation.

## Step 3: Hybrid Deterministic + AI Route Planning

Never ask an LLM alone to guess travel times or remember closed days. Split planning into 3 stages:

1. **Real Road Distance Matrix (`computeDistanceMatrix`)**:
   - Call the free OSRM Table API (`https://router.project-osrm.org/table/v1/{driving|foot}/{lng,lat;...}?annotations=duration,distance`) with a 7s timeout.
   - For `transit` mode, use walking time for short hops (`≤ 0.9 km`) and adjust driving time (`× 1.25 + 8 min` transfer overhead) for longer hops.
   - Automatically fall back to **Haversine × 1.28 road factor** heuristics if OSRM times out.
2. **LLM Semantic Sequencing**:
   - Pre-compute exact calendar dates, weekday keys (`mon`–`sun`), `closed_place_ids` per day, and each venue's top-6 nearest neighbors from the OSRM matrix.
   - Pass these constraints plus `must_go`, `votes`, `stay_duration_mins`, daily start/end window, and user pace to Gemini (`temperature: 0.25`, strict JSON output).
3. **Deterministic Post-Validation & Manual Reorder (`validateScheduledItem`)**:
   - After AI generation AND after every manual reorder / day switch (`PATCH .../reorder`), recompute non-overlapping start/end times using real travel legs and flag deterministic warnings:
     - `closed_on_day` (matches `closed_days` or `opening_hours[dow] === "closed"`)
     - `outside_hours` (supports split shifts like `11:30-14:30, 17:30-21:00` and overnight hours like `18:00-01:00`)
     - `exceeds_day_end` (> 15 min past `daily_end_time`)
     - `unlocated`

## Validation

- Write unit tests with `node --experimental-strip-types --test` covering time parsing, weekday mapping, split/overnight opening windows, closed-day conflict detection, and duplicate name normalization.
- Test manual reordering onto a closed day and confirm the amber warning badge triggers immediately.
