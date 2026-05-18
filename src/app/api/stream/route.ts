import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Same-origin proxy for JioSaavn CDN audio. Solves:
 *  - Brave Shield / other tracker blockers refusing third-party media
 *  - Mixed CORS issues
 *  - Some networks blocking *.saavncdn.com directly
 *
 * Streams the body straight through and forwards the Range header so seeking works.
 */
export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");
  if (!url) return new Response("missing url", { status: 400 });

  // Allow-list: only proxy JioSaavn CDN hosts to avoid being an open relay.
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return new Response("bad url", { status: 400 });
  }
  if (!/\.saavncdn\.com$/i.test(host)) {
    return new Response("host not allowed", { status: 403 });
  }

  const range = req.headers.get("range") ?? undefined;
  const headers: Record<string, string> = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
    Accept: "*/*",
    Referer: "https://www.jiosaavn.com/",
  };
  if (range) headers["Range"] = range;

  const upstream = await fetch(url, { headers, cache: "no-store" });

  const passHeaders = new Headers();
  for (const h of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
    "last-modified",
    "etag",
    "cache-control",
  ]) {
    const v = upstream.headers.get(h);
    if (v) passHeaders.set(h, v);
  }
  // Default to audio/mp4 if upstream omits Content-Type.
  if (!passHeaders.get("content-type")) passHeaders.set("content-type", "audio/mp4");
  passHeaders.set("Cache-Control", "public, max-age=86400");

  return new Response(upstream.body, {
    status: upstream.status,
    headers: passHeaders,
  });
}
