import type { Song } from "@/lib/types";
import { saavn } from "@/lib/saavn";
import { normalizeSong } from "@/lib/normalize";
import { ytmSearchSongs } from "@/lib/ytmusic";
import { TtlCache } from "@/lib/cache";
import { artistOverlap, cleanTitle, splitArtists, titleSimilarity, tokens } from "@/lib/text";

/**
 * Cross-catalog matching: "which JioSaavn song is this YouTube Music track?"
 * and the reverse.
 *
 * Why it matters:
 *  - YouTube Music's radio is the best "similar songs" signal we have, but its
 *    tracks need yt-dlp to play. Matching them back to JioSaavn means most
 *    recommendations stream instantly at 320kbps off the Saavn CDN.
 *  - A JioSaavn seed needs a YouTube videoId before we can ask for its radio.
 */

export interface TrackRef {
  name: string;
  primaryArtists: string;
  duration: number;
}

/** Words that mark a different recording of the same composition. */
const VARIANT_WORDS = new Set([
  "remix", "lofi", "lo", "slowed", "reverb", "sped", "cover", "karaoke",
  "instrumental", "unplugged", "reprise", "acoustic", "live", "mashup",
  "female", "male", "duet", "sad", "version", "flip", "edit", "mix", "8d",
]);

function variantSignature(title: string): string {
  return tokens(title)
    .filter((t) => VARIANT_WORDS.has(t))
    .sort()
    .join(" ");
}

/** 0 = different song, 1 = certainly the same recording. */
export function matchScore(want: TrackRef, got: TrackRef): number {
  // A remix must match a remix; an original must not match a remix.
  if (variantSignature(want.name) !== variantSignature(got.name)) return 0;
  const title = titleSimilarity(want.name, got.name);
  if (title < 0.6) return 0;
  const artist = artistOverlap(want.primaryArtists, got.primaryArtists);

  let duration = 0.5; // unknown on either side
  if (want.duration && got.duration) {
    const delta = Math.abs(want.duration - got.duration);
    duration = delta <= 3 ? 1 : delta <= 8 ? 0.65 : delta <= 20 ? 0.2 : 0;
  }
  // Both sides credit artists and none are shared → a cover or re-upload that
  // happens to share the title (and often the length). Not the same recording.
  const bothCredited =
    splitArtists(want.primaryArtists).length > 0 && splitArtists(got.primaryArtists).length > 0;
  if (artist === 0 && (bothCredited || duration < 0.65)) return 0;
  return title * 0.5 + artist * 0.25 + duration * 0.25;
}

const ACCEPT = 0.68;

function searchQuery(track: TrackRef): string {
  const firstArtist = splitArtists(track.primaryArtists)[0] ?? "";
  return `${cleanTitle(track.name)} ${firstArtist}`.trim();
}

const toSaavn = new TtlCache<Song | null>(6 * 60 * 60 * 1000, 3000);
const toYtm = new TtlCache<string | null>(6 * 60 * 60 * 1000, 3000);

/** Find the JioSaavn recording of a track from another catalog, if it has one. */
export async function resolveToSaavn(track: TrackRef & { youtubeId?: string }): Promise<Song | null> {
  const key = track.youtubeId ?? `${cleanTitle(track.name)}|${track.duration}`;
  const cached = toSaavn.get(key);
  if (cached !== undefined) return cached;

  const raw = await saavn.searchSongs(searchQuery(track), 0, 8);
  const scored = ((raw?.results as Record<string, unknown>[]) ?? [])
    .map(normalizeSong)
    .filter((s) => s.id && s.downloadUrls.length > 0)
    .map((song) => ({ song, score: matchScore(track, song) }))
    .filter((x) => x.score >= ACCEPT);

  let out: Song | null = null;
  if (scored.length) {
    // Among near-equal matches prefer the most-played upload — that's the
    // canonical release, not the copy buried in a "Best of 2025" compilation.
    const top = Math.max(...scored.map((x) => x.score));
    const best = scored
      .filter((x) => x.score >= top - 0.03)
      .sort((a, b) => (b.song.playCount ?? 0) - (a.song.playCount ?? 0))[0];
    out = { ...best.song, youtubeId: track.youtubeId };
  }
  toSaavn.set(key, out);
  return out;
}

/** Find the YouTube Music videoId for a JioSaavn song, if it has one. */
export async function resolveToYtm(track: TrackRef & { id: string }): Promise<string | null> {
  const cached = toYtm.get(track.id);
  if (cached !== undefined) return cached;

  let bestId: string | null = null;
  let bestScore = 0;
  for (const candidate of await ytmSearchSongs(searchQuery(track), 6)) {
    const score = matchScore(track, candidate);
    if (score > bestScore && candidate.youtubeId) {
      bestScore = score;
      bestId = candidate.youtubeId;
    }
  }
  const out = bestScore >= ACCEPT ? bestId : null;
  toYtm.set(track.id, out);
  return out;
}
