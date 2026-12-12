import { NextResponse } from "next/server";
import { ytSearch } from "@/lib/youtube";
import { hasYtDlp } from "@/lib/ytdlp";

export const runtime = "nodejs";
export const revalidate = 300;

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim();
  if (!q) return NextResponse.json({ error: "missing q" }, { status: 400 });
  try {
    const results = await ytSearch(q, 20);
    return NextResponse.json({ results, playable: hasYtDlp() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
