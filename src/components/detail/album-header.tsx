"use client";
import * as React from "react";
import Link from "next/link";
import { Heart, ListPlus, Radio, Share2 } from "lucide-react";
import type { Album } from "@/lib/types";
import { usePlayer } from "@/store/player";
import { useLibrary } from "@/store/library";
import { toast } from "@/store/toast";
import {
  DetailHero,
  HeroIconButton,
  HeroPlayButton,
  HeroShuffleButton,
  shareLink,
} from "./hero";

export function AlbumHeader({ album }: { album: Album }) {
  const songs = React.useMemo(() => album.songs ?? [], [album.songs]);
  const allLiked = useLibrary((s) => songs.length > 0 && songs.every((x) => s.liked[x.id]));

  const meta = (
    <>
      {album.artists.length > 0 ? (
        album.artists.slice(0, 4).map((a, i) => (
          <span key={a.id || a.name}>
            {i > 0 && ", "}
            {a.id ? (
              <Link href={`/artist/${a.id}`} className="font-semibold text-white hover:underline">
                {a.name}
              </Link>
            ) : (
              <span className="font-semibold text-white">{a.name}</span>
            )}
          </span>
        ))
      ) : (
        <span className="font-semibold text-white">{album.primaryArtists}</span>
      )}
      {album.year && <span> · {album.year}</span>}
      {songs.length > 0 && <span> · {songs.length} {songs.length === 1 ? "song" : "songs"}</span>}
      {songs.length > 0 && <span> · {totalLength(songs.reduce((t, s) => t + (s.duration || 0), 0))}</span>}
    </>
  );

  return (
    <DetailHero
      image={album.image}
      label="Album"
      title={album.name}
      meta={meta}
      actions={
        <>
          <HeroPlayButton songs={songs} label="Play album" />
          <HeroShuffleButton songs={songs} />
          <HeroIconButton
            label={allLiked ? "All songs liked" : "Like every song"}
            active={allLiked}
            disabled={!songs.length}
            onClick={() => {
              const lib = useLibrary.getState();
              if (allLiked) {
                songs.forEach((s) => lib.liked[s.id] && lib.toggleLike(s));
                toast("Removed from Liked Songs");
              } else {
                const added = songs.filter((s) => !lib.liked[s.id]);
                added.forEach((s) => lib.toggleLike(s));
                toast(`Added ${added.length} ${added.length === 1 ? "song" : "songs"} to Liked Songs`);
              }
            }}
          >
            <Heart className={allLiked ? "h-5 w-5 fill-current" : "h-5 w-5"} />
          </HeroIconButton>
          <HeroIconButton
            label="Save as playlist"
            disabled={!songs.length}
            onClick={() => {
              const lib = useLibrary.getState();
              const p = lib.createPlaylist(album.name);
              songs.forEach((s) => lib.addSongToPlaylist(p.id, s));
              toast(`Saved “${album.name}” to your playlists`);
            }}
          >
            <ListPlus className="h-5 w-5" />
          </HeroIconButton>
          <HeroIconButton
            label="Album radio"
            disabled={!songs.length}
            onClick={() => {
              usePlayer.getState().startRadio(songs[0]);
              toast(`Starting radio from “${album.name}”`);
            }}
          >
            <Radio className="h-5 w-5" />
          </HeroIconButton>
          <HeroIconButton label="Share" onClick={() => shareLink(album.url, album.name)}>
            <Share2 className="h-5 w-5" />
          </HeroIconButton>
        </>
      }
    />
  );
}

function totalLength(seconds: number) {
  const m = Math.round(seconds / 60);
  return m >= 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m} min`;
}
