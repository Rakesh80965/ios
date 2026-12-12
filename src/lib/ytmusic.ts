import type { Lyrics, Song } from "@/lib/types";
import { TtlCache } from "@/lib/cache";

/**
 * YouTube Music client, built on the same InnerTube JSON API the
 * music.youtube.com web app talks to. No key or login is needed for search,
 * radio ("Up next"), lyrics or suggestions.
 *
 * What we take from it:
 *  - search        → real song entries (title / artists / album / duration),
 *                    much cleaner than scraping YouTube video search
 *  - radio         → the "Up next" automix for a track: ~50 related songs from
 *                    YouTube's own recommender. This is the backbone of
 *                    `lib/recommend.ts`.
 *  - lyrics        → plain-text fallback when no synced lyrics exist
 *  - suggestions   → search-as-you-type completions
 *
 * Audio is NOT fetched here. A YouTube Music track is just a videoId, and
 * `/api/youtube/stream` resolves that through the local yt-dlp binary.
 *
 * Response shapes are undocumented and deeply nested, so every accessor below
 * is defensive: a shape change should yield an empty list, never a crash.
 */

const BASE = "https://music.youtube.com/youtubei/v1";
const CLIENT = {
  clientName: "WEB_REMIX",
  clientVersion: "1.20250101.01.00",
  hl: "en",
  gl: "IN",
};
/** `params` value that restricts search to the "Songs" shelf. */
const SONGS_FILTER = "EgWKAQIIAWoMEAMQBBAJEA4QChAF";

type Json = Record<string, unknown>;

const responseCache = new TtlCache<Json>(20 * 60 * 1000, 300);

async function innertube(endpoint: string, body: Json, cacheKey?: string): Promise<Json | null> {
  if (cacheKey) {
    const hit = responseCache.get(cacheKey);
    if (hit) return hit;
  }
  try {
    const res = await fetch(`${BASE}/${endpoint}?prettyPrint=false`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        Origin: "https://music.youtube.com",
        Referer: "https://music.youtube.com/",
      },
      body: JSON.stringify({ context: { client: CLIENT }, ...body }),
      cache: "no-store",
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as Json;
    if (cacheKey) responseCache.set(cacheKey, json);
    return json;
  } catch {
    return null;
  }
}

/* ───────────────────────── tiny safe accessors ───────────────────────── */

/** Walk a path of keys / indexes; undefined on any miss. */
function dig(obj: unknown, ...path: (string | number)[]): unknown {
  let cur: unknown = obj;
  for (const key of path) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string | number, unknown>)[key];
  }
  return cur;
}
const arr = (v: unknown): Json[] => (Array.isArray(v) ? (v as Json[]) : []);
const text = (v: unknown): string => (typeof v === "string" ? v : "");

interface Run {
  text: string;
  pageType: string;
}

function readRuns(v: unknown): Run[] {
  return arr(v).map((r) => ({
    text: text(r.text),
    pageType: text(
      dig(
        r,
        "navigationEndpoint",
        "browseEndpoint",
        "browseEndpointContextSupportedConfigs",
        "browseEndpointContextMusicConfig",
        "pageType",
      ),
    ),
  }));
}

function parseDuration(s: string): number {
  if (!/^\d+(?::\d{2}){1,2}$/.test(s)) return 0;
  return s.split(":").reduce((acc, part) => acc * 60 + parseInt(part, 10), 0);
}

function parsePlays(s: string): number | undefined {
  const m = /([\d.]+)\s*([KMB])?/i.exec(s);
  if (!m) return undefined;
  const mult = { K: 1e3, M: 1e6, B: 1e9 }[(m[2] ?? "").toUpperCase() as "K" | "M" | "B"] ?? 1;
  const n = parseFloat(m[1]) * mult;
  return Number.isFinite(n) ? Math.round(n) : undefined;
}

/**
 * A byline is one flat run list — `A, B & C • Album • 2025` — where " • "
 * separates the fields and the artist field is itself comma/ampersand joined.
 */
function parseByline(runs: Run[]) {
  const groups: Run[][] = [[]];
  for (const r of runs) {
    if (r.text.trim() === "•") groups.push([]);
    else groups[groups.length - 1].push(r);
  }
  const isSeparator = (t: string) => /^\s*(?:,|&|and)\s*$/i.test(t);
  const artists = groups[0]
    .filter((r) => !isSeparator(r.text) && r.text.trim())
    .map((r) => r.text.trim());

  let album = "";
  let year = "";
  let duration = 0;
  for (const g of groups.slice(1)) {
    const joined = g.map((r) => r.text).join("").trim();
    if (!joined) continue;
    if (g.some((r) => r.pageType === "MUSIC_PAGE_TYPE_ALBUM")) album = joined;
    else if (parseDuration(joined)) duration = parseDuration(joined);
    else if (/^\d{4}$/.test(joined)) year = joined;
    else if (/\b(?:plays|views)\b/i.test(joined)) continue;
    else if (!album) album = joined;
  }
  return { artists, album, year, duration };
}

function pickThumb(thumbs: Json[]): { image: string; imageLow: string } {
  const last = text(thumbs[thumbs.length - 1]?.url);
  if (!last) return { image: "", imageLow: "" };
  // Album-art thumbs are resizable via the `=w60-h60` suffix; video stills aren't.
  if (/=w\d+-h\d+/.test(last)) {
    return {
      image: last.replace(/=w\d+-h\d+/, "=w544-h544"),
      imageLow: last.replace(/=w\d+-h\d+/, "=w120-h120"),
    };
  }
  return { image: last, imageLow: text(thumbs[0]?.url) || last };
}

/** Official audio ("ATV") and official music videos only — no fan uploads or podcasts. */
function isMusicTrack(videoType: string): boolean {
  return !videoType || videoType === "MUSIC_VIDEO_TYPE_ATV" || videoType === "MUSIC_VIDEO_TYPE_OMV";
}

function toSong(p: {
  videoId: string;
  title: string;
  artists: string[];
  album: string;
  year: string;
  duration: number;
  thumbs: Json[];
  playCount?: number;
}): Song {
  const { image, imageLow } = pickThumb(p.thumbs);
  return {
    id: `ytm_${p.videoId}`,
    name: p.title,
    album: p.album ? { name: p.album } : undefined,
    duration: p.duration,
    image,
    imageLow,
    artists: p.artists.map((name) => ({ id: "", name })),
    primaryArtists: p.artists.join(", "),
    year: p.year || undefined,
    playCount: p.playCount,
    // Placeholder entry — the real URL is resolved at /api/youtube/stream.
    downloadUrls: [{ quality: "320kbps", url: `/api/youtube/stream?id=${p.videoId}` }],
    url: `https://music.youtube.com/watch?v=${p.videoId}`,
    source: "ytmusic",
    youtubeId: p.videoId,
  };
}

/* ───────────────────────────── search ───────────────────────────── */

function parseSearchItem(item: Json): Song | null {
  const r = item.musicResponsiveListItemRenderer as Json | undefined;
  if (!r) return null;
  const cols = arr(r.flexColumns).map((c) =>
    dig(c, "musicResponsiveListItemFlexColumnRenderer", "text", "runs"),
  );
  const titleRun = arr(cols[0])[0];
  const videoId =
    text(dig(r, "playlistItemData", "videoId")) ||
    text(dig(titleRun, "navigationEndpoint", "watchEndpoint", "videoId"));
  const title = text(titleRun?.text);
  if (!videoId || !title) return null;

  const videoType = text(
    dig(
      titleRun,
      "navigationEndpoint",
      "watchEndpoint",
      "watchEndpointMusicSupportedConfigs",
      "watchEndpointMusicConfig",
      "musicVideoType",
    ),
  );
  if (!isMusicTrack(videoType)) return null;

  const byline = parseByline(readRuns(cols[1]));
  const playsText = arr(cols[2])
    .map((x) => text(x.text))
    .join("");
  return toSong({
    videoId,
    title,
    ...byline,
    thumbs: arr(dig(r, "thumbnail", "musicThumbnailRenderer", "thumbnail", "thumbnails")),
    playCount: parsePlays(playsText),
  });
}

/** Search YouTube Music's song catalog. */
export async function ytmSearchSongs(query: string, limit = 20): Promise<Song[]> {
  const q = query.trim();
  if (!q) return [];
  const json = await innertube("search", { query: q, params: SONGS_FILTER }, `search:${q.toLowerCase()}`);
  const sections = arr(
    dig(json, "contents", "tabbedSearchResultsRenderer", "tabs", 0, "tabRenderer", "content", "sectionListRenderer", "contents"),
  );
  const out: Song[] = [];
  for (const section of sections) {
    for (const item of arr(dig(section, "musicShelfRenderer", "contents"))) {
      const song = parseSearchItem(item);
      // Skip sub-30s stings and anything too long to be a single track.
      if (song && (song.duration === 0 || (song.duration >= 30 && song.duration <= 20 * 60))) {
        out.push(song);
      }
      if (out.length >= limit) return out;
    }
  }
  return out;
}

/** Search-as-you-type completions. */
export async function ytmSuggestions(query: string): Promise<string[]> {
  const q = query.trim();
  if (!q) return [];
  const json = await innertube("music/get_search_suggestions", { input: q }, `suggest:${q.toLowerCase()}`);
  const items = arr(dig(json, "contents", 0, "searchSuggestionsSectionRenderer", "contents"));
  const out: string[] = [];
  for (const item of items) {
    const runs = arr(dig(item, "searchSuggestionRenderer", "suggestion", "runs"));
    const s = runs.map((r) => text(r.text)).join("").trim();
    if (s && s.toLowerCase() !== q.toLowerCase()) out.push(s);
  }
  return out.slice(0, 8);
}

/* ───────────────────────────── radio ───────────────────────────── */

export interface YtmWatch {
  /** The automix: tracks YouTube would play after this one. Excludes the seed. */
  tracks: Song[];
  lyricsBrowseId?: string;
}

/**
 * Fetch the "Up next" radio for a track. `RDAMVM<videoId>` is YouTube Music's
 * id for "the automix seeded by this video".
 */
export async function ytmRadio(videoId: string): Promise<YtmWatch> {
  const json = await innertube(
    "next",
    {
      videoId,
      playlistId: `RDAMVM${videoId}`,
      isAudioOnly: true,
      enablePersistentPlaylistPanel: true,
      tunerSettingValue: "AUTOMIX_SETTING_NORMAL",
    },
    `radio:${videoId}`,
  );
  const tabs = arr(
    dig(json, "contents", "singleColumnMusicWatchNextResultsRenderer", "tabbedRenderer", "watchNextTabbedResultsRenderer", "tabs"),
  );

  let lyricsBrowseId: string | undefined;
  for (const tab of tabs) {
    const pageType = text(
      dig(tab, "tabRenderer", "endpoint", "browseEndpoint", "browseEndpointContextSupportedConfigs", "browseEndpointContextMusicConfig", "pageType"),
    );
    if (pageType === "MUSIC_PAGE_TYPE_TRACK_LYRICS") {
      lyricsBrowseId = text(dig(tab, "tabRenderer", "endpoint", "browseEndpoint", "browseId")) || undefined;
    }
  }

  const panel = arr(
    dig(tabs[0], "tabRenderer", "content", "musicQueueRenderer", "content", "playlistPanelRenderer", "contents"),
  );
  const tracks: Song[] = [];
  for (const entry of panel) {
    const v = entry.playlistPanelVideoRenderer as Json | undefined;
    if (!v) continue;
    const id = text(v.videoId);
    const title = text(dig(v, "title", "runs", 0, "text"));
    if (!id || !title || id === videoId) continue;
    const videoType = text(
      dig(v, "navigationEndpoint", "watchEndpoint", "watchEndpointMusicSupportedConfigs", "watchEndpointMusicConfig", "musicVideoType"),
    );
    if (!isMusicTrack(videoType)) continue;
    const byline = parseByline(readRuns(dig(v, "longBylineText", "runs")));
    tracks.push(
      toSong({
        videoId: id,
        title,
        ...byline,
        duration: parseDuration(text(dig(v, "lengthText", "runs", 0, "text"))),
        thumbs: arr(dig(v, "thumbnail", "thumbnails")),
      }),
    );
  }
  return { tracks, lyricsBrowseId };
}

/* ───────────────────────────── lyrics ───────────────────────────── */

/** Plain (un-timed) lyrics for a video, or null when YouTube Music has none. */
export async function ytmLyrics(videoId: string): Promise<Lyrics | null> {
  const { lyricsBrowseId } = await ytmRadio(videoId);
  if (!lyricsBrowseId) return null;
  const json = await innertube("browse", { browseId: lyricsBrowseId }, `lyrics:${lyricsBrowseId}`);
  const shelf = dig(json, "contents", "sectionListRenderer", "contents", 0, "musicDescriptionShelfRenderer");
  const body = text(dig(shelf, "description", "runs", 0, "text"));
  if (!body.trim()) return null;
  const lines = body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((t, i) => ({ time: i, text: t }));
  return {
    hasSync: false,
    lines,
    plain: body,
    copyright: text(dig(shelf, "footer", "runs", 0, "text")) || undefined,
    provider: "ytmusic",
  };
}
