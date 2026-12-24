"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Play, Youtube, X } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlbumCard } from "@/components/cards/album-card";
import { PlaylistCard } from "@/components/cards/playlist-card";
import { ArtistCard } from "@/components/cards/artist-card";
import { SongRow } from "@/components/cards/song-row";
import { Rail } from "@/components/cards/rail";
import { Cover } from "@/components/ui/cover";
import { usePlayer } from "@/store/player";
import { useLibrary } from "@/store/library";
import { useHydrated } from "@/components/providers";
import { songKey } from "@/lib/text";
import type { SearchAllResults, Song, Album, Playlist, ArtistDetail } from "@/lib/types";

function useFetchJson<T>(url: string) {
  const [data, setData] = React.useState<T | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!url) {
      setData(null);
      setLoading(false);
      setError(null);
      return;
    }
    const ctrl = new AbortController();
    let active = true;
    setLoading(true);
    setError(null);
    setData(null);
    fetch(url, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d: T) => {
        if (active) setData(d);
      })
      .catch((e: Error) => {
        if (active && e.name !== "AbortError") setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      ctrl.abort();
    };
  }, [url]);
  return { data, loading, error };
}

const searchUrl = (q: string, type: string) =>
  q.trim() ? `/api/search?q=${encodeURIComponent(q)}&type=${type}` : "";

interface YtmResponse {
  results: Song[];
  playable: boolean;
}

const SEARCH_FAILED = "Search failed. Check your connection and try again.";

export function SearchClient() {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const [tab, setTab] = React.useState("all");

  // Back to "All" whenever the query changes.
  React.useEffect(() => setTab("all"), [q]);

  const allReq = useFetchJson<SearchAllResults>(searchUrl(q, "all"));
  const ytmReq = useFetchJson<YtmResponse>(
    q.trim() && (tab === "all" || tab === "ytmusic") ? `/api/ytmusic/search?q=${encodeURIComponent(q)}&n=30` : "",
  );
  const songsReq = useFetchJson<{ results: Song[] }>(tab === "songs" ? searchUrl(q, "songs") : "");
  const albumsReq = useFetchJson<{ results: Album[] }>(tab === "albums" ? searchUrl(q, "albums") : "");
  const artistsReq = useFetchJson<{ results: ArtistDetail[] }>(tab === "artists" ? searchUrl(q, "artists") : "");
  const playlistsReq = useFetchJson<{ results: Playlist[] }>(tab === "playlists" ? searchUrl(q, "playlists") : "");
  // Plain YouTube search is slow — only load it when its tab is opened.
  const ytReq = useFetchJson<YtmResponse>(
    tab === "youtube" && q.trim() ? `/api/youtube/search?q=${encodeURIComponent(q)}` : "",
  );

  if (!q.trim()) return <BrowseHome />;

  const all = allReq.data;
  // YouTube Music songs JioSaavn doesn't have — the reason to search both.
  const saavnKeys = new Set((all?.songs ?? []).map((s) => songKey(s.name)));
  const ytmOnly = (ytmReq.data?.results ?? []).filter((s) => !saavnKeys.has(songKey(s.name)));

  return (
    <div className="animate-fade-in">
      <Tabs value={tab} onValueChange={setTab}>
        <div className="sticky top-16 z-20 -mx-4 lg:-mx-8 px-4 lg:px-8 py-2 bg-[#0b0b12]/80 backdrop-blur-2xl">
          <div className="overflow-x-auto scrollbar-none">
            <TabsList className="w-max">
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="songs">Songs</TabsTrigger>
              <TabsTrigger value="ytmusic" className="gap-1.5">
                <Youtube className="h-3.5 w-3.5" /> YouTube Music
              </TabsTrigger>
              <TabsTrigger value="albums">Albums</TabsTrigger>
              <TabsTrigger value="artists">Artists</TabsTrigger>
              <TabsTrigger value="playlists">Playlists</TabsTrigger>
              <TabsTrigger value="youtube">Videos</TabsTrigger>
            </TabsList>
          </div>
        </div>

        <TabsContent value="all">
          {allReq.loading && !all && <ListSkeleton rows={6} />}
          {allReq.error && <ErrorBox msg={SEARCH_FAILED} />}
          {all && (
            <div className="space-y-10">
              {(all.topQuery || all.songs.length > 0) && (
                <div className="grid gap-6 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                  {all.topQuery ? (
                    <section>
                      <h2 className="text-2xl font-bold mb-3">Top result</h2>
                      <TopResultCard top={all.topQuery} />
                    </section>
                  ) : all.songs[0] ? (
                    <section>
                      <h2 className="text-2xl font-bold mb-3">Top result</h2>
                      <TopSongCard song={all.songs[0]} queue={all.songs} />
                    </section>
                  ) : null}
                  {all.songs.length > 0 && (
                    <section className="min-w-0">
                      <div className="flex items-end justify-between mb-3">
                        <h2 className="text-2xl font-bold">Songs</h2>
                        <button onClick={() => setTab("songs")} className="text-xs font-semibold text-text-muted hover:text-white">
                          Show all
                        </button>
                      </div>
                      <div className="-mx-2">
                        {all.songs.slice(0, 5).map((s, i) => (
                          <SongRow key={s.id} song={s} index={i} queue={all.songs} showAlbum={false} hideIndex playedFrom="search" />
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}

              {ytmOnly.length > 0 && (
                <section>
                  <div className="flex items-end justify-between mb-3 gap-4">
                    <div>
                      <h2 className="text-2xl font-bold flex items-center gap-2">
                        <Youtube className="h-6 w-6 text-red-400" /> Only on YouTube Music
                      </h2>
                      <p className="text-[13px] text-text-muted mt-0.5">Versions, covers and releases JioSaavn doesn&apos;t carry</p>
                    </div>
                    <button onClick={() => setTab("ytmusic")} className="text-xs font-semibold text-text-muted hover:text-white shrink-0">
                      Show all
                    </button>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 -mx-2">
                    {ytmOnly.slice(0, 6).map((s, i) => (
                      <SongRow key={s.id} song={s} index={i} queue={ytmOnly} showAlbum={false} hideIndex playedFrom="search" />
                    ))}
                  </div>
                </section>
              )}

              {all.artists.length > 0 && (
                <Rail title="Artists">
                  {all.artists.slice(0, 12).map((a) => (
                    <ArtistCard key={a.id} artist={a} />
                  ))}
                </Rail>
              )}
              {all.albums.length > 0 && (
                <Rail title="Albums">
                  {all.albums.slice(0, 12).map((a) => (
                    <AlbumCard key={a.id} album={a} />
                  ))}
                </Rail>
              )}
              {all.playlists.length > 0 && (
                <Rail title="Playlists">
                  {all.playlists.slice(0, 12).map((p) => (
                    <PlaylistCard key={p.id} playlist={p} />
                  ))}
                </Rail>
              )}
              {!all.topQuery && !all.songs.length && !all.albums.length && !all.artists.length && !ytmOnly.length && (
                <EmptyResults q={q} />
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent value="songs">
          {songsReq.loading && <ListSkeleton rows={10} />}
          {songsReq.data && (
            <div className="-mx-2">
              {songsReq.data.results.map((s, i) => (
                <SongRow key={s.id} song={s} index={i} queue={songsReq.data!.results} playedFrom="search" />
              ))}
            </div>
          )}
          {songsReq.data?.results.length === 0 && <EmptyResults q={q} />}
          {songsReq.error && <ErrorBox msg={SEARCH_FAILED} />}
        </TabsContent>

        <TabsContent value="ytmusic">
          {ytmReq.loading && <ListSkeleton rows={10} />}
          {ytmReq.data && (
            <div className="-mx-2">
              {ytmReq.data.results.map((s, i) => (
                <SongRow key={s.id} song={s} index={i} queue={ytmReq.data!.results} playedFrom="search" />
              ))}
            </div>
          )}
          {ytmReq.data?.results.length === 0 && <EmptyResults q={q} />}
          {ytmReq.error && <ErrorBox msg="YouTube Music didn't respond. Try again in a moment." />}
        </TabsContent>

        <TabsContent value="albums">
          {albumsReq.loading && <GridSkeleton />}
          {albumsReq.data && (
            <CardGrid>
              {albumsReq.data.results.map((a) => (
                <AlbumCard key={a.id} album={a} />
              ))}
            </CardGrid>
          )}
          {albumsReq.data?.results.length === 0 && <EmptyResults q={q} />}
          {albumsReq.error && <ErrorBox msg={SEARCH_FAILED} />}
        </TabsContent>

        <TabsContent value="artists">
          {artistsReq.loading && <GridSkeleton round />}
          {artistsReq.data && (
            <CardGrid>
              {artistsReq.data.results.map((a) => (
                <ArtistCard key={a.id} artist={a} />
              ))}
            </CardGrid>
          )}
          {artistsReq.data?.results.length === 0 && <EmptyResults q={q} />}
          {artistsReq.error && <ErrorBox msg={SEARCH_FAILED} />}
        </TabsContent>

        <TabsContent value="playlists">
          {playlistsReq.loading && <GridSkeleton />}
          {playlistsReq.data && (
            <CardGrid>
              {playlistsReq.data.results.map((p) => (
                <PlaylistCard key={p.id} playlist={p} />
              ))}
            </CardGrid>
          )}
          {playlistsReq.data?.results.length === 0 && <EmptyResults q={q} />}
          {playlistsReq.error && <ErrorBox msg={SEARCH_FAILED} />}
        </TabsContent>

        <TabsContent value="youtube">
          {ytReq.loading && (
            <div className="surface-card p-8 text-center text-text-muted text-sm">
              <Youtube className="h-5 w-5 mx-auto mb-2" />
              Searching YouTube&hellip; this one takes a couple of seconds.
            </div>
          )}
          {ytReq.data && ytReq.data.results.length > 0 && (
            <div className="-mx-2">
              {ytReq.data.results.map((s, i) => (
                <SongRow key={s.id} song={s} index={i} queue={ytReq.data!.results} playedFrom="search" showAlbum={false} />
              ))}
            </div>
          )}
          {ytReq.data?.results.length === 0 && <EmptyResults q={q} />}
          {ytReq.error && <ErrorBox msg={`YouTube: ${ytReq.error}`} />}
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ───────────────────────────── empty query ───────────────────────────── */

const BROWSE = [
  { label: "Bollywood Romance", q: "romantic hindi songs", from: "#ff5c9a", to: "#8b2a5a" },
  { label: "Punjabi Hits", q: "punjabi hits", from: "#ffb35c", to: "#a3541c" },
  { label: "Arijit Singh", q: "Arijit Singh", from: "#8b6cff", to: "#3a2a8f" },
  { label: "Lo-fi & Chill", q: "lofi chill hindi", from: "#4fd1c5", to: "#1e5f6b" },
  { label: "Party", q: "party songs", from: "#f6e05e", to: "#9b6b12" },
  { label: "Workout", q: "workout songs", from: "#fc8181", to: "#8f2424" },
  { label: "90s Bollywood", q: "90s bollywood", from: "#b794f4", to: "#553c9a" },
  { label: "Indie India", q: "hindi indie", from: "#68d391", to: "#22603b" },
  { label: "Devotional", q: "bhajan", from: "#f6ad55", to: "#9c4221" },
  { label: "Sufi & Ghazal", q: "sufi songs", from: "#63b3ed", to: "#2a4f80" },
  { label: "Tamil", q: "tamil hits", from: "#f687b3", to: "#8a2558" },
  { label: "Telugu", q: "telugu hits", from: "#90cdf4", to: "#2c5f88" },
];

function BrowseHome() {
  const hydrated = useHydrated();
  const searchedSongs = useLibrary((s) => s.searchedSongs);
  const removeSearchedSong = useLibrary((s) => s.removeSearchedSong);
  const clearSearchedSongs = useLibrary((s) => s.clearSearchedSongs);

  return (
    <div className="animate-fade-in space-y-10">
      {hydrated && searchedSongs.length > 0 && (
        <section>
          <div className="flex items-end justify-between mb-3">
            <div>
              <h2 className="text-2xl font-bold">Recent searches</h2>
              <p className="text-[13px] text-text-muted mt-0.5">Songs you selected from search</p>
            </div>
            <button onClick={clearSearchedSongs} className="text-xs font-semibold text-text-muted hover:text-white">
              Clear all
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 -mx-2">
            {searchedSongs.slice(0, 10).map((s, i) => (
              <div key={s.id} className="group/recent relative">
                <SongRow song={s} index={i} queue={searchedSongs} playedFrom="search" showAlbum={false} hideIndex className="touch:gap-x-[18px]" />
                <button
                  onClick={() => removeSearchedSong(s.id)}
                  className="absolute right-12 top-1/2 -translate-y-1/2 h-7 w-7 hidden group-hover/recent:grid touch:grid place-items-center rounded-full text-text-dim hover:text-white hover:bg-white/10"
                  aria-label={`Remove ${s.name} from recent searches`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="text-2xl font-bold mb-4">Browse all</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
          {BROWSE.map((b) => (
            <Link
              key={b.label}
              href={`/search?q=${encodeURIComponent(b.q)}`}
              className="group relative aspect-[5/4] overflow-hidden rounded-2xl p-4 transition-transform duration-300 hover:scale-[1.02] active:scale-[0.98]"
              style={{ background: `linear-gradient(135deg, ${b.from} 0%, ${b.to} 100%)` }}
            >
              <span className="relative z-10 font-display text-lg sm:text-xl font-extrabold leading-tight tracking-tight drop-shadow">
                {b.label}
              </span>
              <span className="absolute -right-6 -bottom-6 h-24 w-24 rounded-2xl bg-white/20 rotate-[24deg] transition-transform duration-500 group-hover:rotate-[14deg] group-hover:scale-110" />
              <span className="absolute -right-2 -bottom-10 h-20 w-20 rounded-full bg-black/15" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ───────────────────────────── pieces ───────────────────────────── */

function CardGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-6 gap-1 -mx-2.5">{children}</div>
  );
}

function ListSkeleton({ rows }: { rows: number }) {
  return (
    <div className="space-y-1">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 py-2">
          <div className="skeleton h-11 w-11 rounded-md" />
          <div className="flex-1">
            <div className="skeleton h-3.5 rounded mb-2" style={{ width: `${40 + ((i * 17) % 35)}%` }} />
            <div className="skeleton h-3 rounded w-1/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

function GridSkeleton({ round = false }: { round?: boolean }) {
  return (
    <CardGrid>
      {Array.from({ length: 10 }).map((_, i) => (
        <div key={i} className="p-2.5">
          <div className={round ? "skeleton aspect-square rounded-full" : "skeleton aspect-square rounded-xl"} />
          <div className="skeleton h-3.5 rounded mt-3 w-4/5" />
          <div className="skeleton h-3 rounded mt-2 w-3/5" />
        </div>
      ))}
    </CardGrid>
  );
}

function ErrorBox({ msg }: { msg: string }) {
  return <div className="surface-card p-6 text-center text-text-muted text-sm">{msg}</div>;
}

function EmptyResults({ q }: { q: string }) {
  return (
    <div className="py-16 text-center">
      <h3 className="text-xl font-bold mb-1">No results for &ldquo;{q}&rdquo;</h3>
      <p className="text-sm text-text-muted">Check the spelling, or try fewer or different words.</p>
    </div>
  );
}

function TopSongCard({ song, queue }: { song: Song; queue: Song[] }) {
  const playSong = usePlayer((s) => s.playSong);
  return (
    <button
      onClick={() => {
        playSong(song, queue);
        useLibrary.getState().pushSearchedSong(song);
      }}
      className="group relative block w-full text-left rounded-2xl p-5 bg-white/[0.05] hover:bg-white/[0.09] transition-colors"
    >
      <Cover src={song.image} className="h-24 w-24 shadow-2xl mb-5" rounded="rounded-lg" />
      <div className="text-3xl font-display font-extrabold tracking-tight line-clamp-2">{song.name}</div>
      <div className="mt-2 flex items-center gap-2 text-sm text-text-muted">
        <span className="truncate">{song.primaryArtists}</span>
        <span className="shrink-0 rounded-full bg-black/40 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
          Song
        </span>
      </div>
      <span className="absolute right-5 bottom-5 h-12 w-12 rounded-full bg-white text-black grid place-items-center btn-3d opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all">
        <Play className="h-5 w-5 fill-black ml-0.5" />
      </span>
    </button>
  );
}

function TopResultCard({ top }: { top: NonNullable<SearchAllResults["topQuery"]> }) {
  const router = useRouter();
  const playSong = usePlayer((s) => s.playSong);
  const [busy, setBusy] = React.useState(false);

  const handleClick = async () => {
    if (top.type === "album") router.push(`/album/${top.id}`);
    else if (top.type === "artist") router.push(`/artist/${top.id}`);
    else if (top.type === "playlist") router.push(`/playlist/${top.id}`);
    else if (top.type === "song") {
      setBusy(true);
      try {
        const r = await fetch(`/api/song?id=${encodeURIComponent(top.id)}`);
        if (r.ok) {
          const song = (await r.json()) as Song;
          playSong(song);
          useLibrary.getState().pushSearchedSong(song);
        }
      } finally {
        setBusy(false);
      }
    }
  };

  const round = top.type === "artist";
  return (
    <button
      onClick={handleClick}
      disabled={busy}
      className="group relative block w-full text-left rounded-2xl p-5 bg-white/[0.05] hover:bg-white/[0.09] transition-colors disabled:opacity-60"
    >
      <Cover src={top.image} className="h-24 w-24 shadow-2xl mb-5" rounded={round ? "rounded-full" : "rounded-lg"} />
      <div className="text-3xl font-display font-extrabold tracking-tight line-clamp-2">{top.name}</div>
      <span className="mt-2 inline-block rounded-full bg-black/40 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
        {busy ? "Loading…" : top.type}
      </span>
      <span className="absolute right-5 bottom-5 h-12 w-12 rounded-full bg-white text-black grid place-items-center btn-3d opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all">
        <Play className="h-5 w-5 fill-black ml-0.5" />
      </span>
    </button>
  );
}
