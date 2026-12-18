"use client";

import {
  Building2,
  Coffee,
  Instagram,
  Landmark,
  Link2,
  MapPin,
  ShoppingBag,
  Sparkles,
  Utensils,
} from "lucide-react";
import type { PlaceCategory, SourceType } from "@/types/travel";

export function CategoryIcon({
  category,
  className = "w-3.5 h-3.5",
}: {
  category: PlaceCategory;
  className?: string;
}) {
  switch (category) {
    case "attraction":
      return <Landmark className={className} strokeWidth={2} />;
    case "restaurant":
      return <Utensils className={className} strokeWidth={2} />;
    case "cafe":
      return <Coffee className={className} strokeWidth={2} />;
    case "shopping":
      return <ShoppingBag className={className} strokeWidth={2} />;
    case "hotel":
      return <Building2 className={className} strokeWidth={2} />;
    default:
      return <MapPin className={className} strokeWidth={2} />;
  }
}

export function SourceIcon({
  source,
  className = "w-3 h-3",
}: {
  source: SourceType;
  className?: string;
}) {
  switch (source) {
    case "ig_reel":
    case "ig_post":
      return <Instagram className={className} strokeWidth={2} />;
    case "muse":
      return <Sparkles className={className} strokeWidth={2} />;
    case "threads":
      return <Link2 className={className} strokeWidth={2} />;
    default:
      return <MapPin className={className} strokeWidth={2} />;
  }
}

/** Pure SVG path strings (24x24 viewBox) for Leaflet HTML divIcon pins so map markers match Lucide icons without emojis. */
export function getCategoryPinSvg(category: PlaceCategory): string {
  const stroke = `fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"`;
  switch (category) {
    case "attraction":
      return `<svg viewBox="0 0 24 24" width="15" height="15" ${stroke}><line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/></svg>`;
    case "restaurant":
      return `<svg viewBox="0 0 24 24" width="15" height="15" ${stroke}><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>`;
    case "cafe":
      return `<svg viewBox="0 0 24 24" width="15" height="15" ${stroke}><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></svg>`;
    case "shopping":
      return `<svg viewBox="0 0 24 24" width="15" height="15" ${stroke}><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`;
    case "hotel":
      return `<svg viewBox="0 0 24 24" width="15" height="15" ${stroke}><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/></svg>`;
    default:
      return `<svg viewBox="0 0 24 24" width="15" height="15" ${stroke}><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>`;
  }
}
