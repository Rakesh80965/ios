import { NextResponse } from "next/server";
import { ytmSearchSongs } from "@/lib/ytmusic";
import { hasYtDlp } from "@/lib/ytdlp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/ytmusic/search?q=…&n=20
 * Song search against YouTube Music. `playable` tells the UI whether the local
 * yt-dlp binary is present; without it these tracks can still be played when
 * the same recording exists on JioSaavn (see /api/match).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.trim();
  if (!q) return NextResponse.json({ error: "missing q" }, { status: 400 });
  const n = Math.max(1, Math.min(40, parseInt(url.searchParams.get("n") ?? "20", 10) || 20));
  try {
    const results = await ytmSearchSongs(q, n);
    return NextResponse.json({ results, playable: hasYtDlp() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
