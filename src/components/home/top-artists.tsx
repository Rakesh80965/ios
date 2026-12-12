"use client";
import * as React from "react";
import { topArtists } from "@/lib/taste";
import { useTasteSource } from "@/lib/use-library-snapshot";
import { useHydrated } from "@/components/providers";
import { Rail } from "@/components/cards/rail";
import { ArtistCard } from "@/components/cards/artist-card";

/** The artists the listener keeps coming back to, ranked by affinity. */
export function TopArtists() {
  const hydrated = useHydrated();
  const src = useTasteSource();
  const artists = React.useMemo(() => (hydrated ? topArtists(src, 10) : []), [hydrated, src]);
  if (artists.length < 3) return null;
  return (
    <Rail title="Your top artists" subtitle="Based on what you finish, like and save" eyebrow="Your taste">
      {artists.map((a) => (
        <ArtistCard
          key={a.name}
          artist={{ id: a.name, name: a.name, image: a.image }}
          href={`/search?q=${encodeURIComponent(a.name)}`}
          caption="Artist"
        />
      ))}
    </Rail>
  );
}
