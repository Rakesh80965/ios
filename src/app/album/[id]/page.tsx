import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Album, Song } from "@/lib/types";
import { AlbumHeader } from "@/components/detail/album-header";
import { TrackList } from "@/components/detail/track-list";

export const revalidate = 600;

async function apiGet<T>(path: string): Promise<T | null> {
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const protocol = host.includes("localhost") ? "http" : "https";
  try {
    const res = await fetch(`${protocol}://${host}${path}`, { next: { revalidate: 600 } });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export default async function AlbumPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const album = await apiGet<Album>(`/api/album?id=${encodeURIComponent(id)}`);

  // If JioSaavn returned an empty album, the slug might actually be a SONG slug.
  // Try fetching it as a song; if successful, redirect to that song's actual album.
  if (!album || !album.id) {
    const song = await apiGet<Song>(`/api/song?id=${encodeURIComponent(id)}`);
    if (song && song.album?.id && song.album.id !== id) {
      redirect(`/album/${song.album.id}`);
    }
    notFound();
  }

  return (
    <div className="animate-fade-in">
      <AlbumHeader album={album} />
      <div className="mt-8">
        <TrackList songs={album.songs ?? []} />
      </div>
      {album.songs && album.songs.length > 0 && (
        <div className="mt-12 text-xs text-text-muted">
          <span>
            {album.songs.length} {album.songs.length === 1 ? "song" : "songs"}
          </span>
          {album.year && <span> · {album.year}</span>}
          {album.url && (
            <span>
              {" · "}
              <Link href={album.url} target="_blank" className="hover:underline">
                JioSaavn ↗
              </Link>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
