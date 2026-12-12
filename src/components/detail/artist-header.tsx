"use client";
import * as React from "react";
import { BadgeCheck, Radio, Share2 } from "lucide-react";
import type { ArtistDetail } from "@/lib/types";
import { usePlayer } from "@/store/player";
import { toast } from "@/store/toast";
import { formatPlays } from "@/lib/utils";
import {
  DetailHero,
  HeroIconButton,
  HeroPillButton,
  HeroPlayButton,
  HeroShuffleButton,
  shareLink,
} from "./hero";

export function ArtistHeader({ artist }: { artist: ArtistDetail }) {
  const songs = React.useMemo(() => artist.topSongs ?? [], [artist.topSongs]);

  const meta = (
    <span className="inline-flex items-center gap-1.5">
      <BadgeCheck className="h-4 w-4 text-sky-400" />
      <span>Artist</span>
      {artist.followerCount ? <span>· {formatPlays(artist.followerCount)} followers</span> : null}
    </span>
  );

  return (
    <DetailHero
      image={artist.image}
      label="Artist"
      title={artist.name}
      meta={meta}
      shape="round"
      actions={
        <>
          <HeroPlayButton songs={songs} label={`Play ${artist.name}`} />
          <HeroShuffleButton songs={songs} />
          {songs.length > 0 && (
            <HeroPillButton
              onClick={() => {
                usePlayer.getState().startRadio(songs[0]);
                toast(`Starting ${artist.name} radio`);
              }}
            >
              <Radio className="h-4 w-4" /> Artist radio
            </HeroPillButton>
          )}
          <HeroIconButton label="Share" onClick={() => shareLink(artist.url, artist.name)}>
            <Share2 className="h-5 w-5" />
          </HeroIconButton>
        </>
      }
    />
  );
}
