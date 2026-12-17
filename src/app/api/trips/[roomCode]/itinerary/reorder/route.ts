import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { computeDistanceMatrix, type GeoPoint } from "@/lib/routing";
import {
  formatMinutesToTime,
  getDayOfWeekForTripDay,
  parseTimeToMinutes,
  validateScheduledItem,
} from "@/lib/schedule-validator";
import type { Place, Trip } from "@/types/travel";

interface ReorderStopInput {
  place_id: string;
  day_number: number;
  sort_order: number;
  ai_note?: string;
}

/**
 * Re-save manually edited itinerary order, recompute real travel times & live conflict warnings.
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

    // Group items by day_number and recompute timeline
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
      warnings: ReturnType<typeof validateScheduledItem>;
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

        const startMins =
          idx === 0 && prevId !== "__hotel__" ? cursorMins : cursorMins + leg.minutes;
        const endMins = startMins + (place.stay_duration_mins || 90);
        const startStr = formatMinutesToTime(startMins);
        const endStr = formatMinutesToTime(endMins);

        const warnings = validateScheduledItem({
          place,
          dayOfWeek: dow,
          startTime: startStr,
          endTime: endStr,
          dailyEndTime: trip.daily_end_time,
        });

        rowsToInsert.push({
          trip_id: trip.id,
          place_id: place.id,
          day_number: dayNumber,
          sort_order: idx,
          start_time: startStr,
          end_time: endStr,
          travel_mins_from_prev: idx === 0 && prevId !== "__hotel__" ? 0 : leg.minutes,
          travel_km_from_prev: idx === 0 && prevId !== "__hotel__" ? 0 : leg.km,
          ai_note: entry.ai_note || "",
          warnings,
        });

        prevId = place.id;
        cursorMins = endMins;
      });
    }

    await supabase.from("itinerary_items").delete().eq("trip_id", trip.id);

    let insertedItems = [];
    if (rowsToInsert.length > 0) {
      const { data: inserted, error } = await supabase
        .from("itinerary_items")
        .insert(rowsToInsert)
        .select("*")
        .order("day_number", { ascending: true })
        .order("sort_order", { ascending: true });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      insertedItems = inserted || [];
    }

    return NextResponse.json({
      itinerary: insertedItems.map((it) => ({
        ...it,
        place: placeById.get(it.place_id),
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "調整行程失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
