"use client";
import * as React from "react";
import { Clock, Music2 } from "lucide-react";
import { SongRow } from "@/components/cards/song-row";
import type { Song } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Numbered song list. The column header lines up with SongRow on md+ — the
 * trailing columns there are the like+duration cluster (80px) and the menu (32px).
 */
export function TrackList({ songs, showAlbum = true }: { songs: Song[]; showAlbum?: boolean }) {
  if (!songs.length) {
    return (
      <div className="surface-card p-10 text-center text-text-muted text-sm">
        <Music2 className="h-8 w-8 mx-auto mb-3 opacity-50" />
        No songs in this list.
      </div>
    );
  }
  return (
    <div>
      <div
        className={cn(
          "hidden md:grid gap-3 px-5 pb-2 border-b border-white/[0.07] text-[11px] uppercase tracking-[0.14em] font-semibold text-text-dim",
          showAlbum
            ? "grid-cols-[28px_44px_minmax(0,1.4fr)_minmax(0,1fr)_80px_32px]"
            : "grid-cols-[28px_44px_minmax(0,1fr)_80px_32px]",
        )}
      >
        <div className="text-center">#</div>
        <div />
        <div>Title</div>
        {showAlbum && <div>Album</div>}
        <div className="flex justify-end pr-0.5">
          <Clock className="h-3.5 w-3.5" aria-label="Duration" />
        </div>
        <div />
      </div>
      <div className="p-2 -mx-2 md:mx-0 mt-1">
        {songs.map((song, i) => (
          <SongRow key={`${song.id}-${i}`} song={song} index={i} queue={songs} showAlbum={showAlbum} />
        ))}
      </div>
    </div>
  );
}
