import test from "node:test";
import assert from "node:assert/strict";
import {
  CUSTOM_BLOCK_MARKER,
  formatMinutesToTime,
  getDayOfWeekForTripDay,
  getTripDayCount,
  isLikelyDuplicatePlace,
  isPlaceClosedOnDay,
  mergeLockedAndUnlockedDayStops,
  parseOpeningWindows,
  parseTimeToMinutes,
  validateScheduledItem,
} from "../src/lib/schedule-validator.ts";
import {
  extractTemplateAttachmentData,
  parseBotCommand,
} from "../src/lib/instagram.ts";
import { decodeHtmlEntities } from "../src/lib/url-fetch.ts";
import { parsePlaceSummary } from "../src/lib/place-summary.ts";
import { inferCategoryByKeywords } from "../src/lib/place-classifier.ts";
import { buildAddressSearchQueries } from "../src/lib/geocode.ts";
import {
  formatItineraryText,
  generateItineraryIcs,
} from "../src/lib/export-itinerary.ts";
import { resolvePublicAppUrl } from "../src/lib/app-url.ts";

test("parseTimeToMinutes & formatMinutesToTime roundtrip", () => {
  assert.equal(parseTimeToMinutes("09:30"), 570);
  assert.equal(formatMinutesToTime(570), "09:30");
  assert.equal(parseTimeToMinutes("21:05"), 1265);
  assert.equal(parseTimeToMinutes("invalid"), null);
});

test("trip day count and weekday mapping", () => {
  // 2026-12-21 is Monday
  assert.equal(getTripDayCount("2026-12-21", "2026-12-24"), 4);
  assert.equal(getDayOfWeekForTripDay("2026-12-21", 1), "mon");
  assert.equal(getDayOfWeekForTripDay("2026-12-21", 2), "tue");
  assert.equal(getDayOfWeekForTripDay("2026-12-21", 7), "sun");
});

test("opening hours window parsing including split and overnight ranges", () => {
  assert.equal(parseOpeningWindows("closed"), "closed");
  assert.deepEqual(parseOpeningWindows("11:30-14:30, 17:30-21:00"), [
    [690, 870],
    [1050, 1260],
  ]);
  assert.deepEqual(parseOpeningWindows("18:00-01:00"), [[1080, 1500]]);
});

test("validateScheduledItem catches closed day, outside hours, and late end", () => {
  assert.equal(isPlaceClosedOnDay(["tue"], {}, "tue"), true);
  assert.equal(isPlaceClosedOnDay([], { wed: "closed" }, "wed"), true);

  const closedWarnings = validateScheduledItem({
    place: {
      name: "Koffee Mameya",
      closed_days: ["tue"],
      opening_hours: { mon: "10:00-18:00", tue: "closed" },
      lat: 35.665,
      lng: 139.711,
    },
    dayOfWeek: "tue",
    startTime: "10:30",
    endTime: "11:30",
    dailyEndTime: "21:00",
  });
  assert.ok(closedWarnings.some((w) => w.code === "closed_on_day"));

  const outsideWarnings = validateScheduledItem({
    place: {
      name: "Koffee Mameya",
      closed_days: ["tue"],
      opening_hours: { mon: "10:00-18:00" },
      lat: 35.665,
      lng: 139.711,
    },
    dayOfWeek: "mon",
    startTime: "17:30",
    endTime: "19:00",
    dailyEndTime: "21:00",
  });
  assert.ok(outsideWarnings.some((w) => w.code === "outside_hours"));

  const okWarnings = validateScheduledItem({
    place: {
      name: "Koffee Mameya",
      closed_days: ["tue"],
      opening_hours: { mon: "10:00-18:00" },
      lat: 35.665,
      lng: 139.711,
    },
    dayOfWeek: "mon",
    startTime: "10:30",
    endTime: "11:30",
    dailyEndTime: "21:00",
  });
  assert.equal(okWarnings.length, 0);
});

test("duplicate place name normalization", () => {
  assert.equal(
    isLikelyDuplicatePlace("Koffee Mameya", "koffee-mameya (表參道)"),
    true
  );
  assert.equal(isLikelyDuplicatePlace("淺草寺", "明治神宮"), false);
});

test("IG bot command parsing", () => {
  assert.deepEqual(parseBotCommand("綁定 tyo482 小明"), {
    type: "bind",
    roomCode: "TYO482",
    nickname: "小明",
  });
  assert.deepEqual(parseBotCommand("切換 ab12cd"), {
    type: "switch",
    roomCode: "AB12CD",
  });
  assert.deepEqual(parseBotCommand("狀態"), { type: "status" });
  assert.equal(parseBotCommand("這間咖啡廳看起來好好喝"), null);
});

test("decodeHtmlEntities decodes Meta CJK numeric entities", () => {
  assert.equal(
    decodeHtmlEntities("&#x53f0;&#x5317;&#x5496;&#x5561;&#x5ef3; &amp; &#26481;&#20140;"),
    "台北咖啡廳 & 東京"
  );
});

test("extractTemplateAttachmentData reads Threads generic template cards", () => {
  const res = extractTemplateAttachmentData({
    type: "template",
    payload: {
      generic: {
        elements: [
          {
            title: "東京澀谷必吃布丁咖啡廳",
            subtitle: "@traveler on Threads",
            image_url: "https://cdn.example.com/pudding.jpg",
            default_action: {
              url: "https://www.threads.net/@traveler/post/ABC123",
            },
          },
        ],
      },
    },
  });
  assert.deepEqual(res.texts, ["東京澀谷必吃布丁咖啡廳", "@traveler on Threads"]);
  assert.deepEqual(res.urls, ["https://www.threads.net/@traveler/post/ABC123"]);
  assert.deepEqual(res.imageUrls, ["https://cdn.example.com/pudding.jpg"]);
});

test("parsePlaceSummary extracts deduplicated special tags and concise bullets from legacy prose", () => {
  const res = parsePlaceSummary(
    "冬季限定的燒麻糬一顆僅20元，圓滾滾的麻糬在鍋中滾動，起鍋後裹上滿滿的香濃花生粉與芝麻粉，口感Q彈綿密。",
    "伯伯每天限量製作且一次煮一大鍋，賣完為止，建議提早去排隊領號碼牌，是冬季造訪台南絕對不能錯過的溫暖古早味小吃。"
  );
  const labels = res.tags.map((t) => t.label);
  assert.ok(labels.includes("冬季限定"));
  assert.ok(labels.includes("每日限量"));
  assert.ok(labels.includes("賣完為止"));
  assert.ok(labels.includes("需領號碼牌"));
  assert.ok(res.bullets.length >= 2 && res.bullets.length <= 3);
  // Ensure filler phrase was dropped
  assert.ok(!res.bullets.some((b) => b.includes("絕對不能錯過")));
});

test("parsePlaceSummary handles structured pipe tags and newline bullets cleanly", () => {
  const res = parsePlaceSummary(
    "• 燒麻糬 $20/顆，Q彈綿密\n• 裹滿香濃花生粉與芝麻粉",
    "冬季限定|每日限量|需領號碼牌"
  );
  assert.deepEqual(
    res.tags.map((t) => t.label),
    ["冬季限定", "每日限量", "需領號碼牌"]
  );
  assert.deepEqual(res.bullets, [
    "燒麻糬 $20/顆，Q彈綿密",
    "裹滿香濃花生粉與芝麻粉",
  ]);
});

test("mergeLockedAndUnlockedDayStops preserves locked reservation times verbatim and slots unlocked stops around them", () => {
  const merged = mergeLockedAndUnlockedDayStops({
    dailyStartTime: "09:30",
    lockedStops: [
      {
        place_id: "dinner-booked",
        start_time: "18:00",
        end_time: "19:30",
        ai_note: "已預約晚餐",
      },
    ],
    unlockedStops: [
      {
        place_id: "morning-cafe",
        preferred_start_time: "10:00",
        duration_mins: 60,
        ai_note: "早茶",
      },
      {
        // Even if AI tried to put an unlocked stop overlapping 18:00, it must move after 19:30!
        place_id: "night-bar",
        preferred_start_time: "17:45",
        duration_mins: 60,
        ai_note: "夜間續攤",
      },
      {
        // Even if AI duplicated the locked place, it must be deduplicated
        place_id: "dinner-booked",
        preferred_start_time: "12:00",
        duration_mins: 90,
        ai_note: "AI 誤移",
      },
    ],
    getTravelMins: () => 15,
  });

  assert.equal(merged.length, 3);
  assert.equal(merged[0].place_id, "morning-cafe");
  assert.equal(merged[0].is_locked, false);
  assert.equal(merged[1].place_id, "dinner-booked");
  assert.equal(merged[1].is_locked, true);
  assert.equal(merged[1].start_time, "18:00");
  assert.equal(merged[1].end_time, "19:30");
  assert.equal(merged[2].place_id, "night-bar");
  assert.equal(merged[2].start_time, "19:45");
});

test("inferCategoryByKeywords classifies historic buildings, food, cafes, and shopping accurately", () => {
  assert.equal(inferCategoryByKeywords("赤崁樓"), "attraction");
  assert.equal(inferCategoryByKeywords("台南司法博物館"), "attraction");
  assert.equal(inferCategoryByKeywords("明治神宮"), "attraction");
  assert.equal(inferCategoryByKeywords("六千牛肉湯"), "restaurant");
  assert.equal(inferCategoryByKeywords("Koffee Mameya"), "cafe");
  assert.equal(inferCategoryByKeywords("林百貨"), "shopping");
  assert.equal(inferCategoryByKeywords("煙波大飯店"), "hotel");
});

test("buildAddressSearchQueries strips postal codes and generates street-level fallback", () => {
  assert.deepEqual(
    buildAddressSearchQueries("700台南市中西區民族路二段212號"),
    ["台南市中西區民族路二段212號", "台南市中西區民族路二段"]
  );
});

test("validateScheduledItem skips unlocated warning for custom blank time blocks", () => {
  const warnings = validateScheduledItem({
    place: {
      name: "留空吃飯",
      closed_days: [],
      opening_hours: {},
      lat: null,
      lng: null,
      highlights: CUSTOM_BLOCK_MARKER,
    },
    dayOfWeek: "mon",
    startTime: "12:00",
    endTime: "13:00",
    dailyEndTime: "21:00",
  });
  assert.equal(warnings.length, 0);
});

test("export-itinerary formats readable text and valid ICS calendar events", () => {
  const trip = {
    id: "t1",
    room_code: "TNN123",
    title: "台南美食 2 天行",
    destination: "台南",
    start_date: "2026-12-21",
    end_date: "2026-12-22",
    daily_start_time: "09:30",
    daily_end_time: "21:00",
    transport_mode: "transit" as const,
    pace: "balanced" as const,
    hotel_name: null,
    hotel_lat: null,
    hotel_lng: null,
    created_at: "2026-12-19T00:00:00Z",
  };
  const items = [
    {
      id: "i1",
      trip_id: "t1",
      place_id: "p1",
      day_number: 1,
      sort_order: 0,
      start_time: "18:00",
      end_time: "19:30",
      travel_mins_from_prev: 0,
      travel_km_from_prev: 0,
      ai_note: "晚餐首選",
      warnings: [],
      is_locked: true,
      place: {
        id: "p1",
        trip_id: "t1",
        name: "碳佐麻里",
        category: "restaurant" as const,
        address: "台南市安平區府前路二段630號",
        lat: 22.99,
        lng: 120.18,
        geo_precision: "exact" as const,
        opening_hours: {},
        closed_days: [],
        stay_duration_mins: 90,
        highlights: "• 台南燒肉名店",
        recommend_reason: "建議先訂位",
        source_type: "ig_reel" as const,
        source_url: null,
        added_by: "小明",
        must_go: true,
        votes: 2,
        created_at: "2026-12-19T00:00:00Z",
      },
    },
  ];

  const text = formatItineraryText(trip, items);
  assert.ok(text.includes("行前預約 / 排隊提醒"));
  assert.ok(text.includes("碳佐麻里"));
  assert.ok(text.includes("[已鎖定]"));

  const ics = generateItineraryIcs(trip, items);
  assert.ok(ics.includes("BEGIN:VCALENDAR"));
  assert.ok(ics.includes("DTSTART:20261221T180000"));
  assert.ok(ics.includes("DTEND:20261221T193000"));
  assert.ok(ics.includes("SUMMARY:[D1] 碳佐麻里"));
});

test("resolvePublicAppUrl prefers Vercel production domain over stale snapshot vercel.app URL", () => {
  const prevAppUrl = process.env.NEXT_PUBLIC_APP_URL;
  const prevProdUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  try {
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "reelroute-app.vercel.app";
    process.env.NEXT_PUBLIC_APP_URL =
      "https://reelroute-app-9a8b7c-user.vercel.app";
    assert.equal(
      resolvePublicAppUrl("https://reelroute-app.vercel.app"),
      "https://reelroute-app.vercel.app"
    );

    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    assert.equal(
      resolvePublicAppUrl("https://reelroute-app.vercel.app"),
      "https://reelroute-app.vercel.app"
    );

    process.env.NEXT_PUBLIC_APP_URL = "https://travel.mydomain.tw";
    assert.equal(
      resolvePublicAppUrl("https://reelroute-app.vercel.app"),
      "https://travel.mydomain.tw"
    );
  } finally {
    if (prevAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = prevAppUrl;
    if (prevProdUrl === undefined)
      delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    else process.env.VERCEL_PROJECT_PRODUCTION_URL = prevProdUrl;
  }
});
