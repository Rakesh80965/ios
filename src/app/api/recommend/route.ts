import { NextResponse } from "next/server";
import { recommend } from "@/lib/recommend";
import { parseRecRequest } from "@/lib/rec-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/recommend
 * Body: RecRequest — seeds (with weights), taste profile, exclusions, mode.
 * Returns one ranked, de-duplicated, playable list. Used by autoplay and
 * "Start radio". See lib/recommend.ts for how the ranking works.
 */
export async function POST(req: Request) {
  const started = Date.now();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  const parsed = parseRecRequest(body);
  if (parsed.seeds.length === 0) {
    return NextResponse.json({ error: "at least one seed is required" }, { status: 400 });
  }
  try {
    const results = await recommend(parsed);
    return NextResponse.json({ results, tookMs: Date.now() - started });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
