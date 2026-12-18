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
  code:
    | "closed_on_day"
    | "outside_hours"
    | "exceeds_day_end"
    | "unlocated"
    | "overlap_locked";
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
  is_locked?: boolean;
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
    color: "#00853E",
    bg: "#E6F6EC",
    emoji: "🗺️",
  },
  restaurant: {
    label: "餐廳",
    color: "#D94626",
    bg: "#FFF0E8",
    emoji: "🍽️",
  },
  cafe: {
    label: "咖啡廳",
    color: "#B46508",
    bg: "#FFF2D6",
    emoji: "☕",
  },
  shopping: {
    label: "購物",
    color: "#B8336A",
    bg: "#FCEBF3",
    emoji: "🛍️",
  },
  hotel: {
    label: "住宿",
    color: "#181816",
    bg: "#ECEAE2",
    emoji: "🏨",
  },
  other: {
    label: "其他",
    color: "#57554B",
    bg: "#ECEAE1",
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
  "#008F44",
  "#E45232",
  "#E69524",
  "#C83E74",
  "#0D735E",
  "#7A4A2E",
  "#3B6E3A",
  "#B83B28",
];
