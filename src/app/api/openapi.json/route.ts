import { NextRequest, NextResponse } from "next/server";

/**
 * Standard OpenAPI 3.1 specification for Meta Muse Custom Connector (or any AI Agent).
 * Users can paste `https://<your-domain>/api/openapi.json` into Meta Muse to connect this platform!
 */
export async function GET(request: NextRequest) {
  const origin =
    process.env.NEXT_PUBLIC_APP_URL ||
    request.nextUrl.origin ||
    "http://localhost:3000";

  const spec = {
    openapi: "3.1.0",
    info: {
      title: "ReelRoute Smart Travel Planner API",
      version: "1.0.0",
      description:
        "將 Instagram Reels、IG 珍藏貼文與 Threads 旅遊靈感批次匯入多人協作旅遊空間，並觸發互動式地圖與 AI 智慧動線排程。支援 Meta Muse Custom Connector 直接串接。",
    },
    servers: [{ url: origin }],
    paths: {
      "/api/trips/{roomCode}": {
        get: {
          operationId: "getTripDetails",
          summary: "取得指定旅程的景點池、成員與現有行程",
          parameters: [
            {
              name: "roomCode",
              in: "path",
              required: true,
              description: "6 碼旅程房間邀請碼（例如 TYO482）",
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": {
              description: "成功回傳旅程完整資訊",
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
          },
        },
      },
      "/api/trips/{roomCode}/places/batch": {
        post: {
          operationId: "batchImportPlaces",
          summary: "批次匯入由 Meta Muse 整理好的旅遊地點清單",
          description:
            "當 Muse 從使用者的 Instagram 珍藏或 Reels 整理出多個旅遊地點後，呼叫此端點批次寫入該趟旅程的景點池。後端會自動補查經緯度座標並去除重複地點。",
          parameters: [
            {
              name: "roomCode",
              in: "path",
              required: true,
              description: "6 碼旅程房間邀請碼（例如 TYO482）",
              schema: { type: "string" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["places"],
                  properties: {
                    added_by: {
                      type: "string",
                      description: "推薦人暱稱（例如：小明 via Muse）",
                      default: "Meta Muse",
                    },
                    places: {
                      type: "array",
                      description: "整理好的旅遊地點陣列",
                      items: {
                        type: "object",
                        required: ["name"],
                        properties: {
                          name: { type: "string", description: "地點或店家名稱" },
                          category: {
                            type: "string",
                            enum: [
                              "attraction",
                              "restaurant",
                              "cafe",
                              "shopping",
                              "hotel",
                              "other",
                            ],
                          },
                          address: { type: "string", description: "地址（選填）" },
                          area_hint: {
                            type: "string",
                            description: "所在區域或鄰近車站，例如澀谷區、表參道",
                          },
                          lat: { type: "number", description: "緯度（選填，未填時自動查詢）" },
                          lng: { type: "number", description: "經度（選填，未填時自動查詢）" },
                          opening_hours: {
                            type: "object",
                            description: "每日營業時間，鍵為 mon..sun，例如 {\"mon\":\"10:00-19:00\",\"tue\":\"closed\"}",
                            additionalProperties: { type: "string" },
                          },
                          closed_days: {
                            type: "array",
                            description: "公休日星期縮寫陣列，如 [\"tue\"]",
                            items: {
                              type: "string",
                              enum: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
                            },
                          },
                          stay_duration_mins: {
                            type: "integer",
                            description: "建議停留分鐘數，預設 90",
                          },
                          highlights: {
                            type: "string",
                            description: "地點特色與招牌亮點（繁體中文）",
                          },
                          recommend_reason: {
                            type: "string",
                            description: "貼文或影片推薦原因（繁體中文）",
                          },
                          source_url: {
                            type: "string",
                            description: "原始 IG / Threads 貼文連結（選填）",
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "成功匯入並回傳新增與合併的地點清單及旅程網址",
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
          },
        },
      },
      "/api/trips/{roomCode}/itinerary/generate": {
        post: {
          operationId: "generateTripItinerary",
          summary: "觸發 AI 智慧旅遊路線規劃",
          description: "依據景點池、公休日、營業時間與真實交通時間自動產生逐日旅遊路線。",
          parameters: [
            {
              name: "roomCode",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    extra_preferences: {
                      type: "string",
                      description: "額外偏好說明，例如：第二天想安排較輕鬆、晚上去居酒屋",
                    },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "成功產生逐日行程",
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
          },
        },
      },
    },
  };

  return NextResponse.json(spec, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
    },
  });
}
