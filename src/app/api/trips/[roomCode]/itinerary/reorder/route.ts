import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { computeDistanceMatrix, type GeoPoint } from "@/lib/routing";
import {
  formatMinutesToTime,
  getDayOfWeekForTripDay,
  parseTimeToMinutes,
  validateScheduledItem,
} from "@/lib/schedule-validator";
import type { ItineraryItem, Place, ScheduleWarning, Trip } from "@/types/travel";

interface ReorderStopInput {
  place_id: string;
  day_number: number;
  sort_order: number;
  ai_note?: string;
  is_locked?: boolean;
  start_time?: string;
  end_time?: string;
  preserve_time?: boolean;
}

/**
 * Re-save manually edited / locked itinerary order, preserving locked reservation times verbatim
 * while recomputing real travel legs and live conflict warnings.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  try {
    const { roomCode } = await context.params;
    const code = roomCode.trim().toUpperCase();
    const body = (await request.json()) as { items?: ReorderStopInput[] };

    if (!Array.isArray(body.items)) {
      return NextResponse.json({ error: "缺少 items 陣列。" }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data: tripRow } = await supabase
      .from("trips")
      .select("*")
      .eq("room_code", code)
      .single();

    if (!tripRow) {
      return NextResponse.json({ error: "找不到旅程。" }, { status: 404 });
    }
    const trip = tripRow as Trip;

    const { data: placeRows } = await supabase
      .from("places")
      .select("*")
      .eq("trip_id", trip.id);
    const places = (placeRows || []) as Place[];
    const placeById = new Map(places.map((p) => [p.id, p]));

    const geoPoints: GeoPoint[] = places
      .filter((p): p is Place & { lat: number; lng: number } =>
        typeof p.lat === "number" && typeof p.lng === "number"
      )
      .map((p) => ({ id: p.id, lat: p.lat, lng: p.lng }));

    if (
      typeof trip.hotel_lat === "number" &&
      typeof trip.hotel_lng === "number"
    ) {
      geoPoints.push({
        id: "__hotel__",
        lat: trip.hotel_lat,
        lng: trip.hotel_lng,
      });
    }

    const matrix = await computeDistanceMatrix(geoPoints, trip.transport_mode);

    const byDay = new Map<number, ReorderStopInput[]>();
    for (const item of body.items) {
      if (!placeById.has(item.place_id)) continue;
      if (!byDay.has(item.day_number)) byDay.set(item.day_number, []);
      byDay.get(item.day_number)!.push(item);
    }

    const rowsToInsert: Array<{
      trip_id: string;
      place_id: string;
      day_number: number;
      sort_order: number;
      start_time: string;
      end_time: string;
      travel_mins_from_prev: number;
      travel_km_from_prev: number;
      ai_note: string;
      warnings: ScheduleWarning[];
      is_locked: boolean;
    }> = [];

    const sortedDays = Array.from(byDay.keys()).sort((a, b) => a - b);
    for (const dayNumber of sortedDays) {
      const dayItems = byDay
        .get(dayNumber)!
        .sort((a, b) => a.sort_order - b.sort_order);
      const dow = getDayOfWeekForTripDay(trip.start_date, dayNumber);

      let prevId: string | null =
        typeof trip.hotel_lat === "number" ? "__hotel__" : null;
      let cursorMins = parseTimeToMinutes(trip.daily_start_time) ?? 570;

      dayItems.forEach((entry, idx) => {
        const place = placeById.get(entry.place_id)!;
        const leg =
          prevId && matrix[prevId]?.[place.id]
            ? matrix[prevId][place.id]
            : idx === 0
              ? { minutes: 0, km: 0 }
              : { minutes: 15, km: 2.0 };

        const isLocked = Boolean(entry.is_locked);
        const keepTime = isLocked || Boolean(entry.preserve_time);
        let startStr: string;
        let endStr: string;
        let startMins: number;
        let endMins: number;
        const extraWarnings: ScheduleWarning[] = [];

        if (keepTime && entry.start_time && entry.end_time) {
          const parsedStart = parseTimeToMinutes(entry.start_time);
          const parsedEnd = parseTimeToMinutes(entry.end_time);
          startMins = parsedStart ?? cursorMins;
          endMins =
            parsedEnd !== null && parsedEnd > startMins
              ? parsedEnd
              : startMins + (place.stay_duration_mins || 90);
          startStr = formatMinutesToTime(startMins);
          endStr = formatMinutesToTime(endMins);

          if (idx > 0 && cursorMins + leg.minutes > startMins) {
            extraWarnings.push({
              code: "overlap_locked",
              message: `前一站結束加交通 (${formatMinutesToTime(cursorMins + leg.minutes)}) 可能趕不上此時段 (${startStr})`,
            });
          }
        } else {
          startMins =
            idx === 0 && prevId !== "__hotel__"
              ? cursorMins
              : cursorMins + leg.minutes;
          endMins = startMins + (place.stay_duration_mins || 90);
          startStr = formatMinutesToTime(startMins);
          endStr = formatMinutesToTime(endMins);
        }

        const warnings = [
          ...extraWarnings,
          ...validateScheduledItem({
            place,
            dayOfWeek: dow,
            startTime: startStr,
            endTime: endStr,
            dailyEndTime: trip.daily_end_time,
          }),
        ];

        rowsToInsert.push({
          trip_id: trip.id,
          place_id: place.id,
          day_number: dayNumber,
          sort_order: idx,
          start_time: startStr,
          end_time: endStr,
          travel_mins_from_prev:
            idx === 0 && prevId !== "__hotel__" ? 0 : leg.minutes,
          travel_km_from_prev: idx === 0 && prevId !== "__hotel__" ? 0 : leg.km,
          ai_note: entry.ai_note || "",
          warnings,
          is_locked: isLocked,
        });

        prevId = place.id;
        cursorMins = endMins;
      });
    }

    await supabase.from("itinerary_items").delete().eq("trip_id", trip.id);

    let insertedItems: ItineraryItem[] = [];
    if (rowsToInsert.length > 0) {
      const { data: inserted, error } = await supabase
        .from("itinerary_items")
        .insert(rowsToInsert)
        .select("*")
        .order("day_number", { ascending: true })
        .order("sort_order", { ascending: true });

      if (error) {
        if (error.message.includes("is_locked")) {
          return NextResponse.json(
            {
              error:
                "資料庫尚未新增 is_locked 欄位，請至 Supabase SQL Editor 執行：alter table public.itinerary_items add column if not exists is_locked boolean not null default false;",
            },
            { status: 500 }
          );
        }
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      insertedItems = (inserted || []) as ItineraryItem[];
    }

    return NextResponse.json({
      itinerary: insertedItems.map((it) => ({
        ...it,
        is_locked: Boolean(it.is_locked),
        place: placeById.get(it.place_id),
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "調整行程失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
