import crypto from "crypto";

export interface IgTemplateElement {
  title?: string;
  subtitle?: string;
  image_url?: string;
  url?: string;
  default_action?: { type?: string; url?: string };
  buttons?: Array<{ type?: string; title?: string; url?: string }>;
}

export interface IgAttachment {
  type: string;
  payload?: {
    url?: string;
    title?: string;
    subtitle?: string;
    image_url?: string;
    video_id?: string;
    sticker_id?: number;
    elements?: IgTemplateElement[];
    generic?: {
      elements?: IgTemplateElement[];
    };
  };
}

/** Extract text snippets, web URLs, and image URLs from Meta `template` / generic card attachments (e.g. Threads shares). */
export function extractTemplateAttachmentData(att: IgAttachment): {
  texts: string[];
  urls: string[];
  imageUrls: string[];
} {
  const texts: string[] = [];
  const urls: string[] = [];
  const imageUrls: string[] = [];
  const p = att.payload;
  if (!p) return { texts, urls, imageUrls };

  if (p.title) texts.push(p.title);
  if (p.subtitle) texts.push(p.subtitle);
  if (p.image_url) imageUrls.push(p.image_url);

  const elements = [
    ...(Array.isArray(p.elements) ? p.elements : []),
    ...(Array.isArray(p.generic?.elements) ? p.generic.elements : []),
  ];

  for (const el of elements) {
    if (el.title) texts.push(el.title);
    if (el.subtitle) texts.push(el.subtitle);
    if (el.image_url) imageUrls.push(el.image_url);
    if (el.default_action?.url) urls.push(el.default_action.url);
    if (el.url) urls.push(el.url);
    for (const btn of el.buttons || []) {
      if (btn.url) urls.push(btn.url);
    }
  }

  return {
    texts: Array.from(new Set(texts.filter(Boolean))),
    urls: Array.from(new Set(urls.filter(Boolean))),
    imageUrls: Array.from(new Set(imageUrls.filter(Boolean))),
  };
}

export interface IgMessagingEvent {
  sender?: { id?: string };
  recipient?: { id?: string };
  timestamp?: number;
  message?: {
    mid?: string;
    text?: string;
    is_echo?: boolean;
    attachments?: IgAttachment[];
  };
}

export interface IgWebhookPayload {
  object?: string;
  entry?: Array<{
    id?: string;
    time?: number;
    messaging?: IgMessagingEvent[];
  }>;
}

export function isInstagramConfigured(): boolean {
  return Boolean(
    process.env.IG_WEBHOOK_VERIFY_TOKEN && process.env.IG_ACCESS_TOKEN
  );
}

/** Verify Meta X-Hub-Signature-256 HMAC signature if IG_APP_SECRET is configured. */
export function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  const appSecret = process.env.IG_APP_SECRET;
  if (!appSecret) return true; // Skip check if not configured in early dev
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) {
    return false;
  }
  const received = signatureHeader.slice("sha256=".length);
  const expected = crypto
    .createHmac("sha256", appSecret)
    .update(rawBody, "utf8")
    .digest("hex");

  const a = Buffer.from(received, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Download temporary Meta CDN media immediately (MP4 reel or image) before signature expires. */
export async function downloadInstagramMedia(
  cdnUrl: string
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  try {
    const res = await fetch(cdnUrl, {
      redirect: "follow",
      signal: AbortSignal.timeout(25_000),
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; ReelRouteBot/1.0)",
      },
    });
    if (!res.ok) return null;

    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const contentTypeHeader = res.headers.get("content-type") || "";
    const mimeType = contentTypeHeader.split(";")[0].trim() || "video/mp4";

    // Guard against accidentally downloading an HTML login wall instead of media
    if (mimeType.startsWith("text/html") || buffer.byteLength < 512) {
      return null;
    }

    return { buffer, mimeType };
  } catch {
    return null;
  }
}

/**
 * Send a DM text reply via Instagram Messaging API.
 * Automatically supports:
 * - Instagram API with Unified Login / Facebook Login (`graph.facebook.com`, `EAA...` tokens)
 * - Legacy Instagram API with Instagram Login (`graph.instagram.com`, `IG...` tokens)
 */
export async function sendInstagramReply(
  recipientIgUserId: string,
  text: string,
  botIgAccountId?: string
): Promise<boolean> {
  const token = process.env.IG_ACCESS_TOKEN?.trim();
  if (!token) {
    console.warn("[IG Bot] IG_ACCESS_TOKEN 未設定，跳過回覆：", text);
    return false;
  }

  // Instagram DM max message length is 1000 chars
  const safeText = text.slice(0, 980);

  const isLegacyIgLoginToken = token.startsWith("IG");
  const graphVersion = process.env.IG_GRAPH_VERSION?.trim() || "v22.0";
  const accountId = process.env.IG_ACCOUNT_ID?.trim() || botIgAccountId || "me";
  const endpoint = isLegacyIgLoginToken
    ? `https://graph.instagram.com/${graphVersion}/me/messages`
    : `https://graph.facebook.com/${graphVersion}/${encodeURIComponent(accountId)}/messages`;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        recipient: { id: recipientIgUserId },
        message: { text: safeText },
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const errBody = await res.text();
      console.error(
        `[IG Bot] 回覆 DM 失敗 (${endpoint}, tokenPrefix=${token.slice(0, 4)})：`,
        res.status,
        errBody
      );
      return false;
    }
    console.log(
      `[IG Bot] 回覆 DM 成功 (${endpoint}, tokenPrefix=${token.slice(0, 4)})`
    );
    return true;
  } catch (err) {
    console.error("[IG Bot] 回覆 DM 發生例外：", err);
    return false;
  }
}

export type ParsedBotCommand =
  | { type: "bind"; roomCode: string; nickname: string }
  | { type: "switch"; roomCode: string }
  | { type: "status" }
  | { type: "help" }
  | null;

/** Parse simple Chinese/English commands sent to the IG Bot. */
export function parseBotCommand(text: string): ParsedBotCommand {
  const clean = text.trim();
  if (!clean) return null;

  // e.g. "綁定 TYO482 小明" or "綁定：TYO482 小明" or "加入 TYO482 小明" or "bind TYO482 Alex"
  const bindMatch = /^(?:綁定|加入|bind|join)[:：\s]+([A-Za-z0-9]{4,10})(?:[\s]+(.+))?$/i.exec(
    clean
  );
  if (bindMatch) {
    return {
      type: "bind",
      roomCode: bindMatch[1].toUpperCase(),
      nickname: (bindMatch[2] || "IG 旅伴").trim().slice(0, 20),
    };
  }

  const switchMatch = /^(?:切換|switch)\s+([A-Za-z0-9]{4,10})$/i.exec(clean);
  if (switchMatch) {
    return {
      type: "switch",
      roomCode: switchMatch[1].toUpperCase(),
    };
  }

  if (/^(?:狀態|目前旅程|status|清單)$/i.test(clean)) {
    return { type: "status" };
  }

  if (/^(?:幫助|說明|指令|help|\?)$/i.test(clean)) {
    return { type: "help" };
  }

  return null;
}
