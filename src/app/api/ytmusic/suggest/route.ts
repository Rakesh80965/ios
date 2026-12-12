import { NextResponse } from "next/server";
import { ytmSuggestions } from "@/lib/ytmusic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/ytmusic/suggest?q=… → search-as-you-type completions. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim();
  if (!q) return NextResponse.json({ suggestions: [] });
  return NextResponse.json({ suggestions: await ytmSuggestions(q) });
}
