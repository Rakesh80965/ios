import { NextResponse } from "next/server";
import { saavn } from "@/lib/saavn";
import { normalizeAlbum, normalizePlaylist, normalizeSong } from "@/lib/normalize";
import type { Album, HomeData, Playlist, Song } from "@/lib/types";
import { songKey } from "@/lib/text";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Raw = Record<string, unknown>;

const KNOWN_LANGS = new Set([
  "hindi", "english", "punjabi", "telugu", "tamil", "kannada", "malayalam",
  "marathi", "gujarati", "bengali", "bhojpuri", "haryanvi", "rajasthani",
  "odia", "assamese", "urdu",
]);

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
 * GET /api/home?langs=hindi,english
 * Charts-driven half of the Home page (the personalised half comes from
 * /api/recommend/home). Trending is fetched per language and interleaved.
 */
export async function GET(req: Request) {
  const requested = (new URL(req.url).searchParams.get("langs") ?? "")
    .split(",")
    .map((l) => l.trim().toLowerCase())
    .filter((l) => KNOWN_LANGS.has(l))
    .slice(0, 4);
  const langs = requested.length ? requested : ["hindi", "english"];

  try {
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
    const ofType = (list: unknown, type: string): Raw[] =>
      (Array.isArray(list) ? (list as Raw[]) : []).filter((x) => x?.type === type);

    const trendingSongs = uniqueBy(
      interleave(songLists.map((l) => ofType(l, "song").map(normalizeSong).filter(isSong))),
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
        .filter((s) => !!s.id && !!s.name),
      (s) => songKey(s.name),
    ).slice(0, 18);

    const data: HomeData = {
      trending: { songs: trendingSongs, albums: trendingAlbums },
      newAlbums,
      newSongs,
      charts,
      playlists,
    };
    return NextResponse.json(data, {
      headers: { "Cache-Control": "private, max-age=300" },
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
