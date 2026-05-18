"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Heart, ListMusic, Plus, Trash2, Music2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLibrary } from "@/store/library";
import { usePlayer } from "@/store/player";
import { TrackList } from "@/components/detail/track-list";

export function LibraryClient() {
  const router = useRouter();
  const params = useSearchParams();
  const playlistId = params.get("playlist");
  const initialTab = params.get("tab") ?? (playlistId ? "playlists" : "liked");
  // Tab state is local — avoids a route navigation on every tab click, which
  // was making the buttons feel laggy.
  const [tab, setTab] = React.useState<string>(initialTab);

  const liked = useLibrary((s) => s.liked);
  const likedOrder = useLibrary((s) => s.likedOrder);
  const recent = useLibrary((s) => s.recent);
  const playlists = useLibrary((s) => s.playlists);
  const createPlaylist = useLibrary((s) => s.createPlaylist);
  const deletePlaylist = useLibrary((s) => s.deletePlaylist);
  const renamePlaylist = useLibrary((s) => s.renamePlaylist);
  const clearRecent = useLibrary((s) => s.clearRecent);
  const playQueue = usePlayer((s) => s.playQueue);

  const likedSongs = likedOrder.map((id) => liked[id]).filter(Boolean);

  const selectedPlaylist = playlistId ? playlists.find((p) => p.id === playlistId) : null;

  const switchTab = (t: string) => {
    setTab(t);
    // If we're currently viewing a playlist, clear the URL so the tabs view returns.
    if (playlistId) router.replace("/library", { scroll: false });
  };

  if (selectedPlaylist) {
    const songs = selectedPlaylist.songIds
      .map((id) => selectedPlaylist.songs[id])
      .filter(Boolean);
    return (
      <div className="animate-fade-in">
        <div className="flex items-end justify-between mb-6 gap-4 flex-wrap">
          <div className="flex items-center gap-5">
            <div className="h-32 w-32 rounded-md bg-linear-to-br from-accent/30 to-accent-2/30 grid place-items-center">
              <ListMusic className="h-12 w-12 text-white" />
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-text-muted mb-2">Playlist</div>
              <h1 className="text-4xl font-bold tracking-tight">{selectedPlaylist.name}</h1>
              <div className="text-sm text-text-muted mt-2">
                {songs.length} {songs.length === 1 ? "song" : "songs"}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="accent"
              onClick={() => songs.length && playQueue(songs, 0)}
              disabled={!songs.length}
            >
              Play
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                const name = window.prompt("New name", selectedPlaylist.name);
                if (name && name.trim()) renamePlaylist(selectedPlaylist.id, name.trim());
              }}
            >
              Rename
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                if (window.confirm(`Delete "${selectedPlaylist.name}"?`)) {
                  deletePlaylist(selectedPlaylist.id);
                  router.replace("/library");
                }
              }}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <TrackList songs={songs} />
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold tracking-tight">Your Library</h1>
        <Button
          variant="subtle"
          onClick={() => {
            const name = window.prompt("Playlist name?");
            if (name && name.trim()) {
              const p = createPlaylist(name.trim());
              router.push(`/library?playlist=${p.id}`);
            }
          }}
        >
          <Plus className="h-4 w-4 mr-1" /> New playlist
        </Button>
      </div>

      <Tabs value={tab} onValueChange={switchTab}>
        <TabsList>
          <TabsTrigger value="liked">
            <Heart className="h-3.5 w-3.5 mr-1.5" /> Liked
          </TabsTrigger>
          <TabsTrigger value="playlists">
            <ListMusic className="h-3.5 w-3.5 mr-1.5" /> Playlists
          </TabsTrigger>
          <TabsTrigger value="recent">
            <Clock className="h-3.5 w-3.5 mr-1.5" /> Recently played
          </TabsTrigger>
        </TabsList>

        <TabsContent value="liked">
          {likedSongs.length === 0 ? (
            <EmptyState
              icon={<Heart className="h-8 w-8" />}
              title="No liked songs yet"
              hint="Tap the heart on any song to add it here."
            />
          ) : (
            <>
              <div className="flex items-end gap-5 mb-6">
                <div className="h-32 w-32 rounded-md bg-linear-to-br from-accent to-accent-2 grid place-items-center shadow-2xl">
                  <Heart className="h-12 w-12 text-white fill-white" />
                </div>
                <div>
                  <div className="text-xs uppercase tracking-wider text-text-muted mb-2">Playlist</div>
                  <h2 className="text-4xl font-bold tracking-tight">Liked Songs</h2>
                  <div className="text-sm text-text-muted mt-2">{likedSongs.length} songs</div>
                  <div className="mt-3">
                    <Button variant="accent" onClick={() => playQueue(likedSongs, 0)}>
                      Play
                    </Button>
                  </div>
                </div>
              </div>
              <TrackList songs={likedSongs} />
            </>
          )}
        </TabsContent>

        <TabsContent value="playlists">
          {playlists.length === 0 ? (
            <EmptyState
              icon={<ListMusic className="h-8 w-8" />}
              title="No playlists yet"
              hint="Create one to organize your favorite tracks."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {playlists.map((p) => (
                <button
                  key={p.id}
                  onClick={() => router.push(`/library?playlist=${p.id}`)}
                  className="surface-card hover-lift flex items-center gap-4 p-3 text-left"
                >
                  <div className="h-16 w-16 rounded-md bg-linear-to-br from-accent/30 to-accent-2/30 grid place-items-center shrink-0">
                    <Music2 className="h-6 w-6 text-white/80" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{p.name}</div>
                    <div className="text-xs text-text-muted">
                      {p.songIds.length} {p.songIds.length === 1 ? "song" : "songs"}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="recent">
          {recent.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-8 w-8" />}
              title="Nothing played yet"
              hint="Start playing to build your history."
            />
          ) : (
            <>
              <div className="flex items-center justify-between mb-4">
                <div className="text-sm text-text-muted">{recent.length} recent tracks</div>
                <Button variant="ghost" size="sm" onClick={clearRecent}>
                  Clear
                </Button>
              </div>
              <TrackList songs={recent} />
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function EmptyState({
  icon,
  title,
  hint,
}: {
  icon: React.ReactNode;
  title: string;
  hint: string;
}) {
  return (
    <div className="surface-card p-12 text-center">
      <div className="h-16 w-16 mx-auto mb-4 rounded-full bg-white/5 grid place-items-center text-text-muted">
        {icon}
      </div>
      <div className="text-lg font-semibold mb-1">{title}</div>
      <div className="text-sm text-text-muted">{hint}</div>
    </div>
  );
}
