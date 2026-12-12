import type { SeedInput, Song, TasteProfile } from "@/lib/types";
import { toLite as lite, type SongLite, type SongStat } from "@/store/library";
import { songKey, splitArtists } from "@/lib/text";

/**
 * The listener's taste, computed in the browser from what is already in
 * localStorage. Nothing here talks to a server; the recommender only ever
 * receives the small summary these functions produce.
 */

/** The slice of the library store that taste is derived from. */
export interface TasteSource {
  stats: Record<string, SongStat>;
  liked: Record<string, Song>;
  disliked: Record<string, SongLite | true>;
  recent: Song[];
  playlists: { songs: Record<string, Song> }[];
}

const DAY = 24 * 60 * 60 * 1000;
/** A listen counts half as much after three weeks. */
const HALF_LIFE = 21 * DAY;

/**
 * How much the listener wants more of this song. Positive = more like this.
 *   finished listens  +1.0 each     liked             +3
 *   partial listens   +0.4 each     saved to playlist +1.5
 *   early skips       −0.7 each     "not for me"      −6
 * Listening behaviour fades with age; explicit likes and saves do not.
 */
export function songAffinity(
  stat: SongStat | undefined,
  flags: { liked: boolean; saved: boolean; disliked: boolean },
  now = Date.now(),
): number {
  let score = 0;
  if (stat) {
    const partial = Math.max(0, stat.plays - stat.completes - stat.skips);
    const engagement = stat.completes + partial * 0.4 - stat.skips * 0.7;
    const recency = Math.pow(0.5, Math.max(0, now - stat.last) / HALF_LIFE);
    score += engagement * (0.3 + 0.7 * recency);
  }
  if (flags.liked) score += 3;
  if (flags.saved) score += 1.5;
  if (flags.disliked) score -= 6;
  return score;
}

export interface ScoredSong {
  song: SongLite;
  score: number;
  last: number;
}

/** Every song the listener has an opinion on, with its affinity. */
export function scoreLibrary(src: TasteSource, now = Date.now()): ScoredSong[] {
  const saved = new Set<string>();
  for (const p of src.playlists) for (const id of Object.keys(p.songs)) saved.add(id);

  const known = new Map<string, SongLite>();
  for (const [id, stat] of Object.entries(src.stats)) known.set(id, stat.song);
  for (const [id, song] of Object.entries(src.liked)) if (!known.has(id)) known.set(id, lite(song));
  for (const p of src.playlists) {
    for (const [id, song] of Object.entries(p.songs)) if (!known.has(id)) known.set(id, lite(song));
  }
  // A "not for me" counts against the song's artists even if it was never played.
  for (const [id, song] of Object.entries(src.disliked)) {
    if (!known.has(id) && typeof song === "object") known.set(id, song);
  }

  const out: ScoredSong[] = [];
  for (const [id, song] of known) {
    const stat = src.stats[id];
    out.push({
      song,
      score: songAffinity(
        stat,
        { liked: !!src.liked[id], saved: saved.has(id), disliked: !!src.disliked[id] },
        now,
      ),
      last: stat?.last ?? 0,
    });
  }
  return out;
}

/** Artist and language preferences, normalised for the recommender. */
export function buildProfile(src: TasteSource): TasteProfile {
  const artistRaw = new Map<string, number>();
  const langRaw = new Map<string, number>();

  for (const { song, score } of scoreLibrary(src)) {
    // Credit the first three billed artists; beyond that it's lyricists etc.
    for (const name of splitArtists(song.primaryArtists).slice(0, 3)) {
      artistRaw.set(name, (artistRaw.get(name) ?? 0) + score);
    }
    if (score > 0 && song.language) {
      langRaw.set(song.language, (langRaw.get(song.language) ?? 0) + score);
    }
  }

  const peak = Math.max(1, ...Array.from(artistRaw.values(), Math.abs));
  const artists: Record<string, number> = {};
  Array.from(artistRaw.entries())
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 80)
    .forEach(([name, v]) => {
      artists[name] = Math.round((v / peak) * 100) / 100;
    });

  const langTotal = Array.from(langRaw.values()).reduce((a, b) => a + b, 0);
  const languages: Record<string, number> = {};
  if (langTotal > 0) {
    for (const [lang, v] of langRaw) languages[lang] = Math.round((v / langTotal) * 100) / 100;
  }
  return { artists, languages };
}

/** Top artists by affinity, for the "Your taste" strip. */
export function topArtists(src: TasteSource, n = 8): { name: string; score: number; image: string }[] {
  const byArtist = new Map<string, { display: string; score: number; image: string; best: number }>();
  for (const { song, score } of scoreLibrary(src)) {
    if (score <= 0) continue;
    const displayNames = song.primaryArtists.split(/,|&/).map((s) => s.trim()).filter(Boolean);
    splitArtists(song.primaryArtists)
      .slice(0, 3)
      .forEach((key, i) => {
        const entry = byArtist.get(key) ?? { display: displayNames[i] ?? key, score: 0, image: "", best: 0 };
        entry.score += score;
        // Represent the artist with the cover of their most-loved song.
        if (score > entry.best) {
          entry.best = score;
          entry.image = song.image;
        }
        byArtist.set(key, entry);
      });
  }
  return Array.from(byArtist.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map((e) => ({ name: e.display, score: e.score, image: e.image }));
}

/** A song can seed the engine if we can name it in some catalog. */
const canSeed = (s: SongLite) => (!s.source || s.source === "jiosaavn" ? !!s.id : !!s.youtubeId);

function toSeed(song: SongLite, weight: number): SeedInput {
  return {
    id: song.id,
    source: song.source ?? "jiosaavn",
    name: song.name,
    primaryArtists: song.primaryArtists,
    duration: song.duration,
    youtubeId: song.youtubeId,
    language: song.language,
    weight,
  };
}

/**
 * Seeds for the Home feed: up to `max` songs sampled from the listener's
 * favourites, weighted by affinity. Sampling (rather than always taking the
 * top five) is what makes each refresh a different mix, and no two seeds share
 * a lead artist so the feed isn't five views of the same neighbourhood.
 */
export function pickHomeSeeds(src: TasteSource, max = 5): SeedInput[] {
  const pool = scoreLibrary(src).filter((s) => s.score > 0.3 && canSeed(s.song));
  if (!pool.length) return [];

  const chosen: ScoredSong[] = [];
  const leads = new Set<string>();
  const take = (s: ScoredSong) => {
    chosen.push(s);
    leads.add(splitArtists(s.song.primaryArtists)[0] ?? s.song.id);
  };

  // Always anchor on the most recent thing they enjoyed — that's "right now".
  const latest = pool.slice().sort((a, b) => b.last - a.last)[0];
  if (latest?.last) take(latest);

  const rest = pool.filter((s) => s !== latest);
  while (chosen.length < max && rest.length) {
    const total = rest.reduce((sum, s) => sum + Math.pow(s.score, 0.8), 0);
    let roll = Math.random() * total;
    let idx = 0;
    for (; idx < rest.length - 1; idx++) {
      roll -= Math.pow(rest[idx].score, 0.8);
      if (roll <= 0) break;
    }
    const [pick] = rest.splice(idx, 1);
    const lead = splitArtists(pick.song.primaryArtists)[0] ?? pick.song.id;
    // Skip repeat artists while there are still other options to draw.
    if (leads.has(lead) && rest.some((s) => !leads.has(splitArtists(s.song.primaryArtists)[0] ?? s.song.id))) {
      continue;
    }
    take(pick);
  }

  const peak = Math.max(...chosen.map((s) => s.score));
  return chosen.map((s) => toSeed(s.song, Math.max(0.35, s.score / peak)));
}

/**
 * Seeds for a radio / autoplay: the anchor song dominates, with the last
 * couple of songs heard to the end as light context — but only ones in the
 * same language, so a Punjabi station doesn't drift because of an earlier
 * English track.
 */
export function pickRadioSeeds(src: TasteSource, anchor: Song): SeedInput[] {
  const seeds: SeedInput[] = [toSeed(lite(anchor), 1)];
  const context = src.recent
    .filter((s) => s.id !== anchor.id && canSeed(lite(s)))
    .filter((s) => (src.stats[s.id]?.completes ?? 0) > 0 && !src.disliked[s.id])
    .filter((s) => !anchor.language || !s.language || s.language === anchor.language)
    .slice(0, 2);
  context.forEach((s, i) => seeds.push(toSeed(lite(s), i === 0 ? 0.3 : 0.2)));
  return seeds;
}

/** What the engine must never hand back: just-heard, queued and disliked songs. */
export function exclusions(src: TasteSource, alsoExclude: Song[] = []) {
  const ids = new Set<string>(Object.keys(src.disliked));
  const keys = new Set<string>();
  for (const s of [...src.recent.slice(0, 50), ...alsoExclude]) {
    ids.add(s.id);
    keys.add(songKey(s.name));
  }
  // Also block other uploads of a disliked recording (same title, other album).
  for (const [id, song] of Object.entries(src.disliked)) {
    const name = typeof song === "object" ? song.name : src.stats[id]?.song.name;
    if (name) keys.add(songKey(name));
  }
  return { excludeIds: Array.from(ids), excludeKeys: Array.from(keys).filter(Boolean) };
}

/** Total listens recorded — a cheap "has taste changed?" signal. */
export function totalPlays(src: Pick<TasteSource, "stats">): number {
  let n = 0;
  for (const stat of Object.values(src.stats)) n += stat.plays;
  return n;
}
