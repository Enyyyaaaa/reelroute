export type TransportMode = "walking" | "driving" | "transit";
export type TripPace = "relaxed" | "balanced" | "packed";
export type PlaceCategory =
  | "attraction"
  | "restaurant"
  | "cafe"
  | "shopping"
  | "hotel"
  | "other";
export type GeoPrecision = "exact" | "approximate" | "manual" | "unlocated";
export type SourceType =
  | "ig_reel"
  | "ig_post"
  | "threads"
  | "muse"
  | "web_manual";

export type DayOfWeek = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";

export type OpeningHoursMap = Partial<Record<DayOfWeek, string>>;

export interface Trip {
  id: string;
  room_code: string;
  title: string;
  destination: string;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  daily_start_time: string; // HH:mm
  daily_end_time: string; // HH:mm
  transport_mode: TransportMode;
  pace: TripPace;
  hotel_name: string | null;
  hotel_lat: number | null;
  hotel_lng: number | null;
  created_at: string;
}

export interface TripMember {
  id: string;
  trip_id: string;
  nickname: string;
  ig_user_id: string | null;
  is_active_for_ig: boolean;
  created_at: string;
}

export interface PlaceComment {
  id: string;
  place_id: string;
  author_name: string;
  content: string;
  created_at: string;
}

export interface Place {
  id: string;
  trip_id: string;
  name: string;
  category: PlaceCategory;
  address: string | null;
  lat: number | null;
  lng: number | null;
  geo_precision: GeoPrecision;
  opening_hours: OpeningHoursMap;
  closed_days: DayOfWeek[];
  stay_duration_mins: number;
  highlights: string;
  recommend_reason: string;
  source_type: SourceType;
  source_url: string | null;
  added_by: string;
  must_go: boolean;
  votes: number;
  created_at: string;
  comments?: PlaceComment[];
}

export interface ScheduleWarning {
  code: "closed_on_day" | "outside_hours" | "exceeds_day_end" | "unlocated";
  message: string;
}

export interface ItineraryItem {
  id: string;
  trip_id: string;
  place_id: string;
  day_number: number;
  sort_order: number;
  start_time: string; // HH:mm
  end_time: string; // HH:mm
  travel_mins_from_prev: number;
  travel_km_from_prev: number;
  ai_note: string;
  warnings: ScheduleWarning[];
  created_at?: string;
  place?: Place;
}

export interface ExtractedPlaceInput {
  name: string;
  category?: PlaceCategory;
  address?: string | null;
  area_hint?: string | null;
  lat?: number | null;
  lng?: number | null;
  opening_hours?: OpeningHoursMap;
  closed_days?: DayOfWeek[];
  stay_duration_mins?: number;
  highlights?: string;
  recommend_reason?: string;
  source_url?: string | null;
}

export interface TripFullPayload {
  trip: Trip;
  members: TripMember[];
  places: Place[];
  itinerary: ItineraryItem[];
}

export const CATEGORY_META: Record<
  PlaceCategory,
  { label: string; color: string; bg: string; emoji: string }
> = {
  attraction: {
    label: "景點",
    color: "#0F766E",
    bg: "#CCFBF1",
    emoji: "🗺️",
  },
  restaurant: {
    label: "餐廳",
    color: "#DC2626",
    bg: "#FEE2E2",
    emoji: "🍽️",
  },
  cafe: {
    label: "咖啡廳",
    color: "#B45309",
    bg: "#FEF3C7",
    emoji: "☕",
  },
  shopping: {
    label: "購物",
    color: "#7C3AED",
    bg: "#EDE9FE",
    emoji: "🛍️",
  },
  hotel: {
    label: "住宿",
    color: "#2563EB",
    bg: "#DBEAFE",
    emoji: "🏨",
  },
  other: {
    label: "其他",
    color: "#4B5563",
    bg: "#F3F4F6",
    emoji: "📍",
  },
};

export const DAY_OF_WEEK_LABELS: Record<DayOfWeek, string> = {
  mon: "週一",
  tue: "週二",
  wed: "週三",
  thu: "週四",
  fri: "週五",
  sat: "週六",
  sun: "週日",
};

export const DAY_COLORS = [
  "#E05A47",
  "#0F766E",
  "#2563EB",
  "#D97706",
  "#7C3AED",
  "#DB2777",
  "#059669",
  "#4F46E5",
];
