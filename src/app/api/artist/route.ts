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
    const raw = (await saavn.artist(token)) as Record<string, unknown> | null;
    if (!raw) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json(normalizeArtistDetail(raw));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
