import type {
  DayOfWeek,
  OpeningHoursMap,
  Place,
  ScheduleWarning,
} from "../types/travel.ts";

const JS_DAY_TO_KEY: DayOfWeek[] = [
  "sun",
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
];

const DAY_LABEL: Record<DayOfWeek, string> = {
  mon: "週一",
  tue: "週二",
  wed: "週三",
  thu: "週四",
  fri: "週五",
  sat: "週六",
  sun: "週日",
};

/** Parse "HH:mm" into total minutes from 00:00. Returns null if invalid. */
export function parseTimeToMinutes(timeStr: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours < 0 || hours > 29 || mins < 0 || mins > 59) return null;
  return hours * 60 + mins;
}

/** Format minutes from 00:00 into "HH:mm" (wrapping past 24h cleanly). */
export function formatMinutesToTime(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60) % 24;
  const mins = safe % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

/** Compute number of days inclusive between startDate and endDate ("YYYY-MM-DD"). */
export function getTripDayCount(startDate: string, endDate: string): number {
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
  const diff = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  return Math.max(1, Math.min(diff, 21));
}

/** Get the DayOfWeek key for dayNumber (1-indexed) given trip startDate ("YYYY-MM-DD"). */
export function getDayOfWeekForTripDay(
  startDate: string,
  dayNumber: number
): DayOfWeek {
  const date = new Date(`${startDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + Math.max(0, dayNumber - 1));
  return JS_DAY_TO_KEY[date.getUTCDay()];
}

/** Get formatted date string ("YYYY-MM-DD") for a given trip dayNumber (1-indexed). */
export function getDateForTripDay(
  startDate: string,
  dayNumber: number
): string {
  const date = new Date(`${startDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + Math.max(0, dayNumber - 1));
  return date.toISOString().slice(0, 10);
}

/**
 * Parse opening range string like "10:00-19:00" or "11:30-14:30, 17:30-21:00".
 * Returns array of [openMins, closeMins] windows, or null if unknown/24h.
 */
export function parseOpeningWindows(
  rangeText: string | undefined
): Array<[number, number]> | "closed" | null {
  if (!rangeText) return null;
  const normalized = rangeText.trim().toLowerCase();
  if (!normalized || normalized === "unknown") return null;
  if (
    normalized === "closed" ||
    normalized === "公休" ||
    normalized === "休息"
  ) {
    return "closed";
  }
  if (normalized.includes("24")) {
    return [[0, 24 * 60]];
  }

  const segments = normalized.split(/[,;/、]/);
  const windows: Array<[number, number]> = [];

  for (const seg of segments) {
    const match = /(\d{1,2}:\d{2})\s*[-–~～]\s*(\d{1,2}:\d{2})/.exec(seg.trim());
    if (!match) continue;
    const open = parseTimeToMinutes(match[1]);
    let close = parseTimeToMinutes(match[2]);
    if (open === null || close === null) continue;
    if (close <= open) {
      close += 24 * 60; // overnight e.g. 18:00-02:00
    }
    windows.push([open, close]);
  }

  return windows.length > 0 ? windows : null;
}

/** Check if a place is closed on a specific day of week. */
export function isPlaceClosedOnDay(
  closedDays: DayOfWeek[] | undefined,
  openingHours: OpeningHoursMap | undefined,
  dayOfWeek: DayOfWeek
): boolean {
  if (closedDays && closedDays.includes(dayOfWeek)) {
    return true;
  }
  if (openingHours) {
    const parsed = parseOpeningWindows(openingHours[dayOfWeek]);
    if (parsed === "closed") return true;
  }
  return false;
}

/** Validate a single scheduled stop against closed days, opening hours, and daily end time. */
export function validateScheduledItem(params: {
  place: Pick<
    Place,
    "name" | "closed_days" | "opening_hours" | "lat" | "lng"
  >;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  dailyEndTime: string;
}): ScheduleWarning[] {
  const warnings: ScheduleWarning[] = [];
  const { place, dayOfWeek, startTime, endTime, dailyEndTime } = params;

  if (place.lat === null || place.lng === null) {
    warnings.push({
      code: "unlocated",
      message: "尚未定位座標，交通時間為估計值",
    });
  }

  if (isPlaceClosedOnDay(place.closed_days, place.opening_hours, dayOfWeek)) {
    warnings.push({
      code: "closed_on_day",
      message: `${DAY_LABEL[dayOfWeek]}為公休日，建議改排其他天`,
    });
  } else if (place.opening_hours && place.opening_hours[dayOfWeek]) {
    const windows = parseOpeningWindows(place.opening_hours[dayOfWeek]);
    const visitStart = parseTimeToMinutes(startTime);
    const visitEnd = parseTimeToMinutes(endTime);

    if (
      Array.isArray(windows) &&
      visitStart !== null &&
      visitEnd !== null
    ) {
      const fitsAnyWindow = windows.some(
        ([open, close]) => visitStart >= open && visitEnd <= close
      );
      if (!fitsAnyWindow) {
        warnings.push({
          code: "outside_hours",
          message: `排定時段 (${startTime}-${endTime}) 可能超出${DAY_LABEL[dayOfWeek]}營業時間 (${place.opening_hours[dayOfWeek]})`,
        });
      }
    }
  }

  const endMins = parseTimeToMinutes(endTime);
  const dailyEndMins = parseTimeToMinutes(dailyEndTime);
  if (
    endMins !== null &&
    dailyEndMins !== null &&
    endMins > dailyEndMins + 15
  ) {
    warnings.push({
      code: "exceeds_day_end",
      message: `結束時間 (${endTime}) 超過每日設定截止時間 (${dailyEndTime})`,
    });
  }

  return warnings;
}

/** Normalize a place name for duplicate detection across members / sources. */
export function normalizePlaceName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[\s\-_.,()（）「」『』【】・·'’"“”]/g, "")
    .trim();
}

/** Check whether two place names likely refer to the same venue. */
export function isLikelyDuplicatePlace(nameA: string, nameB: string): boolean {
  const a = normalizePlaceName(nameA);
  const b = normalizePlaceName(nameB);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a))) {
    return true;
  }
  return false;
}

/** Generate a readable 6-char uppercase room code (excluding ambiguous 0/O/1/I). */
export function generateRoomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}
