import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { ingestPlacesForTrip } from "@/lib/place-ingest";
import { resolveAutoCategory } from "@/lib/place-classifier";
import type { ExtractedPlaceInput, PlaceCategory, Trip } from "@/types/travel";

const VALID_MANUAL_CATEGORIES = new Set<PlaceCategory>([
  "attraction",
  "restaurant",
  "cafe",
  "shopping",
  "hotel",
  "other",
]);

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  try {
    const { roomCode } = await context.params;
    const code = roomCode.trim().toUpperCase();
    const body = (await request.json()) as Omit<ExtractedPlaceInput, "category"> & {
      category?: PlaceCategory | "auto";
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

    const typedTrip = trip as Trip;
    const resolvedCategory: PlaceCategory =
      body.category &&
      body.category !== "auto" &&
      VALID_MANUAL_CATEGORIES.has(body.category)
        ? body.category
        : await resolveAutoCategory({
            name: body.name.trim(),
            destination: typedTrip.destination,
            address: body.address,
            highlights: body.highlights,
            recommendReason: body.recommend_reason,
          });

    const result = await ingestPlacesForTrip({
      trip: typedTrip,
      candidates: [{ ...body, category: resolvedCategory }],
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
