import { NextRequest, NextResponse, after } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { extractPlacesWithGemini } from "@/lib/gemini";
import { ingestPlacesForTrip } from "@/lib/place-ingest";
import { extractFirstUrl, fetchUrlContext } from "@/lib/url-fetch";
import { parsePlaceSummary } from "@/lib/place-summary";
import { resolvePublicAppUrl } from "@/lib/app-url";
import {
  downloadInstagramMedia,
  extractTemplateAttachmentData,
  parseBotCommand,
  sendInstagramReply,
  verifyMetaSignature,
  type IgMessagingEvent,
  type IgWebhookPayload,
} from "@/lib/instagram";
import type { SourceType, Trip, TripMember } from "@/types/travel";

export const maxDuration = 60;

function getAppUrl(requestOrigin?: string): string {
  return resolvePublicAppUrl(requestOrigin);
}

/**
 * Meta Webhook Verification (GET)
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const expectedToken =
    process.env.IG_WEBHOOK_VERIFY_TOKEN || "reelroute_verify_2026";

  if (mode === "subscribe" && token === expectedToken && challenge) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  return NextResponse.json({ error: "Webhook verification failed" }, { status: 403 });
}

/**
 * Meta Instagram Messaging Webhook Receiver (POST)
 * Responds 200 OK immediately so Meta never times out, then processes media + AI in background via `after()`.
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  if (!verifyMetaSignature(rawBody, signature)) {
    console.error(
      "[IG Webhook] 簽章驗證失敗 (x-hub-signature-256 mismatch)。請確認 IG_APP_SECRET 是否正確，或暫時清空該環境變數測試。"
    );
    return NextResponse.json({ error: "Invalid signature" }, { status: 403 });
  }

  let payload: IgWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as IgWebhookPayload;
  } catch {
    console.error("[IG Webhook] 無法解析 JSON payload");
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  console.log("[IG Webhook] 收到 POST 事件：", {
    object: payload.object,
    entries: payload.entry?.length ?? 0,
  });

  if (payload.object !== "instagram") {
    return NextResponse.json({ status: "ignored" }, { status: 200 });
  }

  const events: Array<{ event: IgMessagingEvent; entryId?: string }> = [];
  for (const entry of payload.entry || []) {
    for (const msgEvent of entry.messaging || []) {
      if (msgEvent.message && !msgEvent.message.is_echo && msgEvent.sender?.id) {
        events.push({ event: msgEvent, entryId: entry.id });
      }
    }
  }

  console.log("[IG Webhook] 可處理訊息數：", events.length);

  const requestOrigin = request.nextUrl.origin;

  if (events.length > 0) {
    after(async () => {
      for (const { event, entryId } of events) {
        try {
          console.log("[IG Webhook] 處理訊息：", {
            senderId: event.sender?.id,
            recipientId: event.recipient?.id,
            entryId,
            hasText: Boolean(event.message?.text),
            attachmentsCount: event.message?.attachments?.length ?? 0,
          });
          await handleInstagramEvent(event, entryId, requestOrigin);
        } catch (err) {
          console.error("[IG Webhook] 處理事件失敗：", err);
          if (event.sender?.id) {
            await sendInstagramReply(
              event.sender.id,
              "抱歉，剛剛分析這則內容時遇到一點暫時性錯誤 😅 請稍後再試一次，或直接傳貼文截圖／文字給我！",
              event.recipient?.id || entryId
            );
          }
        }
      }
    });
  }

  return NextResponse.json({ status: "EVENT_RECEIVED" }, { status: 200 });
}

async function handleInstagramEvent(
  event: IgMessagingEvent,
  entryId?: string,
  requestOrigin?: string
) {
  const senderId = event.sender?.id;
  const botAccountId = event.recipient?.id || entryId;
  const message = event.message;
  if (!senderId || !message) return;

  const supabase = getSupabaseAdmin();
  const text = (message.text || "").trim();
  const attachments = message.attachments || [];

  // 1. Handle text commands first (bind / switch / status / help)
  if (text && attachments.length === 0) {
    const cmd = parseBotCommand(text);
    if (cmd) {
      await handleCommand(senderId, cmd, botAccountId, requestOrigin);
      return;
    }
  }

  // 2. Look up user's currently active bound trip
  const { data: activeMembers } = await supabase
    .from("trip_members")
    .select("*")
    .eq("ig_user_id", senderId)
    .order("is_active_for_ig", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1);

  const member = (activeMembers?.[0] || null) as TripMember | null;

  if (!member) {
    await sendInstagramReply(
      senderId,
      `哈囉！你還沒綁定旅遊房間喔 ✈️\n\n請先到網站建立或開啟旅程：\n${getAppUrl(requestOrigin)}\n\n拿到 6 碼房間碼後，傳送：\n「綁定 房間碼 你的暱稱」\n例如：綁定 TYO482 小明\n綁定後就可以直接分享 IG Reels 給我自動整理景點囉！`,
      botAccountId
    );
    return;
  }

  const { data: tripRow } = await supabase
    .from("trips")
    .select("*")
    .eq("id", member.trip_id)
    .single();

  if (!tripRow) {
    await sendInstagramReply(
      senderId,
      "找不到你綁定的旅程房間，請重新傳送「綁定 房間碼 你的暱稱」進行綁定。",
      botAccountId
    );
    return;
  }

  const trip = tripRow as Trip;

  // 3. Collect media (Reel MP4 / Image) & text / URL context
  let mediaBuffer: Buffer | undefined;
  let mediaMimeType: string | undefined;
  let sourceType: SourceType = "ig_post";
  let sourceUrl: string | null = null;
  const textPieces: string[] = [];

  if (text) {
    textPieces.push(`使用者附註：${text}`);
    const foundUrl = extractFirstUrl(text);
    if (foundUrl) {
      sourceUrl = foundUrl;
      if (foundUrl.includes("threads.")) {
        sourceType = "threads";
      }
      const ctx = await fetchUrlContext(foundUrl);
      if (ctx) {
        textPieces.push(
          `連結標題：${ctx.title}\n連結摘要：${ctx.description}${
            ctx.snippet ? `\n頁面文字：${ctx.snippet}` : ""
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

  for (const att of attachments) {
    console.log(
      "[IG Webhook] 附件原始資料：",
      JSON.stringify(att).slice(0, 800)
    );

    const templateData = extractTemplateAttachmentData(att);
    for (const t of templateData.texts) {
      textPieces.push(`貼文原標題/卡片文字：${t}`);
    }

    if (att.type === "ig_reel" || att.type === "reel" || att.type === "video") {
      sourceType = "ig_reel";
    } else if (att.type === "image") {
      sourceType = "ig_post";
    }

    // Handle template card web URLs (e.g. Threads share cards inside `type: "template"`)
    for (const linkUrl of templateData.urls) {
      if (linkUrl.includes("threads.")) {
        sourceType = "threads";
        sourceUrl = linkUrl;
      } else if (!sourceUrl) {
        sourceUrl = linkUrl;
      }
      const ctx = await fetchUrlContext(linkUrl);
      if (ctx) {
        textPieces.push(
          `連結標題：${ctx.title}\n連結摘要：${ctx.description}`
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

    // Handle template card preview images
    for (const imgUrl of templateData.imageUrls) {
      if (!mediaBuffer) {
        const img = await downloadInstagramMedia(imgUrl);
        if (img) {
          mediaBuffer = img.buffer;
          mediaMimeType = img.mimeType;
        }
      }
    }

    if (att.payload?.url) {
      const attUrl = att.payload.url;
      if (attUrl.includes("threads.")) {
        sourceType = "threads";
        sourceUrl = attUrl;
      }

      if (!mediaBuffer) {
        const downloaded = await downloadInstagramMedia(attUrl);
        if (downloaded) {
          mediaBuffer = downloaded.buffer;
          mediaMimeType = downloaded.mimeType;
        } else {
          const ctx = await fetchUrlContext(attUrl);
          if (ctx) {
            textPieces.push(
              `連結標題：${ctx.title}\n連結摘要：${ctx.description}`
            );
            if (ctx.imageUrl) {
              const img = await downloadInstagramMedia(ctx.imageUrl);
              if (img) {
                mediaBuffer = img.buffer;
                mediaMimeType = img.mimeType;
              }
            }
          }
        }
      }
    }
  }

  if (!mediaBuffer && textPieces.length === 0) {
    await sendInstagramReply(
      senderId,
      "我收到這則訊息了，但這個連結可能被平台限制無法直接讀取 😅 建議直接把貼文「截圖」傳給我，或複製貼文文字貼上，AI 一樣能秒整理！",
      botAccountId
    );
    return;
  }

  // 4. Analyze with Gemini 2.5 Flash multimodal
  const extraction = await extractPlacesWithGemini({
    destination: trip.destination,
    textContent: textPieces.join("\n\n"),
    mediaBuffer,
    mediaMimeType,
  });

  if (extraction.places.length === 0) {
    await sendInstagramReply(
      senderId,
      `已分析這則內容，但沒偵測到明確的旅遊地點名（摘要：${extraction.summary || "無"}）。\n你可以補一句店名或截圖再傳一次給我！`,
      botAccountId
    );
    return;
  }

  // 5. Geocode + Deduplicate + Save to Supabase
  const { added, merged } = await ingestPlacesForTrip({
    trip,
    candidates: extraction.places,
    sourceType,
    addedBy: member.nickname,
    defaultSourceUrl: sourceUrl,
  });

  // 6. Reply confirmation card via IG DM
  const lines: string[] = [
    `✨ 已幫你整理到【${trip.title}】(${trip.room_code})`,
  ];

  for (const p of added) {
    const summary = parsePlaceSummary(p.highlights, p.recommend_reason);
    const tagLine =
      summary.tags.length > 0
        ? `\n   [${summary.tags.map((t) => t.label).join(" · ")}]`
        : "";
    const bulletLines =
      summary.bullets.length > 0
        ? `\n   • ${summary.bullets.join("\n   • ")}`
        : "";
    lines.push(`📍 ${p.name}${tagLine}${bulletLines}`);
  }
  for (const p of merged) {
    lines.push(`🔥 ${p.name}（旅伴已推過，票數 +1 → ${p.votes} 票！）`);
  }

  lines.push(
    `\n🗺️ 查看地圖與排行程：\n${getAppUrl(requestOrigin)}/trips/${trip.room_code}`
  );

  await sendInstagramReply(senderId, lines.join("\n"), botAccountId);
}

async function handleCommand(
  senderId: string,
  cmd: NonNullable<ReturnType<typeof parseBotCommand>>,
  botAccountId?: string,
  requestOrigin?: string
) {
  const supabase = getSupabaseAdmin();

  if (cmd.type === "help") {
    await sendInstagramReply(
      senderId,
      `🤖 ReelRoute 旅遊小幫手使用方式：\n\n1️⃣ 綁定旅程：傳送「綁定 房間碼 暱稱」\n   例：綁定 TYO482 小明\n2️⃣ 收藏地點：直接按 IG Reels 分享傳給我，或傳貼文截圖 / Threads 連結\n3️⃣ 切換旅程：傳送「切換 房間碼」\n4️⃣ 查看目前狀態：傳送「狀態」`,
      botAccountId
    );
    return;
  }

  if (cmd.type === "status") {
    const { data: members } = await supabase
      .from("trip_members")
      .select("*, trips(*)")
      .eq("ig_user_id", senderId)
      .eq("is_active_for_ig", true)
      .limit(1);

    const active = members?.[0] as
      | (TripMember & { trips?: Trip })
      | undefined;
    if (!active || !active.trips) {
      await sendInstagramReply(
        senderId,
        "你目前尚未綁定任何旅程。請傳送「綁定 房間碼 暱稱」開始使用！",
        botAccountId
      );
      return;
    }

    await sendInstagramReply(
      senderId,
      `📌 目前綁定旅程：【${active.trips.title}】\n房間碼：${active.trips.room_code}\n你的暱稱：${active.nickname}\n🗺️ 平台連結：${getAppUrl(requestOrigin)}/trips/${active.trips.room_code}`,
      botAccountId
    );
    return;
  }

  // bind or switch
  const { data: tripRow } = await supabase
    .from("trips")
    .select("*")
    .eq("room_code", cmd.roomCode)
    .single();

  if (!tripRow) {
    await sendInstagramReply(
      senderId,
      `找不到房間碼「${cmd.roomCode}」喔！請確認網頁上的 6 碼房間碼是否輸入正確。`,
      botAccountId
    );
    return;
  }

  const trip = tripRow as Trip;

  // Deactivate previous active bindings for this IG user
  await supabase
    .from("trip_members")
    .update({ is_active_for_ig: false })
    .eq("ig_user_id", senderId);

  // Check if already a member of this trip
  const { data: existingMember } = await supabase
    .from("trip_members")
    .select("*")
    .eq("trip_id", trip.id)
    .eq("ig_user_id", senderId)
    .limit(1);

  if (existingMember && existingMember.length > 0) {
    await supabase
      .from("trip_members")
      .update({
        is_active_for_ig: true,
        ...(cmd.type === "bind" ? { nickname: cmd.nickname } : {}),
      })
      .eq("id", existingMember[0].id);
  } else {
    const nickname = cmd.type === "bind" ? cmd.nickname : "IG 旅伴";
    await supabase.from("trip_members").insert({
      trip_id: trip.id,
      nickname,
      ig_user_id: senderId,
      is_active_for_ig: true,
    });
  }

  await sendInstagramReply(
    senderId,
    `✅ 成功${cmd.type === "bind" ? "綁定" : "切換至"}【${trip.title}】(${trip.room_code})！\n\n現在滑到任何想去的 IG Reels、貼文截圖或 Threads 連結，直接傳給我就能自動整理進景點池囉 ✨\n🗺️ ${getAppUrl(requestOrigin)}/trips/${trip.room_code}`,
    botAccountId
  );
}
