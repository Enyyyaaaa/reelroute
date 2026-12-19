import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { computeDistanceMatrix, type GeoPoint } from "@/lib/routing";
import {
  generateItineraryWithGemini,
  type LockedStopConstraint,
} from "@/lib/gemini";
import {
  getDayOfWeekForTripDay,
  getTripDayCount,
  isCustomTimeBlock,
  mergeLockedAndUnlockedDayStops,
  parseTimeToMinutes,
  validateScheduledItem,
  type LockedDayAnchor,
  type UnlockedDayCandidate,
} from "@/lib/schedule-validator";
import type { ItineraryItem, Place, Trip } from "@/types/travel";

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

    const [{ data: placeRows }, { data: existingItineraryRows }] =
      await Promise.all([
        supabase.from("places").select("*").eq("trip_id", trip.id),
        supabase
          .from("itinerary_items")
          .select("*")
          .eq("trip_id", trip.id)
          .order("day_number", { ascending: true })
          .order("sort_order", { ascending: true }),
      ]);

    const places = (placeRows || []) as Place[];
    if (places.length === 0) {
      return NextResponse.json(
        { error: "景點池還是空的！請先透過 IG Bot 或網頁匯入幾個地點再排行程。" },
        { status: 400 }
      );
    }

    const placeById = new Map(places.map((p) => [p.id, p]));
    const maxDays = getTripDayCount(trip.start_date, trip.end_date);

    // Preserve user-locked stops (fixed reservations)
    const lockedByDay = new Map<number, LockedDayAnchor[]>();
    const lockedPlaceIds = new Set<string>();
    const lockedConstraints: LockedStopConstraint[] = [];

    for (const row of (existingItineraryRows || []) as ItineraryItem[]) {
      if (!row.is_locked) continue;
      const p = placeById.get(row.place_id);
      if (!p || lockedPlaceIds.has(row.place_id)) continue;

      const dayNum = Math.max(1, Math.min(maxDays, row.day_number));
      lockedPlaceIds.add(row.place_id);
      if (!lockedByDay.has(dayNum)) lockedByDay.set(dayNum, []);
      lockedByDay.get(dayNum)!.push({
        place_id: row.place_id,
        start_time: row.start_time,
        end_time: row.end_time,
        ai_note: row.ai_note || "已鎖定預約時段",
      });
      lockedConstraints.push({
        place_id: row.place_id,
        place_name: p.name,
        day_number: dayNum,
        start_time: row.start_time,
        end_time: row.end_time,
      });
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

    // 2. Ask Gemini to plan unlocked real places around locked reservations (skip unlocked blank blocks)
    const aiCandidatePlaces = places.filter(
      (p) => !isCustomTimeBlock(p) || lockedPlaceIds.has(p.id)
    );
    const plan = await generateItineraryWithGemini({
      trip,
      places: aiCandidatePlaces,
      distanceMatrix,
      extraPreferences: body.extra_preferences,
      lockedStops: lockedConstraints,
    });

    // 3. Collect unlocked AI candidates per day (never allowing duplicates of locked places)
    const unlockedByDay = new Map<number, UnlockedDayCandidate[]>();
    const seenPlaceIds = new Set<string>(lockedPlaceIds);
    const dayThemes: Record<number, string> = {};

    for (const dayPlan of plan.days) {
      const dayNumber = Math.max(
        1,
        Math.min(maxDays, Math.round(dayPlan.day_number))
      );
      dayThemes[dayNumber] = dayPlan.theme || `Day ${dayNumber}`;

      for (const stop of dayPlan.stops || []) {
        const place = placeById.get(stop.place_id);
        if (!place || seenPlaceIds.has(place.id)) continue;
        seenPlaceIds.add(place.id);

        const aiStart = parseTimeToMinutes(stop.start_time);
        const aiEnd = parseTimeToMinutes(stop.end_time);
        const duration =
          aiStart !== null && aiEnd !== null && aiEnd > aiStart
            ? aiEnd - aiStart
            : place.stay_duration_mins || 90;

        if (!unlockedByDay.has(dayNumber)) unlockedByDay.set(dayNumber, []);
        unlockedByDay.get(dayNumber)!.push({
          place_id: place.id,
          preferred_start_time: stop.start_time,
          duration_mins: duration,
          ai_note: stop.ai_note || "",
        });
      }
    }

    // 4. Deterministically merge locked anchors + unlocked stops day-by-day & validate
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
      is_locked: boolean;
    }> = [];

    for (let dayNumber = 1; dayNumber <= maxDays; dayNumber++) {
      const lockedStops = lockedByDay.get(dayNumber) || [];
      const unlockedStops = unlockedByDay.get(dayNumber) || [];
      if (lockedStops.length === 0 && unlockedStops.length === 0) continue;

      const merged = mergeLockedAndUnlockedDayStops({
        dailyStartTime: trip.daily_start_time,
        lockedStops,
        unlockedStops,
        getTravelMins: (fromId, toId) => {
          const origin =
            fromId ?? (typeof trip.hotel_lat === "number" ? "__hotel__" : null);
          if (!origin) return 0;
          return distanceMatrix[origin]?.[toId]?.minutes ?? 15;
        },
      });

      const dow = getDayOfWeekForTripDay(trip.start_date, dayNumber);
      let prevId: string | null =
        typeof trip.hotel_lat === "number" ? "__hotel__" : null;

      merged.forEach((stop, idx) => {
        const place = placeById.get(stop.place_id)!;
        const leg =
          prevId && distanceMatrix[prevId]?.[place.id]
            ? distanceMatrix[prevId][place.id]
            : idx === 0
              ? { minutes: 0, km: 0 }
              : { minutes: 15, km: 2.0 };

        const warnings = validateScheduledItem({
          place,
          dayOfWeek: dow,
          startTime: stop.start_time,
          endTime: stop.end_time,
          dailyEndTime: trip.daily_end_time,
        });

        rowsToInsert.push({
          trip_id: trip.id,
          place_id: place.id,
          day_number: dayNumber,
          sort_order: idx,
          start_time: stop.start_time,
          end_time: stop.end_time,
          travel_mins_from_prev:
            idx === 0 && prevId !== "__hotel__" ? 0 : leg.minutes,
          travel_km_from_prev: idx === 0 && prevId !== "__hotel__" ? 0 : leg.km,
          ai_note: stop.ai_note,
          warnings,
          is_locked: stop.is_locked,
        });

        prevId = place.id;
      });
    }

    // Replace itinerary atomically
    await supabase.from("itinerary_items").delete().eq("trip_id", trip.id);

    let insertedItems: ItineraryItem[] = [];
    if (rowsToInsert.length > 0) {
      let { data: inserted, error: insertErr } = await supabase
        .from("itinerary_items")
        .insert(rowsToInsert)
        .select("*")
        .order("day_number", { ascending: true })
        .order("sort_order", { ascending: true });

      // Graceful fallback if DB hasn't added `is_locked` column yet
      if (insertErr && insertErr.message.includes("is_locked")) {
        const legacyRows = rowsToInsert.map(({ is_locked: _drop, ...rest }) => rest);
        const retry = await supabase
          .from("itinerary_items")
          .insert(legacyRows)
          .select("*")
          .order("day_number", { ascending: true })
          .order("sort_order", { ascending: true });
        inserted = retry.data;
        insertErr = retry.error;
      }

      if (insertErr) {
        return NextResponse.json(
          { error: `儲存行程失敗：${insertErr.message}` },
          { status: 500 }
        );
      }
      insertedItems = (inserted || []) as ItineraryItem[];
    }

    const hydrated = insertedItems.map((item) => ({
      ...item,
      is_locked: Boolean(item.is_locked),
      place: placeById.get(item.place_id),
    }));

    return NextResponse.json({
      overall_tip: plan.overall_tip,
      day_themes: dayThemes,
      locked_preserved: lockedConstraints.length,
      itinerary: hydrated,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "AI 排程失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
