import { saavn } from "@/lib/saavn";
import { normalizeAlbum, normalizeArtistDetail, normalizeSong } from "@/lib/normalize";
import type { Song } from "@/lib/types";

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

/** Cap per-source contribution so one seed can't dominate. */
const PER_SEED_CAP = 8;

interface Candidate {
  song: Song;
  score: number;
  /** Which seed (artist id) produced this candidate. Used for variety re-rank. */
  artistKey: string;
}

async function poolFromSeed(seed: Song, lang?: string): Promise<Candidate[]> {
  const out: Candidate[] = [];
  const primary = seed.artists.find((a) => a.id);
  const artistKey = primary?.id || seed.primaryArtists || seed.album?.id || seed.id;

  // 1. Sibling tracks from the same album (highest signal: same producer/era)
  if (seed.album?.id) {
    try {
      const a = (await saavn.album(seed.album.id)) as Record<string, unknown> | null;
      if (a) {
        const album = normalizeAlbum(a);
        album.songs?.slice(0, 6).forEach((s, i) => {
          const langBonus = lang && s.language === lang ? 0.3 : 0;
          out.push({
            song: s,
            score: 1.6 - i * 0.08 + langBonus, // top of album wins
            artistKey,
          });
        });
      }
    } catch {}
  }

  // 2. Top songs by the primary artist (broader exploration)
  if (primary?.id) {
    try {
      const a = (await saavn.artistById(primary.id)) as Record<string, unknown> | null;
      if (a) {
        const artist = normalizeArtistDetail(a);
        artist.topSongs?.slice(0, PER_SEED_CAP).forEach((s, i) => {
          const langBonus = lang && s.language === lang ? 0.3 : 0;
          out.push({
            song: s,
            score: 1.2 - i * 0.06 + langBonus,
            artistKey,
          });
        });
      }
    } catch {}
  }

  return out;
}

/** Re-rank so no single artist owns more than ~3 of the top 20 slots. */
function diversifyByArtist(items: Candidate[], maxPerArtist = 3): Candidate[] {
  // First sort by score so highest-scoring still tend to land near top.
  const sorted = items.slice().sort((a, b) => b.score - a.score);
  const result: Candidate[] = [];
  const overflow: Candidate[] = [];
  const counts = new Map<string, number>();
  for (const c of sorted) {
    const n = counts.get(c.artistKey) ?? 0;
    if (n < maxPerArtist) {
      counts.set(c.artistKey, n + 1);
      result.push(c);
    } else {
      overflow.push(c);
    }
  }
  // Append leftover items at the end (for very repetitive pools).
  return [...result, ...overflow];
}

/**
 * Build a suggestion pool from MULTIPLE seeds. Algorithm:
 *
 * 1. Hydrate seeds; pick the dominant language from them as a bias signal.
 * 2. For each seed: pull album-siblings (top 6) + artist-top-songs (top 8).
 *    Cap per-source so one seed can't flood the results.
 * 3. Score each candidate: cross-seed overlap boosts score (songs that show
 *    up under multiple seeds are likely centrally relevant).
 * 4. Dedupe by name+duration (catches compilation duplicates).
 * 5. Diversify: no single artist owns more than 3 of the top slots.
 * 6. Weighted-shuffle the top tier so the order varies each call.
 */
export async function buildSuggestions(
  seedIds: string[],
  excludeIds: Set<string> = new Set(),
  maxResults = 25,
): Promise<Song[]> {
  const uniqueSeeds = Array.from(new Set(seedIds.filter(Boolean))).slice(0, 4);
  if (uniqueSeeds.length === 0) return [];

  const hydrated = (await Promise.all(uniqueSeeds.map(hydrateSeed))).filter(
    (s): s is Song => s !== null,
  );
  if (hydrated.length === 0) return [];

  // Pick the most-frequent language across the hydrated seeds as a soft bias.
  const langCounts = new Map<string, number>();
  for (const s of hydrated) {
    if (s.language) langCounts.set(s.language, (langCounts.get(s.language) ?? 0) + 1);
  }
  const dominantLang = Array.from(langCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];

  // Seeds and their songs go in the exclude set
  const exclude = new Set(excludeIds);
  for (const s of hydrated) exclude.add(s.id);

  // Pull pools from all seeds in parallel
  const pools = await Promise.all(hydrated.map((s) => poolFromSeed(s, dominantLang)));

  // Combine + dedupe by name+duration (recording fingerprint)
  const seen = new Set<string>();
  const idsSeen = new Set<string>();
  const combined = new Map<string, Candidate>();

  pools.forEach((pool, seedIdx) => {
    // Slight weight falloff for later seeds (current track > top played > liked)
    const seedWeight = 1.0 - seedIdx * 0.12;
    for (const c of pool) {
      const { song } = c;
      if (!song.id || !song.name) continue;
      if (exclude.has(song.id) || idsSeen.has(song.id)) continue;
      const key = `${song.name.toLowerCase().trim()}|${song.duration}`;
      const existing = combined.get(key);
      const adjusted = c.score * seedWeight;
      if (existing) {
        // Cross-seed boost: songs that show up under multiple seeds rise.
        existing.score += adjusted * 0.7;
      } else {
        seen.add(key);
        idsSeen.add(song.id);
        combined.set(key, { ...c, score: adjusted });
      }
    }
  });

  let ranked = Array.from(combined.values());

  // Diversify so no one artist dominates
  ranked = diversifyByArtist(ranked, 3);

  // Oversample then weighted-shuffle the top tier for variety on each call
  const oversample = Math.min(ranked.length, maxResults * 2);
  const tier = ranked.slice(0, oversample);
  for (let i = tier.length - 1; i > 0; i--) {
    const bias = tier[i].score / (tier[0]?.score || 1);
    const j = Math.floor(Math.random() * (i + 1) * (0.55 + bias * 0.45));
    const safeJ = Math.min(j, i);
    [tier[i], tier[safeJ]] = [tier[safeJ], tier[i]];
  }

  return tier.slice(0, maxResults).map((c) => c.song);
}
