import { NextResponse } from "next/server";
import { buildSuggestions } from "@/lib/suggest";

export const runtime = "nodejs";
export const revalidate = 300;

/**
 * GET /api/suggest?ids=<a,b,c>&exclude=<x,y>&n=20
 * (Backwards-compatible with old `?id=` single seed.)
 * Returns up to N songs similar to the combined seed pool, ranked by
 * cross-seed overlap and shuffled with score bias.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const idsParam = url.searchParams.get("ids") ?? url.searchParams.get("id") ?? "";
  const seedIds = idsParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (seedIds.length === 0) {
    return NextResponse.json({ error: "missing ids" }, { status: 400 });
  }

  const excludeParam = url.searchParams.get("exclude") ?? "";
  const exclude = new Set(
    excludeParam.split(",").map((s) => s.trim()).filter(Boolean),
  );
  const n = Math.max(5, Math.min(50, parseInt(url.searchParams.get("n") ?? "20", 10)));

  try {
    const results = await buildSuggestions(seedIds, exclude, n);
    return NextResponse.json({ results, seedCount: seedIds.length });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
