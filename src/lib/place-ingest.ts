import type {
  ExtractedPlaceInput,
  Place,
  SourceType,
  Trip,
} from "@/types/travel";
import { getSupabaseAdmin } from "@/lib/supabase";
import { resolvePlaceLocation } from "@/lib/geocode";
import { isLikelyDuplicatePlace } from "@/lib/schedule-validator";

export interface IngestResult {
  added: Place[];
  merged: Place[];
}

/**
 * Shared ingestion pipeline used by:
 * 1) Instagram DM Chatbot Webhook
 * 2) Meta Muse Custom Connector Batch OpenAPI
 * 3) Web Quick Import (URL / text / screenshot)
 *
 * Performs 3-layer zero-cost geocoding, duplicate detection/merging, and DB insert.
 */
export async function ingestPlacesForTrip(params: {
  trip: Trip;
  candidates: ExtractedPlaceInput[];
  sourceType: SourceType;
  addedBy: string;
  defaultSourceUrl?: string | null;
}): Promise<IngestResult> {
  const { trip, candidates, sourceType, addedBy, defaultSourceUrl } = params;
  const supabase = getSupabaseAdmin();

  const { data: existingRows, error: fetchError } = await supabase
    .from("places")
    .select("*")
    .eq("trip_id", trip.id);

  if (fetchError) {
    throw new Error(`讀取現有景點失敗：${fetchError.message}`);
  }

  const existingPlaces = (existingRows || []) as Place[];
  const added: Place[] = [];
  const merged: Place[] = [];

  for (const item of candidates) {
    const cleanName = item.name.trim();
    if (!cleanName) continue;

    // Duplicate check across existing + newly added in this same batch
    const duplicate = [...existingPlaces, ...added].find((p) =>
      isLikelyDuplicatePlace(p.name, cleanName)
    );

    if (duplicate) {
      const nextVotes = (duplicate.votes || 1) + 1;
      const mergedReason =
        item.recommend_reason &&
        !duplicate.recommend_reason.includes(item.recommend_reason)
          ? [duplicate.recommend_reason, `${addedBy}：${item.recommend_reason}`]
              .filter(Boolean)
              .join(" / ")
          : duplicate.recommend_reason;

      const { data: updated, error: updateErr } = await supabase
        .from("places")
        .update({
          votes: nextVotes,
          recommend_reason: mergedReason,
        })
        .eq("id", duplicate.id)
        .select("*")
        .single();

      if (!updateErr && updated) {
        merged.push(updated as Place);
      }
      continue;
    }

    // 3-layer zero-cost geocoding (prefer explicit address when provided)
    const geo = await resolvePlaceLocation({
      name: cleanName,
      destination: trip.destination,
      address: item.address,
      areaHint: item.area_hint,
      aiLat: item.lat,
      aiLng: item.lng,
      preferAddress: Boolean(item.address && item.address.trim().length > 4),
    });

    const insertRow = {
      trip_id: trip.id,
      name: cleanName,
      category: item.category || "attraction",
      address: geo.address || item.address || null,
      lat: geo.lat,
      lng: geo.lng,
      geo_precision: geo.precision,
      opening_hours: item.opening_hours || {},
      closed_days: item.closed_days || [],
      stay_duration_mins: item.stay_duration_mins || 90,
      highlights: item.highlights || "",
      recommend_reason: item.recommend_reason || "",
      source_type: sourceType,
      source_url: item.source_url || defaultSourceUrl || null,
      added_by: addedBy || "旅伴",
      must_go: false,
      votes: 1,
    };

    const { data: created, error: insertErr } = await supabase
      .from("places")
      .insert(insertRow)
      .select("*")
      .single();

    if (insertErr) {
      throw new Error(`寫入景點「${cleanName}」失敗：${insertErr.message}`);
    }

    if (created) {
      added.push(created as Place);
    }
  }

  return { added, merged };
}
