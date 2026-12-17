import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { ingestPlacesForTrip } from "@/lib/place-ingest";
import type { ExtractedPlaceInput, Trip } from "@/types/travel";

/**
 * Batch place import endpoint tailored for Meta Muse Custom Connector (OpenAPI 3.1).
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  try {
    const { roomCode } = await context.params;
    const code = roomCode.trim().toUpperCase();
    const body = (await request.json()) as {
      added_by?: string;
      places?: ExtractedPlaceInput[];
    };

    if (!Array.isArray(body.places) || body.places.length === 0) {
      return NextResponse.json(
        { error: "請提供至少一個地點於 places 陣列中。" },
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
      return NextResponse.json(
        { error: `找不到房間碼「${code}」對應的旅程。` },
        { status: 404 }
      );
    }

    const trip = tripRow as Trip;
    const result = await ingestPlacesForTrip({
      trip,
      candidates: body.places.slice(0, 30),
      sourceType: "muse",
      addedBy: body.added_by?.trim() || "Meta Muse",
    });

    const appUrl = (
      process.env.NEXT_PUBLIC_APP_URL ||
      request.nextUrl.origin ||
      "http://localhost:3000"
    ).replace(/\/$/, "");

    return NextResponse.json(
      {
        message: `已成功匯入 ${result.added.length} 個新地點、合併 ${result.merged.length} 個重複地點至【${trip.title}】。`,
        trip_url: `${appUrl}/trips/${trip.room_code}`,
        ...result,
      },
      {
        headers: { "Access-Control-Allow-Origin": "*" },
      }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "批次匯入失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  });
}
