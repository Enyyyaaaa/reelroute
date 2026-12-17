import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { extractPlacesWithGemini } from "@/lib/gemini";
import { ingestPlacesForTrip } from "@/lib/place-ingest";
import { extractFirstUrl, fetchUrlContext } from "@/lib/url-fetch";
import { downloadInstagramMedia } from "@/lib/instagram";
import type { SourceType, Trip } from "@/types/travel";

export const maxDuration = 60;

/**
 * Web Quick Import endpoint (supports both multipart/form-data with image/video file
 * AND JSON with text / Threads URL / IG URL).
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  try {
    const { roomCode } = await context.params;
    const code = roomCode.trim().toUpperCase();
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

    let textInput = "";
    let addedBy = "旅伴";
    let mediaBuffer: Buffer | undefined;
    let mediaMimeType: string | undefined;

    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      textInput = String(form.get("text") || "").trim();
      addedBy = String(form.get("added_by") || "旅伴").trim() || "旅伴";
      const file = form.get("file");
      if (file instanceof File && file.size > 0) {
        if (file.size > 25 * 1024 * 1024) {
          return NextResponse.json(
            { error: "上傳檔案請小於 25MB。" },
            { status: 400 }
          );
        }
        const ab = await file.arrayBuffer();
        mediaBuffer = Buffer.from(ab);
        mediaMimeType = file.type || "image/jpeg";
      }
    } else {
      const body = (await request.json()) as {
        text?: string;
        url?: string;
        added_by?: string;
      };
      textInput = [body.url, body.text].filter(Boolean).join("\n").trim();
      addedBy = body.added_by?.trim() || "旅伴";
    }

    if (!textInput && !mediaBuffer) {
      return NextResponse.json(
        { error: "請貼上社群連結/文字，或上傳貼文截圖/短片。" },
        { status: 400 }
      );
    }

    let sourceType: SourceType = "web_manual";
    let sourceUrl: string | null = null;
    const textPieces: string[] = [];

    if (textInput) {
      textPieces.push(textInput);
      const url = extractFirstUrl(textInput);
      if (url) {
        sourceUrl = url;
        if (url.includes("threads.")) sourceType = "threads";
        else if (url.includes("instagram.com/reel")) sourceType = "ig_reel";
        else if (url.includes("instagram.com")) sourceType = "ig_post";

        const ctx = await fetchUrlContext(url);
        if (ctx && (ctx.title || ctx.description || ctx.snippet)) {
          textPieces.push(
            `抓取到的網頁資訊：\n標題：${ctx.title}\n摘要：${ctx.description}${
              ctx.snippet ? `\n內文片段：${ctx.snippet}` : ""
            }`
          );
          if (ctx.imageUrl && !mediaBuffer) {
            const img = await downloadInstagramMedia(ctx.imageUrl);
            if (img) {
              mediaBuffer = img.buffer;
              mediaMimeType = img.mimeType;
            }
          }
        }
      }
    }

    if (mediaMimeType?.startsWith("video/")) {
      sourceType = "ig_reel";
    } else if (mediaMimeType?.startsWith("image/") && sourceType === "web_manual") {
      sourceType = "ig_post";
    }

    const extraction = await extractPlacesWithGemini({
      destination: trip.destination,
      textContent: textPieces.join("\n\n"),
      mediaBuffer,
      mediaMimeType,
    });

    if (extraction.places.length === 0) {
      return NextResponse.json(
        {
          error:
            "AI 未在內容中偵測到明確的旅遊地點。若是私密貼文或登入牆連結，建議直接貼上貼文文案或截圖再試一次！",
          summary: extraction.summary,
        },
        { status: 422 }
      );
    }

    const result = await ingestPlacesForTrip({
      trip,
      candidates: extraction.places,
      sourceType,
      addedBy,
      defaultSourceUrl: sourceUrl,
    });

    return NextResponse.json({
      summary: extraction.summary,
      ...result,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "AI 匯入失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
