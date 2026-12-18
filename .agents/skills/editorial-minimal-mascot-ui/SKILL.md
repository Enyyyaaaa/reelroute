---
name: editorial-minimal-mascot-ui
description: >-
  Craft a clean, magazine-editorial web UI with a minimal centered poster hero,
  reference-driven semantic color palette, bespoke animated monoline SVG mascot,
  and scannable highlight-badge + bullet cards. Use when polishing or styling any
  consumer web app or project demo so it feels charming, uncluttered, and cohesive
  rather than generic or text-heavy.
---

# Editorial Minimal UI, Color Palette & Monoline Mascot Craft

Transform a functional web app into a distinctive, uncluttered product with warm personality — without breaking backend logic or bloating copy.

## 1. Distilled Poster-Style Hero (First Impression)

- **Whisper Navigation**: Left = small custom SVG brand mark; Right = max 2–3 understated text actions (no backend status pills unless an env error exists).
- **Centered Focal Stage**:
  1. One signature visual (animated SVG mascot or geometric emblem).
  2. Bold two-tone wordmark (`text-5xl sm:text-6xl font-extrabold tracking-[-0.04em]`).
  3. One short subhead line (≤ 18 CJK chars) — cut paragraphs, eyebrow kickers, and 2×2 feature card walls.
  4. Max 2 pill CTA buttons (`Primary` + `Secondary`).
- **Progressive Disclosure Forms**: Keep forms hidden on initial load; expand cleanly inline right beneath the CTAs on click (with `Esc` and `✕` to collapse).

## 2. Reference-Image Color System (High Contrast, Zero Rainbow Soup)

When the user supplies a visual reference (book cover, poster, illustration), extract semantic **roles**, not random swatches:
- **Canvas & Panel Neutrals**: Crisp gallery ivory (`#FDFCF9`), warm stone panel (`#F3EFE8`), subtle border (`#E6E1D6`), deep ink text (`#181816`), secondary text (`#4E4B44` ≥ 7:1 contrast), muted text (`#68645B` ≥ 5:1).
- **Hero Primary** (e.g., Kelly Green `#00853E` / hover `#006E33` / soft `#E6F6EC`): Brand mark, headline highlight word, primary CTAs, focus rings, caret color.
- **Secondary Accent** (e.g., Vermilion `#DF4C2C` / soft `#FFF0E8`): Room codes, secondary actions, urgent/limited tags.
- **Supporting Editorial Tints** (e.g., Marigold `#F0A036` / `#FFF2D6`, Blush Rose `#F6C8DC` / `#FDF0F6`): Assigned consistently to item categories, day routes, and mascot accents.
- Always apply `tabular-nums` to times, distances, dates, counts, and codes, and replace all raw UI emojis with consistent Lucide icons or custom SVGs.

## 3. Bespoke Animated Monoline SVG Mascot

- **Style**: Continuous uniform rounded stroke (`strokeWidth="3–3.5"`, `strokeLinecap="round"`, `strokeLinejoin="round"`), minimal dot eyes/nose, subtle blush cheek, matching the app's palette.
- **Smooth Cross-Browser Motion**:
  - Animate **only `transform` and `opacity`** (60fps GPU-composited).
  - Always set **explicit SVG coordinate `transform-origin`** (e.g. `transform-origin: 4px -6px;`) rather than relying on `transform-box: fill-box` when nesting animated SVG groups, preventing pivot drift in Safari/iOS.
  - Add a lightweight interactive tap/click easter egg (e.g. floating heart/sparkle burst).
  - Always include a `@media (prefers-reduced-motion: reduce)` rule that settles loops gracefully.
- **Continuity Across Pages**: Carry miniature variations of the same mascot into the workspace navbar logo, empty states, loading banners, and AI summary callouts so the entire app feels authored as one world.

## 4. Scannable Anti-Clutter Cards & Workspace Controls

- **Deduplicated Summary Pattern**: Never stack two long overlapping paragraphs. Parse descriptions into:
  - **Color-coded special badges** (tagged once): seasonal (`冬季限定`), limited (`每日限量`/`賣完為止`), queue/reservation (`需領號碼牌`/`需訂位`), time window (`僅賣晚上`).
  - **2–3 short bullet points** (≤ 15 chars each, stripping generic filler).
- **Friendly Controls**: Replace stiff dropdowns with tappable pill toggles for small option sets (≤ 4 choices), add two-step inline confirmation for destructive delete buttons, support `Esc` + backdrop dismiss on modals, and use split-screen skeleton loaders instead of centered spinners.

## Validation

- Verify WCAG AA contrast (≥ 4.5:1 body text, ≥ 3:1 controls) and keyboard navigation (`Tab`, `Focus-Visible`, `Escape`).
- Confirm `npx tsc --noEmit` and `npm run build` pass with zero errors and check layout on both desktop and mobile widths.
