"use client";

import { useCallback, useEffect, useRef } from "react";
import L from "leaflet";
import { LocateFixed, X } from "lucide-react";
import {
  CATEGORY_META,
  DAY_COLORS,
  DAY_OF_WEEK_LABELS,
  type ItineraryItem,
  type Place,
} from "@/types/travel";
import { getCategoryPinSvg } from "@/components/CategoryIcon";
import { parsePlaceSummary } from "@/lib/place-summary";

interface TravelMapProps {
  mode: "pool" | "itinerary";
  places: Place[];
  itinerary: ItineraryItem[];
  activeDay: number | "all";
  selectedPlaceId: string | null;
  onSelectPlace: (placeId: string) => void;
  relocatingPlaceId: string | null;
  onCancelRelocate: () => void;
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
  onCancelRelocate,
  onPickLocation,
  hotel,
}: TravelMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markersByPlaceIdRef = useRef<Map<string, L.Marker>>(new Map());
  const boundsPointsRef = useRef<L.LatLngExpression[]>([]);
  const hasAutoFittedRef = useRef<string>("");

  const fitAllPoints = useCallback(() => {
    const map = mapRef.current;
    const pts = boundsPointsRef.current;
    if (!map || pts.length === 0) return;
    map.fitBounds(L.latLngBounds(pts), { padding: [52, 52], maxZoom: 15 });
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [25.033, 121.5654],
      zoom: 12,
      zoomControl: true,
    });

    // Free, no-API-key OpenStreetMap standard basemap
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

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

  // Render markers & route polylines
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerGroupRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markersByPlaceIdRef.current.clear();

    const boundsPoints: L.LatLngExpression[] = [];

    if (hotel && Number.isFinite(hotel.lat) && Number.isFinite(hotel.lng)) {
      const hotelIcon = L.divIcon({
        className: "",
        html: `<div class="reelroute-pin" style="width:34px;height:34px;background:#1C1B18;">${getCategoryPinSvg("hotel")}</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });
      L.marker([hotel.lat, hotel.lng], { icon: hotelIcon })
        .bindPopup(
          `<div style="min-width:160px"><div style="font-size:11px;font-weight:700;color:#545049;">住宿參考點</div><div style="font-weight:700;font-size:14px;color:#1C1B18;margin-top:2px;">${escapeHtml(hotel.name)}</div></div>`
        )
        .addTo(layer);
      boundsPoints.push([hotel.lat, hotel.lng]);
    }

    if (mode === "itinerary" && itinerary.length > 0) {
      const filtered =
        activeDay === "all"
          ? itinerary
          : itinerary.filter((it) => it.day_number === activeDay);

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
            <div style="min-width:200px;max-width:255px;">
              <div style="font-size:11px;font-weight:700;color:${color};font-variant-numeric:tabular-nums;">Day ${dayNum} · 第 ${idx + 1} 站（${escapeHtml(item.start_time)}–${escapeHtml(item.end_time)}）</div>
              <div style="font-weight:700;font-size:14px;color:#1C1B18;margin:3px 0 4px;">${escapeHtml(p.name)}</div>
              ${p.highlights ? `<div style="font-size:12px;color:#545049;margin-bottom:5px;">${escapeHtml(p.highlights)}</div>` : ""}
              ${item.ai_note ? `<div style="font-size:11px;color:#006E33;background:#E6F6EC;border:1px solid #B7E4C9;padding:5px 7px;border-radius:8px;margin-bottom:6px;">${escapeHtml(item.ai_note)}</div>` : ""}
              <a href="${gmapsUrl}" target="_blank" rel="noreferrer" style="font-size:11px;font-weight:600;color:#00853E;text-decoration:underline;text-underline-offset:2px;">在 Google Maps 導航 ↗</a>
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
      for (const p of places) {
        if (p.lat === null || p.lng === null) continue;
        boundsPoints.push([p.lat, p.lng]);

        const meta = CATEGORY_META[p.category] || CATEGORY_META.other;
        const isSelected = selectedPlaceId === p.id;
        const icon = L.divIcon({
          className: "",
          html: `<div class="reelroute-pin ${
            isSelected ? "reelroute-pin-selected" : ""
          }" style="width:34px;height:34px;background:${meta.color};">${getCategoryPinSvg(p.category)}</div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        });

        const closedStr =
          p.closed_days && p.closed_days.length > 0
            ? `公休：${p.closed_days.map((d) => DAY_OF_WEEK_LABELS[d]).join("、")}`
            : "";
        const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          p.name + (p.address ? " " + p.address : "")
        )}`;

        const summary = parsePlaceSummary(p.highlights, p.recommend_reason);
        const tagBadgesHtml =
          summary.tags.length > 0
            ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:5px;">${summary.tags
                .map(
                  (t) =>
                    `<span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:99px;background:#FFF0E8;color:#C83E20;border:1px solid #F9C9B6;">${escapeHtml(t.label)}</span>`
                )
                .join("")}</div>`
            : "";
        const bulletsHtml =
          summary.bullets.length > 0
            ? `<ul style="margin:0 0 6px 0;padding-left:14px;font-size:12px;color:#4E4B44;">${summary.bullets
                .map((b) => `<li>${escapeHtml(b)}</li>`)
                .join("")}</ul>`
            : "";

        const popupHtml = `
          <div style="min-width:205px;max-width:260px;">
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
              <span style="font-size:11px;font-weight:700;padding:2px 7px;border-radius:99px;background:${meta.bg};color:${meta.color};">${meta.label}</span>
              ${p.must_go ? `<span style="font-size:11px;font-weight:700;color:#B45309;">必去</span>` : ""}
            </div>
            <div style="font-weight:700;font-size:14px;color:#1C1B18;margin-bottom:4px;">${escapeHtml(p.name)}</div>
            ${tagBadgesHtml}
            ${bulletsHtml}
            ${closedStr ? `<div style="font-size:11px;font-weight:600;color:#B91C1C;margin-bottom:4px;">${escapeHtml(closedStr)}</div>` : ""}
            <div style="font-size:11px;color:#6B665D;margin-bottom:6px;">${escapeHtml(p.added_by)} 推 · ${p.votes} 票</div>
            <a href="${gmapsUrl}" target="_blank" rel="noreferrer" style="font-size:11px;font-weight:600;color:#00853E;text-decoration:underline;text-underline-offset:2px;">在 Google Maps 核對 ↗</a>
          </div>
        `;

        const marker = L.marker([p.lat, p.lng], { icon })
          .bindPopup(popupHtml)
          .on("click", () => onSelectPlace(p.id))
          .addTo(layer);

        markersByPlaceIdRef.current.set(p.id, marker);
      }
    }

    boundsPointsRef.current = boundsPoints;

    const fitKey = `${mode}-${activeDay}-${boundsPoints.length}`;
    if (boundsPoints.length > 0 && hasAutoFittedRef.current !== fitKey) {
      hasAutoFittedRef.current = fitKey;
      map.fitBounds(L.latLngBounds(boundsPoints), {
        padding: [52, 52],
        maxZoom: 15,
      });
    }
  }, [mode, places, itinerary, activeDay, selectedPlaceId, hotel, onSelectPlace]);

  // Pan smoothly and open popup when selectedPlaceId changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedPlaceId) return;
    const marker = markersByPlaceIdRef.current.get(selectedPlaceId);
    if (marker) {
      map.flyTo(marker.getLatLng(), Math.max(map.getZoom(), 14), {
        duration: 0.4,
      });
      marker.openPopup();
    }
  }, [selectedPlaceId]);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />

      {/* Quick Fit-All Button */}
      <button
        type="button"
        onClick={fitAllPoints}
        title="顯示全部地點範圍"
        className="absolute top-3 right-3 z-[1000] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/95 hover:bg-white border border-[#E5E1D8] text-xs font-semibold text-[#1C1B18] shadow-[0_4px_14px_rgba(28,27,24,0.12)] transition cursor-pointer"
      >
        <LocateFixed className="w-3.5 h-3.5 text-[#00853E]" />
        總覽全部
      </button>

      {/* Relocation Banner with explicit Cancel exit */}
      {relocatingPlaceId && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[1000] bg-[#181816] text-white pl-4 pr-2 py-2 rounded-full text-xs font-semibold shadow-xl flex items-center gap-2.5">
          <span className="w-2 h-2 rounded-full bg-[#00A651] animate-pulse" />
          <span>請在地圖上點擊正確位置來更新座標</span>
          <button
            type="button"
            onClick={onCancelRelocate}
            aria-label="取消微調座標"
            className="p-1 rounded-full hover:bg-white/15 transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
