import { NextResponse } from "next/server";
import { saavn } from "@/lib/saavn";
import { normalizeAlbum, normalizePlaylist, normalizeSong } from "@/lib/normalize";

export const runtime = "nodejs";
export const revalidate = 1800;

export async function GET() {
  try {
    const [trendingSongsRaw, trendingAlbumsRaw, topAlbumsRaw, chartsRaw, launchRaw] = await Promise.all([
      saavn.trending("song").catch(() => ({})),
      saavn.trending("album").catch(() => ({})),
      saavn.topAlbums().catch(() => ({})),
      saavn.topCharts().catch(() => ({})),
      saavn.launch().catch(() => ({})),
    ]);

    const trendSongList = (((trendingSongsRaw as Record<string, unknown>)?.data as Record<string, unknown>[]) ??
      ((trendingSongsRaw as Record<string, unknown>) as unknown as Record<string, unknown>[])) || [];
    const trendAlbumList = (((trendingAlbumsRaw as Record<string, unknown>)?.data as Record<string, unknown>[]) ??
      ((trendingAlbumsRaw as Record<string, unknown>) as unknown as Record<string, unknown>[])) || [];

    const trendingSongs = (Array.isArray(trendSongList) ? trendSongList : []).slice(0, 12).map(normalizeSong);
    const trendingAlbums = (Array.isArray(trendAlbumList) ? trendAlbumList : []).slice(0, 12).map(normalizeAlbum);

    // top albums comes back as array sometimes, or {data:[...]}
    const topAlbumsArr = Array.isArray(topAlbumsRaw)
      ? topAlbumsRaw
      : (topAlbumsRaw as Record<string, unknown>)?.data ?? [];
    const newAlbums = (Array.isArray(topAlbumsArr) ? topAlbumsArr : []).slice(0, 14).map((a) =>
      normalizeAlbum(a as Record<string, unknown>),
    );

    const chartsArr = Array.isArray(chartsRaw)
      ? chartsRaw
      : (chartsRaw as Record<string, unknown>)?.data ?? [];
    const charts = (Array.isArray(chartsArr) ? chartsArr : []).slice(0, 12).map((p) =>
      normalizePlaylist(p as Record<string, unknown>),
    );

    // launch.modules.new_albums / top_playlists etc
    const launch = launchRaw as Record<string, unknown>;
    let playlists: ReturnType<typeof normalizePlaylist>[] = [];
    const modules = launch?.modules as Record<string, unknown> | undefined;
    const ml = launch?.new_albums ?? launch?.top_playlists;
    const moduleList = (ml as Record<string, unknown>[] | undefined) ?? [];
    if (Array.isArray(moduleList) && moduleList.length && modules) {
      // fallback: just pick top_playlists module
      playlists = moduleList
        .filter((m) => (m.type as string) === "playlist")
        .slice(0, 12)
        .map((m) => normalizePlaylist(m));
    }
    // try direct top_playlists field
    const tp = (launch?.top_playlists as Record<string, unknown>[]) ?? [];
    if (Array.isArray(tp) && tp.length && !playlists.length) {
      playlists = tp.slice(0, 12).map((p) => normalizePlaylist(p));
    }

    // Filter out malformed entries AND single-song "releases" that are not actual albums.
    // JioSaavn's "new albums" feed mixes /album/<slug> and /song/<slug> entries — only
    // the former work with webapi.get?type=album.
    const validAlbum = (a: { id: string; name: string; url?: string }) =>
      !!a.id && !!a.name && (!a.url || a.url.includes("/album/"));
    const validSong = (s: { id: string; name: string }) => !!s.id && !!s.name;
    const validPlaylist = (p: { id: string; name: string; url?: string }) =>
      !!p.id && !!p.name && (!p.url || p.url.includes("/featured/") || p.url.includes("/playlist/"));

    return NextResponse.json({
      trending: {
        songs: trendingSongs.filter(validSong),
        albums: trendingAlbums.filter(validAlbum),
      },
      newAlbums: newAlbums.filter(validAlbum),
      charts: charts.filter(validPlaylist),
      playlists: playlists.filter(validPlaylist),
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
