import { NextResponse } from "next/server";
import { loadPlaylist } from "@/lib/catalog";

export const runtime = "nodejs";
export const revalidate = 600;

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "missing id" }, { status: 400 });
  try {
    const playlist = await loadPlaylist(id);
    if (!playlist) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json(playlist);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
