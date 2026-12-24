const SUPABASE_PUBLIC_MEDIA = /^https:\/\/[^/]+\.supabase\.co\/storage\/v1\/object\/public\/[^/]+\//i;
const PRODUCTION_MEDIA = /^https:\/\/(?:www\.)?kazugame\.my\.id\/media\//i;
const CDN_ORIGIN = "https://kazugame.my.id";

/** Normalizes media URLs to Cloudflare R2 (/media/* on production, https://kazugame.my.id/media/* elsewhere). */
export function mediaUrl(url) {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";

  const host = typeof location !== "undefined" ? location.hostname : "";
  const onProduction = host === "kazugame.my.id" || host === "www.kazugame.my.id";

  if (PRODUCTION_MEDIA.test(trimmed)) {
    return onProduction ? `/media/${trimmed.replace(PRODUCTION_MEDIA, "")}` : trimmed;
  }
  if (SUPABASE_PUBLIC_MEDIA.test(trimmed)) {
    const key = trimmed.replace(SUPABASE_PUBLIC_MEDIA, "");
    return onProduction ? `/media/${key}` : `${CDN_ORIGIN}/media/${key}`;
  }
  if (trimmed.startsWith("/media/") && !onProduction) {
    return `${CDN_ORIGIN}${trimmed}`;
  }
  return trimmed;
}
