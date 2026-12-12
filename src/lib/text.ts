/**
 * Text helpers for matching the same recording across catalogs.
 *
 * JioSaavn and YouTube Music title the same track differently —
 *   "Gehra Hua"  vs  "Gehra Hua (From "Dhurandhar")"  vs  "Gehra Hua Eclipsa Audio"
 * — and list its artists in a different order. Everything here exists to reduce
 * those to one comparable fingerprint.
 */

const NOISE_PHRASES = [
  "eclipsa audio",
  "official video",
  "official music video",
  "official audio",
  "official lyric video",
  "lyrical video",
  "lyric video",
  "full video",
  "full song",
  "full audio",
  "video song",
  "audio song",
  "title track",
  "title song",
  "original motion picture soundtrack",
];

/** Lower-case, strip decorations and punctuation. Stable across catalogs. */
export function cleanTitle(raw: string): string {
  if (!raw) return "";
  let s = raw.toLowerCase();
  // HTML entities that survive upstream (&quot; etc.)
  s = s.replace(/&quot;|&#039;|&apos;/g, '"').replace(/&amp;/g, "&");
  // (From "Film"), [From Film], - From "Film", (Movie: Film), (feat. X), (with X)
  s = s.replace(/[([{]\s*(?:from|movie|film|feat\.?|ft\.?|featuring|with)\b[^)\]}]*[)\]}]/g, " ");
  s = s.replace(/\s[-–|]\s*from\s+["“'][^"”']+["”']/g, " ");
  s = s.replace(/\b(?:feat\.?|ft\.?|featuring)\s.+$/g, " ");
  for (const p of NOISE_PHRASES) s = s.split(p).join(" ");
  // Trailing "| Label | Coke Studio …" style suffixes
  s = s.split("|")[0];
  s = s.replace(/[^\p{L}\p{N}\s]/gu, " ");
  return s.replace(/\s+/g, " ").trim();
}

/** Split "A, B & C" / "A feat. B" into individual lower-cased artist names. */
export function splitArtists(raw: string): string[] {
  if (!raw) return [];
  return raw
    .replace(/&amp;/g, "&")
    .split(/,|&|\/|;|\bfeat\.?\b|\bft\.?\b|\bx\b/i)
    .map((a) => a.trim().toLowerCase())
    .filter((a) => a.length > 1);
}

export function tokens(s: string): string[] {
  return cleanTitle(s).split(" ").filter(Boolean);
}

/** Dice coefficient on word tokens — 1 means identical word sets. */
export function titleSimilarity(a: string, b: string): number {
  const ta = new Set(tokens(a));
  const tb = new Set(tokens(b));
  if (!ta.size || !tb.size) return 0;
  let common = 0;
  for (const t of ta) if (tb.has(t)) common++;
  return (2 * common) / (ta.size + tb.size);
}

/**
 * Share of the shorter artist list that also appears in the other one.
 * Names are compared with punctuation and spacing removed ("A.R. Rahman" vs
 * "A. R. Rahman") and substring-tolerantly ("Vishal-Shekhar" vs "Vishal").
 */
export function artistOverlap(a: string, b: string): number {
  const squash = (name: string) => name.replace(/[^\p{L}\p{N}]/gu, "");
  const aa = splitArtists(a).map(squash).filter(Boolean);
  const bb = splitArtists(b).map(squash).filter(Boolean);
  if (!aa.length || !bb.length) return 0;
  let hit = 0;
  for (const x of aa) {
    if (bb.some((y) => y === x || y.includes(x) || x.includes(y))) hit++;
  }
  return Math.min(1, hit / Math.min(aa.length, bb.length));
}

/**
 * Coarse recording fingerprint. Two songs with the same key AND durations
 * within a few seconds are treated as the same recording. Duration is kept out
 * of the key on purpose — catalogs disagree by a second or three.
 */
export function songKey(name: string): string {
  return cleanTitle(name);
}

/** True when two (title, duration) pairs look like the same recording. */
export function sameRecording(
  a: { name: string; duration: number },
  b: { name: string; duration: number },
  toleranceSec = 4,
): boolean {
  if (songKey(a.name) !== songKey(b.name)) return false;
  if (!a.duration || !b.duration) return true;
  return Math.abs(a.duration - b.duration) <= toleranceSec;
}
