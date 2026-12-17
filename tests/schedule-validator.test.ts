import test from "node:test";
import assert from "node:assert/strict";
import {
  formatMinutesToTime,
  getDayOfWeekForTripDay,
  getTripDayCount,
  isLikelyDuplicatePlace,
  isPlaceClosedOnDay,
  parseOpeningWindows,
  parseTimeToMinutes,
  validateScheduledItem,
} from "../src/lib/schedule-validator.ts";
import {
  extractTemplateAttachmentData,
  parseBotCommand,
} from "../src/lib/instagram.ts";
import { decodeHtmlEntities } from "../src/lib/url-fetch.ts";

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
