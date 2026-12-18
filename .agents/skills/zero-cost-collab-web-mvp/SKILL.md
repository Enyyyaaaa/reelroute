---
name: zero-cost-collab-web-mvp
description: >-
  Scaffold and deploy a 100% free, zero-credit-card full-stack collaborative web MVP
  using Next.js App Router, Tailwind CSS v4, Supabase PostgreSQL, Vercel Hobby, and
  frictionless 6-character room-code collaboration. Use when shipping a student final
  project, hackathon prototype, or personal/friends collaborative tool under tight
  deadlines (3–7 days) with zero budget.
---

# Zero-Cost Collaborative Web MVP Playbook

Rapidly build and ship a live 24/7 cloud web app that requires **no credit card**, **no separate backend server**, and **no user-registration friction**.

## Proven 0-Dollar Stack

| Layer | Tool | Why |
| :--- | :--- | :--- |
| Full-stack + Webhooks | Next.js 15 (App Router, TypeScript, Tailwind CSS v4) | UI, API Routes, and Webhooks in one repo |
| Hosting + HTTPS | Vercel Hobby (Free, no CC) | Auto-deploys from GitHub with public `https://` |
| Database | Supabase PostgreSQL (Free, no CC) | Instant relational tables + SQL editor |
| AI Engine | Google AI Studio (`gemini-2.5-flash` Free Tier) | Multimodal (MP4/image/text) + JSON mode, no CC |

## Step 1: Frictionless Room-Code Collaboration Pattern

Avoid building Auth / OAuth walls on tight deadlines unless explicitly required:
1. **Room Code**: Generate a 6-char uppercase code excluding ambiguous chars (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`).
2. **Identity**: Store `nickname` and recent rooms list in `localStorage`. Provide an inline clickable nickname chip inside the room header so friends opening a shared invite URL can set their name in one click.
3. **Database Security (RLS + Server Routes)**:
   - Enable Row Level Security (`alter table ... enable row level security`) on all Supabase tables so direct unauthenticated browser queries are blocked.
   - Perform all reads and writes through Next.js Server API Routes using `SUPABASE_SERVICE_ROLE_KEY`.
4. **Core 4-Table Reusable Schema**:
   - `rooms` (`id`, `room_code`, `title`, domain settings)
   - `room_members` (`id`, `room_id`, `nickname`, optional `external_bot_user_id`, `is_active`)
   - `items` (`id`, `room_id`, domain fields, `highlights`, `special_tags`, `source_type`, `added_by`, `pinned`/`must_go`, `votes`)
   - `item_comments` (`id`, `item_id`, `author_name`, `content`)
5. **Smart Deduplication**: Normalize item names (lowercase, strip spaces/brackets/punctuation) on ingest; when a collaborator shares an existing item, increment `votes` and merge notes instead of creating duplicates.

## Step 2: Offline-Safe Build & Diagnostics

- Avoid `next/font/google` build-time network fetches when building in restricted/offline environments; use clean system CJK + Latin font stacks in `globals.css`.
- Add `GET /api/health` returning boolean readiness for each external service (`supabase`, `gemini`, `bot`) — show a subtle setup warning banner in the UI **only** when required env vars are missing.
- Keep `.env.local` in `.gitignore` and provide a documented `.env.example` + concise Traditional Chinese `SETUP_GUIDE.md`.

## Step 3: Deployment & Long-Term Free-Tier Gotchas

1. Push to GitHub → import in Vercel → paste `.env.local` into Vercel **Environment Variables** → set `NEXT_PUBLIC_APP_URL` to the assigned `https://<project>.vercel.app` URL.
2. **Critical**: Whenever env vars are added or edited in Vercel Settings, trigger **Deployments → Redeploy** so the new values take effect.
3. **Operational Reminders for Users**:
   - **24/7 Cloud Execution**: The user's laptop can be shut down; Vercel + Supabase + Gemini run continuously in the cloud.
   - **Supabase Free Tier Pause**: Projects with 0 traffic for 7 consecutive days pause automatically; click **Restore** in Supabase Dashboard (wake it up the day before any demo).
   - **External Bot Tokens**: Meta long-lived tokens expire after ~60 days; regenerate and redeploy when expired.

## Validation

- Run `npx tsc --noEmit`, `npm test`, and `npm run build` before every push.
- Verify `GET /api/health` returns `true` for configured services on the live Vercel URL.
