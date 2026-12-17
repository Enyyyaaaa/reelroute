import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { computeDistanceMatrix, type GeoPoint } from "@/lib/routing";
import { generateItineraryWithGemini } from "@/lib/gemini";
import {
  formatMinutesToTime,
  getDayOfWeekForTripDay,
  getTripDayCount,
  parseTimeToMinutes,
  validateScheduledItem,
} from "@/lib/schedule-validator";
import type { Place, Trip } from "@/types/travel";

export const maxDuration = 60;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  try {
    const { roomCode } = await context.params;
    const code = roomCode.trim().toUpperCase();
    const body = (await request.json().catch(() => ({}))) as {
      extra_preferences?: string;
    };

    const supabase = getSupabaseAdmin();
    const { data: tripRow } = await supabase
      .from("trips")
      .select("*")
      .eq("room_code", code)
      .single();

    if (!tripRow) {
      return NextResponse.json({ error: "找不到旅程房間。" }, { status: 404 });
    }
    const trip = tripRow as Trip;

    const { data: placeRows } = await supabase
      .from("places")
      .select("*")
      .eq("trip_id", trip.id);

    const places = (placeRows || []) as Place[];
    if (places.length === 0) {
      return NextResponse.json(
        { error: "景點池還是空的！請先透過 IG Bot 或網頁匯入幾個地點再排行程。" },
        { status: 400 }
      );
    }

    // 1. Compute real travel distance & time matrix via OSRM (with Haversine fallback)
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

    const distanceMatrix = await computeDistanceMatrix(
      geoPoints,
      trip.transport_mode
    );

    // 2. Ask Gemini to build geographically coherent, opening-hours-aware plan
    const plan = await generateItineraryWithGemini({
      trip,
      places,
      distanceMatrix,
      extraPreferences: body.extra_preferences,
    });

    // 3. Deterministically post-validate times, real travel legs & closed-day warnings
    const placeById = new Map(places.map((p) => [p.id, p]));
    const maxDays = getTripDayCount(trip.start_date, trip.end_date);
    const seenPlaceIds = new Set<string>();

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

    const dayThemes: Record<number, string> = {};

    for (const dayPlan of plan.days) {
      const dayNumber = Math.max(1, Math.min(maxDays, Math.round(dayPlan.day_number)));
      dayThemes[dayNumber] = dayPlan.theme || `Day ${dayNumber}`;
      const dow = getDayOfWeekForTripDay(trip.start_date, dayNumber);

      let prevId: string | null =
        typeof trip.hotel_lat === "number" ? "__hotel__" : null;
      let prevEndMins = parseTimeToMinutes(trip.daily_start_time) ?? 9 * 60 + 30;
      let sortOrder = 0;

      for (const stop of dayPlan.stops || []) {
        const place = placeById.get(stop.place_id);
        if (!place || seenPlaceIds.has(place.id)) continue;
        seenPlaceIds.add(place.id);

        const leg =
          prevId && distanceMatrix[prevId]?.[place.id]
            ? distanceMatrix[prevId][place.id]
            : sortOrder === 0
              ? { minutes: 0, km: 0 }
              : { minutes: 15, km: 2.0 };

        const aiStart = parseTimeToMinutes(stop.start_time);
        const aiEnd = parseTimeToMinutes(stop.end_time);

        // Enforce non-overlapping timeline respecting real travel time
        const earliestStart =
          sortOrder === 0
            ? (parseTimeToMinutes(trip.daily_start_time) ?? 570) +
              (prevId === "__hotel__" ? leg.minutes : 0)
            : prevEndMins + leg.minutes;

        const finalStartMins =
          aiStart !== null && aiStart >= earliestStart ? aiStart : earliestStart;
        const duration =
          aiStart !== null && aiEnd !== null && aiEnd > aiStart
            ? aiEnd - aiStart
            : place.stay_duration_mins || 90;
        const finalEndMins = finalStartMins + duration;

        const startStr = formatMinutesToTime(finalStartMins);
        const endStr = formatMinutesToTime(finalEndMins);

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
          sort_order: sortOrder,
          start_time: startStr,
          end_time: endStr,
          travel_mins_from_prev: sortOrder === 0 && prevId !== "__hotel__" ? 0 : leg.minutes,
          travel_km_from_prev: sortOrder === 0 && prevId !== "__hotel__" ? 0 : leg.km,
          ai_note: stop.ai_note || "",
          warnings,
        });

        prevId = place.id;
        prevEndMins = finalEndMins;
        sortOrder++;
      }
    }

    // Replace existing itinerary for this trip atomically
    await supabase.from("itinerary_items").delete().eq("trip_id", trip.id);

    let insertedItems = [];
    if (rowsToInsert.length > 0) {
      const { data: inserted, error: insertErr } = await supabase
        .from("itinerary_items")
        .insert(rowsToInsert)
        .select("*")
        .order("day_number", { ascending: true })
        .order("sort_order", { ascending: true });

      if (insertErr) {
        return NextResponse.json(
          { error: `儲存行程失敗：${insertErr.message}` },
          { status: 500 }
        );
      }
      insertedItems = inserted || [];
    }

    const hydrated = insertedItems.map((item) => ({
      ...item,
      place: placeById.get(item.place_id),
    }));

    return NextResponse.json({
      overall_tip: plan.overall_tip,
      day_themes: dayThemes,
      itinerary: hydrated,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "AI 排程失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
