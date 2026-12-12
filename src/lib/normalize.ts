import type {
  Album,
  Artist,
  ArtistDetail,
  Lyrics,
  Playlist,
  SearchAllResults,
  Song,
} from "./types";
import { decryptMediaUrl, expandQualities } from "./saavn";
import { decodeHtml, upscaleImage } from "./utils";

type Raw = Record<string, unknown>;
const get = (o: Raw | undefined, k: string): unknown => (o ? o[k] : undefined);
const str = (v: unknown): string => (v == null ? "" : String(v));
const num = (v: unknown): number => {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
};

/**
 * Extract the JioSaavn URL slug from a perma_url.
 * The slug is what `webapi.get?token=` expects — NOT the numeric album/playlist id.
 * Example: https://www.jiosaavn.com/album/dhurandhar/ft4MGKjYem0_  -> "ft4MGKjYem0_"
 */
function slugFromUrl(url: string): string {
  if (!url) return "";
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    return parts[parts.length - 1] ?? "";
  } catch {
    const parts = url.split("/").filter(Boolean);
    return parts[parts.length - 1] ?? "";
  }
}

/** Prefer the URL slug from perma_url; fall back to raw.id if no perma_url. */
function pickId(raw: Raw): string {
  const slug = slugFromUrl(str(raw.perma_url ?? raw.url));
  return slug || str(raw.id);
}

function normalizeArtists(more: Raw | undefined): Artist[] {
  if (!more) return [];
  const map = get(more, "artistMap") as Raw | undefined;
  const all = (get(map, "artists") as Raw[] | undefined) ?? [];
  if (Array.isArray(all) && all.length) {
    return all.map((a) => ({
      id: str(a.id),
      name: decodeHtml(str(a.name)),
      image: upscaleImage(str(a.image)),
      role: str(a.role),
    }));
  }
  // Fall back to primary_artists string -> single Artist[]
  const names = str(get(more, "primary_artists"))
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean);
  return names.map((n) => ({ id: "", name: decodeHtml(n) }));
}

/**
 * Display string for a song's main artists.
 *
 * `artistMap.primary_artists` is the only field present under every API
 * context. `subtitle` is the fallback, but on the web context it reads
 * "Artist A, Artist B - Album", so the album suffix has to come off.
 */
function primaryArtistNames(raw: Raw, more: Raw): string {
  const map = get(more, "artistMap") as Raw | undefined;
  const primary = get(map, "primary_artists");
  if (Array.isArray(primary) && primary.length) {
    const names = (primary as Raw[]).map((a) => decodeHtml(str(a.name))).filter(Boolean);
    if (names.length) return names.join(", ");
  }
  const explicit = str(more.primary_artists);
  if (explicit) return decodeHtml(explicit);
  const subtitle = decodeHtml(str(raw.subtitle));
  const album = decodeHtml(str(more.album));
  if (album && subtitle.endsWith(` - ${album}`)) {
    return subtitle.slice(0, -(album.length + 3));
  }
  return subtitle;
}

export function normalizeSong(raw: Raw): Song {
  const more = (raw.more_info as Raw) ?? {};
  const encrypted = str(more.encrypted_media_url);
  const decrypted = encrypted ? decryptMediaUrl(encrypted) : "";
  const qualities = expandQualities(decrypted);
  const image = upscaleImage(str(raw.image));
  // album.id must be the URL slug (from album_url), NOT the numeric album_id —
  // webapi.get?type=album only accepts slugs.
  const albumSlug = slugFromUrl(str(more.album_url));
  return {
    id: str(raw.id),
    name: decodeHtml(str(raw.title)),
    album: { id: albumSlug || str(more.album_id), name: decodeHtml(str(more.album)) },
    duration: num(more.duration),
    image,
    imageLow: str(raw.image),
    artists: normalizeArtists(more),
    primaryArtists: primaryArtistNames(raw, more),
    language: str(raw.language),
    year: str(raw.year),
    playCount: num(raw.play_count),
    hasLyrics: str(more.has_lyrics) === "true",
    downloadUrls: qualities.map((q) => ({ quality: q.quality as Song["downloadUrls"][number]["quality"], url: q.url })),
    url: str(raw.perma_url),
    source: "jiosaavn",
  };
}

export function normalizeAlbum(raw: Raw): Album {
  const more = (raw.more_info as Raw) ?? {};
  const list = (raw.list as Raw[] | undefined) ?? [];
  const songs = Array.isArray(list) ? list.map(normalizeSong) : [];
  return {
    id: pickId(raw),
    name: decodeHtml(str(raw.title)),
    image: upscaleImage(str(raw.image)),
    imageLow: str(raw.image),
    language: str(raw.language),
    year: str(raw.year),
    primaryArtists: decodeHtml(str(raw.subtitle ?? more.music)),
    artists: normalizeArtists(more),
    songCount: num(raw.list_count) || songs.length,
    songs,
    url: str(raw.perma_url),
  };
}

export function normalizePlaylist(raw: Raw): Playlist {
  const more = (raw.more_info as Raw) ?? {};
  const list = (raw.list as Raw[] | undefined) ?? [];
  const songs = Array.isArray(list) ? list.map(normalizeSong) : [];
  return {
    id: pickId(raw),
    name: decodeHtml(str(raw.title)),
    image: upscaleImage(str(raw.image)),
    imageLow: str(raw.image),
    language: str(raw.language),
    subtitle: decodeHtml(str(raw.subtitle ?? more.subtitle)),
    songCount: num(raw.list_count) || songs.length,
    songs,
    followerCount: num(more.follower_count ?? more.fan_count),
    url: str(raw.perma_url),
  };
}

export function normalizeArtistCard(raw: Raw): ArtistDetail {
  // Artists use NUMERIC ids (e.g. 459320). We hit artist.getArtistPageDetails
  // with that id directly — slugs don't work for artists on JioSaavn.
  return {
    id: str(raw.id ?? raw.artistid),
    name: decodeHtml(str(raw.name ?? raw.title)),
    image: upscaleImage(str(raw.image)),
    followerCount: num(raw.follower_count ?? raw.fan_count),
    url: str(raw.perma_url ?? raw.url),
  };
}

export function normalizeArtistDetail(raw: Raw): ArtistDetail {
  // Handle BOTH response shapes:
  // 1. webapi.get?type=artist — has topSongs / topAlbums arrays
  // 2. artist.getArtistPageDetails — has topSongs.songs / topAlbums.albums
  const ts = raw.topSongs as Raw | Raw[] | undefined;
  const ta = raw.topAlbums as Raw | Raw[] | undefined;
  const topSongsRaw: Raw[] = Array.isArray(ts)
    ? ts
    : (((ts as Raw)?.songs as Raw[]) ?? []);
  const topAlbumsRaw: Raw[] = Array.isArray(ta)
    ? ta
    : (((ta as Raw)?.albums as Raw[]) ?? []);
  const topSongs = topSongsRaw.map(normalizeSong);
  const topAlbums = topAlbumsRaw.map(normalizeAlbum);
  return {
    id: str(raw.artistId ?? raw.id),
    name: decodeHtml(str(raw.name)),
    image: upscaleImage(str(raw.image)),
    followerCount: num(raw.follower_count ?? raw.fan_count),
    bio: str(((raw.bio as Raw[] | undefined) ?? [{}])[0]?.text),
    topSongs,
    topAlbums,
    url: str(raw.urls && (raw.urls as Raw).overview),
  };
}

export function normalizeAutocomplete(raw: Raw): SearchAllResults {
  const out: SearchAllResults = { songs: [], albums: [], artists: [], playlists: [] };

  const songs = (get(raw, "songs") as Raw) ?? {};
  const songData = (songs.data as Raw[]) ?? [];
  out.songs = songData.map((s) => ({
    id: str(s.id),
    name: decodeHtml(str(s.title)),
    album: { id: str((s.more_info as Raw)?.album_id), name: decodeHtml(str((s.more_info as Raw)?.album)) },
    duration: 0,
    image: upscaleImage(str(s.image)),
    imageLow: str(s.image),
    artists: [],
    primaryArtists: decodeHtml(str((s.more_info as Raw)?.primary_artists ?? s.description)),
    downloadUrls: [],
    url: str(s.url),
  }));

  const albums = (get(raw, "albums") as Raw) ?? {};
  const albumData = (albums.data as Raw[]) ?? [];
  out.albums = albumData.map((a) => ({
    id: slugFromUrl(str(a.url ?? a.perma_url)) || str(a.id),
    name: decodeHtml(str(a.title)),
    image: upscaleImage(str(a.image)),
    primaryArtists: decodeHtml(str((a.more_info as Raw)?.music ?? a.description)),
    artists: [],
    year: str((a.more_info as Raw)?.year),
    songCount: 0,
    url: str(a.url),
  }));

  const artists = (get(raw, "artists") as Raw) ?? {};
  const artistData = (artists.data as Raw[]) ?? [];
  // Artists: use numeric id — slug-based lookups don't work for artists.
  out.artists = artistData.map((a) => ({
    id: str(a.id),
    name: decodeHtml(str(a.title)),
    image: upscaleImage(str(a.image)),
    url: str(a.url),
  }));

  const playlists = (get(raw, "playlists") as Raw) ?? {};
  const playlistData = (playlists.data as Raw[]) ?? [];
  out.playlists = playlistData.map((p) => ({
    // Playlists: prefer slug from perma_url when present; fall back to numeric
    // listid. /api/playlist tries both.
    id: slugFromUrl(str(p.url ?? p.perma_url)) || str(p.id),
    name: decodeHtml(str(p.title)),
    image: upscaleImage(str(p.image)),
    subtitle: decodeHtml(str(p.description)),
    songCount: 0,
    url: str(p.url),
  }));

  const top = (get(raw, "topquery") as Raw) ?? {};
  const topData = (top.data as Raw[]) ?? [];
  if (topData[0]) {
    const t = topData[0];
    // Type-specific id: artists need numeric, others prefer slug-from-url.
    const id =
      t.type === "artist"
        ? str(t.id)
        : slugFromUrl(str(t.url ?? t.perma_url)) || str(t.id);
    out.topQuery = {
      type: str(t.type),
      id,
      name: decodeHtml(str(t.title)),
      image: upscaleImage(str(t.image)),
    };
  }
  return out;
}

export function normalizeLyrics(raw: Raw): Lyrics {
  const lyricsText = decodeHtml(str(raw.lyrics));
  // JioSaavn returns plain text with <br> separators, NOT timestamped LRC.
  // We treat each non-empty line as a static (un-synced) line.
  const lines = lyricsText
    .split(/<br\s*\/?>|\n/g)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((text, i) => ({ time: i, text }));
  return {
    hasSync: false,
    lines,
    plain: lyricsText.replace(/<br\s*\/?>/g, "\n"),
    copyright: str(raw.lyrics_copyright),
    provider: "jiosaavn",
  };
}
