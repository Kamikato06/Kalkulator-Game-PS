const SUPABASE_PUBLIC_MEDIA = /^https:\/\/[^/]+\.supabase\.co\/storage\/v1\/object\/public\/[^/]+\//i;

/** Routes Supabase Storage media URLs through our Cloudflare edge-cached /media/* proxy on production. */
export function mediaUrl(url) {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed || !SUPABASE_PUBLIC_MEDIA.test(trimmed)) return trimmed;

  const host = typeof location !== "undefined" ? location.hostname : "";
  if (host === "kazugame.my.id" || host === "www.kazugame.my.id") {
    return `/media/${trimmed.replace(SUPABASE_PUBLIC_MEDIA, "")}`;
  }
  return trimmed;
}
