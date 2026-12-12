import { selfOrigin } from "@/lib/self-origin";
import { notFound } from "next/navigation";
import type { ArtistDetail } from "@/lib/types";
import { ArtistHeader } from "@/components/detail/artist-header";
import { TrackList } from "@/components/detail/track-list";
import { AlbumCard } from "@/components/cards/album-card";

export const revalidate = 600;

async function getArtist(id: string): Promise<ArtistDetail | null> {
  try {
    const res = await fetch(`${await selfOrigin()}/api/artist?id=${encodeURIComponent(id)}`, {
      next: { revalidate: 600 },
    });
    if (!res.ok) return null;
    return (await res.json()) as ArtistDetail;
  } catch {
    return null;
  }
}

export default async function ArtistPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const artist = await getArtist(id);
  if (!artist || !artist.id) notFound();

  return (
    <div className="animate-fade-in">
      <ArtistHeader artist={artist} />

      {artist.topSongs && artist.topSongs.length > 0 && (
        <section className="mt-4">
          <h2 className="font-display text-[22px] font-bold tracking-tight mb-3">Popular</h2>
          <TrackList songs={artist.topSongs.slice(0, 10)} />
        </section>
      )}

      {artist.topAlbums && artist.topAlbums.length > 0 && (
        <section className="mt-10">
          <h2 className="font-display text-[22px] font-bold tracking-tight mb-3">Albums</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {artist.topAlbums.map((a) => (
              <AlbumCard key={a.id} album={a} />
            ))}
          </div>
        </section>
      )}

      {artist.bio && (
        <section className="mt-10 surface-card p-6 max-w-3xl">
          <h2 className="font-display text-[22px] font-bold tracking-tight mb-3">About</h2>
          <p className="text-sm text-text-muted whitespace-pre-line leading-relaxed">
            {artist.bio}
          </p>
        </section>
      )}
    </div>
  );
}
