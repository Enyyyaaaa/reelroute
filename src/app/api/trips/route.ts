import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { generateRoomCode } from "@/lib/schedule-validator";
import { resolvePlaceLocation } from "@/lib/geocode";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      title?: string;
      destination?: string;
      start_date?: string;
      end_date?: string;
      nickname?: string;
      daily_start_time?: string;
      daily_end_time?: string;
      transport_mode?: "walking" | "driving" | "transit";
      pace?: "relaxed" | "balanced" | "packed";
      hotel_name?: string;
    };

    const title = body.title?.trim();
    const destination = body.destination?.trim();
    const startDate = body.start_date?.trim();
    const endDate = body.end_date?.trim();
    const nickname = body.nickname?.trim() || "旅伴";

    if (!title || !destination || !startDate || !endDate) {
      return NextResponse.json(
        { error: "請填寫旅程名稱、目的地與起訖日期。" },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    // Generate unique 6-char room code
    let roomCode = generateRoomCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data: exists } = await supabase
        .from("trips")
        .select("id")
        .eq("room_code", roomCode)
        .limit(1);
      if (!exists || exists.length === 0) break;
      roomCode = generateRoomCode();
    }

    let hotelLat: number | null = null;
    let hotelLng: number | null = null;
    if (body.hotel_name?.trim()) {
      const geo = await resolvePlaceLocation({
        name: body.hotel_name.trim(),
        destination,
      });
      hotelLat = geo.lat;
      hotelLng = geo.lng;
    }

    const { data: trip, error: tripErr } = await supabase
      .from("trips")
      .insert({
        room_code: roomCode,
        title,
        destination,
        start_date: startDate,
        end_date: endDate,
        daily_start_time: body.daily_start_time || "09:30",
        daily_end_time: body.daily_end_time || "21:00",
        transport_mode: body.transport_mode || "transit",
        pace: body.pace || "balanced",
        hotel_name: body.hotel_name?.trim() || null,
        hotel_lat: hotelLat,
        hotel_lng: hotelLng,
      })
      .select("*")
      .single();

    if (tripErr || !trip) {
      return NextResponse.json(
        { error: `建立旅程失敗：${tripErr?.message || "未知錯誤"}` },
        { status: 500 }
      );
    }

    await supabase.from("trip_members").insert({
      trip_id: trip.id,
      nickname,
      is_active_for_ig: false,
    });

    return NextResponse.json({ trip }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "伺服器錯誤";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
