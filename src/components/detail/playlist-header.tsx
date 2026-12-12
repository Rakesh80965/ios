"use client";
import * as React from "react";
import { ListPlus, Radio, Share2 } from "lucide-react";
import type { Playlist } from "@/lib/types";
import { usePlayer } from "@/store/player";
import { useLibrary } from "@/store/library";
import { toast } from "@/store/toast";
import { formatPlays } from "@/lib/utils";
import {
  DetailHero,
  HeroIconButton,
  HeroPlayButton,
  HeroShuffleButton,
  shareLink,
} from "./hero";

export function PlaylistHeader({ playlist }: { playlist: Playlist }) {
  const songs = React.useMemo(() => playlist.songs ?? [], [playlist.songs]);
  const count = playlist.songCount || songs.length;

  const meta = (
    <>
      {playlist.subtitle && <span className="text-white">{playlist.subtitle}</span>}
      {count > 0 && <span> · {count} songs</span>}
      {playlist.followerCount ? <span> · {formatPlays(playlist.followerCount)} followers</span> : null}
    </>
  );

  return (
    <DetailHero
      image={playlist.image}
      label="Playlist"
      title={playlist.name}
      meta={meta}
      actions={
        <>
          <HeroPlayButton songs={songs} label="Play playlist" />
          <HeroShuffleButton songs={songs} />
          <HeroIconButton
            label="Save to your playlists"
            disabled={!songs.length}
            onClick={() => {
              const lib = useLibrary.getState();
              const p = lib.createPlaylist(playlist.name);
              songs.forEach((s) => lib.addSongToPlaylist(p.id, s));
              toast(`Saved “${playlist.name}” to your playlists`);
            }}
          >
            <ListPlus className="h-5 w-5" />
          </HeroIconButton>
          <HeroIconButton
            label="Playlist radio"
            disabled={!songs.length}
            onClick={() => {
              usePlayer.getState().startRadio(songs[0]);
              toast(`Starting radio from “${playlist.name}”`);
            }}
          >
            <Radio className="h-5 w-5" />
          </HeroIconButton>
          <HeroIconButton label="Share" onClick={() => shareLink(playlist.url, playlist.name)}>
            <Share2 className="h-5 w-5" />
          </HeroIconButton>
        </>
      }
    />
  );
}
