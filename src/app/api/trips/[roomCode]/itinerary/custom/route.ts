import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  CUSTOM_BLOCK_MARKER,
  formatMinutesToTime,
  parseTimeToMinutes,
} from "@/lib/schedule-validator";
import type { ItineraryItem, Trip } from "@/types/travel";

/**
 * Create a custom blank / free-time block (e.g. "留空吃飯", "回飯店休息") directly on a specific trip day
 * without requiring a real venue or map pin.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  try {
    const { roomCode } = await context.params;
    const code = roomCode.trim().toUpperCase();
    const body = (await request.json()) as {
      title?: string;
      day_number?: number;
      start_time?: string;
      end_time?: string;
      duration_mins?: number;
      note?: string;
      is_locked?: boolean;
      added_by?: string;
    };

    const title = body.title?.trim();
    const dayNumber = Math.max(1, Math.round(Number(body.day_number) || 1));

    if (!title) {
      return NextResponse.json(
        { error: "請輸入空白行程名稱（例如：留空吃飯、回飯店休息）。" },
        { status: 400 }
      );
    }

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

    // Fetch existing stops on this day to place the new block chronologically
    const { data: dayRows } = await supabase
      .from("itinerary_items")
      .select("*")
      .eq("trip_id", trip.id)
      .eq("day_number", dayNumber)
      .order("sort_order", { ascending: true });

    const existingDayItems = (dayRows || []) as ItineraryItem[];

    const parsedStart = body.start_time
      ? parseTimeToMinutes(body.start_time)
      : null;
    const parsedEnd = body.end_time ? parseTimeToMinutes(body.end_time) : null;

    let startMins: number;
    if (parsedStart !== null) {
      startMins = parsedStart;
    } else if (existingDayItems.length > 0) {
      const last = existingDayItems[existingDayItems.length - 1];
      startMins = (parseTimeToMinutes(last.end_time) ?? 720) + 10;
    } else {
      startMins = parseTimeToMinutes(trip.daily_start_time) ?? 570;
    }

    const durationMins =
      parsedEnd !== null && parsedEnd > startMins
        ? parsedEnd - startMins
        : Math.max(15, Math.min(360, Number(body.duration_mins) || 60));
    const endMins = startMins + durationMins;

    const startStr = formatMinutesToTime(startMins);
    const endStr = formatMinutesToTime(endMins);

    // Store backing record with CUSTOM_BLOCK_MARKER so it stays hidden from the Place Pool
    const { data: createdPlace, error: placeErr } = await supabase
      .from("places")
      .insert({
        trip_id: trip.id,
        name: title,
        category: "other",
        address: null,
        lat: null,
        lng: null,
        geo_precision: "unlocated",
        opening_hours: {},
        closed_days: [],
        stay_duration_mins: durationMins,
        highlights: CUSTOM_BLOCK_MARKER,
        recommend_reason: "",
        source_type: "web_manual",
        added_by: body.added_by?.trim() || "旅伴",
        must_go: false,
        votes: 1,
      })
      .select("*")
      .single();

    if (placeErr || !createdPlace) {
      return NextResponse.json(
        { error: `建立空白行程失敗：${placeErr?.message || "未知錯誤"}` },
        { status: 500 }
      );
    }

    const insertRow = {
      trip_id: trip.id,
      place_id: createdPlace.id,
      day_number: dayNumber,
      sort_order: existingDayItems.length,
      start_time: startStr,
      end_time: endStr,
      travel_mins_from_prev: 0,
      travel_km_from_prev: 0,
      ai_note: body.note?.trim() || "自由預留時段",
      warnings: [],
      is_locked: Boolean(body.is_locked),
    };

    let { data: createdItem, error: itemErr } = await supabase
      .from("itinerary_items")
      .insert(insertRow)
      .select("*")
      .single();

    if (itemErr && itemErr.message.includes("is_locked")) {
      const { is_locked: _drop, ...legacyRow } = insertRow;
      const retry = await supabase
        .from("itinerary_items")
        .insert(legacyRow)
        .select("*")
        .single();
      createdItem = retry.data;
      itemErr = retry.error;
    }

    if (itemErr || !createdItem) {
      return NextResponse.json(
        { error: `加入行程失敗：${itemErr?.message || "未知錯誤"}` },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        item: {
          ...createdItem,
          is_locked: Boolean(createdItem.is_locked),
          place: createdPlace,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "建立空白行程失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
