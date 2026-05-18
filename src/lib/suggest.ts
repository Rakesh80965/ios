import { saavn } from "@/lib/saavn";
import { normalizeAlbum, normalizeArtistDetail, normalizeSong } from "@/lib/normalize";
import type { Song } from "@/lib/types";

/**
 * Hydrate a song id (short id or perma slug) into a full Song with album/artist refs.
 * Tries song.getDetails first (numeric/short ids), then webapi.get?type=song (slugs).
 */
async function hydrateSeed(id: string): Promise<Song | null> {
  try {
    const r = (await saavn.song(id)) as { songs?: Record<string, unknown>[] } | null;
    const first = r?.songs?.[0];
    if (first) return normalizeSong(first);
  } catch {}
  try {
    const r = (await saavn.songBySlug(id)) as { songs?: Record<string, unknown>[] } | null;
    const first = r?.songs?.[0];
    if (first) return normalizeSong(first);
  } catch {}
  return null;
}

/** Pull all candidate songs from one seed: album siblings + top-artist songs. */
async function poolFromSeed(seed: Song): Promise<Song[]> {
  const out: Song[] = [];
  if (seed.album?.id) {
    try {
      const a = (await saavn.album(seed.album.id)) as Record<string, unknown> | null;
      if (a) {
        const album = normalizeAlbum(a);
        for (const s of album.songs ?? []) out.push(s);
      }
    } catch {}
  }
  const primary = seed.artists.find((a) => a.id);
  if (primary?.id) {
    try {
      const a = (await saavn.artist(primary.id)) as Record<string, unknown> | null;
      if (a) {
        const artist = normalizeArtistDetail(a);
        for (const s of artist.topSongs ?? []) out.push(s);
      }
    } catch {}
  }
  return out;
}

interface Scored {
  song: Song;
  score: number;
}

/**
 * Build a suggestion pool from MULTIPLE seeds (current track + top played +
 * liked). Songs that appear in multiple seed pools score higher (they're
 * thematically central to the user's taste). We then weighted-shuffle so the
 * top of the list isn't always the same.
 *
 * `excludeIds` covers songs already in the user's queue and recently-played.
 */
export async function buildSuggestions(
  seedIds: string[],
  excludeIds: Set<string> = new Set(),
  maxResults = 25,
): Promise<Song[]> {
  // Dedupe seeds. Cap at 4 to keep latency reasonable.
  const uniqueSeeds = Array.from(new Set(seedIds.filter(Boolean))).slice(0, 4);
  if (uniqueSeeds.length === 0) return [];

  // Hydrate seeds in parallel
  const hydrated = (await Promise.all(uniqueSeeds.map(hydrateSeed))).filter(
    (s): s is Song => s !== null,
  );
  if (hydrated.length === 0) return [];

  // The seeds themselves should never appear in the output.
  const exclude = new Set(excludeIds);
  for (const s of hydrated) exclude.add(s.id);

  // Track each seed's preferred language to bias the language distribution.
  const seedLanguages = new Set(hydrated.map((s) => s.language).filter(Boolean));

  // Fetch candidate pools from all seeds in parallel.
  const pools = await Promise.all(hydrated.map(poolFromSeed));

  // Score: songs that appear across multiple seed pools = high relevance.
  // De-duplicate by name + duration (recording fingerprint).
  const scored = new Map<string, Scored>();
  const idsSeen = new Set<string>();

  pools.forEach((pool, seedIdx) => {
    // Earlier seeds (current track) carry slightly more weight than later (liked songs)
    const seedWeight = 1.0 - seedIdx * 0.15;
    pool.forEach((song, posInPool) => {
      if (!song.id || !song.name) return;
      if (exclude.has(song.id) || idsSeen.has(song.id)) return;
      const key = `${song.name.toLowerCase().trim()}|${song.duration}`;
      const existing = scored.get(key);
      // Boost songs in seed's preferred language.
      const langBoost = song.language && seedLanguages.has(song.language) ? 0.4 : 0;
      // Earlier positions in a pool (top-of-album, top-songs) score higher.
      const positionBoost = Math.max(0, 1 - posInPool / 20);
      const delta = seedWeight + positionBoost + langBoost;
      if (existing) {
        existing.score += delta;
      } else {
        scored.set(key, { song, score: delta });
        idsSeen.add(song.id);
      }
    });
  });

  // Sort by score, then weighted-shuffle the top tier so the user doesn't see
  // the same order every time even with stable scores.
  const ranked = Array.from(scored.values()).sort((a, b) => b.score - a.score);

  // Take 2x the requested count from the top, weighted-shuffle, then trim.
  const oversample = Math.min(ranked.length, maxResults * 2);
  const tier = ranked.slice(0, oversample);

  // Fisher-Yates with score-bias: items with higher score are more likely to land near the top.
  for (let i = tier.length - 1; i > 0; i--) {
    // Bias the swap target toward earlier positions when item i has high score.
    const bias = tier[i].score / (tier[0]?.score || 1);
    const j = Math.floor(Math.random() * (i + 1) * (0.6 + bias * 0.4));
    const safeJ = Math.min(j, i);
    [tier[i], tier[safeJ]] = [tier[safeJ], tier[i]];
  }

  return tier.slice(0, maxResults).map((s) => s.song);
}
