import { saavn } from "@/lib/saavn";
import {
  normalizeAlbum,
  normalizeArtistDetail,
  normalizePlaylist,
  normalizeSong,
} from "@/lib/normalize";
import { songKey } from "@/lib/text";
import type { Album, ArtistDetail, HomeData, Playlist, Song } from "@/lib/types";

/**
 * JioSaavn lookups shared by the pages and the /api routes.
 *
 * Pages call these directly. They must not fetch this app's own /api routes:
 * that costs a second server request, and on a host that puts a login in front
 * of a deployment (Vercel's deployment protection) the server-side request is
 * turned away and the page renders as "not found".
 *
 * Every loader resolves to null when JioSaavn has nothing for the id.
 */

type Raw = Record<string, unknown>;

const KNOWN_LANGS = new Set([
  "hindi", "english", "punjabi", "telugu", "tamil", "kannada", "malayalam",
  "marathi", "gujarati", "bengali", "bhojpuri", "haryanvi", "rajasthani",
  "odia", "assamese", "urdu",
]);

export const DEFAULT_HOME_LANGS = ["hindi", "telugu", "english"];

/** "hindi, Telugu,xx" → ["hindi", "telugu"]; falls back to the default languages. */
export function parseHomeLangs(value: string | null | undefined): string[] {
  const requested = (value ?? "")
    .split(",")
    .map((l) => l.trim().toLowerCase())
    .filter((l) => KNOWN_LANGS.has(l))
    .slice(0, 4);
  return requested.length ? requested : DEFAULT_HOME_LANGS;
}

/** Take from each list in turn so no one language owns the top of the rail. */
function interleave<T>(lists: T[][]): T[] {
  const out: T[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest; i++) {
    for (const list of lists) if (i < list.length) out.push(list[i]);
  }
  return out;
}

function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const k = key(item);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Charts-driven half of the Home page (the personalised half comes from
 * /api/recommend/home). Trending is fetched per language and interleaved.
 */
export async function loadHome(langs: string[] = DEFAULT_HOME_LANGS): Promise<HomeData> {
  const allowedLanguages = new Set(langs.map((language) => language.toLowerCase()));
  const [songLists, albumLists, chartsRaw, launch] = await Promise.all([
    Promise.all(langs.map((l) => saavn.trending("song", l))),
    Promise.all(langs.map((l) => saavn.trending("album", l))),
    saavn.topCharts(langs),
    saavn.launch(langs),
  ]);

  // JioSaavn's feeds mix /album/<slug> and /song/<slug> entries under the
  // same type label; only real albums / playlists can be opened.
  const isAlbum = (a: Album) => !!a.id && !!a.name && (!a.url || a.url.includes("/album/"));
  const isPlaylist = (p: Playlist) =>
    !!p.id && !!p.name && (!p.url || p.url.includes("/featured/") || p.url.includes("/playlist/"));
  const isSong = (s: Song) => !!s.id && !!s.name && s.downloadUrls.length > 0;
  const matchesLanguage = (s: { language?: string }) =>
    !!s.language && allowedLanguages.has(s.language.toLowerCase());
  const ofType = (list: unknown, type: string): Raw[] =>
    (Array.isArray(list) ? (list as Raw[]) : []).filter((x) => x?.type === type);

  const trendingSongs = uniqueBy(
    interleave(
      songLists.map((l) =>
        ofType(l, "song").map(normalizeSong).filter((song) => isSong(song) && matchesLanguage(song)),
      ),
    ),
    (s) => songKey(s.name),
  ).slice(0, 30);

  const trendingAlbums = uniqueBy(
    interleave(albumLists.map((l) => ofType(l, "album").map(normalizeAlbum).filter(isAlbum))),
    (a) => a.id,
  ).slice(0, 18);

  const charts = uniqueBy(
    ofType(chartsRaw, "playlist").map(normalizePlaylist).filter(isPlaylist),
    (p) => p.id,
  ).slice(0, 14);

  const playlists = uniqueBy(
    ofType(launch?.top_playlists, "playlist").map(normalizePlaylist).filter(isPlaylist),
    (p) => p.id,
  ).slice(0, 14);

  const newAlbums = uniqueBy(
    ofType(launch?.new_albums, "album").map(normalizeAlbum).filter(isAlbum),
    (a) => a.id,
  ).slice(0, 18);

  // Summary entries: no media URL yet — the player hydrates them on play.
  const newSongs = uniqueBy(
    ofType(launch?.new_albums, "song")
      .map(normalizeSong)
      .filter((s) => !!s.id && !!s.name && matchesLanguage(s)),
    (s) => songKey(s.name),
  ).slice(0, 18);

  return {
    trending: { songs: trendingSongs, albums: trendingAlbums },
    newAlbums,
    newSongs,
    charts,
    playlists,
  };
}

/** True when JioSaavn answered with nothing at all (it was unreachable or blocked). */
export function isEmptyHome(data: HomeData): boolean {
  return (
    data.trending.songs.length === 0 &&
    data.trending.albums.length === 0 &&
    data.charts.length === 0 &&
    data.playlists.length === 0 &&
    data.newAlbums.length === 0
  );
}

export async function loadAlbum(id: string): Promise<Album | null> {
  const raw = (await saavn.album(id)) as Raw | null;
  if (!raw || !raw.id) return null;
  return normalizeAlbum(raw);
}

export async function loadArtist(id: string): Promise<ArtistDetail | null> {
  // Numeric id first (artist.getArtistPageDetails): that's what autocomplete
  // and song.artistMap give us, and the only endpoint with full artist data.
  let raw: Raw | null = null;
  if (/^\d+$/.test(id)) raw = (await saavn.artistById(id)) as Raw | null;
  // Fallback: slug via webapi.get (rarely works for artists; kept for old URLs).
  if (!raw || !raw.name) {
    const bySlug = (await saavn.artist(id)) as Raw | null;
    if (bySlug && bySlug.name) raw = bySlug;
  }
  if (!raw || !raw.name) return null;
  return normalizeArtistDetail(raw);
}

export async function loadPlaylist(id: string): Promise<Playlist | null> {
  // Slug first (works for /featured/<slug> playlists). Fall back to the numeric
  // listid for autocomplete-shaped entries whose url is empty.
  let raw = (await saavn.playlist(id)) as Raw | null;
  if ((!raw || !raw.id || !raw.title) && /^\d+$/.test(id)) {
    const byId = (await saavn.playlistById(id)) as Raw | null;
    if (byId && byId.title) raw = byId;
  }
  if (!raw || !raw.title) return null;
  return normalizePlaylist(raw);
}

export async function loadSong(id: string): Promise<Song | null> {
  // song.getDetails first (works for short ids like w_RKY1SK).
  let raw = (await saavn.song(id)) as Raw | null;
  let list = (raw?.songs as Raw[]) ?? [];
  // Otherwise the id may be a perma_url slug (e.g. Bzc5ei0BZHg): webapi.get?type=song.
  if (!list.length) {
    raw = (await saavn.songBySlug(id)) as Raw | null;
    list = (raw?.songs as Raw[]) ?? [];
  }
  if (!list.length) return null;
  return normalizeSong(list[0]);
}
