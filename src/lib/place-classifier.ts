import { GoogleGenAI } from "@google/genai";
import type { PlaceCategory } from "../types/travel.ts";

const VALID_CATEGORIES = new Set<PlaceCategory>([
  "attraction",
  "restaurant",
  "cafe",
  "shopping",
  "hotel",
  "other",
]);

const CATEGORY_RULES: Array<{ category: PlaceCategory; pattern: RegExp }> = [
  {
    category: "hotel",
    pattern:
      /(飯店|酒店|旅店|旅館|民宿|青旅|行旅|會館|溫泉莊|hotel|hostel|inn|resort|ryokan|b&b)/i,
  },
  {
    category: "attraction",
    pattern:
      /(古蹟|歷史建築|史蹟|博物館|美術館|紀念館|文物館|展覽館|文化園區|文創園區|神社|神宮|寺|廟|宮|堂|教堂|大教堂|城堡|城跡|天守閣|砲台|炮台|燈塔|觀景台|展望台|塔|公園|森林|植物園|動物園|水族館|老街|古街|故居|洋樓|洋行|書院|書局|官邸|總督府|赤崁樓|安平古堡|億載金城|美術館|碼頭|海灘|瀑布|步道|秘境|地標|廣場|museum|shrine|temple|castle|park|tower|gallery|monument|historic|heritage|garden|observatory)/i,
  },
  {
    category: "cafe",
    pattern:
      /(咖啡|茶館|茶屋|茶室|喫茶|甜點|蛋糕|布丁|烘焙|鬆餅|可頌|麵包坊|冰室|豆花|cafe|café|coffee|koffee|roaster|espresso|bakery|patisserie|tea\s?house|matcha)/i,
  },
  {
    category: "restaurant",
    pattern:
      /(餐廳|食堂|餐酒館|居酒屋|燒肉|燒烤|火鍋|鍋物|拉麵|烏龍麵|壽司|刺身|丼飯|牛肉湯|牛肉麵|小吃|夜市|麻糬|碗粿|米糕|鹹粥|滷肉飯|餃子|水餃|麵店|冰店|刨冰|料理|私廚|早午餐|brunch|bistro|izakaya|ramen|sushi|bbq|grill|kitchen|restaurant|diner|eatery|noodle)/i,
  },
  {
    category: "shopping",
    pattern:
      /(百貨|商場|購物中心|商店街|選物店|選品店|市集|藥妝|書店|賣場|專賣店|伴手禮|outlet|mall|market|store|shop|boutique|department)/i,
  },
];

/**
 * Fast, deterministic keyword classifier for place names & notes.
 * Returns null if ambiguous so callers can fall back to Gemini or default "attraction".
 */
export function inferCategoryByKeywords(
  name: string,
  extraText = ""
): PlaceCategory | null {
  const haystack = `${name} ${extraText}`.trim();
  if (!haystack) return null;

  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(haystack)) {
      return rule.category;
    }
  }
  return null;
}

/**
 * Resolve place category when user leaves category on "auto":
 * 1) Deterministic keyword rules (instant, 0 API cost)
 * 2) Lightweight Gemini classification if GEMINI_API_KEY is available
 * 3) Safe default "attraction" (never wrongly defaults to "cafe")
 */
export async function resolveAutoCategory(params: {
  name: string;
  destination?: string;
  address?: string | null;
  highlights?: string;
  recommendReason?: string;
}): Promise<PlaceCategory> {
  const extra = [params.highlights, params.recommendReason, params.address]
    .filter(Boolean)
    .join(" ");

  const byKeyword = inferCategoryByKeywords(params.name, extra);
  if (byKeyword) return byKeyword;

  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
      const prompt = `請判斷以下旅遊地點最適合哪一個分類，只輸出單一英文分類字詞（attraction / restaurant / cafe / shopping / hotel / other），不要輸出其他任何文字。

分類標準：
- attraction：景點、歷史建築、古蹟、廟宇、神社、博物館、美術館、公園、觀景台、老街、自然風景
- restaurant：正餐餐廳、在地小吃、居酒屋、拉麵、燒肉、火鍋、早餐店
- cafe：咖啡廳、喫茶店、茶屋、甜點專賣店
- shopping：百貨商場、選物店、商店街、藥妝、伴手禮店、市集
- hotel：飯店、旅館、民宿
- other：以上皆非

地點名稱：${params.name}
目的地城市：${params.destination || "未知"}
補充資訊：${extra || "無"}`;

      const res = await ai.models.generateContent({
        model,
        contents: [prompt],
        config: { temperature: 0 },
      });
      const candidate = (res.text || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z]/g, "") as PlaceCategory;
      if (VALID_CATEGORIES.has(candidate)) {
        return candidate;
      }
    } catch {
      // Fall through to safe default
    }
  }

  return "attraction";
}
