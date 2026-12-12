"use client";
import * as React from "react";
import Link from "next/link";
import { Heart, Play, Pause, Search, Disc3 } from "lucide-react";
import type { Song } from "@/lib/types";
import { useLibrary } from "@/store/library";
import { selectCurrent, usePlayer } from "@/store/player";
import { useHydrated } from "@/components/providers";
import { Cover } from "@/components/ui/cover";
import { useTasteSource } from "@/lib/use-library-snapshot";
import { scoreLibrary } from "@/lib/taste";
import { cn } from "@/lib/utils";

/**
 * "Jump back in" — compact tiles for Liked Songs and the songs you've been
 * enjoying lately. Tapping a song starts a radio from it, so the music keeps
 * going with similar tracks.
 */
export function QuickPicks() {
  const hydrated = useHydrated();
  const src = useTasteSource();
  const likedOrder = useLibrary((s) => s.likedOrder);
  const liked = useLibrary((s) => s.liked);

  const picks = React.useMemo(() => {
    // Recently played, minus anything skipped more than enjoyed.
    const scores = new Map(scoreLibrary(src).map((x) => [x.song.id, x.score]));
    return src.recent.filter((s) => (scores.get(s.id) ?? 0) >= 0 && !src.disliked[s.id]).slice(0, 7);
  }, [src]);

  if (!hydrated) {
    return (
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 mb-10">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="skeleton h-14 rounded-xl" />
        ))}
      </div>
    );
  }

  if (!picks.length && !likedOrder.length) return <StarterTiles />;

  const likedSongs = likedOrder.map((id) => liked[id]).filter(Boolean);
  return (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 mb-10">
      {likedSongs.length > 0 && <LikedTile songs={likedSongs} />}
      {picks.map((s) => (
        <SongTile key={s.id} song={s} />
      ))}
    </div>
  );
}

const tileClass =
  "group relative flex items-center gap-3 h-14 sm:h-16 pr-3 rounded-xl overflow-hidden bg-white/[0.06] hover:bg-white/[0.11] transition-colors text-left";

function SongTile({ song }: { song: Song }) {
  const isCurrent = usePlayer((s) => selectCurrent(s)?.id === song.id);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const onClick = () => {
    const p = usePlayer.getState();
    if (isCurrent) p.togglePlay();
    else p.startRadio(song);
  };
  return (
    <button onClick={onClick} className={tileClass} title={`${song.name} — start radio`}>
      <Cover src={song.imageLow || song.image} className="h-14 w-14 sm:h-16 sm:w-16 shadow-lg" rounded="rounded-none" />
      <div className="min-w-0 flex-1">
        <div className={cn("text-[13px] sm:text-sm font-bold line-clamp-2 leading-tight", isCurrent && "text-accent")}>
          {song.name}
        </div>
      </div>
      <span
        className={cn(
          "hidden sm:grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-black shadow-xl transition-all",
          isCurrent ? "opacity-100" : "opacity-0 group-hover:opacity-100",
        )}
      >
        {isCurrent && isPlaying ? <Pause className="h-4 w-4 fill-black" /> : <Play className="h-4 w-4 fill-black ml-0.5" />}
      </span>
    </button>
  );
}

function LikedTile({ songs }: { songs: Song[] }) {
  const playQueue = usePlayer((s) => s.playQueue);
  return (
    <div className={tileClass}>
      <Link href="/library?tab=liked" className="absolute inset-0" aria-label="Open Liked Songs" />
      <div className="relative h-14 w-14 sm:h-16 sm:w-16 bg-brand grid place-items-center shrink-0">
        <Heart className="h-6 w-6 text-white fill-white" />
      </div>
      <div className="relative min-w-0 flex-1 pointer-events-none">
        <div className="text-[13px] sm:text-sm font-bold truncate">Liked Songs</div>
        <div className="text-[11.5px] text-text-muted">{songs.length} songs</div>
      </div>
      <button
        onClick={() => playQueue(songs, 0)}
        className="relative hidden sm:grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-black shadow-xl opacity-0 group-hover:opacity-100 transition-all"
        aria-label="Play Liked Songs"
      >
        <Play className="h-4 w-4 fill-black ml-0.5" />
      </button>
    </div>
  );
}

/** Shown before the listener has any history. */
function StarterTiles() {
  const tiles = [
    {
      href: "/album/ft4MGKjYem0_",
      title: "Dhurandhar",
      subtitle: "Featured album",
      image: "https://c.saavncdn.com/475/Dhurandhar-Hindi-2025-20260203083204-500x500.jpg",
    },
    { href: "/search", title: "Search everything", subtitle: "JioSaavn + YouTube Music", icon: Search },
    { href: "/library", title: "Your Library", subtitle: "Likes · playlists · history", icon: Disc3 },
  ];
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-10">
      {tiles.map((t) => (
        <Link key={t.href} href={t.href} className={tileClass}>
          {t.image ? (
            <Cover src={t.image} className="h-14 w-14 sm:h-16 sm:w-16" rounded="rounded-none" />
          ) : (
            <div className="h-14 w-14 sm:h-16 sm:w-16 grid place-items-center bg-brand shrink-0">
              {t.icon && <t.icon className="h-6 w-6 text-white" />}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-sm font-bold truncate">{t.title}</div>
            <div className="text-[11.5px] text-text-muted truncate">{t.subtitle}</div>
          </div>
        </Link>
      ))}
    </div>
  );
}
