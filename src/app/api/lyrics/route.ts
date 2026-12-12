import { NextResponse } from "next/server";
import { getLyrics } from "@/lib/lyrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/lyrics?id=…&name=…&artists=…&duration=…&source=…&ytid=…
 * Time-synced lyrics when LRCLIB has them, plain text otherwise. Always 200 —
 * an empty `lines` array means "no lyrics found".
 */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const id = p.get("id");
  if (!id) return NextResponse.json({ error: "missing id" }, { status: 400 });
  const source = p.get("source") ?? "jiosaavn";
  const ytid = p.get("ytid") ?? "";
  try {
    const lyrics = await getLyrics({
      id,
      isSaavn: source === "jiosaavn",
      name: p.get("name") ?? "",
      artists: p.get("artists") ?? "",
      duration: parseInt(p.get("duration") ?? "0", 10) || 0,
      youtubeId: /^[A-Za-z0-9_-]{6,20}$/.test(ytid) ? ytid : undefined,
    });
    return NextResponse.json(lyrics);
  } catch {
    return NextResponse.json({ hasSync: false, lines: [] });
  }
}
