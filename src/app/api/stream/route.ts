import type { NextRequest } from "next/server";
import { cdnFetch, cdnHostAllowed } from "@/lib/cdn-fetch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Same-origin proxy for JioSaavn CDN audio. Solves:
 *  - Brave Shield / other tracker blockers refusing third-party media
 *  - Mixed CORS issues
 *  - Some networks blocking *.saavncdn.com directly
 *
 * Streams the body straight through and forwards the Range header so seeking
 * works. A CDN connection that hangs or resets is retried (lib/cdn-fetch.ts);
 * when the listener goes away the upstream download is cancelled too.
 */
export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");
  if (!url) return new Response("missing url", { status: 400 });

  // Allow-list: only proxy JioSaavn CDN hosts to avoid being an open relay.
  const allowed = cdnHostAllowed(url);
  if (allowed === null) return new Response("bad url", { status: 400 });
  if (!allowed) return new Response("host not allowed", { status: 403 });

  let upstream: Response;
  try {
    upstream = await cdnFetch(url, {
      range: req.headers.get("range") ?? undefined,
      signal: req.signal,
    });
  } catch (e) {
    // The listener skipped ahead or closed the tab — nobody is waiting for an answer.
    if (req.signal.aborted) return new Response(null, { status: 499 });
    const cause = (e as { cause?: { code?: string; message?: string } })?.cause;
    console.warn("[stream] CDN unreachable:", cause?.code ?? cause?.message ?? (e as Error)?.message ?? e);
    return new Response("upstream unavailable", { status: 502 });
  }

  const passHeaders = new Headers();
  for (const h of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
    "last-modified",
    "etag",
  ]) {
    const v = upstream.headers.get(h);
    if (v) passHeaders.set(h, v);
  }
  // Default to audio/mp4 if upstream omits Content-Type.
  if (!passHeaders.get("content-type")) passHeaders.set("content-type", "audio/mp4");
  // Never let an error page be remembered as the song.
  passHeaders.set("Cache-Control", upstream.ok ? "public, max-age=86400" : "no-store");

  return new Response(upstream.body, {
    status: upstream.status,
    headers: passHeaders,
  });
}
