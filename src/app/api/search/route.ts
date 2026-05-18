import { NextResponse } from "next/server";
import { saavn } from "@/lib/saavn";
import {
  normalizeAlbum,
  normalizeArtistCard,
  normalizeAutocomplete,
  normalizePlaylist,
  normalizeSong,
} from "@/lib/normalize";

export const runtime = "nodejs";
export const revalidate = 60;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const type = url.searchParams.get("type") ?? "all";
  if (!q) return NextResponse.json({ error: "missing q" }, { status: 400 });

  try {
    const valid = <T extends { id: string; name: string }>(x: T) => !!x.id && !!x.name;
    // Sort songs descending by play count so famous tracks surface first.
    const byPopularity = <T extends { playCount?: number }>(a: T, b: T) =>
      (b.playCount ?? 0) - (a.playCount ?? 0);
    // Drop duplicates by id.
    const dedupeById = <T extends { id: string }>(arr: T[]) => {
      const seen = new Set<string>();
      return arr.filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true)));
    };
    // Songs: same track appears in many compilation albums with different ids.
    // Collapse by name + duration — that's the actual recording signature.
    const dedupeSongs = <T extends { id: string; name: string; duration?: number }>(arr: T[]) => {
      const seen = new Map<string, T>();
      for (const s of arr) {
        const key = `${s.name.toLowerCase().trim()}|${s.duration ?? 0}`;
        if (!seen.has(key)) seen.set(key, s);
      }
      return Array.from(seen.values());
    };
    // Albums: same name + same primary artists are usually duplicates.
    const dedupeAlbums = <T extends { id: string; name: string; primaryArtists: string }>(arr: T[]) => {
      const seen = new Map<string, T>();
      for (const a of arr) {
        const key = `${a.name.toLowerCase().trim()}|${(a.primaryArtists || "").toLowerCase().trim()}`;
        if (!seen.has(key)) seen.set(key, a);
      }
      return Array.from(seen.values());
    };

    if (type === "all") {
      // Autocomplete gives us top-query + artists + playlists nicely.
      // For songs we hit search.getResults instead — autocomplete only returns ~3
      // and lacks playCount data needed for popularity sorting.
      const [autoRaw, songsRaw] = await Promise.all([
        saavn.search(q),
        saavn.searchSongs(q, 0, 40),
      ]);
      const auto = normalizeAutocomplete(autoRaw as Record<string, unknown>);
      const songs = dedupeSongs(
        (((songsRaw as Record<string, unknown> | null)?.results as Record<string, unknown>[]) ?? [])
          .map(normalizeSong)
          .filter(valid),
      ).sort(byPopularity);
      return NextResponse.json({
        // Prefer real song.getResults output over autocomplete songs.
        songs: songs.length ? songs : dedupeSongs(auto.songs.filter(valid)),
        albums: dedupeAlbums(auto.albums.filter(valid)),
        artists: dedupeById(auto.artists.filter(valid)),
        playlists: dedupeById(auto.playlists.filter(valid)),
        topQuery: auto.topQuery,
      });
    }
    if (type === "songs") {
      const raw = (await saavn.searchSongs(q)) as Record<string, unknown>;
      const results = dedupeSongs(
        ((raw.results as Record<string, unknown>[]) ?? [])
          .map(normalizeSong)
          .filter(valid),
      ).sort(byPopularity);
      return NextResponse.json({ results });
    }
    if (type === "albums") {
      const raw = (await saavn.searchAlbums(q)) as Record<string, unknown>;
      const results = dedupeAlbums(
        ((raw.results as Record<string, unknown>[]) ?? []).map(normalizeAlbum).filter(valid),
      );
      return NextResponse.json({ results });
    }
    if (type === "artists") {
      const raw = (await saavn.searchArtists(q)) as Record<string, unknown>;
      const results = dedupeById(
        ((raw.results as Record<string, unknown>[]) ?? []).map(normalizeArtistCard).filter(valid),
      );
      return NextResponse.json({ results });
    }
    if (type === "playlists") {
      const raw = (await saavn.searchPlaylists(q)) as Record<string, unknown>;
      const results = dedupeById(
        ((raw.results as Record<string, unknown>[]) ?? []).map(normalizePlaylist).filter(valid),
      );
      return NextResponse.json({ results });
    }
    return NextResponse.json({ error: "bad type" }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
