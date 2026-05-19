import { NextResponse } from "next/server";
import { saavn } from "@/lib/saavn";
import { normalizePlaylist } from "@/lib/normalize";

export const runtime = "nodejs";
export const revalidate = 600;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("id");
  if (!token) return NextResponse.json({ error: "missing id" }, { status: 400 });
  try {
    // Slug first (works for /featured/<slug> playlists). Fall back to numeric
    // listid for autocomplete-shaped responses where url is empty.
    let raw = (await saavn.playlist(token)) as Record<string, unknown> | null;
    if ((!raw || !raw.id || !raw.title) && /^\d+$/.test(token)) {
      const byId = (await saavn.playlistById(token)) as Record<string, unknown> | null;
      if (byId && byId.title) raw = byId;
    }
    if (!raw || !raw.title) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
    return NextResponse.json(normalizePlaylist(raw));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
