import {
  CATEGORY_META,
  DAY_OF_WEEK_LABELS,
  type ItineraryItem,
  type Trip,
} from "../types/travel.ts";
import {
  getDateForTripDay,
  getDayOfWeekForTripDay,
  getTripDayCount,
  isCustomTimeBlock,
} from "./schedule-validator.ts";
import { parsePlaceSummary } from "./place-summary.ts";

function buildGmapsUrl(name: string, address: string | null): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    name + (address ? " " + address : "")
  )}`;
}

/** Format itinerary into clean readable plain text / Markdown ready to paste in LINE / IG / Notion. */
export function formatItineraryText(
  trip: Trip,
  itinerary: ItineraryItem[]
): string {
  const dayCount = getTripDayCount(trip.start_date, trip.end_date);
  const lines: string[] = [
    `# ${trip.title}`,
    `目的地：${trip.destination}｜日期：${trip.start_date} ～ ${trip.end_date}（共 ${dayCount} 天）`,
    `房間碼：${trip.room_code}`,
    "",
  ];

  // Collect advance reservation reminders
  const reservations: string[] = [];
  for (const item of itinerary) {
    const p = item.place;
    if (!p || isCustomTimeBlock(p)) continue;
    const summary = parsePlaceSummary(p.highlights, p.recommend_reason);
    const booking = summary.tags.filter(
      (t) => t.tone === "queue" || /預約|訂位|號碼牌|排隊/.test(t.label)
    );
    if (booking.length > 0) {
      reservations.push(
        `- Day ${item.day_number} ${item.start_time} ${p.name}（${booking.map((b) => b.label).join("、")}）`
      );
    }
  }

  if (reservations.length > 0) {
    lines.push("## 行前預約 / 排隊提醒", ...reservations, "");
  }

  for (let day = 1; day <= dayCount; day++) {
    const dateStr = getDateForTripDay(trip.start_date, day);
    const dow = getDayOfWeekForTripDay(trip.start_date, day);
    const stops = itinerary
      .filter((i) => i.day_number === day)
      .sort((a, b) => a.sort_order - b.sort_order);

    lines.push(`## Day ${day} · ${dateStr} (${DAY_OF_WEEK_LABELS[dow]})`);
    if (stops.length === 0) {
      lines.push("（尚無安排行程）", "");
      continue;
    }

    stops.forEach((item, idx) => {
      const p = item.place;
      if (!p) return;
      const isBlank = isCustomTimeBlock(p);
      const label = isBlank
        ? "自由時段"
        : (CATEGORY_META[p.category]?.label ?? "地點");
      const lockMark = item.is_locked ? " [已鎖定]" : "";

      if (!isBlank && item.travel_mins_from_prev > 0) {
        lines.push(
          `   ↓ 移動約 ${item.travel_mins_from_prev} 分${
            item.travel_km_from_prev > 0
              ? `（${item.travel_km_from_prev} km）`
              : ""
          }`
        );
      }

      lines.push(
        `${idx + 1}. ${item.start_time}–${item.end_time} ${p.name} [${label}]${lockMark}`
      );
      if (item.ai_note) {
        lines.push(`   備註：${item.ai_note}`);
      }
      if (!isBlank) {
        if (p.address) lines.push(`   地址：${p.address}`);
        lines.push(`   地圖：${buildGmapsUrl(p.name, p.address)}`);
      }
    });
    lines.push("");
  }

  return lines.join("\n").trim() + "\n";
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function formatIcsLocalDateTime(dateStr: string, timeStr: string): string {
  const d = dateStr.replace(/-/g, "");
  const [h = "09", m = "00"] = timeStr.split(":");
  return `${d}T${h.padStart(2, "0")}${m.padStart(2, "0")}00`;
}

/** Generate RFC 5545 .ics calendar file compatible with Apple Calendar & Google Calendar. */
export function generateItineraryIcs(
  trip: Trip,
  itinerary: ItineraryItem[]
): string {
  const nowStamp =
    new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ReelRoute//Smart Travel Planner//ZH",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${escapeIcsText(trip.title)}`,
  ];

  const sorted = [...itinerary].sort((a, b) =>
    a.day_number !== b.day_number
      ? a.day_number - b.day_number
      : a.sort_order - b.sort_order
  );

  for (const item of sorted) {
    const p = item.place;
    if (!p) continue;
    const isBlank = isCustomTimeBlock(p);
    const dateStr = getDateForTripDay(trip.start_date, item.day_number);
    const dtStart = formatIcsLocalDateTime(dateStr, item.start_time);
    const dtEnd = formatIcsLocalDateTime(dateStr, item.end_time);

    const descParts: string[] = [];
    if (item.ai_note) descParts.push(item.ai_note);
    if (!isBlank) {
      const summary = parsePlaceSummary(p.highlights, p.recommend_reason);
      if (summary.tags.length > 0) {
        descParts.push(
          `提醒：${summary.tags.map((t) => t.label).join("、")}`
        );
      }
      if (summary.bullets.length > 0) {
        descParts.push(summary.bullets.map((b) => `• ${b}`).join("\n"));
      }
      descParts.push(`Google Maps：${buildGmapsUrl(p.name, p.address)}`);
    }

    lines.push(
      "BEGIN:VEVENT",
      `UID:${item.id}@reelroute.app`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `SUMMARY:${escapeIcsText(`[D${item.day_number}] ${p.name}`)}`,
      ...(p.address ? [`LOCATION:${escapeIcsText(p.address)}`] : []),
      ...(descParts.length > 0
        ? [`DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`]
        : []),
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Build a clean printable HTML document so users can print or save a PDF travel guide. */
export function buildPrintableHtml(
  trip: Trip,
  itinerary: ItineraryItem[]
): string {
  const dayCount = getTripDayCount(trip.start_date, trip.end_date);
  const sections: string[] = [];

  for (let day = 1; day <= dayCount; day++) {
    const dateStr = getDateForTripDay(trip.start_date, day);
    const dow = getDayOfWeekForTripDay(trip.start_date, day);
    const stops = itinerary
      .filter((i) => i.day_number === day)
      .sort((a, b) => a.sort_order - b.sort_order);

    const rowsHtml =
      stops.length === 0
        ? `<p style="color:#68645B;font-size:13px;">（尚無安排行程）</p>`
        : stops
            .map((item, idx) => {
              const p = item.place;
              if (!p) return "";
              const isBlank = isCustomTimeBlock(p);
              const catLabel = isBlank
                ? "自由時段"
                : CATEGORY_META[p.category]?.label || "地點";
              return `
                <div style="border:1px solid #E6E1D6;border-radius:12px;padding:10px 14px;margin-bottom:8px;break-inside:avoid;background:${isBlank ? "#FAF8F4" : "#FFFFFF"};">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                    <div>
                      <strong style="font-size:15px;">${idx + 1}. ${escapeHtml(p.name)}</strong>
                      <span style="font-size:11px;margin-left:6px;padding:2px 7px;border-radius:99px;background:#E6F6EC;color:#006E33;font-weight:700;">${escapeHtml(catLabel)}</span>
                      ${item.is_locked ? `<span style="font-size:11px;margin-left:4px;padding:2px 6px;border-radius:99px;background:#FFF2D6;color:#8F4D00;font-weight:700;">已鎖定</span>` : ""}
                    </div>
                    <span style="font-family:monospace;font-weight:700;font-size:13px;">${escapeHtml(item.start_time)}–${escapeHtml(item.end_time)}</span>
                  </div>
                  ${item.ai_note ? `<div style="font-size:12px;color:#4E4B44;margin-top:4px;">${escapeHtml(item.ai_note)}</div>` : ""}
                  ${!isBlank && p.address ? `<div style="font-size:11px;color:#68645B;margin-top:3px;">地址：${escapeHtml(p.address)}</div>` : ""}
                </div>
              `;
            })
            .join("");

    sections.push(`
      <section style="margin-bottom:22px;">
        <h2 style="font-size:16px;margin:0 0 10px 0;padding-bottom:6px;border-bottom:2px solid #00853E;color:#181816;">
          Day ${day} · ${escapeHtml(dateStr)} (${escapeHtml(DAY_OF_WEEK_LABELS[dow])})
        </h2>
        ${rowsHtml}
      </section>
    `);
  }

  return `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(trip.title)} — 旅遊行程表</title>
  <style>
    body { font-family: "PingFang TC", "Noto Sans TC", sans-serif; color: #181816; max-width: 760px; margin: 32px auto; padding: 0 20px; }
    @media print { body { margin: 12px auto; } }
  </style>
</head>
<body>
  <header style="margin-bottom:24px;">
    <h1 style="margin:0;font-size:26px;">${escapeHtml(trip.title)}</h1>
    <p style="margin:6px 0 0;color:#4E4B44;font-size:13px;">
      目的地：${escapeHtml(trip.destination)} ｜ ${escapeHtml(trip.start_date)} ～ ${escapeHtml(trip.end_date)}（共 ${dayCount} 天）｜ 房間碼：${escapeHtml(trip.room_code)}
    </p>
  </header>
  ${sections.join("")}
</body>
</html>`;
}
