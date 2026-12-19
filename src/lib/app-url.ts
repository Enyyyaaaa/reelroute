/**
 * Resolves the canonical public URL of the deployed app.
 *
 * On Vercel, `VERCEL_PROJECT_PRODUCTION_URL` always points to the project's
 * latest production domain (never a stale per-deployment preview URL).
 * If `NEXT_PUBLIC_APP_URL` is unset, `localhost`, or a stale `*.vercel.app`
 * snapshot URL, prefer the canonical production domain so links sent by the
 * IG Bot and OpenAPI always open the latest deployment with valid env vars.
 */
export function resolvePublicAppUrl(requestOrigin?: string): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || "")
    .trim()
    .replace(/\/$/, "");
  const vercelProdHost = (process.env.VERCEL_PROJECT_PRODUCTION_URL || "")
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
  const vercelProdUrl = vercelProdHost ? `https://${vercelProdHost}` : "";
  const cleanRequestOrigin = (requestOrigin || "").trim().replace(/\/$/, "");

  const isLocalhost = (url: string) =>
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url);

  if (vercelProdUrl) {
    if (
      !configured ||
      isLocalhost(configured) ||
      (/\.vercel\.app$/i.test(configured) && configured !== vercelProdUrl)
    ) {
      return vercelProdUrl;
    }
    return configured;
  }

  if (configured && !isLocalhost(configured)) {
    return configured;
  }

  if (cleanRequestOrigin && !isLocalhost(cleanRequestOrigin)) {
    return cleanRequestOrigin;
  }

  return configured || cleanRequestOrigin || "http://localhost:3000";
}
