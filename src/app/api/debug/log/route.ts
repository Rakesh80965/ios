import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Receives the player's diagnostic trail (src/lib/player-log.ts) and prints it
 * in the server console, so playback problems in a listener's browser can be
 * read from the terminal running `bun run start`.
 */
export async function POST(req: Request) {
  try {
    const text = await req.text();
    if (text.length > 64_000) return new NextResponse(null, { status: 413 });
    const { session, entries } = JSON.parse(text) as {
      session?: string;
      entries?: { t: number; ev: string; d?: Record<string, unknown> }[];
    };
    for (const e of (entries ?? []).slice(0, 60)) {
      const time = new Date(e.t).toISOString().slice(11, 23);
      const detail = e.d ? " " + JSON.stringify(e.d).slice(0, 600) : "";
      console.log(`[player ${String(session ?? "?").slice(0, 8)}] ${time} ${String(e.ev).slice(0, 40)}${detail}`);
    }
  } catch {
    // Malformed diagnostics are simply dropped.
  }
  return new NextResponse(null, { status: 204 });
}
