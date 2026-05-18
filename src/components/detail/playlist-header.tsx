"use client";
import * as React from "react";
import { Play, Pause, Heart, Share2 } from "lucide-react";
import type { Playlist } from "@/lib/types";
import { selectCurrent, usePlayer } from "@/store/player";
import { useLibrary } from "@/store/library";
import { Button } from "@/components/ui/button";

export function PlaylistHeader({ playlist }: { playlist: Playlist }) {
  const current = usePlayer(selectCurrent);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const togglePlay = usePlayer((s) => s.togglePlay);
  const playQueue = usePlayer((s) => s.playQueue);

  const songs = playlist.songs ?? [];
  const ids = new Set(songs.map((s) => s.id));
  const isPLPlaying = isPlaying && current && ids.has(current.id);

  return (
    <div className="relative -mx-3 lg:-mx-6 -mt-6 mb-6">
      <div
        className="absolute inset-0 -z-10"
        style={{
          background: playlist.image
            ? `linear-gradient(180deg, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.7) 60%, var(--color-bg) 100%), url(${playlist.image}) center/cover no-repeat`
            : undefined,
          filter: "saturate(120%) blur(4px)",
        }}
      />
      <div className="px-3 lg:px-6 pt-10 pb-8 flex flex-col md:flex-row items-end gap-6">
        <div className="h-48 w-48 md:h-56 md:w-56 rounded-md overflow-hidden shadow-2xl shrink-0 bg-white/4">
          {playlist.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={playlist.image} alt={playlist.name} className="w-full h-full object-cover" />
          )}
        </div>
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-wider text-white/70 mb-2">Playlist</div>
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-gradient line-clamp-2">
            {playlist.name}
          </h1>
          <div className="text-sm text-white/80 mt-4 line-clamp-2">
            {playlist.subtitle}
            {playlist.songCount ? (
              <span className="text-white/60"> · {playlist.songCount} songs</span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="px-3 lg:px-6 pb-6 flex items-center gap-3">
        <Button
          variant="accent"
          size="iconXl"
          onClick={() => {
            if (isPLPlaying || (current && ids.has(current.id))) {
              togglePlay();
            } else if (songs.length) {
              playQueue(songs, 0);
            }
          }}
          aria-label={isPLPlaying ? "Pause" : "Play playlist"}
        >
          {isPLPlaying ? <Pause className="h-6 w-6 fill-white" /> : <Play className="h-6 w-6 fill-white ml-0.5" />}
        </Button>
        <Button variant="ghost" size="iconMd" aria-label="Like" onClick={() => {
          const lib = useLibrary.getState();
          songs.forEach((s) => !lib.liked[s.id] && lib.toggleLike(s));
        }}>
          <Heart className="h-5 w-5" />
        </Button>
        <Button
          variant="ghost"
          size="iconMd"
          aria-label="Share"
          onClick={() => {
            if (navigator.clipboard && playlist.url) {
              navigator.clipboard.writeText(playlist.url);
            }
          }}
        >
          <Share2 className="h-5 w-5" />
        </Button>
      </div>
    </div>
  );
}
