import { NextResponse } from "next/server";
import { loadSong } from "@/lib/catalog";

export const runtime = "nodejs";
export const revalidate = 600;

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "missing id" }, { status: 400 });
  try {
    const song = await loadSong(id);
    if (!song) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json(song);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
