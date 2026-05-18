"use client";
import * as React from "react";
import { Clock } from "lucide-react";
import { SongRow } from "@/components/cards/song-row";
import type { Song } from "@/lib/types";

export function TrackList({ songs, showAlbum = true }: { songs: Song[]; showAlbum?: boolean }) {
  if (!songs.length) {
    return (
      <div className="surface-card p-8 text-center text-text-muted text-sm">
        No songs in this list.
      </div>
    );
  }
  return (
    <div>
      <div className="grid grid-cols-[28px_44px_1fr_auto_auto_36px] gap-3 px-3 py-2 border-b border-white/8 text-[11px] uppercase tracking-wider text-text-dim sticky top-0 backdrop-blur z-10">
        <div className="text-center">#</div>
        <div />
        <div>Title</div>
        {showAlbum ? <div className="hidden md:block">Album</div> : <div />}
        <div className="hidden sm:flex items-center"><Clock className="h-3.5 w-3.5" /></div>
        <div />
      </div>
      <div className="surface-card p-2 mt-2">
        {songs.map((song, i) => (
          <SongRow key={song.id} song={song} index={i} queue={songs} showAlbum={showAlbum} />
        ))}
      </div>
    </div>
  );
}
