import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string; placeId: string }> }
) {
  try {
    const { roomCode, placeId } = await context.params;
    const code = roomCode.trim().toUpperCase();
    const body = (await request.json()) as Record<string, unknown>;
    const supabase = getSupabaseAdmin();

    const { data: trip } = await supabase
      .from("trips")
      .select("id")
      .eq("room_code", code)
      .single();

    if (!trip) {
      return NextResponse.json({ error: "找不到旅程。" }, { status: 404 });
    }

    const allowedFields = [
      "name",
      "category",
      "address",
      "lat",
      "lng",
      "geo_precision",
      "opening_hours",
      "closed_days",
      "stay_duration_mins",
      "highlights",
      "recommend_reason",
      "must_go",
      "votes",
    ];

    const patch: Record<string, unknown> = {};
    for (const key of allowedFields) {
      if (key in body) patch[key] = body[key];
    }

    if ("increment_vote" in body && body.increment_vote) {
      const { data: curr } = await supabase
        .from("places")
        .select("votes")
        .eq("id", placeId)
        .eq("trip_id", trip.id)
        .single();
      patch.votes = ((curr?.votes as number) || 0) + 1;
    }

    const { data: place, error } = await supabase
      .from("places")
      .update(patch)
      .eq("id", placeId)
      .eq("trip_id", trip.id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ place });
  } catch (err) {
    const message = err instanceof Error ? err.message : "更新地點失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ roomCode: string; placeId: string }> }
) {
  try {
    const { roomCode, placeId } = await context.params;
    const code = roomCode.trim().toUpperCase();
    const supabase = getSupabaseAdmin();

    const { data: trip } = await supabase
      .from("trips")
      .select("id")
      .eq("room_code", code)
      .single();

    if (!trip) {
      return NextResponse.json({ error: "找不到旅程。" }, { status: 404 });
    }

    const { error } = await supabase
      .from("places")
      .delete()
      .eq("id", placeId)
      .eq("trip_id", trip.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "刪除地點失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
