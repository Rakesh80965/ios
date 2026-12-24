"use client";
import { Play, TrendingUp } from "lucide-react";
import type { Song } from "@/lib/types";
import { usePlayer } from "@/store/player";
import { SongRow } from "@/components/cards/song-row";
import { SectionHeader } from "@/components/cards/rail";

/** Numbered "Trending now" chart in two columns on wide screens. */
export function TrendingList({ songs }: { songs: Song[] }) {
  const playQueue = usePlayer((s) => s.playQueue);
  const top = songs.slice(0, 12);
  if (!top.length) return null;
  return (
    <section className="mb-10">
      <SectionHeader
        eyebrow={
          <span className="inline-flex items-center gap-1.5">
            <TrendingUp className="h-3.5 w-3.5 text-accent-3" /> Charts
          </span>
        }
        title="Trending now"
        subtitle="What everyone's playing this week"
        action={
          <button
            onClick={() => playQueue(songs, 0)}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white text-black text-sm font-bold btn-3d shrink-0"
          >
            <Play className="h-4 w-4 fill-black" /> Play all
          </button>
        }
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 -mx-2">
        {top.map((s, i) => (
          <SongRow key={s.id} song={s} index={i} queue={songs} showAlbum={false} />
        ))}
      </div>
    </section>
  );
}
