import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { resolvePlaceLocation } from "@/lib/geocode";
import type { ItineraryItem, Place, PlaceComment } from "@/types/travel";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  try {
    const { roomCode } = await context.params;
    const code = roomCode.trim().toUpperCase();
    const supabase = getSupabaseAdmin();

    const { data: trip, error: tripErr } = await supabase
      .from("trips")
      .select("*")
      .eq("room_code", code)
      .single();

    if (tripErr || !trip) {
      return NextResponse.json(
        { error: `找不到房間碼「${code}」對應的旅程。` },
        { status: 404 }
      );
    }

    const [membersRes, placesRes, itineraryRes] = await Promise.all([
      supabase
        .from("trip_members")
        .select("*")
        .eq("trip_id", trip.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("places")
        .select("*")
        .eq("trip_id", trip.id)
        .order("must_go", { ascending: false })
        .order("votes", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("itinerary_items")
        .select("*")
        .eq("trip_id", trip.id)
        .order("day_number", { ascending: true })
        .order("sort_order", { ascending: true }),
    ]);

    const places = (placesRes.data || []) as Place[];
    const placeIds = places.map((p) => p.id);

    let commentsByPlace: Record<string, PlaceComment[]> = {};
    if (placeIds.length > 0) {
      const { data: commentRows } = await supabase
        .from("place_comments")
        .select("*")
        .in("place_id", placeIds)
        .order("created_at", { ascending: true });

      commentsByPlace = {};
      for (const c of (commentRows || []) as PlaceComment[]) {
        if (!commentsByPlace[c.place_id]) commentsByPlace[c.place_id] = [];
        commentsByPlace[c.place_id].push(c);
      }
    }

    const placesWithComments = places.map((p) => ({
      ...p,
      comments: commentsByPlace[p.id] || [],
    }));

    const placeById = new Map(placesWithComments.map((p) => [p.id, p]));
    const itinerary = ((itineraryRes.data || []) as ItineraryItem[]).map(
      (item) => ({
        ...item,
        place: placeById.get(item.place_id),
      })
    );

    return NextResponse.json({
      trip,
      members: membersRes.data || [],
      places: placesWithComments,
      itinerary,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "讀取旅程失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** Join an existing trip room with a nickname */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  try {
    const { roomCode } = await context.params;
    const code = roomCode.trim().toUpperCase();
    const body = (await request.json()) as { nickname?: string };
    const nickname = body.nickname?.trim();

    if (!nickname) {
      return NextResponse.json({ error: "請輸入你的暱稱。" }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data: trip } = await supabase
      .from("trips")
      .select("id")
      .eq("room_code", code)
      .single();

    if (!trip) {
      return NextResponse.json({ error: "找不到該旅程房間。" }, { status: 404 });
    }

    const { data: existing } = await supabase
      .from("trip_members")
      .select("*")
      .eq("trip_id", trip.id)
      .eq("nickname", nickname)
      .limit(1);

    if (existing && existing.length > 0) {
      return NextResponse.json({ member: existing[0] });
    }

    const { data: member, error } = await supabase
      .from("trip_members")
      .insert({
        trip_id: trip.id,
        nickname,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ member }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "加入旅程失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** Update trip settings (dates, daily hours, transport mode, pace, hotel) */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  try {
    const { roomCode } = await context.params;
    const code = roomCode.trim().toUpperCase();
    const body = (await request.json()) as Record<string, unknown>;
    const supabase = getSupabaseAdmin();

    const { data: existingTrip } = await supabase
      .from("trips")
      .select("*")
      .eq("room_code", code)
      .single();

    if (!existingTrip) {
      return NextResponse.json({ error: "找不到旅程。" }, { status: 404 });
    }

    const patch: Record<string, unknown> = {};
    const allowedFields = [
      "title",
      "destination",
      "start_date",
      "end_date",
      "daily_start_time",
      "daily_end_time",
      "transport_mode",
      "pace",
      "hotel_name",
    ];
    for (const field of allowedFields) {
      if (field in body) {
        patch[field] = body[field];
      }
    }

    if (
      typeof body.hotel_name === "string" &&
      body.hotel_name.trim() !== (existingTrip.hotel_name || "")
    ) {
      if (body.hotel_name.trim()) {
        const geo = await resolvePlaceLocation({
          name: body.hotel_name.trim(),
          destination: String(body.destination || existingTrip.destination),
        });
        patch.hotel_lat = geo.lat;
        patch.hotel_lng = geo.lng;
      } else {
        patch.hotel_lat = null;
        patch.hotel_lng = null;
      }
    }

    const { data: trip, error } = await supabase
      .from("trips")
      .update(patch)
      .eq("id", existingTrip.id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ trip });
  } catch (err) {
    const message = err instanceof Error ? err.message : "更新設定失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
