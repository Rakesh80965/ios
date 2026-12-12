import { NextResponse } from "next/server";
import { loadHome, parseHomeLangs } from "@/lib/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/home?langs=hindi,english
 * Charts-driven half of the Home page, for the listener's own languages
 * (the Home page itself renders the default languages on the server).
 */
export async function GET(req: Request) {
  const langs = parseHomeLangs(new URL(req.url).searchParams.get("langs"));
  try {
    return NextResponse.json(await loadHome(langs), {
      headers: { "Cache-Control": "private, max-age=300" },
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
