export interface FetchedUrlContext {
  url: string;
  title: string;
  description: string;
  snippet: string;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function extractMeta(html: string, key: string): string {
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`,
      "i"
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`,
      "i"
    ),
  ];
  for (const regex of patterns) {
    const match = regex.exec(html);
    if (match?.[1]) return decodeHtmlEntities(match[1]);
  }
  return "";
}

/** Extract first http(s) URL from text if present. */
export function extractFirstUrl(text: string): string | null {
  const match = /https?:\/\/[^\s<>"{}|\\^`[\]]+/i.exec(text);
  return match ? match[0] : null;
}

/**
 * Fetch OpenGraph metadata & readable snippet from a public URL (Threads, blogs, IG web links).
 * Gracefully degrades if the site blocks scraping or times out.
 */
export async function fetchUrlContext(
  url: string
): Promise<FetchedUrlContext | null> {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }

    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(6500),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; ReelRouteBot/1.0; +https://reelroute.local)",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8",
      },
    });

    if (!res.ok) return null;
    const html = await res.text();

    const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    const title =
      extractMeta(html, "og:title") ||
      (titleMatch?.[1] ? decodeHtmlEntities(titleMatch[1]) : "");
    const description =
      extractMeta(html, "og:description") || extractMeta(html, "description");

    const cleanedBody = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 2000);

    return {
      url,
      title,
      description,
      snippet: cleanedBody,
    };
  } catch {
    return null;
  }
}
