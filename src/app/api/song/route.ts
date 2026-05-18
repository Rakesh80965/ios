import { NextResponse } from "next/server";
import { saavn } from "@/lib/saavn";
import { normalizeSong } from "@/lib/normalize";

export const runtime = "nodejs";
export const revalidate = 600;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "missing id" }, { status: 400 });
  try {
    // Try direct song.getDetails first (works for short ids like w_RKY1SK).
    let raw = (await saavn.song(id)) as Record<string, unknown> | null;
    let list = (raw?.songs as Record<string, unknown>[]) ?? [];

    // If that returned nothing, the id might be a perma_url slug (e.g. Bzc5ei0BZHg).
    // Look it up by slug via webapi.get?type=song.
    if (!list.length) {
      raw = (await saavn.songBySlug(id)) as Record<string, unknown> | null;
      list = (raw?.songs as Record<string, unknown>[]) ?? [];
    }

    if (!list.length) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json(normalizeSong(list[0]));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
