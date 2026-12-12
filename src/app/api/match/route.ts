import { NextResponse } from "next/server";
import { resolveToSaavn } from "@/lib/match";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/match?name=…&artists=…&duration=…&ytid=…
 * Find the JioSaavn recording of a YouTube / YouTube Music track. The player
 * calls this when a YouTube stream fails (most often: yt-dlp isn't installed)
 * so the song can still play from JioSaavn. 404 when there is no confident match.
 */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const name = p.get("name")?.trim();
  if (!name) return NextResponse.json({ error: "missing name" }, { status: 400 });
  const ytid = p.get("ytid") ?? "";
  try {
    const song = await resolveToSaavn({
      name,
      primaryArtists: p.get("artists") ?? "",
      duration: parseInt(p.get("duration") ?? "0", 10) || 0,
      youtubeId: /^[A-Za-z0-9_-]{6,20}$/.test(ytid) ? ytid : undefined,
    });
    if (!song) return NextResponse.json({ error: "no match" }, { status: 404 });
    return NextResponse.json(song);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
