"use client";
import * as React from "react";
import { MoreHorizontal, Pause, Play } from "lucide-react";
import type { Song } from "@/lib/types";
import { Cover } from "@/components/ui/cover";
import { SongMenuItems, isFromControl, usePlaySong } from "@/components/song-actions";
import { ShareDialog } from "@/components/share-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/** Square song tile for horizontal rails. Plays within `queue` on click. */
export function SongCard({
  song,
  queue,
  showReason = true,
  className,
}: {
  song: Song;
  queue?: Song[];
  showReason?: boolean;
  className?: string;
}) {
  const { play, isCurrent, isPlaying } = usePlaySong(song, queue);
  const [shareOpen, setShareOpen] = React.useState(false);

  return (
    <div
      className={cn(
        "group relative rounded-2xl p-2.5 transition-colors hover:bg-white/[0.06] cursor-pointer",
        className,
      )}
      onClick={(e) => !isFromControl(e) && play()}
    >
      <div className="relative">
        <Cover
          src={song.image}
          alt={song.name}
          className="aspect-square w-full shadow-[0_14px_30px_-14px_rgba(0,0,0,0.8)]"
          rounded="rounded-xl"
          imgClassName="transition-transform duration-700 ease-out group-hover:scale-[1.05]"
        />
        <button
          onClick={play}
          className={cn(
            "absolute right-2 bottom-2 h-11 w-11 rounded-full grid place-items-center bg-white text-black btn-3d",
            "transition-all duration-300",
            isCurrent
              ? "opacity-100 translate-y-0"
              : "opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0",
          )}
          aria-label={isPlaying ? "Pause" : `Play ${song.name}`}
        >
          {isPlaying ? <Pause className="h-5 w-5 fill-black" /> : <Play className="h-5 w-5 fill-black ml-0.5" />}
        </button>
        <div className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 transition-opacity">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="h-8 w-8 grid place-items-center rounded-full bg-black/55 backdrop-blur text-white hover:bg-black/75"
                aria-label={`More options for ${song.name}`}
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[220px]">
              <SongMenuItems song={song} onShare={() => setShareOpen(true)} />
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div className="mt-2.5 px-0.5">
        <div className={cn("text-[14px] font-semibold truncate", isCurrent && "text-accent")}>{song.name}</div>
        <div className="text-[12.5px] text-text-muted truncate mt-0.5">{song.primaryArtists}</div>
        {showReason && song.reason && (
          <div className="text-[11.5px] text-accent/85 truncate mt-1 font-medium">{song.reason}</div>
        )}
      </div>
      <ShareDialog song={song} open={shareOpen} onOpenChange={setShareOpen} />
    </div>
  );
}
