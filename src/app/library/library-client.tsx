"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Brain,
  Clock,
  Heart,
  ListMusic,
  Pencil,
  Plus,
  RotateCcw,
  ThumbsDown,
  Trash2,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Cover, Mosaic } from "@/components/ui/cover";
import { useLibrary, type LocalPlaylist, type SongLite } from "@/store/library";
import { toast } from "@/store/toast";
import { TrackList } from "@/components/detail/track-list";
import { HeroIconButton, HeroPlayButton, HeroShuffleButton } from "@/components/detail/hero";
import { useHydrated } from "@/components/providers";
import { HOME_RECS_CACHE_KEY } from "@/lib/home-recs-cache";
import { useTasteSource } from "@/lib/use-library-snapshot";
import { buildProfile, topArtists } from "@/lib/taste";
import type { Song } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PlaylistNameDialog } from "@/components/playlist-name-dialog";

const TABS = ["liked", "playlists", "recent", "taste"] as const;
type Tab = (typeof TABS)[number];

export function LibraryClient() {
  const router = useRouter();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const playlistId = params.get("playlist");
  const fromUrl = params.get("tab") as Tab | null;
  // Tab state is local — a route navigation per tab click feels laggy.
  const [tab, setTab] = React.useState<Tab>(
    fromUrl && TABS.includes(fromUrl) ? fromUrl : playlistId ? "playlists" : "liked",
  );
  const [createPlaylistOpen, setCreatePlaylistOpen] = React.useState(false);
  // Follow ?tab= when a link (e.g. "back to Library") changes it.
  React.useEffect(() => {
    if (fromUrl && TABS.includes(fromUrl)) setTab(fromUrl);
  }, [fromUrl]);

  const liked = useLibrary((s) => s.liked);
  const likedOrder = useLibrary((s) => s.likedOrder);
  const recent = useLibrary((s) => s.recent);
  const playlists = useLibrary((s) => s.playlists);
  const clearRecent = useLibrary((s) => s.clearRecent);

  const likedSongs = React.useMemo(
    () => likedOrder.map((id) => liked[id]).filter(Boolean),
    [liked, likedOrder],
  );
  const selectedPlaylist = playlistId ? playlists.find((p) => p.id === playlistId) : null;

  if (!hydrated) return <LibrarySkeleton />;
  if (selectedPlaylist) return <LocalPlaylistView playlist={selectedPlaylist} />;

  const createPlaylist = (name: string) => {
    const playlist = useLibrary.getState().createPlaylist(name);
    router.push(`/library?playlist=${playlist.id}`);
  };

  return (
    <div className="animate-fade-in pt-2">
      <div className="flex items-center justify-between gap-4 mb-5">
        <h1 className="font-display text-[32px] sm:text-[40px] font-extrabold tracking-tight">Your Library</h1>
        <Button variant="subtle" onClick={() => setCreatePlaylistOpen(true)}>
          <Plus className="h-4 w-4" /> New playlist
        </Button>
      </div>

      <Tabs value={tab} onValueChange={(t) => setTab(t as Tab)}>
        <TabsList className="mb-6 overflow-x-auto scrollbar-none max-w-full">
          <TabsTrigger value="liked">
            <Heart className="h-3.5 w-3.5" /> Liked
          </TabsTrigger>
          <TabsTrigger value="playlists">
            <ListMusic className="h-3.5 w-3.5" /> Playlists
          </TabsTrigger>
          <TabsTrigger value="recent">
            <Clock className="h-3.5 w-3.5" /> Recent
          </TabsTrigger>
          <TabsTrigger value="taste">
            <Brain className="h-3.5 w-3.5" /> Your taste
          </TabsTrigger>
        </TabsList>

        <TabsContent value="liked">
          {likedSongs.length === 0 ? (
            <EmptyState
              icon={<Heart className="h-7 w-7" />}
              title="Songs you like will appear here"
              hint="Tap the heart on any song (or press L while it plays). Likes are the strongest signal for your recommendations."
            />
          ) : (
            <>
              <CollectionHeader
                art={
                  <div className="h-28 w-28 sm:h-36 sm:w-36 rounded-xl bg-brand grid place-items-center shadow-2xl shrink-0">
                    <Heart className="h-12 w-12 text-white fill-white" />
                  </div>
                }
                title="Liked Songs"
                meta={`${likedSongs.length} ${likedSongs.length === 1 ? "song" : "songs"}`}
                actions={
                  <>
                    <HeroPlayButton songs={likedSongs} label="Play liked songs" />
                    <HeroShuffleButton songs={likedSongs} />
                  </>
                }
              />
              <TrackList songs={likedSongs} />
            </>
          )}
        </TabsContent>

        <TabsContent value="playlists">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            <button
              onClick={() => setCreatePlaylistOpen(true)}
              className="group aspect-[4/5] rounded-2xl border-2 border-dashed border-white/12 hover:border-white/30 grid place-items-center text-text-muted hover:text-white transition-colors"
            >
              <span className="text-center">
                <span className="h-12 w-12 mx-auto mb-3 rounded-full bg-white/[0.06] group-hover:bg-white/10 grid place-items-center">
                  <Plus className="h-6 w-6" />
                </span>
                <span className="text-sm font-semibold">New playlist</span>
              </span>
            </button>
            {playlists.map((p) => (
              <PlaylistTile key={p.id} playlist={p} />
            ))}
          </div>
        </TabsContent>

        <TabsContent value="recent">
          {recent.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-7 w-7" />}
              title="Nothing played yet"
              hint="Your listening history shows up here."
            />
          ) : (
            <>
              <div className="flex items-center justify-between mb-3">
                <div className="text-sm text-text-muted">{recent.length} recent tracks</div>
                <Button variant="ghost" size="sm" onClick={clearRecent}>
                  Clear history
                </Button>
              </div>
              <TrackList songs={recent} />
            </>
          )}
        </TabsContent>

        <TabsContent value="taste">
          <TasteTab />
        </TabsContent>
      </Tabs>
      <PlaylistNameDialog
        open={createPlaylistOpen}
        onOpenChange={setCreatePlaylistOpen}
        onCreate={createPlaylist}
      />
    </div>
  );
}

function CollectionHeader({
  art,
  title,
  meta,
  actions,
}: {
  art: React.ReactNode;
  title: string;
  meta: string;
  actions: React.ReactNode;
}) {
  return (
    <div className="flex items-end gap-5 mb-6">
      {art}
      <div className="min-w-0">
        <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight truncate">{title}</h2>
        <div className="text-sm text-text-muted mt-1.5">{meta}</div>
        <div className="flex items-center gap-2 mt-4">{actions}</div>
      </div>
    </div>
  );
}

function playlistSongs(p: LocalPlaylist): Song[] {
  return p.songIds.map((id) => p.songs[id]).filter(Boolean);
}

function PlaylistTile({ playlist }: { playlist: LocalPlaylist }) {
  const songs = playlistSongs(playlist);
  return (
    <Link href={`/library?playlist=${playlist.id}`} className="group block p-2.5 -m-2.5 rounded-2xl hover:bg-white/[0.04] transition-colors">
      {songs.length ? (
        <Mosaic images={songs.map((s) => s.imageLow || s.image)} className="aspect-square w-full shadow-lg" rounded="rounded-xl" />
      ) : (
        <div className="aspect-square w-full rounded-xl bg-linear-to-br from-accent/30 to-accent-2/25 grid place-items-center">
          <ListMusic className="h-10 w-10 text-white/80" />
        </div>
      )}
      <div className="mt-2.5 text-[14px] font-semibold truncate">{playlist.name}</div>
      <div className="text-[12.5px] text-text-muted">
        {songs.length} {songs.length === 1 ? "song" : "songs"}
      </div>
    </Link>
  );
}

function LocalPlaylistView({ playlist }: { playlist: LocalPlaylist }) {
  const router = useRouter();
  const songs = React.useMemo(() => playlistSongs(playlist), [playlist]);

  return (
    <div className="animate-fade-in pt-2">
      <Link href="/library?tab=playlists" className="inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-white mb-4">
        <ArrowLeft className="h-4 w-4" /> Library
      </Link>
      <CollectionHeader
        art={
          songs.length ? (
            <Mosaic images={songs.map((s) => s.image)} className="h-28 w-28 sm:h-36 sm:w-36 shadow-2xl" rounded="rounded-xl" />
          ) : (
            <div className="h-28 w-28 sm:h-36 sm:w-36 rounded-xl bg-linear-to-br from-accent/30 to-accent-2/25 grid place-items-center shrink-0">
              <ListMusic className="h-12 w-12 text-white" />
            </div>
          )
        }
        title={playlist.name}
        meta={`Your playlist · ${songs.length} ${songs.length === 1 ? "song" : "songs"}`}
        actions={
          <>
            <HeroPlayButton songs={songs} label="Play playlist" />
            <HeroShuffleButton songs={songs} />
            <HeroIconButton
              label="Rename"
              onClick={() => {
                const name = window.prompt("New name", playlist.name);
                if (name && name.trim()) useLibrary.getState().renamePlaylist(playlist.id, name.trim());
              }}
            >
              <Pencil className="h-4 w-4" />
            </HeroIconButton>
            <HeroIconButton
              label="Delete playlist"
              onClick={() => {
                if (window.confirm(`Delete "${playlist.name}"?`)) {
                  useLibrary.getState().deletePlaylist(playlist.id);
                  router.replace("/library?tab=playlists");
                  toast(`Deleted “${playlist.name}”`);
                }
              }}
            >
              <Trash2 className="h-4 w-4" />
            </HeroIconButton>
          </>
        }
      />
      {songs.length ? (
        <TrackList songs={songs} />
      ) : (
        <EmptyState
          icon={<ListMusic className="h-7 w-7" />}
          title="This playlist is empty"
          hint="Use “Add to playlist” in any song's ⋯ menu."
        />
      )}
    </div>
  );
}

/** What the recommender has learned, and the controls to correct it. */
function TasteTab() {
  const src = useTasteSource();
  const resetTaste = useLibrary((s) => s.resetTaste);
  const undoDislike = useLibrary((s) => s.undoDislike);

  const { artists, languages, totals } = React.useMemo(() => {
    const stats = Object.values(src.stats);
    const totals = {
      songs: stats.length,
      seconds: stats.reduce((t, s) => t + s.listenSec, 0),
      finished: stats.reduce((t, s) => t + s.completes, 0),
      skipped: stats.reduce((t, s) => t + s.skips, 0),
    };
    const langs = Object.entries(buildProfile(src).languages).sort((a, b) => b[1] - a[1]);
    return { artists: topArtists(src, 10), languages: langs, totals };
  }, [src]);

  const dislikedSongs = Object.values(src.disliked).filter((v): v is SongLite => typeof v === "object");
  const peak = Math.max(1e-6, ...artists.map((a) => a.score));
  const empty = totals.songs === 0 && Object.keys(src.liked).length === 0;

  return (
    <div className="space-y-8">
      <div className="surface-card p-5 sm:p-6 relative overflow-hidden">
        <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-accent/20 blur-3xl" aria-hidden />
        <h2 className="font-display text-xl font-bold">How your recommendations learn</h2>
        <p className="text-sm text-text-muted mt-2 max-w-2xl leading-relaxed">
          Songs you <b className="text-white">finish</b> count for them, songs you <b className="text-white">skip early</b>{" "}
          count against them, and <b className="text-white">likes</b> count most. Recent listening matters more than old
          listening. All of this stays in this browser — nothing is sent anywhere except a short summary when we fetch
          your mixes.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
          <Stat label="Songs heard" value={totals.songs.toLocaleString()} />
          <Stat label="Listening time" value={formatDuration(totals.seconds)} />
          <Stat label="Played to the end" value={totals.finished.toLocaleString()} />
          <Stat label="Skipped early" value={totals.skipped.toLocaleString()} />
        </div>
      </div>

      {empty ? (
        <EmptyState
          icon={<Brain className="h-7 w-7" />}
          title="Nothing learned yet"
          hint="Play a few songs and like the ones you love — your mixes on Home start adapting right away."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-8">
          <section>
            <h3 className="font-display text-lg font-bold mb-3">Artists you come back to</h3>
            <div className="space-y-1">
              {artists.map((a, i) => (
                <Link
                  key={a.name}
                  href={`/search?q=${encodeURIComponent(a.name)}`}
                  className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.05] transition-colors"
                >
                  <span className="w-5 text-right text-sm text-text-dim tabular-nums">{i + 1}</span>
                  <Cover src={a.image} className="h-10 w-10" rounded="rounded-full" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] font-semibold truncate">{a.name}</div>
                    <div className="h-1.5 mt-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                      <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(6, (a.score / peak) * 100)}%` }} />
                    </div>
                  </div>
                </Link>
              ))}
              {!artists.length && <p className="text-sm text-text-muted">Keep listening — favourites show up here.</p>}
            </div>
          </section>

          <section>
            <h3 className="font-display text-lg font-bold mb-3">Languages</h3>
            {languages.length ? (
              <div className="space-y-3">
                {languages.map(([lang, share]) => (
                  <div key={lang}>
                    <div className="flex justify-between text-sm">
                      <span className="capitalize font-medium">{lang}</span>
                      <span className="text-text-muted tabular-nums">{Math.round(share * 100)}%</span>
                    </div>
                    <div className="h-2 mt-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(3, share * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-text-muted">Not enough listening yet.</p>
            )}
          </section>
        </div>
      )}

      <section>
        <h3 className="font-display text-lg font-bold mb-1 flex items-center gap-2">
          <ThumbsDown className="h-4 w-4" /> Not for me
        </h3>
        <p className="text-sm text-text-muted mb-3">
          Songs you hid. They won&apos;t be recommended, and their artists show up less.
        </p>
        {dislikedSongs.length ? (
          <div className="surface-card p-2">
            {dislikedSongs.map((s) => (
              <div key={s.id} className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.04]">
                <Cover src={s.image} className="h-10 w-10" rounded="rounded-md" />
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-medium truncate">{s.name}</div>
                  <div className="text-[12.5px] text-text-muted truncate">{s.primaryArtists}</div>
                </div>
                <Button variant="outline" size="xs" onClick={() => undoDislike(s.id)}>
                  Undo
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-text-dim">Nothing hidden. Use “Not for me” in a song&apos;s menu or the 👎 in the player.</p>
        )}
      </section>

      <section className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="font-semibold">Start fresh</div>
          <div className="text-sm text-text-muted">
            Forget listening history and hidden songs. Your likes and playlists stay.
          </div>
        </div>
        <Button
          variant="outline"
          className={cn("shrink-0")}
          onClick={() => {
            if (!window.confirm("Reset what the recommender has learned?")) return;
            resetTaste();
            try {
              sessionStorage.removeItem(HOME_RECS_CACHE_KEY);
            } catch {}
            toast("Recommendations reset");
          }}
        >
          <RotateCcw className="h-4 w-4" /> Reset recommendations
        </Button>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/[0.04] border border-white/[0.06] p-3.5">
      <div className="font-display text-2xl font-bold tabular-nums">{value}</div>
      <div className="text-[12px] text-text-muted mt-0.5">{label}</div>
    </div>
  );
}

function formatDuration(sec: number) {
  if (sec < 60) return `${Math.round(sec)}s`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

function EmptyState({ icon, title, hint }: { icon: React.ReactNode; title: string; hint: string }) {
  return (
    <div className="surface-card px-6 py-14 text-center">
      <div className="h-14 w-14 mx-auto mb-4 rounded-full bg-white/[0.06] grid place-items-center text-text-muted">
        {icon}
      </div>
      <div className="text-lg font-semibold mb-1">{title}</div>
      <div className="text-sm text-text-muted max-w-md mx-auto">{hint}</div>
    </div>
  );
}

function LibrarySkeleton() {
  return (
    <div className="pt-2 space-y-5">
      <div className="skeleton h-10 w-56 rounded-xl" />
      <div className="flex gap-2">
        {[80, 96, 80, 108].map((w, i) => (
          <div key={i} className="skeleton h-9 rounded-full" style={{ width: w }} />
        ))}
      </div>
      <div className="space-y-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skeleton h-14 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
