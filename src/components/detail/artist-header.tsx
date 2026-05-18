"use client";
import * as React from "react";
import { Play, Pause } from "lucide-react";
import type { ArtistDetail } from "@/lib/types";
import { selectCurrent, usePlayer } from "@/store/player";
import { Button } from "@/components/ui/button";
import { formatPlays } from "@/lib/utils";

export function ArtistHeader({ artist }: { artist: ArtistDetail }) {
  const current = usePlayer(selectCurrent);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const togglePlay = usePlayer((s) => s.togglePlay);
  const playQueue = usePlayer((s) => s.playQueue);

  const songs = artist.topSongs ?? [];
  const ids = new Set(songs.map((s) => s.id));
  const isArtistPlaying = isPlaying && current && ids.has(current.id);

  return (
    <div className="relative -mx-3 lg:-mx-6 -mt-6 mb-6">
      <div
        className="absolute inset-0 -z-10"
        style={{
          background: artist.image
            ? `linear-gradient(180deg, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.75) 60%, var(--color-bg) 100%), url(${artist.image}) center 25%/cover no-repeat`
            : undefined,
          filter: "saturate(120%) blur(2px)",
        }}
      />
      <div className="px-3 lg:px-6 pt-24 pb-10">
        <div className="text-xs uppercase tracking-wider text-white/70 mb-2">Artist</div>
        <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight text-gradient line-clamp-2">
          {artist.name}
        </h1>
        {artist.followerCount ? (
          <div className="text-sm text-white/70 mt-3">
            {formatPlays(artist.followerCount)} monthly listeners
          </div>
        ) : null}
      </div>

      <div className="px-3 lg:px-6 pb-6 flex items-center gap-3">
        <Button
          variant="accent"
          size="iconXl"
          onClick={() => {
            if (isArtistPlaying || (current && ids.has(current.id))) {
              togglePlay();
            } else if (songs.length) {
              playQueue(songs, 0);
            }
          }}
          aria-label={isArtistPlaying ? "Pause" : "Play"}
        >
          {isArtistPlaying ? <Pause className="h-6 w-6 fill-white" /> : <Play className="h-6 w-6 fill-white ml-0.5" />}
        </Button>
      </div>
    </div>
  );
}
