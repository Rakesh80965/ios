"use client";
import * as React from "react";
import Link from "next/link";
import { Play, Pause, Heart, Plus, Share2 } from "lucide-react";
import type { Album } from "@/lib/types";
import { selectCurrent, usePlayer } from "@/store/player";
import { useLibrary } from "@/store/library";
import { Button } from "@/components/ui/button";

export function AlbumHeader({ album }: { album: Album }) {
  const current = usePlayer(selectCurrent);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const togglePlay = usePlayer((s) => s.togglePlay);
  const playQueue = usePlayer((s) => s.playQueue);
  const createPlaylist = useLibrary((s) => s.createPlaylist);
  const addToPlaylist = useLibrary((s) => s.addSongToPlaylist);

  const songs = album.songs ?? [];
  const albumIds = new Set(songs.map((s) => s.id));
  const isAlbumPlaying = isPlaying && current && albumIds.has(current.id);

  const handlePlay = () => {
    if (isAlbumPlaying) {
      togglePlay();
      return;
    }
    if (current && albumIds.has(current.id)) {
      togglePlay();
      return;
    }
    if (songs.length) playQueue(songs, 0);
  };

  return (
    <div className="relative -mx-3 lg:-mx-6 -mt-6 mb-6">
      <div
        className="absolute inset-0 -z-10"
        style={{
          background: album.image
            ? `linear-gradient(180deg, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.7) 60%, var(--color-bg) 100%), url(${album.image}) center/cover no-repeat`
            : undefined,
          filter: "saturate(120%) blur(4px)",
        }}
      />
      <div className="px-3 lg:px-6 pt-10 pb-8 flex flex-col md:flex-row items-end gap-6">
        <div className="h-48 w-48 md:h-56 md:w-56 rounded-md overflow-hidden shadow-2xl shrink-0 bg-white/4">
          {album.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={album.image} alt={album.name} className="w-full h-full object-cover" />
          )}
        </div>
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-wider text-white/70 mb-2">Album</div>
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-gradient line-clamp-2">
            {album.name}
          </h1>
          <div className="text-sm text-white/80 mt-4">
            {album.artists.length > 0 ? (
              album.artists.slice(0, 4).map((a, i) => (
                <span key={a.id || a.name}>
                  {i > 0 && ", "}
                  {a.id ? (
                    <Link href={`/artist/${a.id}`} className="hover:underline">
                      {a.name}
                    </Link>
                  ) : (
                    a.name
                  )}
                </span>
              ))
            ) : (
              <span>{album.primaryArtists}</span>
            )}
            {album.year && <span className="text-white/60"> · {album.year}</span>}
            {songs.length > 0 && (
              <span className="text-white/60"> · {songs.length} songs</span>
            )}
          </div>
        </div>
      </div>

      <div className="px-3 lg:px-6 pb-6 flex items-center gap-3">
        <Button
          variant="accent"
          size="iconXl"
          onClick={handlePlay}
          aria-label={isAlbumPlaying ? "Pause" : "Play album"}
        >
          {isAlbumPlaying ? <Pause className="h-6 w-6 fill-white" /> : <Play className="h-6 w-6 fill-white ml-0.5" />}
        </Button>
        <Button
          variant="ghost"
          size="iconMd"
          onClick={() => {
            const p = createPlaylist(album.name);
            songs.forEach((s) => addToPlaylist(p.id, s));
          }}
          aria-label="Save album as playlist"
        >
          <Plus className="h-5 w-5" />
        </Button>
        <Button
          variant="ghost"
          size="iconMd"
          aria-label="Share"
          onClick={() => {
            if (navigator.clipboard && album.url) {
              navigator.clipboard.writeText(album.url);
            }
          }}
        >
          <Share2 className="h-5 w-5" />
        </Button>
        <Button
          variant="ghost"
          size="iconMd"
          aria-label="Like all"
          onClick={() => {
            const lib = useLibrary.getState();
            songs.forEach((s) => {
              if (!lib.liked[s.id]) lib.toggleLike(s);
            });
          }}
        >
          <Heart className="h-5 w-5" />
        </Button>
      </div>
    </div>
  );
}
