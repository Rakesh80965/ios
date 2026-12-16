import type {
  RecMode,
  RecRequest,
  RecSection,
  SeedInput,
  Song,
  TasteProfile,
} from "@/lib/types";
import { saavn } from "@/lib/saavn";
import { normalizeSong } from "@/lib/normalize";
import { ytmRadio } from "@/lib/ytmusic";
import { resolveToSaavn, resolveToYtm } from "@/lib/match";
import { hasYtDlp } from "@/lib/ytdlp";
import { withTimeout } from "@/lib/cache";
import { songKey, splitArtists, tokens } from "@/lib/text";

/**
 * Hybrid recommender.
 *
 *   seeds ──► candidate generation ──► merge ──► score ──► diversify ──► resolve
 *
 * 1. CANDIDATES. Each seed song is expanded through three independent
 *    "similar songs" sources, in parallel:
 *      - YouTube Music radio   (collaborative: what listeners play next)
 *      - JioSaavn radio        (a station seeded by the song)
 *      - JioSaavn reco         (mostly same album / film — a weak signal)
 *    A seed from one catalog is first matched to the other so that both
 *    catalogs' radios can vote on it.
 *
 * 2. MERGE. The same recording arrives under different ids and titles, so
 *    candidates are grouped by cleaned title + duration (see lib/text.ts). A
 *    group remembers which seeds and which sources nominated it.
 *
 * 3. SCORE. A candidate earns `seedWeight × sourceWeight × rankDecay` for every
 *    nomination. Agreement multiplies it: a song that two sources, or two of
 *    your seeds, both point at is far likelier to fit than one nominated once.
 *    The listener's taste profile (artist affinity from plays/skips/likes,
 *    language share) then tilts the score, and a little noise keeps repeat
 *    requests from returning an identical list.
 *
 * 4. DIVERSIFY. Greedy re-rank with a per-artist and per-album penalty, so the
 *    result isn't six Arijit Singh songs in a row.
 *
 * 5. RESOLVE. Winners that only exist as YouTube Music ids are matched to
 *    JioSaavn (in parallel) so they play instantly; unmatched ones are kept
 *    only when the local yt-dlp binary is there to play them.
 */

type Source = "ytm-radio" | "saavn-radio" | "saavn-reco";

const SOURCE_WEIGHT: Record<Source, number> = {
  "ytm-radio": 1.0,
  "saavn-radio": 1.0,
  "saavn-reco": 0.4,
};

/** Later entries in a radio are less related than earlier ones. */
const rankDecay = (rank: number) => 1 / (1 + rank * 0.07);

interface Hit {
  song: Song;
  source: Source;
  rank: number;
}

export interface Candidate {
  song: Song;
  key: string;
  /** seed index → accumulated score from that seed. */
  bySeed: Map<number, number>;
  sources: Set<Source>;
}

/** Titles we never recommend unless the listener's own seed is one. */
const JUNK_WORDS = new Set([
  "karaoke", "instrumental", "ringtone", "slowed", "reverb", "sped", "lofi",
  "8d", "mashup", "jukebox", "nonstop",
]);

const isSaavnSeed = (s: SeedInput) => !s.source || s.source === "jiosaavn";

/* ───────────────────────── candidate generation ───────────────────────── */

async function saavnStation(pid: string, k: number): Promise<Song[]> {
  const station = await saavn.createStation([pid]);
  if (!station?.stationid) return [];
  const drawn = await saavn.stationSongs(station.stationid, k);
  if (!drawn) return [];
  const out: Song[] = [];
  for (const [slot, entry] of Object.entries(drawn)) {
    if (slot === "stationid" || !entry?.song) continue;
    out.push(normalizeSong(entry.song));
  }
  return out;
}

async function saavnReco(pid: string, language?: string): Promise<Song[]> {
  const res = await saavn.reco(pid, language || "hindi");
  if (!res) return [];
  const list = Object.values(res).find(Array.isArray) as Record<string, unknown>[] | undefined;
  return (list ?? []).map(normalizeSong);
}

async function gatherForSeed(seed: SeedInput): Promise<Hit[]> {
  const hits: Hit[] = [];
  const push = (songs: Song[], source: Source) =>
    songs.forEach((song, rank) => hits.push({ song, source, rank }));

  const jobs: Promise<void>[] = [];

  if (isSaavnSeed(seed)) {
    jobs.push(saavnStation(seed.id, 20).then((s) => push(s, "saavn-radio")));
    jobs.push(saavnReco(seed.id, seed.language).then((s) => push(s, "saavn-reco")));
    jobs.push(
      (async () => {
        const videoId = seed.youtubeId ?? (await resolveToYtm(seed));
        if (videoId) push((await ytmRadio(videoId)).tracks.slice(0, 40), "ytm-radio");
      })(),
    );
  } else if (seed.youtubeId) {
    jobs.push(ytmRadio(seed.youtubeId).then((w) => push(w.tracks.slice(0, 40), "ytm-radio")));
    jobs.push(
      (async () => {
        const twin = await resolveToSaavn(seed);
        if (twin) push(await saavnStation(twin.id, 20), "saavn-radio");
      })(),
    );
  }

  // One slow or failing source must not sink the seed.
  await Promise.all(jobs.map((j) => withTimeout(j, 9000, undefined)));
  return hits;
}

/* ───────────────────────────── merge ───────────────────────────── */

class Pool {
  private groups = new Map<string, Candidate[]>();

  add(hit: Hit, seedIdx: number, seedWeight: number) {
    const key = songKey(hit.song.name);
    if (!key || !hit.song.id) return;
    const gain = seedWeight * SOURCE_WEIGHT[hit.source] * rankDecay(hit.rank);

    const group = this.groups.get(key) ?? [];
    const twin = group.find(
      (c) =>
        !c.song.duration ||
        !hit.song.duration ||
        Math.abs(c.song.duration - hit.song.duration) <= 4,
    );
    if (!twin) {
      group.push({
        song: hit.song,
        key,
        bySeed: new Map([[seedIdx, gain]]),
        sources: new Set([hit.source]),
      });
      this.groups.set(key, group);
      return;
    }

    twin.bySeed.set(seedIdx, (twin.bySeed.get(seedIdx) ?? 0) + gain);
    twin.sources.add(hit.source);
    const language = twin.song.language || hit.song.language;
    // Keep the JioSaavn copy as the face of the group (it plays without
    // yt-dlp) but hold on to the YouTube id either way.
    const youtubeId = twin.song.youtubeId ?? hit.song.youtubeId;
    if (twin.song.source !== "jiosaavn" && hit.song.source === "jiosaavn") {
      twin.song = { ...hit.song, youtubeId, language: hit.song.language || language };
    } else if (youtubeId && !twin.song.youtubeId) {
      twin.song = { ...twin.song, youtubeId, language };
    } else if (!twin.song.language && language) {
      twin.song = { ...twin.song, language };
    }
  }

  all(): Candidate[] {
    return Array.from(this.groups.values()).flat();
  }
}

/* ───────────────────────────── scoring ───────────────────────────── */

interface ScoreContext {
  seeds: SeedInput[];
  profile?: TasteProfile;
  mode: RecMode;
  /** When set, only this seed's nominations count ("Because you played …"). */
  onlySeed?: number;
  /** Radio mode: the language of the song the station grew from. */
  anchorLanguage?: string;
}

/** Strongest opinion the listener holds about any artist on the track. */
function artistAffinity(song: Song, profile?: TasteProfile): number {
  if (!profile) return 0;
  let strongest = 0;
  for (const name of splitArtists(song.primaryArtists)) {
    const a = profile.artists[name];
    if (a !== undefined && Math.abs(a) > Math.abs(strongest)) strongest = a;
  }
  return strongest;
}

function score(c: Candidate, ctx: ScoreContext): number {
  let base = 0;
  let seedsHit = 0;
  for (const [idx, gain] of c.bySeed) {
    if (ctx.onlySeed !== undefined && idx !== ctx.onlySeed) continue;
    base += gain;
    seedsHit++;
  }
  if (base <= 0) return 0;

  // Agreement between independent sources / independent seeds.
  let s = base * (1 + 0.35 * (c.sources.size - 1)) * (1 + 0.2 * (seedsHit - 1));

  const affinity = artistAffinity(c.song, ctx.profile);
  if (ctx.mode === "discover") {
    // Discovery deliberately pushes away from artists already in rotation.
    if (affinity > 0.25) s *= 0.3;
    else if (affinity < 0) s *= 1 + 0.6 * affinity;
    else s *= 1.15;
  } else {
    s *= 1 + 0.45 * affinity;
  }

  const lang = c.song.language;
  if (lang) {
    const shares = ctx.profile?.languages ?? {};
    if (Object.keys(shares).length) s *= 0.75 + 0.5 * (shares[lang] ?? 0);
    // A radio should mostly stay in the language of the song that started it.
    if (ctx.mode === "radio" && ctx.anchorLanguage) {
      s *= lang === ctx.anchorLanguage ? 1.12 : 0.85;
    }
  }

  if (c.song.playCount) {
    s *= Math.min(1.18, 1 + 0.035 * Math.log10(1 + c.song.playCount / 1e5));
  }

  // ±10% noise so two requests with the same seeds don't return the same list.
  return s * (0.9 + Math.random() * 0.2);
}

/** The seed that contributed most to a candidate (index into the seed list). */
function topSeedIndex(c: Candidate): number {
  let best = -1;
  let bestGain = 0;
  for (const [idx, gain] of c.bySeed) {
    if (gain > bestGain) {
      bestGain = gain;
      best = idx;
    }
  }
  return best;
}

/**
 * Greedy re-rank: repeatedly take the best remaining candidate after
 * discounting what the list already has plenty of —
 *   - the same lead artist or album (variety),
 *   - the same lead artist twice in a row (flow),
 *   - and, when `seedShare` is given, songs owed to a seed that has already
 *     had its share. Without that last one a blended mix collapses into
 *     whichever seed has the densest neighbourhood, and a listener who is
 *     70% Hindi / 30% English would never see the English.
 */
function diversify(
  scored: { c: Candidate; s: number }[],
  take: number,
  seedShare?: number[],
): Candidate[] {
  const remaining = scored.filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 240);
  const picked: Candidate[] = [];
  const artistCount = new Map<string, number>();
  const albumCount = new Map<string, number>();
  const seedCount = new Map<number, number>();
  let lastArtist = "";

  const lead = (c: Candidate) => splitArtists(c.song.primaryArtists)[0] ?? "";
  const album = (c: Candidate) => (c.song.album?.name ?? "").toLowerCase();

  while (picked.length < take && remaining.length) {
    let bestIdx = 0;
    let bestVal = -1;
    for (let i = 0; i < remaining.length; i++) {
      const { c, s } = remaining[i];
      const a = lead(c);
      const al = album(c);
      let v = s * Math.pow(0.55, artistCount.get(a) ?? 0);
      if (al) v *= Math.pow(0.6, albumCount.get(al) ?? 0);
      if (a && a === lastArtist) v *= 0.5;
      if (seedShare) {
        const seed = topSeedIndex(c);
        const share = seedShare[seed] || 0.1;
        v *= Math.pow(0.9, (seedCount.get(seed) ?? 0) / share);
      }
      if (v > bestVal) {
        bestVal = v;
        bestIdx = i;
      }
    }
    const [{ c }] = remaining.splice(bestIdx, 1);
    picked.push(c);
    const a = lead(c);
    const al = album(c);
    artistCount.set(a, (artistCount.get(a) ?? 0) + 1);
    if (al) albumCount.set(al, (albumCount.get(al) ?? 0) + 1);
    const seed = topSeedIndex(c);
    seedCount.set(seed, (seedCount.get(seed) ?? 0) + 1);
    lastArtist = a;
  }
  return picked;
}

/* ───────────────────────────── resolve ───────────────────────────── */

/**
 * Resolves candidates to something the player can stream. Lookups are memoised
 * per candidate and capped at a few in flight, so callers can "warm" a batch up
 * front and then read results back in rank order without re-fetching.
 */
class Resolver {
  private memo = new Map<Candidate, Promise<Song | null>>();
  private active = 0;
  private waiting: (() => void)[] = [];
  private canPlayYt = hasYtDlp();

  private async slot<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= 10) await new Promise<void>((go) => this.waiting.push(go));
    this.active++;
    try {
      return await fn();
    } finally {
      this.active--;
      this.waiting.shift()?.();
    }
  }

  resolve(c: Candidate): Promise<Song | null> {
    let p = this.memo.get(c);
    if (!p) {
      p =
        !c.song.source || c.song.source === "jiosaavn"
          ? Promise.resolve(c.song)
          : this.slot(async () => {
              const twin = await withTimeout(resolveToSaavn(c.song), 5000, null);
              // No JioSaavn copy: keep it only if yt-dlp is there to play it.
              return twin ?? (this.canPlayYt ? c.song : null);
            });
      this.memo.set(c, p);
    }
    return p;
  }

  /** Start resolving without waiting. */
  warm(candidates: Candidate[]) {
    for (const c of candidates) void this.resolve(c);
  }
}

/**
 * Walk `ranked` in order and collect the first `limit` playable songs.
 * `taken` is shared across sections so no song is returned twice.
 */
async function collect(
  ranked: Candidate[],
  limit: number,
  taken: Set<string>,
  resolver: Resolver,
  annotate: (c: Candidate) => string | undefined,
  preferredLanguages?: ReadonlySet<string>,
): Promise<Song[]> {
  const out: Song[] = [];
  for (let from = 0; from < ranked.length && out.length < limit; from += limit) {
    // Resolve a window at a time: enough to fill the list in one pass when
    // most candidates are playable, without matching the whole long tail.
    const window = ranked.slice(from, from + limit).filter((c) => !taken.has(`k:${c.key}`));
    const songs = await Promise.all(window.map((c) => resolver.resolve(c)));
    for (let i = 0; i < window.length && out.length < limit; i++) {
      const song = songs[i];
      if (!song || taken.has(song.id)) continue;
      if (
        preferredLanguages &&
        (!song.language || !preferredLanguages.has(song.language.toLowerCase()))
      ) continue;
      taken.add(song.id);
      taken.add(`k:${window[i].key}`);
      out.push({ ...song, reason: annotate(window[i]) });
    }
  }
  return out;
}

/* ───────────────────────────── public API ───────────────────────────── */

/** Drop the `(From "Film")` decoration for display in a sentence. */
function shortTitle(name: string): string {
  return name.replace(/\s*[([]\s*(?:from|movie)\b[^)\]]*[)\]]/gi, "").trim() || name;
}

function normalizeSeeds(seeds: SeedInput[], max: number): SeedInput[] {
  const seen = new Set<string>();
  const out: SeedInput[] = [];
  for (const s of seeds) {
    if (!s?.id || !s.name || seen.has(s.id)) continue;
    if (!isSaavnSeed(s) && !s.youtubeId) continue;
    seen.add(s.id);
    out.push({ ...s, weight: Math.max(0.05, Math.min(1, s.weight || 0.5)) });
    if (out.length >= max) break;
  }
  return out;
}

async function buildPool(seeds: SeedInput[], req: RecRequest): Promise<Candidate[]> {
  const pool = new Pool();
  const perSeed = await Promise.all(seeds.map(gatherForSeed));
  perSeed.forEach((hits, idx) => hits.forEach((h) => pool.add(h, idx, seeds[idx].weight)));

  const excludeIds = new Set(req.excludeIds ?? []);
  const excludeKeys = new Set(req.excludeKeys ?? []);
  const preferredLanguages = new Set(req.preferredLanguages ?? []);
  for (const s of seeds) {
    excludeIds.add(s.id);
    excludeKeys.add(songKey(s.name));
  }
  // A seed that IS a lofi edit may be followed by lofi edits; otherwise not.
  const allowedJunk = new Set(seeds.flatMap((s) => tokens(s.name)).filter((t) => JUNK_WORDS.has(t)));

  return pool.all().filter((c) => {
    if (excludeIds.has(c.song.id) || excludeKeys.has(c.key)) return false;
    if (
      preferredLanguages.size > 0 &&
      (!c.song.language || !preferredLanguages.has(c.song.language.toLowerCase()))
    ) return false;
    const d = c.song.duration;
    // Under ~100s is almost always a teaser or a "1 min mix" cut.
    if (d && (d < 100 || d > 15 * 60)) return false;
    return !tokens(c.song.name).some((t) => JUNK_WORDS.has(t) && !allowedJunk.has(t));
  });
}

const topSeedOf = (c: Candidate, seeds: SeedInput[]): SeedInput | undefined =>
  seeds[topSeedIndex(c)];

/** Each seed's share of the total seed weight — the mix it is "owed". */
function seedShares(seeds: SeedInput[]): number[] {
  const total = seeds.reduce((sum, s) => sum + s.weight, 0) || 1;
  return seeds.map((s) => s.weight / total);
}

/** A single ranked list — used for autoplay and "start radio". */
export async function recommend(req: RecRequest): Promise<Song[]> {
  const mode = req.mode ?? "radio";
  const limit = Math.max(5, Math.min(50, req.limit ?? 25));
  const seeds = normalizeSeeds(req.seeds, mode === "radio" ? 4 : 6);
  if (!seeds.length) return [];

  const pool = await buildPool(seeds, req);
  const preferredLanguages = req.preferredLanguages?.length
    ? new Set(req.preferredLanguages)
    : undefined;
  const ctx: ScoreContext = {
    seeds,
    profile: req.profile,
    mode,
    anchorLanguage: seeds[0].language,
  };
  const ranked = diversify(
    pool.map((c) => ({ c, s: score(c, ctx) })),
    limit * 3,
    // A radio is about its first seed; only blends balance across seeds.
    mode === "radio" ? undefined : seedShares(seeds),
  );
  return collect(ranked, limit, new Set(), new Resolver(), (c) => {
    const seed = topSeedOf(c, seeds);
    if (!seed) return undefined;
    return mode === "radio"
      ? `Like ${shortTitle(seed.name)}`
      : `Because you played ${shortTitle(seed.name)}`;
  }, preferredLanguages);
}

/**
 * Home feed. Candidates are generated ONCE for all seeds, then cut three ways:
 * a blended mix, a "because you played X" rail per strong seed, and a
 * discovery rail of artists the listener hasn't played.
 */
export async function recommendHome(req: RecRequest): Promise<RecSection[]> {
  const seeds = normalizeSeeds(req.seeds, 6);
  if (!seeds.length) return [];

  const pool = await buildPool(seeds, req);
  if (!pool.length) return [];
  const preferredLanguages = req.preferredLanguages?.length
    ? new Set(req.preferredLanguages)
    : undefined;

  const shares = seedShares(seeds);
  const rank = (ctx: ScoreContext, balanced: boolean) =>
    diversify(
      pool.map((c) => ({ c, s: score(c, ctx) })),
      90,
      balanced ? shares : undefined,
    );

  const base = { seeds, profile: req.profile };
  const mixRanked = rank({ ...base, mode: "mix" }, true);
  const strongest = seeds
    .map((seed, idx) => ({ seed, idx }))
    .sort((a, b) => b.seed.weight - a.seed.weight)
    .slice(0, 2);
  const becauseRanked = strongest.map(({ seed, idx }) =>
    rank({ ...base, mode: "radio", onlySeed: idx, anchorLanguage: seed.language }, false),
  );
  const discoverRanked = rank({ ...base, mode: "discover" }, true);

  // Start every lookup the sections are likely to need, all at once.
  const resolver = new Resolver();
  resolver.warm(mixRanked.slice(0, 24));
  becauseRanked.forEach((r) => resolver.warm(r.slice(0, 20)));
  resolver.warm(discoverRanked.slice(0, 20));

  const taken = new Set<string>();
  const sections: RecSection[] = [];

  const mix = await collect(mixRanked, 20, taken, resolver, (c) => {
    const seed = topSeedOf(c, seeds);
    return seed ? `Because you played ${shortTitle(seed.name)}` : undefined;
  }, preferredLanguages);
  if (mix.length >= 4) {
    sections.push({
      id: "mix",
      kind: "mix",
      title: "Your mix",
      subtitle: "Blended from everything you've had on repeat",
      songs: mix,
    });
  }

  for (let i = 0; i < strongest.length; i++) {
    const { seed } = strongest[i];
    const songs = await collect(
      becauseRanked[i],
      12,
      taken,
      resolver,
      () => undefined,
      preferredLanguages,
    );
    if (songs.length >= 5) {
      sections.push({
        id: `because-${seed.id}`,
        kind: "because",
        title: `Because you played ${shortTitle(seed.name)}`,
        subtitle: seed.primaryArtists,
        songs,
      });
    }
  }

  const discover = await collect(discoverRanked, 12, taken, resolver, (c) => {
    const seed = topSeedOf(c, seeds);
    const artist = seed ? splitArtists(seed.primaryArtists)[0] : undefined;
    return artist ? `Fans of ${titleCase(artist)} play this` : undefined;
  }, preferredLanguages);
  if (discover.length >= 5) {
    sections.push({
      id: "discover",
      kind: "discover",
      title: "Discover",
      subtitle: "Artists you haven't played yet, close to what you like",
      songs: discover,
    });
  }

  return sections;
}

function titleCase(s: string): string {
  return s.replace(/(^|\s)\p{L}/gu, (ch) => ch.toUpperCase());
}
