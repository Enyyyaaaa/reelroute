export interface FetchedUrlContext {
  url: string;
  title: string;
  description: string;
  imageUrl: string;
  snippet: string;
}

/** Decode standard named entities AND decimal/hex numeric entities (Meta encodes CJK as &#xXXXX;). */
export function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    })
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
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

function isThreadsOrMetaUrl(url: string): boolean {
  return /(?:threads\.net|threads\.com|instagram\.com)/i.test(url);
}

async function fetchHtmlWithUA(url: string, userAgent: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(6500),
      headers: {
        "User-Agent": userAgent,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7",
      },
    });
    if (!res.ok) return null;
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("text/html") && !ct.includes("application/xhtml")) {
      return null;
    }
    return await res.text();
  } catch {
    return null;
  }
}

/**
 * Fetch OpenGraph metadata & readable snippet from a public URL (Threads, blogs, IG web links).
 * Uses preview-crawler User-Agents for Threads/Meta links and decodes CJK numeric entities.
 */
export async function fetchUrlContext(
  url: string
): Promise<FetchedUrlContext | null> {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }

    const userAgents = isThreadsOrMetaUrl(url)
      ? [
          "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
          "WhatsApp/2.23.20.0",
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        ]
      : [
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        ];

    for (const ua of userAgents) {
      const html = await fetchHtmlWithUA(url, ua);
      if (!html) continue;

      const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
      const title =
        extractMeta(html, "og:title") ||
        extractMeta(html, "twitter:title") ||
        (titleMatch?.[1] ? decodeHtmlEntities(titleMatch[1]) : "");
      const description =
        extractMeta(html, "og:description") ||
        extractMeta(html, "twitter:description") ||
        extractMeta(html, "description");
      const imageUrl =
        extractMeta(html, "og:image") || extractMeta(html, "twitter:image");

      const cleanedBody = decodeHtmlEntities(
        html
          .replace(/<script[\s\S]*?<\/script>/gi, " ")
          .replace(/<style[\s\S]*?<\/style>/gi, " ")
          .replace(/<[^>]+>/g, " ")
      ).slice(0, 2000);

      // If Meta returned actual post description/content, use it right away
      if (description.length >= 10 || (!isThreadsOrMetaUrl(url) && cleanedBody.length >= 40)) {
        return {
          url,
          title,
          description,
          imageUrl,
          snippet: isThreadsOrMetaUrl(url) ? "" : cleanedBody,
        };
      }
    }

    // Fallback: try Threads.com <-> Threads.net domain normalization once if needed
    if (/threads\.com/i.test(url)) {
      const altUrl = url.replace(/threads\.com/i, "threads.net");
      const html = await fetchHtmlWithUA(
        altUrl,
        "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"
      );
      if (html) {
        const title = extractMeta(html, "og:title");
        const description = extractMeta(html, "og:description");
        const imageUrl = extractMeta(html, "og:image");
        if (description.length >= 10) {
          return { url, title, description, imageUrl, snippet: "" };
        }
      }
    }

    return null;
  } catch {
    return null;
  }
}
