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

export const CUSTOM_BLOCK_MARKER = "__custom_block__";

export function isCustomTimeBlock(
  place: Pick<Place, "highlights"> | undefined | null
): boolean {
  return Boolean(place && place.highlights === CUSTOM_BLOCK_MARKER);
}

/** Validate a single scheduled stop against closed days, opening hours, and daily end time. */
export function validateScheduledItem(params: {
  place: Pick<
    Place,
    "name" | "closed_days" | "opening_hours" | "lat" | "lng"
  > & { highlights?: string };
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  dailyEndTime: string;
}): ScheduleWarning[] {
  const warnings: ScheduleWarning[] = [];
  const { place, dayOfWeek, startTime, endTime, dailyEndTime } = params;

  const isBlankBlock = place.highlights === CUSTOM_BLOCK_MARKER;

  if (!isBlankBlock && (place.lat === null || place.lng === null)) {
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

export interface LockedDayAnchor {
  place_id: string;
  start_time: string;
  end_time: string;
  ai_note: string;
}

export interface UnlockedDayCandidate {
  place_id: string;
  preferred_start_time?: string;
  duration_mins: number;
  ai_note: string;
}

export interface MergedDayStop {
  place_id: string;
  start_time: string;
  end_time: string;
  ai_note: string;
  is_locked: boolean;
}

/**
 * Deterministically merge locked reservation anchors with unlocked stops for one day.
 * Guarantees locked stops NEVER change their start_time or end_time, while unlocked stops
 * slot cleanly before, between, or after them without overlapping.
 */
export function mergeLockedAndUnlockedDayStops(params: {
  dailyStartTime: string;
  lockedStops: LockedDayAnchor[];
  unlockedStops: UnlockedDayCandidate[];
  getTravelMins: (fromPlaceId: string | null, toPlaceId: string) => number;
}): MergedDayStop[] {
  const { dailyStartTime, lockedStops, unlockedStops, getTravelMins } = params;
  const dayStartMins = parseTimeToMinutes(dailyStartTime) ?? 570;

  const sortedLocked = [...lockedStops]
    .map((s) => {
      const startMins = parseTimeToMinutes(s.start_time) ?? dayStartMins;
      const endMins = Math.max(
        startMins + 15,
        parseTimeToMinutes(s.end_time) ?? startMins + 90
      );
      return { ...s, startMins, endMins };
    })
    .sort((a, b) => a.startMins - b.startMins);

  const lockedIds = new Set(sortedLocked.map((s) => s.place_id));
  const queue = unlockedStops.filter((u) => !lockedIds.has(u.place_id));

  // Build free intervals around locked anchors: [intervalStart, intervalEnd, prevLockedId, nextLockedId]
  type Slot = {
    cursorMins: number;
    limitMins: number | null;
    prevPlaceId: string | null;
    nextLockedId: string | null;
    placed: Array<MergedDayStop & { startMins: number; endMins: number }>;
  };

  const slots: Slot[] = [];
  let prevEnd = dayStartMins;
  let prevId: string | null = null;

  for (const anchor of sortedLocked) {
    slots.push({
      cursorMins: prevEnd,
      limitMins: anchor.startMins,
      prevPlaceId: prevId,
      nextLockedId: anchor.place_id,
      placed: [],
    });
    prevEnd = Math.max(prevEnd, anchor.endMins);
    prevId = anchor.place_id;
  }

  // Final open slot after the last locked anchor
  slots.push({
    cursorMins: prevEnd,
    limitMins: null,
    prevPlaceId: prevId,
    nextLockedId: null,
    placed: [],
  });

  // Assign each unlocked stop to the best fitting slot (respecting AI's preferred time if it fits)
  for (const cand of queue) {
    const prefMins = cand.preferred_start_time
      ? parseTimeToMinutes(cand.preferred_start_time)
      : null;

    // Order slots: prefer the slot containing preferred_start_time first, then earliest fitting slot
    const slotOrder = slots.map((_, idx) => idx);
    if (prefMins !== null) {
      slotOrder.sort((a, b) => {
        const slotA = slots[a];
        const slotB = slots[b];
        const aMatches =
          prefMins >= slotA.cursorMins &&
          (slotA.limitMins === null || prefMins < slotA.limitMins);
        const bMatches =
          prefMins >= slotB.cursorMins &&
          (slotB.limitMins === null || prefMins < slotB.limitMins);
        if (aMatches !== bMatches) return aMatches ? -1 : 1;
        return a - b;
      });
    }

    let chosenSlot = slots[slots.length - 1];
    let chosenStart = chosenSlot.cursorMins;

    for (const idx of slotOrder) {
      const slot = slots[idx];
      const travelIn =
        slot.prevPlaceId !== null || slot.placed.length > 0
          ? getTravelMins(slot.prevPlaceId, cand.place_id)
          : 0;
      const earliest = slot.cursorMins + travelIn;
      const candidateStart =
        prefMins !== null && prefMins >= earliest ? prefMins : earliest;
      const candidateEnd = candidateStart + cand.duration_mins;
      const travelOut = slot.nextLockedId
        ? getTravelMins(cand.place_id, slot.nextLockedId)
        : 0;

      if (
        slot.limitMins === null ||
        candidateEnd + travelOut <= slot.limitMins
      ) {
        chosenSlot = slot;
        chosenStart = candidateStart;
        break;
      }
    }

    // If placed in the final open slot as fallback, compute exact non-overlapping start
    if (chosenSlot === slots[slots.length - 1]) {
      const travelIn =
        chosenSlot.prevPlaceId !== null || chosenSlot.placed.length > 0
          ? getTravelMins(chosenSlot.prevPlaceId, cand.place_id)
          : 0;
      const earliest = chosenSlot.cursorMins + travelIn;
      chosenStart =
        prefMins !== null && prefMins >= earliest ? prefMins : earliest;
    }

    const chosenEnd = chosenStart + cand.duration_mins;
    chosenSlot.placed.push({
      place_id: cand.place_id,
      start_time: formatMinutesToTime(chosenStart),
      end_time: formatMinutesToTime(chosenEnd),
      ai_note: cand.ai_note,
      is_locked: false,
      startMins: chosenStart,
      endMins: chosenEnd,
    });
    chosenSlot.cursorMins = chosenEnd;
    chosenSlot.prevPlaceId = cand.place_id;
  }

  // Interleave slots and locked anchors in strict chronological order
  const merged: MergedDayStop[] = [];
  for (let i = 0; i < sortedLocked.length; i++) {
    for (const item of slots[i].placed) {
      merged.push({
        place_id: item.place_id,
        start_time: item.start_time,
        end_time: item.end_time,
        ai_note: item.ai_note,
        is_locked: false,
      });
    }
    const anchor = sortedLocked[i];
    merged.push({
      place_id: anchor.place_id,
      start_time: anchor.start_time,
      end_time: anchor.end_time,
      ai_note: anchor.ai_note,
      is_locked: true,
    });
  }
  for (const item of slots[slots.length - 1].placed) {
    merged.push({
      place_id: item.place_id,
      start_time: item.start_time,
      end_time: item.end_time,
      ai_note: item.ai_note,
      is_locked: false,
    });
  }

  return merged;
}
