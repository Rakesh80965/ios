import { NextResponse } from "next/server";
import { recommendHome } from "@/lib/recommend";
import { parseRecRequest } from "@/lib/rec-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/recommend/home
 * Same body as /api/recommend. Returns the personalised Home sections:
 * "Your mix", "Because you played …" rails and "Discover". With no seeds
 * (a brand-new listener) it returns no sections and Home falls back to charts.
 */
export async function POST(req: Request) {
  const started = Date.now();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  try {
    const sections = await recommendHome(parseRecRequest(body));
    return NextResponse.json({ sections, tookMs: Date.now() - started });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
