import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { resolvePlaceLocation } from "@/lib/geocode";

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
      .select("id, destination")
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

    // If user updated the address (without manually supplying lat/lng), auto-geocode from the address!
    if (
      typeof body.address === "string" &&
      body.address.trim().length > 0 &&
      !("lat" in body) &&
      !("lng" in body)
    ) {
      const { data: currPlace } = await supabase
        .from("places")
        .select("name, address")
        .eq("id", placeId)
        .eq("trip_id", trip.id)
        .single();

      const nextAddress = body.address.trim();
      patch.address = nextAddress;
      if (nextAddress !== (currPlace?.address || "")) {
        const geo = await resolvePlaceLocation({
          name: String(body.name || currPlace?.name || ""),
          destination: String(trip.destination || ""),
          address: nextAddress,
          preferAddress: true,
        });
        if (geo.lat !== null && geo.lng !== null) {
          patch.lat = geo.lat;
          patch.lng = geo.lng;
          patch.geo_precision = geo.precision;
        }
      }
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
