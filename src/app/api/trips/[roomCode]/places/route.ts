import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { ingestPlacesForTrip } from "@/lib/place-ingest";
import type { ExtractedPlaceInput, Trip } from "@/types/travel";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  try {
    const { roomCode } = await context.params;
    const code = roomCode.trim().toUpperCase();
    const body = (await request.json()) as ExtractedPlaceInput & {
      added_by?: string;
    };

    if (!body.name?.trim()) {
      return NextResponse.json({ error: "請填寫地點名稱。" }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data: trip } = await supabase
      .from("trips")
      .select("*")
      .eq("room_code", code)
      .single();

    if (!trip) {
      return NextResponse.json({ error: "找不到旅程房間。" }, { status: 404 });
    }

    const result = await ingestPlacesForTrip({
      trip: trip as Trip,
      candidates: [body],
      sourceType: "web_manual",
      addedBy: body.added_by?.trim() || "旅伴",
      defaultSourceUrl: body.source_url || null,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "新增地點失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
