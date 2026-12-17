"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import {
  CATEGORY_META,
  DAY_COLORS,
  DAY_OF_WEEK_LABELS,
  type ItineraryItem,
  type Place,
} from "@/types/travel";

interface TravelMapProps {
  mode: "pool" | "itinerary";
  places: Place[];
  itinerary: ItineraryItem[];
  activeDay: number | "all";
  selectedPlaceId: string | null;
  onSelectPlace: (placeId: string) => void;
  relocatingPlaceId: string | null;
  onPickLocation: (placeId: string, lat: number, lng: number) => void;
  hotel?: { name: string; lat: number; lng: number } | null;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default function TravelMap({
  mode,
  places,
  itinerary,
  activeDay,
  selectedPlaceId,
  onSelectPlace,
  relocatingPlaceId,
  onPickLocation,
  hotel,
}: TravelMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markersByPlaceIdRef = useRef<Map<string, L.Marker>>(new Map());
  const hasAutoFittedRef = useRef<string>("");

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [25.033, 121.5654],
      zoom: 12,
      zoomControl: true,
    });

    // Clean, free, no-API-key CartoDB Voyager basemap
    L.tileLayer(
      "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
      {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>',
        maxZoom: 19,
      }
    ).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Click-to-relocate listener
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!relocatingPlaceId) {
      map.getContainer().style.cursor = "";
      return;
    }

    map.getContainer().style.cursor = "crosshair";
    const handler = (e: L.LeafletMouseEvent) => {
      onPickLocation(relocatingPlaceId, e.latlng.lat, e.latlng.lng);
    };
    map.on("click", handler);
    return () => {
      map.off("click", handler);
      map.getContainer().style.cursor = "";
    };
  }, [relocatingPlaceId, onPickLocation]);

  // Render markers and route polylines
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerGroupRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markersByPlaceIdRef.current.clear();

    const boundsPoints: L.LatLngExpression[] = [];

    // Optional hotel pin
    if (hotel && Number.isFinite(hotel.lat) && Number.isFinite(hotel.lng)) {
      const hotelIcon = L.divIcon({
        className: "",
        html: `<div class="reelroute-pin" style="width:32px;height:32px;background:#1C1B18;">🏨</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });
      L.marker([hotel.lat, hotel.lng], { icon: hotelIcon })
        .bindPopup(
          `<div style="min-width:160px"><strong>🏨 ${escapeHtml(hotel.name)}</strong><div style="font-size:12px;color:#6B685F;margin-top:2px">住宿參考起終點</div></div>`
        )
        .addTo(layer);
      boundsPoints.push([hotel.lat, hotel.lng]);
    }

    if (mode === "itinerary" && itinerary.length > 0) {
      const filtered =
        activeDay === "all"
          ? itinerary
          : itinerary.filter((it) => it.day_number === activeDay);

      // Group by day to draw route polylines
      const byDay = new Map<number, ItineraryItem[]>();
      for (const item of filtered) {
        if (!byDay.has(item.day_number)) byDay.set(item.day_number, []);
        byDay.get(item.day_number)!.push(item);
      }

      for (const [dayNum, items] of byDay.entries()) {
        const color = DAY_COLORS[(dayNum - 1) % DAY_COLORS.length];
        const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order);
        const lineCoords: L.LatLngExpression[] = [];

        if (hotel) {
          lineCoords.push([hotel.lat, hotel.lng]);
        }

        sorted.forEach((item, idx) => {
          const p = item.place;
          if (!p || p.lat === null || p.lng === null) return;
          lineCoords.push([p.lat, p.lng]);
          boundsPoints.push([p.lat, p.lng]);

          const isSelected = selectedPlaceId === p.id;
          const icon = L.divIcon({
            className: "",
            html: `<div class="reelroute-pin ${
              isSelected ? "reelroute-pin-selected" : ""
            }" style="width:30px;height:30px;background:${color};">${idx + 1}</div>`,
            iconSize: [30, 30],
            iconAnchor: [15, 15],
          });

          const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            p.name + (p.address ? " " + p.address : "")
          )}`;

          const popupHtml = `
            <div style="min-width:200px;max-width:250px;">
              <div style="font-size:11px;font-weight:700;color:${color};">Day ${dayNum} · #${idx + 1} (${escapeHtml(item.start_time)}-${escapeHtml(item.end_time)})</div>
              <div style="font-weight:700;font-size:14px;margin:2px 0 4px;">${escapeHtml(p.name)}</div>
              ${p.highlights ? `<div style="font-size:12px;color:#44403C;margin-bottom:4px;">${escapeHtml(p.highlights)}</div>` : ""}
              ${item.ai_note ? `<div style="font-size:11px;color:#0F766E;background:#F0FDFA;padding:4px 6px;border-radius:6px;margin-bottom:6px;">✨ ${escapeHtml(item.ai_note)}</div>` : ""}
              <a href="${gmapsUrl}" target="_blank" rel="noreferrer" style="font-size:11px;color:#2563EB;text-decoration:underline;">在 Google Maps 開啟 ↗</a>
            </div>
          `;

          const marker = L.marker([p.lat, p.lng], { icon })
            .bindPopup(popupHtml)
            .on("click", () => onSelectPlace(p.id))
            .addTo(layer);

          markersByPlaceIdRef.current.set(p.id, marker);
        });

        if (lineCoords.length >= 2) {
          L.polyline(lineCoords, {
            color,
            weight: 3.5,
            opacity: 0.85,
            dashArray: "8 6",
          }).addTo(layer);
        }
      }
    } else {
      // Pool mode: color pins by category
      for (const p of places) {
        if (p.lat === null || p.lng === null) continue;
        boundsPoints.push([p.lat, p.lng]);

        const meta = CATEGORY_META[p.category] || CATEGORY_META.other;
        const isSelected = selectedPlaceId === p.id;
        const icon = L.divIcon({
          className: "",
          html: `<div class="reelroute-pin ${
            isSelected ? "reelroute-pin-selected" : ""
          }" style="width:32px;height:32px;background:${meta.color};font-size:14px;">${meta.emoji}</div>`,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });

        const closedStr =
          p.closed_days && p.closed_days.length > 0
            ? `公休：${p.closed_days.map((d) => DAY_OF_WEEK_LABELS[d]).join("、")}`
            : "";
        const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          p.name + (p.address ? " " + p.address : "")
        )}`;

        const popupHtml = `
          <div style="min-width:200px;max-width:250px;">
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;">
              <span style="font-size:11px;font-weight:700;padding:2px 6px;border-radius:99px;background:${meta.bg};color:${meta.color};">${meta.label}</span>
              ${p.must_go ? `<span style="font-size:11px;font-weight:700;color:#B45309;">★ 必去</span>` : ""}
            </div>
            <div style="font-weight:700;font-size:14px;margin-bottom:4px;">${escapeHtml(p.name)}</div>
            ${p.highlights ? `<div style="font-size:12px;color:#44403C;margin-bottom:4px;">${escapeHtml(p.highlights)}</div>` : ""}
            ${closedStr ? `<div style="font-size:11px;color:#B91C1C;margin-bottom:4px;">${escapeHtml(closedStr)}</div>` : ""}
            <div style="font-size:11px;color:#78716C;margin-bottom:6px;">推薦人：${escapeHtml(p.added_by)} · 👍 ${p.votes}</div>
            <a href="${gmapsUrl}" target="_blank" rel="noreferrer" style="font-size:11px;color:#2563EB;text-decoration:underline;">在 Google Maps 核對 ↗</a>
          </div>
        `;

        const marker = L.marker([p.lat, p.lng], { icon })
          .bindPopup(popupHtml)
          .on("click", () => onSelectPlace(p.id))
          .addTo(layer);

        markersByPlaceIdRef.current.set(p.id, marker);
      }
    }

    const fitKey = `${mode}-${activeDay}-${boundsPoints.length}`;
    if (boundsPoints.length > 0 && hasAutoFittedRef.current !== fitKey) {
      hasAutoFittedRef.current = fitKey;
      const bounds = L.latLngBounds(boundsPoints);
      map.fitBounds(bounds, { padding: [46, 46], maxZoom: 15 });
    }
  }, [mode, places, itinerary, activeDay, selectedPlaceId, hotel, onSelectPlace]);

  // Pan smoothly and open popup when selectedPlaceId changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedPlaceId) return;
    const marker = markersByPlaceIdRef.current.get(selectedPlaceId);
    if (marker) {
      map.flyTo(marker.getLatLng(), Math.max(map.getZoom(), 14), {
        duration: 0.45,
      });
      marker.openPopup();
    }
  }, [selectedPlaceId]);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />
      {relocatingPlaceId && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[1000] bg-[#1C1B18] text-white px-4 py-2 rounded-full text-xs font-semibold shadow-lg flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#E05A47] animate-pulse" />
          請在地圖上點擊正確位置來更新座標
        </div>
      )}
    </div>
  );
}
