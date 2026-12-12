/**
 * What the listener's browser can decode. Every JioSaavn stream is AAC in an
 * MP4 container. Almost every browser plays that — but Chromium builds that
 * ship without licensed codecs do not, and VS Code's built-in browser is one
 * of them: there each stream fails with "no supported streams".
 */

const TYPES = {
  aac: 'audio/mp4; codecs="mp4a.40.2"',
  mp3: "audio/mpeg",
  opus: 'audio/webm; codecs="opus"',
  flac: "audio/flac",
  wav: "audio/wav",
} as const;

let probed: Record<keyof typeof TYPES, string> | null = null;

/** `canPlayType` answers ("", "maybe" or "probably") per format. Browser only. */
export function codecSupport(): Record<keyof typeof TYPES, string> {
  if (probed) return probed;
  const out = { aac: "?", mp3: "?", opus: "?", flac: "?", wav: "?" };
  if (typeof document === "undefined") return out;
  try {
    const a = document.createElement("audio");
    for (const k of Object.keys(TYPES) as (keyof typeof TYPES)[]) out[k] = a.canPlayType(TYPES[k]);
    probed = out;
  } catch {
    // Unknown — callers treat that as "supported" and let playback itself decide.
  }
  return out;
}

/** False only when the browser states it cannot decode AAC at all. */
export function canPlayAac(): boolean {
  return codecSupport().aac !== "";
}
