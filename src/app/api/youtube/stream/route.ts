import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Project-local yt-dlp binary. Lives in <root>/bin/ and is gitignored.
const YT_DLP =
  process.platform === "win32"
    ? path.join(process.cwd(), "bin", "yt-dlp.exe")
    : path.join(process.cwd(), "bin", "yt-dlp");

// In-memory cache. yt-dlp signatures are valid ~6 hours; we re-extract well
// before that to be safe and to avoid stale URLs across server restarts is fine.
const urlCache = new Map<string, { url: string; expires: number }>();
const URL_TTL_MS = 15 * 60 * 1000;

function getCached(id: string): string | null {
  const hit = urlCache.get(id);
  if (!hit) return null;
  if (Date.now() > hit.expires) {
    urlCache.delete(id);
    return null;
  }
  return hit.url;
}

function setCached(id: string, url: string) {
  urlCache.set(id, { url, expires: Date.now() + URL_TTL_MS });
}

function ytDlpExtractUrl(videoId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!existsSync(YT_DLP)) {
      reject(new Error(`yt-dlp binary missing at ${YT_DLP}`));
      return;
    }
    const args = [
      "-g",
      "--no-playlist",
      "--no-warnings",
      "-f",
      "bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio",
      `https://www.youtube.com/watch?v=${videoId}`,
    ];
    const proc = spawn(YT_DLP, args, { windowsHide: true });
    let out = "";
    let err = "";
    const timer = setTimeout(() => proc.kill(), 25_000);
    proc.stdout.on("data", (d) => (out += d.toString()));
    proc.stderr.on("data", (d) => (err += d.toString()));
    proc.on("close", (code) => {
      clearTimeout(timer);
      const url = out.trim().split("\n")[0];
      if (code === 0 && url) resolve(url);
      else reject(new Error(err.trim() || `yt-dlp exit ${code}`));
    });
    proc.on("error", reject);
  });
}

/** YouTube audio proxy via local yt-dlp binary. yt-dlp resolves a signed
 *  googlevideo.com URL; we fetch it server-side and stream it to the browser. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id || !/^[A-Za-z0-9_-]{6,20}$/.test(id)) {
    return new Response("bad id", { status: 400 });
  }

  let streamUrl = getCached(id);
  if (!streamUrl) {
    try {
      streamUrl = await ytDlpExtractUrl(id);
      setCached(id, streamUrl);
    } catch (e) {
      console.error("[youtube/stream]", id, (e as Error).message);
      return new Response(
        JSON.stringify({
          error: "yt-dlp failed to extract this video",
          cause: (e as Error).message,
        }),
        { status: 502, headers: { "Content-Type": "application/json" } },
      );
    }
  }

  const range = req.headers.get("range") ?? undefined;
  const headers: Record<string, string> = {
    "User-Agent":
      "com.google.android.apps.youtube.unplugged/9.46.1 (Linux; U; Android 14) gzip",
    Accept: "*/*",
  };
  if (range) headers["Range"] = range;

  const upstream = await fetch(streamUrl, { headers, cache: "no-store" });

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
  if (!passHeaders.get("content-type")) passHeaders.set("content-type", "audio/mp4");
  passHeaders.set("Cache-Control", "private, max-age=300");

  return new Response(upstream.body, { status: upstream.status, headers: passHeaders });
}
