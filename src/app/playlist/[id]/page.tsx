import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { Playlist } from "@/lib/types";
import { PlaylistHeader } from "@/components/detail/playlist-header";
import { TrackList } from "@/components/detail/track-list";

export const revalidate = 600;

async function getPlaylist(id: string): Promise<Playlist | null> {
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const protocol = host.includes("localhost") ? "http" : "https";
  try {
    const res = await fetch(`${protocol}://${host}/api/playlist?id=${encodeURIComponent(id)}`, {
      next: { revalidate: 600 },
    });
    if (!res.ok) return null;
    return (await res.json()) as Playlist;
  } catch {
    return null;
  }
}

export default async function PlaylistPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const playlist = await getPlaylist(id);
  if (!playlist || !playlist.id) notFound();

  return (
    <div className="animate-fade-in">
      <PlaylistHeader playlist={playlist} />
      <div className="mt-8">
        <TrackList songs={playlist.songs ?? []} />
      </div>
      {playlist.url && (
        <div className="mt-12 text-xs text-text-muted">
          <Link href={playlist.url} target="_blank" className="hover:underline">
            JioSaavn ↗
          </Link>
        </div>
      )}
    </div>
  );
}
