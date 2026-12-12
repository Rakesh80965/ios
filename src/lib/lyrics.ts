import type { LyricLine, Lyrics } from "@/lib/types";
import { saavn } from "@/lib/saavn";
import { normalizeLyrics } from "@/lib/normalize";
import { ytmLyrics } from "@/lib/ytmusic";
import { resolveToYtm } from "@/lib/match";
import { TtlCache, withTimeout } from "@/lib/cache";
import { cleanTitle, splitArtists, titleSimilarity } from "@/lib/text";

/**
 * Lyrics, best source first:
 *   1. LRCLIB (lrclib.net) — a free, open lyrics database with real
 *      line-by-line timestamps. The only source that gives true sync.
 *   2. JioSaavn — plain text, for songs it flags `has_lyrics`.
 *   3. YouTube Music — plain text.
 */

export interface LyricsQuery {
  id: string;
  isSaavn: boolean;
  name: string;
  artists: string;
  duration: number;
  youtubeId?: string;
}

const EMPTY: Lyrics = { hasSync: false, lines: [] };
const cache = new TtlCache<Lyrics>(12 * 60 * 60 * 1000, 400);

/** Parse LRC text ("[01:23.45] line") into timed lines. */
export function parseLrc(lrc: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const row of lrc.split(/\r?\n/)) {
    const stamps = [...row.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (!stamps.length) continue;
    const text = row.replace(/\[[^\]]*\]/g, "").trim();
    if (!text) continue;
    for (const m of stamps) {
      const frac = m[3] ? parseInt(m[3], 10) / Math.pow(10, m[3].length) : 0;
      out.push({ time: parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + frac, text });
    }
  }
  return out.sort((a, b) => a.time - b.time);
}

interface LrcLibRecord {
  trackName?: string;
  artistName?: string;
  duration?: number;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

async function lrclib(path: string): Promise<unknown> {
  try {
    const res = await fetch(`https://lrclib.net/api/${path}`, {
      headers: { "User-Agent": "music-player/1.0" },
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(7000),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

function fromLrcLib(rec: LrcLibRecord | null | undefined): Lyrics | null {
  if (!rec) return null;
  if (rec.syncedLyrics) {
    const lines = parseLrc(rec.syncedLyrics);
    if (lines.length > 3) {
      return { hasSync: true, lines, plain: rec.plainLyrics ?? undefined, provider: "lrclib" };
    }
  }
  if (rec.plainLyrics) {
    const lines = rec.plainLyrics
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((text, i) => ({ time: i, text }));
    if (lines.length) return { hasSync: false, lines, plain: rec.plainLyrics, provider: "lrclib" };
  }
  return null;
}

async function fromLrcLibSearch(q: LyricsQuery): Promise<Lyrics | null> {
  const track = cleanTitle(q.name);
  const artist = splitArtists(q.artists)[0] ?? "";
  if (!track) return null;

  // Exact signature first: cheap, and only matches the right recording.
  if (artist && q.duration) {
    const exact = (await lrclib(
      `get?track_name=${encodeURIComponent(track)}&artist_name=${encodeURIComponent(artist)}&duration=${Math.round(q.duration)}`,
    )) as LrcLibRecord | null;
    const hit = fromLrcLib(exact);
    if (hit?.hasSync) return hit;
  }

  // Fuzzy: search by title, then insist on the same length (±3s) so the
  // timestamps actually line up with this recording.
  const found = (await lrclib(
    `search?track_name=${encodeURIComponent(track)}${artist ? `&artist_name=${encodeURIComponent(artist)}` : ""}`,
  )) as LrcLibRecord[] | null;
  if (!Array.isArray(found)) return null;

  let bestSynced: LrcLibRecord | null = null;
  let bestPlain: LrcLibRecord | null = null;
  let bestDelta = Infinity;
  for (const rec of found) {
    if (titleSimilarity(rec.trackName ?? "", q.name) < 0.6) continue;
    const delta = q.duration && rec.duration ? Math.abs(rec.duration - q.duration) : 0;
    if (rec.syncedLyrics && delta <= 3 && delta < bestDelta) {
      bestSynced = rec;
      bestDelta = delta;
    }
    if (!bestPlain && rec.plainLyrics) bestPlain = rec;
  }
  return fromLrcLib(bestSynced) ?? fromLrcLib(bestPlain);
}

async function fromSaavn(q: LyricsQuery): Promise<Lyrics | null> {
  if (!q.isSaavn) return null;
  const raw = await saavn.lyrics(q.id);
  if (!raw?.lyrics) return null;
  const lyrics = normalizeLyrics(raw);
  return lyrics.lines.length ? lyrics : null;
}

async function fromYtMusic(q: LyricsQuery): Promise<Lyrics | null> {
  const videoId =
    q.youtubeId ??
    (await resolveToYtm({ id: q.id, name: q.name, primaryArtists: q.artists, duration: q.duration }));
  return videoId ? ytmLyrics(videoId) : null;
}

export async function getLyrics(q: LyricsQuery): Promise<Lyrics> {
  const cached = cache.get(q.id);
  if (cached) return cached;

  // Ask LRCLIB and JioSaavn together; only fall through to YouTube Music
  // (two more round trips) when both come back empty.
  const [lrc, sv] = await Promise.all([
    withTimeout(fromLrcLibSearch(q), 9000, null),
    withTimeout(fromSaavn(q), 9000, null),
  ]);
  let result: Lyrics | null = lrc?.hasSync ? lrc : (sv ?? lrc);
  if (!result) result = await withTimeout(fromYtMusic(q), 9000, null);

  const out = result ?? EMPTY;
  // Don't pin a miss for 12 hours — the upstream may just have been slow.
  if (out.lines.length) cache.set(q.id, out);
  return out;
}
