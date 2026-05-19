"use client";
import * as React from "react";
import Link from "next/link";
import { MoreHorizontal, Pause, Play, Share2 } from "lucide-react";
import { LikeButton } from "@/components/like-button";
import { ShareDialog } from "@/components/share-dialog";
import { selectCurrent, usePlayer } from "@/store/player";
import { useLibrary } from "@/store/library";
import type { Song } from "@/lib/types";
import { cn, formatTime } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from "@/components/ui/dropdown-menu";
import { SourceBadge } from "@/components/source-badge";

export interface SongRowProps {
  song: Song;
  index?: number;
  queue?: Song[];
  showAlbum?: boolean;
  showImage?: boolean;
  className?: string;
  /** When set to "search", also pushes the song to library.searchedSongs on play. */
  playedFrom?: "search" | "other";
}

export function SongRow({
  song,
  index,
  queue,
  showAlbum = true,
  showImage = true,
  className,
  playedFrom,
}: SongRowProps) {
  const current = usePlayer(selectCurrent);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const playSong = usePlayer((s) => s.playSong);
  const togglePlay = usePlayer((s) => s.togglePlay);
  const playNext = usePlayer((s) => s.playNext);
  const addToQueue = usePlayer((s) => s.addToQueue);

  const liked = useLibrary((s) => !!s.liked[song.id]);
  const toggleLike = useLibrary((s) => s.toggleLike);
  const playlists = useLibrary((s) => s.playlists);
  const addToPlaylist = useLibrary((s) => s.addSongToPlaylist);
  const createPlaylist = useLibrary((s) => s.createPlaylist);
  const pushSearchedSong = useLibrary((s) => s.pushSearchedSong);

  const isCurrent = current?.id === song.id;
  const [hydrating, setHydrating] = React.useState(false);
  const [shareOpen, setShareOpen] = React.useState(false);

  // Some sources (autocomplete) return songs without `encrypted_media_url`.
  // Hydrate JUST the clicked song. Auto-advance will hydrate later songs lazily.
  const hydrateAndPlay = async () => {
    let toPlay: Song = song;
    // JioSaavn autocomplete songs come without media URLs — hydrate on demand.
    // YouTube songs already have a playable proxy URL set at search time.
    if (toPlay.source !== "youtube" && song.downloadUrls.length === 0) {
      setHydrating(true);
      try {
        const r = await fetch(`/api/song?id=${encodeURIComponent(song.id)}`);
        if (r.ok) toPlay = (await r.json()) as Song;
      } finally {
        setHydrating(false);
      }
    }
    const newQueue = queue ? queue.map((s) => (s.id === song.id ? toPlay : s)) : undefined;
    playSong(toPlay, newQueue);
    if (playedFrom === "search") pushSearchedSong(toPlay);
  };

  const handlePlay = () => {
    if (isCurrent) {
      togglePlay();
    } else {
      hydrateAndPlay();
    }
  };

  return (
    <div
      onDoubleClick={handlePlay}
      className={cn(
        "group grid items-center gap-3 px-3 py-2 rounded-md hover:bg-white/5 transition-colors",
        showImage
          ? "grid-cols-[28px_44px_1fr_auto_auto_36px]"
          : "grid-cols-[28px_1fr_auto_auto_36px]",
        isCurrent && "bg-white/5",
        className,
      )}
    >
      <div className="text-sm text-[var(--color-text-muted)] tabular-nums text-center relative">
        {isCurrent && isPlaying ? (
          <span className="equalizer" aria-hidden>
            <span /><span /><span /><span />
          </span>
        ) : (
          <>
            <span className="group-hover:hidden">{(index ?? 0) + 1}</span>
            <button
              onClick={handlePlay}
              className="hidden group-hover:grid place-items-center w-7 h-7 -m-0.5 mx-auto rounded-md hover:bg-white/10"
              aria-label={isCurrent && isPlaying ? "Pause" : `Play ${song.name}`}
            >
              {isCurrent && isPlaying ? (
                <Pause className="h-4 w-4 fill-white" />
              ) : (
                <Play className="h-4 w-4 fill-white" />
              )}
            </button>
          </>
        )}
      </div>

      {showImage && (
        <div className="relative h-11 w-11 rounded-md overflow-hidden bg-white/4">
          {song.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={song.image} alt="" className="w-full h-full object-cover" loading="lazy" />
          ) : null}
        </div>
      )}

      <div className="min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={cn(
              "text-sm font-medium truncate",
              isCurrent && "text-[var(--color-accent)]",
            )}
          >
            {song.name}
          </span>
          {song.source === "youtube" && (
            <SourceBadge source="youtube" showLabel={false} className="shrink-0" />
          )}
        </div>
        <div className="text-xs text-[var(--color-text-muted)] line-clamp-1 mt-0.5">
          {song.primaryArtists}
        </div>
      </div>

      {showAlbum && (
        <div className="hidden md:block text-xs text-[var(--color-text-muted)] truncate max-w-[180px]">
          {song.album?.id ? (
            <Link href={`/album/${song.album.id}`} className="hover:underline hover:text-white">
              {song.album?.name}
            </Link>
          ) : (
            song.album?.name
          )}
        </div>
      )}

      <div className={cn("opacity-0 group-hover:opacity-100 transition-opacity", liked && "opacity-100")}>
        <LikeButton song={song} size="sm" />
      </div>

      <div className="text-xs text-[var(--color-text-muted)] tabular-nums hidden sm:block">
        {song.duration ? formatTime(song.duration) : ""}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className="h-8 w-8 grid place-items-center rounded-full opacity-0 group-hover:opacity-100 hover:bg-white/8"
            aria-label="More options"
            onClick={(e) => e.stopPropagation()}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => playNext(song)}>Play next</DropdownMenuItem>
          <DropdownMenuItem onClick={() => addToQueue(song)}>Add to queue</DropdownMenuItem>
          <DropdownMenuItem onClick={() => toggleLike(song)}>
            {liked ? "Remove from Liked" : "Save to Liked"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setShareOpen(true)}>
            <Share2 className="h-4 w-4" />
            Share
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Add to playlist</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem
                onClick={() => {
                  const name = window.prompt("Playlist name?");
                  if (name && name.trim()) {
                    const p = createPlaylist(name.trim());
                    addToPlaylist(p.id, song);
                  }
                }}
              >
                + New playlist
              </DropdownMenuItem>
              {playlists.length > 0 && <DropdownMenuSeparator />}
              {playlists.map((p) => (
                <DropdownMenuItem key={p.id} onClick={() => addToPlaylist(p.id, song)}>
                  {p.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          {song.album?.id && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href={`/album/${song.album.id}`}>Go to album</Link>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ShareDialog song={song} open={shareOpen} onOpenChange={setShareOpen} />
    </div>
  );
}
