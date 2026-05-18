import { NextResponse } from "next/server";
import { saavn } from "@/lib/saavn";
import { normalizeLyrics } from "@/lib/normalize";

export const runtime = "nodejs";
export const revalidate = 86400;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "missing id" }, { status: 400 });
  try {
    const raw = (await saavn.lyrics(id)) as Record<string, unknown>;
    if (!raw.lyrics) return NextResponse.json({ hasSync: false, lines: [] });
    return NextResponse.json(normalizeLyrics(raw));
  } catch {
    return NextResponse.json({ hasSync: false, lines: [] });
  }
}
