"use client";
/**
 * Player diagnostics. Playback problems happen in the listener's browser,
 * where we can't see them; this ships a short trail of what the player did
 * (song picked, stream loaded, play blocked, errors, crashes) to
 * POST /api/debug/log, which prints it in the server console.
 * Batched and best-effort: it never throws and never blocks playback.
 */

type Entry = { t: number; ev: string; d?: Record<string, unknown> };

let buffer: Entry[] = [];
let timer = 0;
let sessionId = "";

function flush() {
  timer = 0;
  if (!buffer.length) return;
  const body = JSON.stringify({ session: sessionId, entries: buffer.splice(0, 50) });
  try {
    const sent =
      typeof navigator !== "undefined" &&
      typeof navigator.sendBeacon === "function" &&
      navigator.sendBeacon("/api/debug/log", new Blob([body], { type: "application/json" }));
    if (!sent) {
      void fetch("/api/debug/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Diagnostics must never break the app.
  }
  if (buffer.length) timer = window.setTimeout(flush, 300);
}

export function plog(ev: string, d?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  if (!sessionId) sessionId = Math.random().toString(36).slice(2, 7);
  buffer.push({ t: Date.now(), ev, d });
  if (buffer.length > 200) buffer = buffer.slice(-200);
  if (!timer) timer = window.setTimeout(flush, 400);
}

/** fetch() timeout signal that also works in browsers without AbortSignal.timeout. */
export function timeoutSignal(ms: number): AbortSignal | undefined {
  try {
    if (typeof AbortSignal !== "undefined" && "timeout" in AbortSignal) return AbortSignal.timeout(ms);
    const c = new AbortController();
    setTimeout(() => c.abort(), ms);
    return c.signal;
  } catch {
    return undefined;
  }
}
