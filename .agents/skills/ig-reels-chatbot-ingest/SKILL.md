---
name: ig-reels-chatbot-ingest
description: >-
  Build a zero-cost Instagram DM Chatbot and Meta Muse OpenAPI ingestion pipeline
  that turns shared IG Reels, IG posts, Threads links, or screenshots into structured
  records using Gemini 2.5 Flash multimodal extraction. Use when building any topic
  app (travel, food, books, fashion, exhibitions, shopping) that collects content from
  Instagram Reels or Threads without fragile scrapers or Meta App Review.
---

# IG Reels & Threads Multimodal Chatbot Ingestion

Turn shared social media content (IG Reels, IG posts, Threads links, screenshots) into structured, deduplicated database items via three unified entry points:
1. **Primary:** Instagram DM Chatbot Webhook (official Meta API in Development Mode — no App Review required for personal/team use).
2. **Batch Bonus:** OpenAPI 3.1 endpoint for **Meta Muse Custom Connector** (batch-imports IG Saved collections).
3. **Web Backup:** Manual URL / text / image / video upload form (guarantees reliable demos).

## Core Architecture Pattern

Funnel all three entry points into a single shared ingestion module (`ingestItemsForRoom`):
`Extract (Gemini 2.5 Flash)` → `Enrich (optional geocoding/metadata)` → `Deduplicate & Merge Votes` → `Insert DB` → `Confirm Reply`.

## Step 1: Instagram DM Webhook (`POST /api/webhooks/instagram`)

1. **`GET` verification**: Verify `hub.mode === "subscribe"` and `hub.verify_token === process.env.IG_WEBHOOK_VERIFY_TOKEN`, return `hub.challenge` as `text/plain`.
2. **`POST` receiver**:
   - Optionally validate `X-Hub-Signature-256` with `IG_APP_SECRET` (allow omitting `IG_APP_SECRET` in early dev to avoid Main App Secret vs. Instagram App Secret mismatches).
   - **Respond `200 OK` immediately** and run media download + Gemini + DB write inside Next.js `after()` (with `export const maxDuration = 60`).
3. **Media download**:
   - Shared IG Reels arrive with `attachments[].type` = `"ig_reel"` / `"video"` and a temporary signed CDN URL (`lookaside.fbsbx.com/ig_messaging_cdn/...`).
   - **Download binary immediately** before the signature expires; reject `text/html` responses; never permanently cache Meta CDN URLs.
4. **Room-code DM commands** (skip OAuth complexity):
   - `綁定 <ROOM_CODE> <暱稱>` / `加入 <ROOM_CODE> <暱稱>`: bind `sender.id` to a room and mark `is_active_for_ig = true`.
   - `切換 <ROOM_CODE>`, `狀態`, `幫助`.

## Step 2: Threads Handling (Real-World Meta Constraints)

1. **Pasted Threads URLs (`threads.net` / `threads.com`)**:
   - Strip mobile tracking query params (`?xmt=...`, `?slof=...`) first.
   - Query Meta's official tokenless oEmbed endpoint first: `GET https://graph.threads.net/oembed?url=<CLEAN_URL>` (also try `graph.threads.com` and `.net`/`.com` variants).
   - Fall back to OpenGraph fetch using preview crawler User-Agents (`facebookexternalhit/1.1`, `WhatsApp/2.23`) and **decode decimal/hex CJK HTML entities (`&#xXXXX;` and `&#DDDD;`)**.
2. **Direct Threads-to-IG Share Cards**:
   - Meta sends `{"type":"template","payload":{"generic":{"elements":[]}}}` (intentionally empty `elements`).
   - Always parse `payload.generic.elements[]` if populated; when empty, reply cleanly instructing the user to **copy the Threads link** or **send a screenshot**.

## Step 3: Gemini 2.5 Flash Multimodal Extraction

- Use `@google/genai` with `gemini-2.5-flash` (Google AI Studio free tier, no credit card).
- **Video/Image transport**: Pass `inlineData` (base64) for files ≤ 15 MB (fast on serverless); fall back to `ai.files.upload()` + state polling + `finally { ai.files.delete() }` for > 15 MB.
- **Anti-duplication output contract**: Enforce `responseMimeType: "application/json"` with strict separation:
  - `special_tags` (pipe-delimited `|`, max 3 short tags): seasonal, limited stock, queue/reservation, or time-only constraints (e.g. `冬季限定|每日限量|需領號碼牌`).
  - `highlights` (`\n`-separated, 2–3 concise bullets ≤ 15 chars each): core attributes only, forbidding repetition of `special_tags` and banning filler phrases like "絕對不能錯過".

## Step 4: Meta Muse OpenAPI 3.1 Bonus

- Expose `GET /api/openapi.json` (CORS `*`) describing `GET /api/rooms/{code}` and `POST /api/rooms/{code}/items/batch`.
- Provide an in-app modal with a one-click copy OpenAPI URL and ready-to-paste Meta Muse prompt so users can batch-import IG Saved collections without writing any Meta Muse plugin code.

## Step 5: Meta Developer Setup Checklist (Avoid Silent Failures)

1. Switch the Bot IG account to a **Professional Account** (Creator or Business, free).
2. In IG mobile app: **Settings → Messages and story replies → Message controls → Enable "Allow access to messages"**.
3. Create a Meta Business App → add **Instagram API with Instagram Login** → keep in **Development Mode** (no App Review).
4. Add **BOTH** the Bot IG account and every user/tester IG account under **App Roles → Instagram Testers**, and have every account accept the invite in IG **Website permissions → Apps and websites → Tester Invites**.
5. Generate User Access Token (`instagram_business_basic`, `instagram_business_manage_messages`) and set `IG_ACCESS_TOKEN`.
6. **Mandatory account-level subscription** (configuring Dashboard Webhooks alone will NOT deliver real DMs!):
   ```bash
   curl -X POST "https://graph.instagram.com/v22.0/me/subscribed_apps?subscribed_fields=messages&access_token=<IG_ACCESS_TOKEN>"
   ```
   Verify response is `{"success":true}`.

## Validation

- Send plain text `幫助` from a Tester IG account → verify `POST /api/webhooks/instagram` hits Vercel Logs and replies in DM.
- Share a public IG Reel → verify MP4 downloads, Gemini returns structured JSON, item persists, and DM confirms.
- Paste a public Threads URL → verify `oembed` extracts readable Chinese text.
