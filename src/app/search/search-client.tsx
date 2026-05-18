"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlbumCard } from "@/components/cards/album-card";
import { PlaylistCard } from "@/components/cards/playlist-card";
import { ArtistCard } from "@/components/cards/artist-card";
import { SongRow } from "@/components/cards/song-row";
import { Search, Sparkles, Youtube } from "lucide-react";
import { usePlayer } from "@/store/player";
import { useLibrary } from "@/store/library";
import type { SearchAllResults, Song, Album, Playlist, ArtistDetail } from "@/lib/types";

function useFetchYouTube(q: string) {
  return useFetchUrl<{ results: Song[] }>(q ? `/api/youtube/search?q=${encodeURIComponent(q)}` : "");
}

function useFetchUrl<T>(url: string) {
  const [data, setData] = React.useState<T | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!url) { setData(null); return; }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d) => !cancelled && setData(d))
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [url]);
  return { data, loading, error };
}

function useFetchSearch<T>(q: string, type: string) {
  const [data, setData] = React.useState<T | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!q.trim()) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/search?q=${encodeURIComponent(q)}&type=${type}`)
      .then(async (r) => {
        if (!r.ok) throw new Error("Search failed");
        return r.json();
      })
      .then((d) => !cancelled && setData(d))
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [q, type]);

  return { data, loading, error };
}

export function SearchClient() {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const [tab, setTab] = React.useState("all");

  const searchedSongs = useLibrary((s) => s.searchedSongs);
  const clearSearchedSongs = useLibrary((s) => s.clearSearchedSongs);

  const allReq = useFetchSearch<SearchAllResults>(q, "all");
  const songsReq = useFetchSearch<{ results: Song[] }>(tab === "songs" ? q : "", "songs");
  const albumsReq = useFetchSearch<{ results: Album[] }>(tab === "albums" ? q : "", "albums");
  const artistsReq = useFetchSearch<{ results: ArtistDetail[] }>(tab === "artists" ? q : "", "artists");
  const playlistsReq = useFetchSearch<{ results: Playlist[] }>(tab === "playlists" ? q : "", "playlists");
  // YouTube is lazy — only loads when its tab is selected (it's slow).
  const ytReq = useFetchYouTube(tab === "youtube" ? q : "");

  if (!q.trim()) {
    return (
      <div className="animate-fade-in space-y-10">
        {searchedSongs.length > 0 ? (
          <section>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-xl font-bold tracking-tight">Recently searched</h2>
                <p className="text-xs text-text-muted mt-0.5">
                  Songs you&apos;ve played from search — tap to play again.
                </p>
              </div>
              <button
                onClick={clearSearchedSongs}
                className="text-xs text-text-muted hover:text-white"
              >
                Clear all
              </button>
            </div>
            <div className="surface-card p-2">
              {searchedSongs.map((s, i) => (
                <SongRow
                  key={s.id}
                  song={s}
                  index={i}
                  queue={searchedSongs}
                  playedFrom="search"
                />
              ))}
            </div>
          </section>
        ) : (
          <div className="max-w-3xl mx-auto py-16 text-center">
            <div className="h-16 w-16 mx-auto mb-6 rounded-2xl bg-linear-to-br from-accent/30 to-accent-2/30 grid place-items-center">
              <Search className="h-7 w-7 text-white" />
            </div>
            <h1 className="text-3xl font-bold tracking-tight mb-2">Find your sound</h1>
            <p className="text-text-muted">
              Search for songs, albums, artists, and playlists from millions of tracks.
            </p>
            <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-3 text-left">
              {[
                { q: "Arijit Singh", label: "Arijit Singh" },
                { q: "Bollywood Hits", label: "Bollywood Hits" },
                { q: "Pritam", label: "Pritam" },
                { q: "Dhurandhar", label: "Dhurandhar" },
              ].map((s) => (
                <Link
                  key={s.q}
                  href={`/search?q=${encodeURIComponent(s.q)}`}
                  className="surface-card hover-lift px-4 py-3 text-sm font-medium flex items-center gap-2"
                >
                  <Sparkles className="h-4 w-4 text-accent" />
                  {s.label}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const all = allReq.data;

  return (
    <div className="animate-fade-in">
      <div className="mb-6">
        <div className="text-xs uppercase tracking-wider text-text-muted mb-1">
          Search results
        </div>
        <h1 className="text-3xl font-bold tracking-tight">&ldquo;{q}&rdquo;</h1>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="songs">Songs</TabsTrigger>
          <TabsTrigger value="albums">Albums</TabsTrigger>
          <TabsTrigger value="artists">Artists</TabsTrigger>
          <TabsTrigger value="playlists">Playlists</TabsTrigger>
          <TabsTrigger value="youtube" className="gap-1">
            <Youtube className="h-3.5 w-3.5" /> YouTube
          </TabsTrigger>
        </TabsList>

        <TabsContent value="all">
          {allReq.loading && <SkeletonGrid />}
          {!allReq.loading && all && (
            <div className="space-y-10">
              {all.topQuery && (
                <section>
                  <h2 className="text-xl font-bold mb-3">Top result</h2>
                  <TopResultCard top={all.topQuery} />
                </section>
              )}
              {all.songs.length > 0 && (
                <section>
                  <div className="flex items-end justify-between mb-3">
                    <h2 className="text-xl font-bold">Songs</h2>
                    {all.songs.length > 20 && (
                      <button
                        onClick={() => setTab("songs")}
                        className="text-xs text-text-muted hover:text-white"
                      >
                        Show all
                      </button>
                    )}
                  </div>
                  <div className="surface-card p-2">
                    {all.songs.slice(0, 20).map((s, i) => (
                      <SongRow
                        key={s.id}
                        song={s}
                        index={i}
                        queue={all.songs}
                        showAlbum={false}
                        playedFrom="search"
                      />
                    ))}
                  </div>
                </section>
              )}
              {all.albums.length > 0 && (
                <section>
                  <h2 className="text-xl font-bold mb-3">Albums</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                    {all.albums.slice(0, 12).map((a) => (
                      <AlbumCard key={a.id} album={a} />
                    ))}
                  </div>
                </section>
              )}
              {all.artists.length > 0 && (
                <section>
                  <h2 className="text-xl font-bold mb-3">Artists</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                    {all.artists.slice(0, 12).map((a) => (
                      <ArtistCard key={a.id} artist={a} />
                    ))}
                  </div>
                </section>
              )}
              {all.playlists.length > 0 && (
                <section>
                  <h2 className="text-xl font-bold mb-3">Playlists</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                    {all.playlists.slice(0, 12).map((p) => (
                      <PlaylistCard key={p.id} playlist={p} />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
          {allReq.error && <ErrorBox msg={allReq.error} />}
        </TabsContent>

        <TabsContent value="songs">
          {songsReq.loading && <SkeletonGrid />}
          {!songsReq.loading && songsReq.data && (
            <div className="surface-card p-2">
              {songsReq.data.results.map((s, i) => (
                <SongRow
                  key={s.id}
                  song={s}
                  index={i}
                  queue={songsReq.data!.results}
                  playedFrom="search"
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="albums">
          {albumsReq.loading && <SkeletonGrid />}
          {!albumsReq.loading && albumsReq.data && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {albumsReq.data.results.map((a) => (
                <AlbumCard key={a.id} album={a} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="artists">
          {artistsReq.loading && <SkeletonGrid />}
          {!artistsReq.loading && artistsReq.data && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {artistsReq.data.results.map((a) => (
                <ArtistCard key={a.id} artist={a} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="playlists">
          {playlistsReq.loading && <SkeletonGrid />}
          {!playlistsReq.loading && playlistsReq.data && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {playlistsReq.data.results.map((p) => (
                <PlaylistCard key={p.id} playlist={p} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="youtube">
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 mb-4 text-xs text-emerald-200/90">
            YouTube playback is powered by local <code className="px-1 py-0.5 rounded bg-black/30">yt-dlp</code>.
            First play takes ~3-5 seconds (URL extraction); seeking and rebuffering are fast after that.
          </div>
          {ytReq.loading && (
            <div className="surface-card p-8 text-center text-text-muted text-sm">
              <Youtube className="h-5 w-5 mx-auto mb-2" />
              Searching YouTube&hellip; (this takes a couple seconds)
            </div>
          )}
          {!ytReq.loading && ytReq.data && ytReq.data.results.length > 0 && (
            <div className="surface-card p-2">
              {ytReq.data.results.map((s, i) => (
                <SongRow
                  key={s.id}
                  song={s}
                  index={i}
                  queue={ytReq.data!.results}
                  playedFrom="search"
                  showAlbum={false}
                />
              ))}
            </div>
          )}
          {!ytReq.loading && ytReq.data && ytReq.data.results.length === 0 && (
            <div className="surface-card p-6 text-center text-text-muted text-sm">
              No YouTube results.
            </div>
          )}
          {ytReq.error && <ErrorBox msg={`YouTube: ${ytReq.error}`} />}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
      {Array.from({ length: 12 }).map((_, i) => (
        <div key={i} className="surface-card p-3">
          <div className="aspect-square rounded-md bg-white/5 animate-pulse mb-3" />
          <div className="h-3 rounded bg-white/5 animate-pulse mb-2" />
          <div className="h-2.5 w-2/3 rounded bg-white/5 animate-pulse" />
        </div>
      ))}
    </div>
  );
}

function ErrorBox({ msg }: { msg: string }) {
  return <div className="surface-card p-6 text-center text-text-muted text-sm">{msg}</div>;
}

function TopResultCard({ top }: { top: NonNullable<SearchAllResults["topQuery"]> }) {
  const router = useRouter();
  const playSong = usePlayer((s) => s.playSong);
  const [busy, setBusy] = React.useState(false);

  const handleClick = async () => {
    if (top.type === "album") {
      router.push(`/album/${top.id}`);
    } else if (top.type === "artist") {
      router.push(`/artist/${top.id}`);
    } else if (top.type === "playlist") {
      router.push(`/playlist/${top.id}`);
    } else if (top.type === "song") {
      // Fetch full song details, then play it. /album/[id] will smart-redirect if
      // the user wanted the album, but the most useful action on a song top-result
      // is to start playing it.
      setBusy(true);
      try {
        const r = await fetch(`/api/song?id=${encodeURIComponent(top.id)}`);
        if (r.ok) {
          const song = (await r.json()) as Song;
          playSong(song);
        }
      } finally {
        setBusy(false);
      }
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={busy}
      className="surface-card hover-lift block p-5 max-w-md group text-left w-full disabled:opacity-60"
    >
      <div className="h-24 w-24 rounded-md overflow-hidden bg-white/4 mb-4">
        {top.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={top.image} alt="" className="w-full h-full object-cover" />
        )}
      </div>
      <div className="text-xl font-bold line-clamp-2">{top.name}</div>
      <div className="text-xs uppercase tracking-wider text-text-muted mt-1">
        {busy ? "Loading…" : top.type}
      </div>
    </button>
  );
}
