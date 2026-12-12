import Link from "next/link";
import { notFound } from "next/navigation";
import { loadPlaylist } from "@/lib/catalog";
import { PlaylistHeader } from "@/components/detail/playlist-header";
import { TrackList } from "@/components/detail/track-list";

export const revalidate = 600;

export default async function PlaylistPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const playlist = await loadPlaylist(id).catch(() => null);
  if (!playlist || !playlist.id) notFound();

  return (
    <div className="animate-fade-in">
      <PlaylistHeader playlist={playlist} />
      <div className="mt-4">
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
