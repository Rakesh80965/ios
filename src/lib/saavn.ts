import CryptoJS from "crypto-js";

const BASE = "https://www.jiosaavn.com/api.php";
const COMMON = {
  ctx: "web6dot0",
  api_version: "4",
  _format: "json",
  _marker: "0",
  includeMetaTags: "0",
};
const DES_KEY = "38346591";

interface CallOptions {
  /** API context. "web6dot0" is the website; "android" unlocks radio + reco. */
  ctx?: string;
  /** Content languages, sent as the `L` cookie. Drives trending / launch data. */
  langs?: string[];
  /** Seconds to cache in Next's data cache, or false to always hit upstream. */
  revalidate?: number | false;
}

async function call<T = unknown>(
  params: Record<string, string>,
  opts: CallOptions = {},
): Promise<T | null> {
  const url = new URL(BASE);
  const common = opts.ctx ? { ...COMMON, ctx: opts.ctx } : COMMON;
  for (const [k, v] of Object.entries({ ...common, ...params })) {
    url.searchParams.set(k, v);
  }
  const langs = (opts.langs?.length ? opts.langs : ["hindi", "english"]).join("%2C");
  const revalidate = opts.revalidate ?? 300;
  try {
    const res = await fetch(url.toString(), {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        Accept: "application/json",
        Cookie: `L=${langs}; gdpr_acceptance=true; DL=english`,
      },
      ...(revalidate === false ? { cache: "no-store" as const } : { next: { revalidate } }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    return parseLoose<T>(await res.text());
  } catch {
    return null;
  }
}

/**
 * JioSaavn sometimes wraps its JSON in stray PHP notices, so we parse from the
 * first bracket to the matching last one. Responses can be objects OR arrays
 * (content.getTrending, content.getCharts and reco.* return bare arrays).
 */
function parseLoose<T>(text: string): T | null {
  if (!text || text === "null") return null;
  const firstObj = text.indexOf("{");
  const firstArr = text.indexOf("[");
  if (firstObj === -1 && firstArr === -1) return null;
  const isArray = firstArr !== -1 && (firstObj === -1 || firstArr < firstObj);
  const start = isArray ? firstArr : firstObj;
  const end = text.lastIndexOf(isArray ? "]" : "}");
  if (end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

export function decryptMediaUrl(encrypted: string): string {
  if (!encrypted) return "";
  const key = CryptoJS.enc.Utf8.parse(DES_KEY);
  const decrypted = CryptoJS.DES.decrypt(
    { ciphertext: CryptoJS.enc.Base64.parse(encrypted) } as CryptoJS.lib.CipherParams,
    key,
    { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.Pkcs7 },
  );
  return decrypted.toString(CryptoJS.enc.Utf8);
}

/** Convert a decrypted 96kbps URL into multiple bitrate variants. */
export function expandQualities(decryptedUrl: string): { quality: string; url: string }[] {
  if (!decryptedUrl) return [];
  const https = decryptedUrl.replace("http://", "https://");
  // JioSaavn paths look like .../<hash>_96.mp4 — we swap the bitrate suffix.
  // The CDN serves whichever bitrate the path requests.
  const variants = ["12", "48", "96", "160", "320"];
  return variants.map((q) => ({
    quality: `${q}kbps`,
    url: https.replace(/_(?:12|48|96|160|320)\.mp4/i, `_${q}.mp4`),
  }));
}

export const saavn = {
  search: (q: string) =>
    call<Record<string, unknown>>({ __call: "autocomplete.get", query: q, cc: "in" }),

  searchSongs: (q: string, page = 0, n = 30) =>
    call<Record<string, unknown>>({ __call: "search.getResults", q, p: String(page), n: String(n) }),

  searchAlbums: (q: string, page = 0, n = 30) =>
    call<Record<string, unknown>>({ __call: "search.getAlbumResults", q, p: String(page), n: String(n) }),

  searchArtists: (q: string, page = 0, n = 30) =>
    call<Record<string, unknown>>({ __call: "search.getArtistResults", q, p: String(page), n: String(n) }),

  searchPlaylists: (q: string, page = 0, n = 30) =>
    call<Record<string, unknown>>({ __call: "search.getPlaylistResults", q, p: String(page), n: String(n) }),

  album: (token: string) =>
    call<Record<string, unknown>>({ __call: "webapi.get", token, type: "album" }),

  playlist: (token: string) =>
    call<Record<string, unknown>>({ __call: "webapi.get", token, type: "playlist", p: "1", n: "200" }),

  artist: (token: string) =>
    call<Record<string, unknown>>({ __call: "webapi.get", token, type: "artist", p: "1", n_song: "50", n_album: "50" }),

  /** Look up an artist by NUMERIC id (e.g. 459320 = Arijit Singh).
   *  Autocomplete and song.artistMap give us numeric ids — webapi.get doesn't
   *  work for them, but this endpoint does. */
  artistById: (artistId: string) =>
    call<Record<string, unknown>>({
      __call: "artist.getArtistPageDetails",
      artistId,
      n_song: "50",
      n_album: "50",
    }),

  /** Look up a playlist by NUMERIC listid. */
  playlistById: (listid: string) =>
    call<Record<string, unknown>>({
      __call: "playlist.getDetails",
      listid,
      p: "1",
      n: "200",
    }),

  song: (pids: string) => call<Record<string, unknown>>({ __call: "song.getDetails", pids }),

  /** Look up a song by perma_url slug (e.g. Bzc5ei0BZHg). Different from `song(pids)`
   *  which takes the numeric/short song id (e.g. w_RKY1SK). */
  songBySlug: (token: string) =>
    call<Record<string, unknown>>({ __call: "webapi.get", token, type: "song" }),

  lyrics: (lyrics_id: string) =>
    call<Record<string, unknown>>({ __call: "lyrics.getLyrics", lyrics_id }),

  launch: (langs?: string[]) =>
    call<Record<string, unknown>>({ __call: "webapi.getLaunchData" }, { langs }),

  /** Returns a bare array of songs / albums / playlists. */
  trending: (entity_type: "song" | "album" | "playlist" = "song", entity_language = "hindi") =>
    call<Record<string, unknown>[]>(
      { __call: "content.getTrending", entity_type, entity_language },
      { langs: [entity_language], revalidate: 900 },
    ),

  topAlbums: (language = "hindi", page = "1", n = "20") =>
    call<Record<string, unknown>>({ __call: "content.getAlbums", language, p: page, n }),

  /** Returns a bare array of chart playlists. */
  topCharts: (langs?: string[]) =>
    call<Record<string, unknown>[]>({ __call: "content.getCharts" }, { langs, revalidate: 1800 }),

  /* ── Recommendation endpoints. These only answer under ctx=android. ── */

  /**
   * "More like this" for one song. Leans heavily on the same album / film, so
   * the recommender treats it as a weak signal next to the radio endpoints.
   * Response is keyed by the pid: `{ "<pid>": [song, …] }`.
   */
  reco: (pid: string, language = "hindi") =>
    call<Record<string, Record<string, unknown>[]>>(
      { __call: "reco.getreco", pid, language },
      { ctx: "android", revalidate: 1800 },
    ),

  /**
   * Create a radio station seeded by one or more song ids. Returns
   * `{ stationid }`, which `stationSongs` then draws from.
   */
  createStation: (pids: string[]) =>
    call<{ stationid?: string }>(
      {
        __call: "webradio.createEntityStation",
        entity_id: JSON.stringify(pids),
        entity_type: "queue",
      },
      { ctx: "android", revalidate: 1800 },
    ),

  /**
   * Draw `k` songs from a station. Shaped `{ "0": { song }, "1": { song }, … }`.
   * Never cached — every draw should be a fresh shuffle of the station.
   */
  stationSongs: (stationid: string, k = 20) =>
    call<Record<string, { song?: Record<string, unknown> }>>(
      { __call: "webradio.getSong", stationid, k: String(k) },
      { ctx: "android", revalidate: false },
    ),
};
