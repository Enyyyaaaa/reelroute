import { GoogleGenAI, type Part } from "@google/genai";
import type {
  DayOfWeek,
  ExtractedPlaceInput,
  OpeningHoursMap,
  Place,
  PlaceCategory,
  Trip,
} from "@/types/travel";
import type { DistanceMatrix } from "@/lib/routing";
import {
  getDateForTripDay,
  getDayOfWeekForTripDay,
  getTripDayCount,
  isPlaceClosedOnDay,
} from "@/lib/schedule-validator";

const VALID_CATEGORIES = new Set<PlaceCategory>([
  "attraction",
  "restaurant",
  "cafe",
  "shopping",
  "hotel",
  "other",
]);

const VALID_DAYS = new Set<DayOfWeek>([
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
]);

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY 未設定，請至 Google AI Studio 取得免費金鑰。");
  }
  return new GoogleGenAI({ apiKey });
}

function getModelName(): string {
  return process.env.GEMINI_MODEL || "gemini-2.5-flash";
}

function safeJsonParse<T>(raw: string): T {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const jsonText = fenced ? fenced[1] : trimmed;
  return JSON.parse(jsonText) as T;
}

function sanitizeExtractedPlace(raw: Record<string, unknown>): ExtractedPlaceInput | null {
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!name) return null;

  const rawCat = typeof raw.category === "string" ? raw.category.toLowerCase() : "other";
  const category: PlaceCategory = VALID_CATEGORIES.has(rawCat as PlaceCategory)
    ? (rawCat as PlaceCategory)
    : "other";

  const openingHours: OpeningHoursMap = {};
  if (raw.opening_hours && typeof raw.opening_hours === "object") {
    for (const [k, v] of Object.entries(raw.opening_hours as Record<string, unknown>)) {
      const dayKey = k.toLowerCase().slice(0, 3) as DayOfWeek;
      if (VALID_DAYS.has(dayKey) && typeof v === "string" && v.trim()) {
        openingHours[dayKey] = v.trim();
      }
    }
  }

  const closedDays: DayOfWeek[] = [];
  if (Array.isArray(raw.closed_days)) {
    for (const d of raw.closed_days) {
      if (typeof d === "string") {
        const key = d.toLowerCase().slice(0, 3) as DayOfWeek;
        if (VALID_DAYS.has(key) && !closedDays.includes(key)) {
          closedDays.push(key);
        }
      }
    }
  }

  const stayMins =
    typeof raw.stay_duration_mins === "number" &&
    raw.stay_duration_mins >= 15 &&
    raw.stay_duration_mins <= 480
      ? Math.round(raw.stay_duration_mins)
      : category === "cafe"
        ? 60
        : category === "restaurant"
          ? 75
          : 90;

  return {
    name,
    category,
    address: typeof raw.address === "string" && raw.address.trim() ? raw.address.trim() : null,
    area_hint:
      typeof raw.area_hint === "string" && raw.area_hint.trim()
        ? raw.area_hint.trim()
        : null,
    lat: typeof raw.lat === "number" && Number.isFinite(raw.lat) ? raw.lat : null,
    lng: typeof raw.lng === "number" && Number.isFinite(raw.lng) ? raw.lng : null,
    opening_hours: openingHours,
    closed_days: closedDays,
    stay_duration_mins: stayMins,
    highlights: typeof raw.highlights === "string" ? raw.highlights.trim() : "",
    recommend_reason:
      typeof raw.recommend_reason === "string" ? raw.recommend_reason.trim() : "",
  };
}

/**
 * Extract structured travel places from multimodal inputs (IG Reel MP4, image screenshot, or text/URL).
 */
export async function extractPlacesWithGemini(params: {
  destination: string;
  textContent?: string;
  mediaBuffer?: Buffer;
  mediaMimeType?: string;
}): Promise<{ places: ExtractedPlaceInput[]; summary: string }> {
  const ai = getGeminiClient();
  const model = getModelName();

  const prompt = `你是一位專業的旅遊資訊分析師。請分析以下來自社群媒體（Instagram Reels、IG 貼文、Threads 或截圖）的旅遊內容，擷取其中推薦的所有真實旅遊地點（可能是 1 個或多個地點）。

這趟旅程的目的地參考為：「${params.destination}」。

請仔細閱讀影片畫面上的字幕、招牌文字、旁白語音、貼文文案或圖片文字，並嚴格輸出 JSON 物件（不要加入額外說明文字），格式如下：
{
  "summary": "一句話總結這則內容的旅遊主題",
  "places": [
    {
      "name": "最準確的地點或店名（盡量保留當地原名或知名中文名）",
      "category": "attraction | restaurant | cafe | shopping | hotel | other",
      "address": "完整或部分地址（若未知請填 null）",
      "area_hint": "所在行政區、鄰近車站或商圈名稱，方便定位（例如：澀谷區、表參道站、台南中西區）",
      "lat": 25.0330,
      "lng": 121.5654,
      "opening_hours": {
        "mon": "10:00-19:00",
        "tue": "closed",
        "wed": "10:00-19:00",
        "thu": "10:00-19:00",
        "fri": "10:00-19:00",
        "sat": "10:00-20:00",
        "sun": "10:00-20:00"
      },
      "closed_days": ["tue"],
      "stay_duration_mins": 90,
      "highlights": "• 燒麻糬 $20/顆，Q彈綿密\n• 裹滿花生粉與芝麻粉\n• 古早味大鍋現煮",
      "recommend_reason": "冬季限定|每日限量|建議提早排隊"
    }
  ]
}

注意事項：
1. **精準分類規則（\`category\`）**：
   - \`attraction\`：歷史建築、古蹟、老宅展館、寺廟、神社、博物館、美術館、公園、觀景台、老街、自然秘境。
   - \`restaurant\`：正餐餐廳、在地傳統小吃（如牛肉湯、燒麻糬、麵店）、拉麵、居酒屋、燒肉、火鍋。
   - \`cafe\`：僅以咖啡、手沖、茶飲、甜點、喫茶店為主的店家（若古蹟建築本身被改造成咖啡廳，視貼文重點是「參觀古蹟」選 \`attraction\` 或「喝咖啡吃甜點」選 \`cafe\`）。
   - \`shopping\`：百貨、選物店、商店街、伴手禮店、文創市集。
   - \`hotel\`：飯店、民宿、青旅。
2. **絕對不要重複寫相同資訊**：
   - \`recommend_reason\` **專門放「特殊限制／重要提醒標籤」**，用 \`|\` 分隔（最多 3 個短詞，每個 2–8 字），例如：季節限定（\`冬季限定\`）、限量（\`每日限量\`、\`賣完為止\`）、排隊或訂位（\`建議提早排隊\`、\`需先訂位\`、\`預約制\`）、限定時段（\`僅賣晚上\`、\`週末限定\`）。若無特殊限制請留空字串 \`""\`。
   - \`highlights\` **只放 2–3 條精簡列點**（以 \`\\n\` 分行、每點開頭用 \`• \`、每點 6–15 字），只寫招牌餐點、價位、氛圍或必看特色，**不要重複 \`recommend_reason\` 已標記過的季節/限量/排隊字眼，也不要寫「絕對不能錯過」之類的廢話**。
2. 若內容未明確提到營業時間或公休日，但你對該知名地點有高把握知識可填入，否則 opening_hours 請留 {}、closed_days 請留 []，切勿胡亂編造。
3. lat / lng 請提供該地點的大致參考經緯度（若真的完全無法判斷則填 null）。
4. 全部描述請使用繁體中文。
5. 如果內容完全不包含任何旅遊地點，請回傳 {"summary": "未偵測到明確旅遊地點", "places": []}。`;

  const contents: Array<Part | string> = [prompt];
  let uploadedFileName: string | null = null;

  try {
    if (params.mediaBuffer && params.mediaMimeType) {
      const MAX_INLINE_BYTES = 15 * 1024 * 1024;
      if (params.mediaBuffer.byteLength <= MAX_INLINE_BYTES) {
        contents.push({
          inlineData: {
            mimeType: params.mediaMimeType,
            data: params.mediaBuffer.toString("base64"),
          },
        });
      } else {
        const blob = new Blob([new Uint8Array(params.mediaBuffer)], {
          type: params.mediaMimeType,
        });
        const uploaded = await ai.files.upload({
          file: blob,
          config: { mimeType: params.mediaMimeType },
        });
        uploadedFileName = uploaded.name ?? null;

        // Wait briefly if video file is still PROCESSING
        let fileState = uploaded.state;
        let attempts = 0;
        while (fileState === "PROCESSING" && uploadedFileName && attempts < 10) {
          await new Promise((r) => setTimeout(r, 1500));
          const check = await ai.files.get({ name: uploadedFileName });
          fileState = check.state;
          attempts++;
        }

        if (uploaded.uri) {
          contents.push({
            fileData: {
              fileUri: uploaded.uri,
              mimeType: params.mediaMimeType,
            },
          });
        }
      }
    }

    if (params.textContent && params.textContent.trim()) {
      contents.push(`以下是貼文文案、連結資訊或使用者附註：\n${params.textContent.trim()}`);
    }

    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        responseMimeType: "application/json",
        temperature: 0.2,
      },
    });

    const text = response.text || "{}";
    const parsed = safeJsonParse<{
      summary?: string;
      places?: Array<Record<string, unknown>>;
    }>(text);

    const sanitized = (parsed.places || [])
      .map(sanitizeExtractedPlace)
      .filter((p): p is ExtractedPlaceInput => p !== null);

    return {
      summary: parsed.summary || "",
      places: sanitized,
    };
  } finally {
    if (uploadedFileName) {
      try {
        await ai.files.delete({ name: uploadedFileName });
      } catch {
        // ignore cleanup errors
      }
    }
  }
}

export interface GeneratedDayStop {
  place_id: string;
  start_time: string;
  end_time: string;
  ai_note: string;
}

export interface GeneratedDayPlan {
  day_number: number;
  theme: string;
  stops: GeneratedDayStop[];
}

export interface LockedStopConstraint {
  place_id: string;
  place_name: string;
  day_number: number;
  start_time: string;
  end_time: string;
}

/**
 * Hybrid AI itinerary planner: receives real OSRM travel times, closed days per date,
 * locked user reservations, must-go flags, and pace preferences, then outputs a geographically coherent plan.
 */
export async function generateItineraryWithGemini(params: {
  trip: Trip;
  places: Place[];
  distanceMatrix: DistanceMatrix;
  extraPreferences?: string;
  lockedStops?: LockedStopConstraint[];
}): Promise<{ days: GeneratedDayPlan[]; overall_tip: string }> {
  const ai = getGeminiClient();
  const model = getModelName();
  const { trip, places, distanceMatrix, extraPreferences, lockedStops = [] } =
    params;

  const dayCount = getTripDayCount(trip.start_date, trip.end_date);

  const calendarInfo = Array.from({ length: dayCount }, (_, i) => {
    const dayNumber = i + 1;
    const dateStr = getDateForTripDay(trip.start_date, dayNumber);
    const dow = getDayOfWeekForTripDay(trip.start_date, dayNumber);
    const closedPlaceIds = places
      .filter((p) => isPlaceClosedOnDay(p.closed_days, p.opening_hours, dow))
      .map((p) => p.id);
    return {
      day_number: dayNumber,
      date: dateStr,
      day_of_week: dow,
      closed_place_ids: closedPlaceIds,
    };
  });

  const placeSummaries = places.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    lat: p.lat,
    lng: p.lng,
    address: p.address,
    opening_hours: p.opening_hours,
    closed_days: p.closed_days,
    stay_duration_mins: p.stay_duration_mins,
    must_go: p.must_go,
    votes: p.votes,
    highlights: p.highlights,
  }));

  // Compact top-nearest neighbor hints from real OSRM matrix so prompt stays clean & fast
  const proximitySummary = places.map((p) => {
    const neighbors = places
      .filter((other) => other.id !== p.id)
      .map((other) => ({
        to: other.id,
        name: other.name,
        mins: distanceMatrix[p.id]?.[other.id]?.minutes ?? 20,
        km: distanceMatrix[p.id]?.[other.id]?.km ?? 3,
      }))
      .sort((a, b) => a.mins - b.mins)
      .slice(0, 6);
    return { from_id: p.id, name: p.name, nearest: neighbors };
  });

  const paceGuide: Record<Trip["pace"], string> = {
    relaxed: "悠閒步調（每天約 3–4 個點，留足休息與彈性時間）",
    balanced: "適中步調（每天約 4–6 個點，景點與餐飲穿插均衡）",
    packed: "充實步調（盡可能排入更多順路地點，最多每天 6–8 個點）",
  };

  const prompt = `你是一位頂尖的旅遊路線規劃師。請根據以下「真實地點資料、營業時間、公休日、真實交通時間矩陣與使用者偏好」，規劃一份**動線最順、不繞路、不撞公休日**的逐日旅遊行程。

## 旅程設定
- 旅程名稱：${trip.title}（目的地：${trip.destination}）
- 天數：共 ${dayCount} 天（${trip.start_date} 至 ${trip.end_date}）
- 每日旅遊時間窗：${trip.daily_start_time} 至 ${trip.daily_end_time}
- 主要交通方式：${trip.transport_mode}
- 旅遊步調：${paceGuide[trip.pace]}
- 住宿參考點：${trip.hotel_name ? `${trip.hotel_name} (${trip.hotel_lat}, ${trip.hotel_lng})` : "未指定"}
- 額外偏好：${extraPreferences?.trim() || "無"}

## 每日日期與不可排入之公休地點（硬性規則）
${JSON.stringify(calendarInfo, null, 2)}

${
  lockedStops.length > 0
    ? `## 已鎖定預約時段（最高優先・絕不可移動！）
以下地點已被使用者鎖定在固定天數與時段（例如已訂位餐廳或固定活動），**請以它們為當日動線錨點**，將鄰近的未鎖定地點順路排在它們的前後空檔，並預留交通時間；**絕對不可更改已鎖定地點的 day_number / start_time / end_time，也不可重複排入其他天**：
${JSON.stringify(lockedStops, null, 2)}
`
    : ""
}
## 候選地點清單
${JSON.stringify(placeSummaries, null, 2)}

## 真實地理鄰近與交通時間參考（單位：分鐘 / 公里）
${JSON.stringify(proximitySummary, null, 2)}

## 排程核心規則（請嚴格遵守）
1. **絕對避開公休日**：某天 \`closed_place_ids\` 內的地點絕不可排在該天。
2. **遵守營業時間**：排定的 \`start_time\` 到 \`end_time\` 必須落在該地點當天的營業時間內。
3. **地理分群、動線順暢**：將地理位置接近的地點安排在同一天，並依順序連成一條順暢路線，避免同天南北來回折返。
4. **合理時段與餐飲節奏**：
   - 餐廳盡量排在午餐（11:30–14:00）或晚餐（17:30–20:30）；
   - 咖啡廳適合早上或下午茶時段（14:00–17:00）；
   - 景點與購物依營業時間自然銜接。
5. **必去優先**：\`must_go: true\` 或 \`votes\` 較高的地點必須優先納入行程。
6. **預留交通時間**：兩站之間必須留出對應的交通移動時間（不可時間重疊），每個地點僅可出現一次。
7. 僅可使用「候選地點清單」中存在的 \`id\`，不可憑空捏造新地點。

請嚴格輸出 JSON 物件（繁體中文）：
{
  "overall_tip": "一句話總結這份行程的動線策略與提醒",
  "days": [
    {
      "day_number": 1,
      "theme": "當日分區主題（例如：澀谷與表參道咖啡散步）",
      "stops": [
        {
          "place_id": "對應候選清單中的 uuid",
          "start_time": "10:00",
          "end_time": "11:30",
          "ai_note": "15-35字說明安排在此時段或動線順路的理由"
        }
      ]
    }
  ]
}`;

  const response = await ai.models.generateContent({
    model,
    contents: [prompt],
    config: {
      responseMimeType: "application/json",
      temperature: 0.25,
    },
  });

  const parsed = safeJsonParse<{
    overall_tip?: string;
    days?: GeneratedDayPlan[];
  }>(response.text || "{}");

  return {
    overall_tip: parsed.overall_tip || "已依地理位置與營業時間完成動線最佳化排程。",
    days: Array.isArray(parsed.days) ? parsed.days : [],
  };
}
