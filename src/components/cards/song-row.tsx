"use client";
import * as React from "react";
import Link from "next/link";
import { MoreHorizontal, Pause, Play, Sparkles } from "lucide-react";
import { LikeButton } from "@/components/like-button";
import { ShareDialog } from "@/components/share-dialog";
import { SongMenuItems, isFromControl, usePlaySong } from "@/components/song-actions";
import { SourceBadge } from "@/components/source-badge";
import { Cover } from "@/components/ui/cover";
import type { Song } from "@/lib/types";
import { cn, formatTime } from "@/lib/utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export interface SongRowProps {
  song: Song;
  index?: number;
  queue?: Song[];
  showAlbum?: boolean;
  showImage?: boolean;
  /** Show the recommender's "why" line under the artists. */
  showReason?: boolean;
  /** Hide the leading track number (e.g. in compact lists). */
  hideIndex?: boolean;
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
  showReason = false,
  hideIndex = false,
  className,
  playedFrom,
}: SongRowProps) {
  const { play, isCurrent, isPlaying } = usePlaySong(
    song,
    queue,
    playedFrom === "search" ? "search" : undefined,
  );
  const [shareOpen, setShareOpen] = React.useState(false);

  return (
    <div
      onClick={(e) => !isFromControl(e) && play()}
      className={cn(
        "group grid items-center gap-3 px-2 sm:px-3 py-2 rounded-xl cursor-pointer select-none transition-colors",
        "hover:bg-white/[0.06] active:bg-white/[0.08]",
        hideIndex
          ? "grid-cols-[44px_minmax(0,1fr)_auto_auto]"
          : "grid-cols-[24px_44px_minmax(0,1fr)_auto_auto] sm:grid-cols-[28px_44px_minmax(0,1fr)_auto_auto]",
        showAlbum && "md:grid-cols-[28px_44px_minmax(0,1.4fr)_minmax(0,1fr)_auto_auto]",
        showAlbum && hideIndex && "md:grid-cols-[44px_minmax(0,1.4fr)_minmax(0,1fr)_auto_auto]",
        !showImage && "!grid-cols-[28px_minmax(0,1fr)_auto_auto]",
        isCurrent && "bg-white/[0.05]",
        className,
      )}
    >
      {!hideIndex && (
        <div className="relative grid place-items-center text-sm text-text-dim tabular-nums">
          {isPlaying ? (
            <span className="equalizer group-hover:hidden" aria-hidden>
              <span />
              <span />
              <span />
              <span />
            </span>
          ) : (
            <span className={cn("group-hover:invisible", isCurrent && "text-accent")}>
              {(index ?? 0) + 1}
            </span>
          )}
          <button
            onClick={play}
            className="absolute inset-0 hidden group-hover:grid place-items-center text-white"
            aria-label={isPlaying ? "Pause" : `Play ${song.name}`}
          >
            {isPlaying ? <Pause className="h-4 w-4 fill-white" /> : <Play className="h-4 w-4 fill-white" />}
          </button>
        </div>
      )}

      {showImage && (
        <div className="relative">
          <Cover src={song.imageLow || song.image} className="h-11 w-11" rounded="rounded-md" />
          {hideIndex && (
            <button
              onClick={play}
              className={cn(
                "absolute inset-0 grid place-items-center rounded-md bg-black/50 text-white transition-opacity",
                isCurrent ? "opacity-100" : "opacity-0 group-hover:opacity-100",
              )}
              aria-label={isPlaying ? "Pause" : `Play ${song.name}`}
            >
              {isPlaying ? (
                <span className="equalizer" aria-hidden>
                  <span />
                  <span />
                  <span />
                  <span />
                </span>
              ) : (
                <Play className="h-4 w-4 fill-white" />
              )}
            </button>
          )}
        </div>
      )}

      <div className="min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className={cn("text-[14.5px] font-semibold truncate", isCurrent && "text-accent")}>
            {song.name}
          </span>
          {(song.source === "youtube" || song.source === "ytmusic") && (
            <SourceBadge source={song.source} showLabel={false} className="shrink-0" />
          )}
        </div>
        <div className="text-[13px] text-text-muted truncate mt-0.5">{song.primaryArtists}</div>
        {showReason && song.reason && (
          <div className="mt-1 flex items-center gap-1 text-[11.5px] font-medium text-accent/90 truncate">
            <Sparkles className="h-3 w-3 shrink-0" />
            <span className="truncate">{song.reason}</span>
          </div>
        )}
      </div>

      {showAlbum && (
        <div className="hidden md:block text-[13px] text-text-muted truncate">
          {song.album?.id ? (
            <Link href={`/album/${song.album.id}`} className="hover:underline hover:text-white">
              {song.album?.name}
            </Link>
          ) : (
            song.album?.name
          )}
        </div>
      )}

      <div className="flex items-center gap-1 sm:gap-2">
        <LikeButton song={song} size="sm" className="hidden sm:inline-grid opacity-0 group-hover:opacity-100 aria-pressed:opacity-100" />
        <span className="hidden sm:block w-10 text-right text-[13px] text-text-dim tabular-nums">
          {song.duration ? formatTime(song.duration) : ""}
        </span>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className="h-8 w-8 grid place-items-center rounded-full text-text-muted hover:text-white hover:bg-white/10 sm:opacity-0 sm:group-hover:opacity-100 data-[state=open]:opacity-100 transition-opacity"
            aria-label={`More options for ${song.name}`}
          >
            <MoreHorizontal className="h-[18px] w-[18px]" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[220px]">
          <SongMenuItems song={song} onShare={() => setShareOpen(true)} />
        </DropdownMenuContent>
      </DropdownMenu>

      <ShareDialog song={song} open={shareOpen} onOpenChange={setShareOpen} />
    </div>
  );
}
