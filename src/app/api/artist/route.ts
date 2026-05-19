import { NextResponse } from "next/server";
import { saavn } from "@/lib/saavn";
import { normalizeArtistDetail } from "@/lib/normalize";

export const runtime = "nodejs";
export const revalidate = 600;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("id");
  if (!token) return NextResponse.json({ error: "missing id" }, { status: 400 });
  try {
    // Try numeric id first (artist.getArtistPageDetails) since that's what
    // autocomplete and song.artistMap give us, and it's the only endpoint
    // that actually returns full artist data.
    let raw: Record<string, unknown> | null = null;
    if (/^\d+$/.test(token)) {
      raw = (await saavn.artistById(token)) as Record<string, unknown> | null;
    }
    // Fallback: slug via webapi.get (rarely works for artists but kept for
    // legacy URLs).
    if (!raw || !raw.name) {
      const slugRaw = (await saavn.artist(token)) as Record<string, unknown> | null;
      if (slugRaw && slugRaw.name) raw = slugRaw;
    }
    if (!raw || !raw.name) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
    return NextResponse.json(normalizeArtistDetail(raw));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
