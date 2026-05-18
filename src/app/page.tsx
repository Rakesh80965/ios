import Link from "next/link";
import { AlbumCard } from "@/components/cards/album-card";
import { PlaylistCard } from "@/components/cards/playlist-card";
import { MadeForYou } from "@/components/home/made-for-you";
import { Greeting } from "@/components/home/greeting";
import { QuickTile } from "@/components/home/quick-tile";
import type { HomeData } from "@/lib/types";
import { headers } from "next/headers";

export const revalidate = 1800;

async function getHome(): Promise<HomeData | null> {
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const protocol = host.includes("localhost") ? "http" : "https";
  try {
    const res = await fetch(`${protocol}://${host}/api/home`, {
      next: { revalidate: 1800 },
    });
    if (!res.ok) return null;
    return (await res.json()) as HomeData;
  } catch {
    return null;
  }
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-10">
      <div className="flex items-end justify-between mb-4">
        <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
        {children}
      </div>
    </section>
  );
}

export default async function HomePage() {
  const data = await getHome();
  const trendingAlbums = data?.trending.albums ?? [];
  const newAlbums = data?.newAlbums ?? [];
  const charts = data?.charts ?? [];
  const playlists = data?.playlists ?? [];

  return (
    <div className="animate-fade-in">
      {/* Hero greeting — compact */}
      <div className="mb-6">
        <div className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-text-muted mb-1">
          <span className="h-1 w-1 rounded-full bg-accent animate-pulse" />
          Welcome back
        </div>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-gradient">
          <Greeting />
        </h1>
      </div>

      {/* Quick-jump tiles — compact 3D cards */}
      <div className="mb-8 grid grid-cols-1 md:grid-cols-3 gap-3">
        <QuickTile
          href="/album/ft4MGKjYem0_"
          label="Featured album"
          title="Dhurandhar"
          subtitle="Shashwat Sachdev · 2025"
          image="https://c.saavncdn.com/475/Dhurandhar-Hindi-2025-20260203083204-500x500.jpg"
          tint="from-violet-500/40 via-fuchsia-500/30 to-pink-500/40"
        />
        <QuickTile
          href="/search"
          label="Browse"
          title="Search anything"
          subtitle="Songs · Albums · Artists · YouTube"
          emoji="🔍"
          tint="from-sky-500/40 via-indigo-500/30 to-violet-500/40"
        />
        <QuickTile
          href="/library"
          label="You"
          title="Your Library"
          subtitle="Likes · Playlists · Recent"
          emoji="❤"
          tint="from-rose-500/40 via-pink-500/30 to-amber-500/40"
        />
      </div>

      <MadeForYou />

      {trendingAlbums.length > 0 && (
        <Section title="Trending albums">
          {trendingAlbums.map((a) => (
            <AlbumCard key={a.id} album={a} />
          ))}
        </Section>
      )}

      {newAlbums.length > 0 && (
        <Section title="New releases">
          {newAlbums.map((a) => (
            <AlbumCard key={a.id} album={a} />
          ))}
        </Section>
      )}

      {charts.length > 0 && (
        <Section title="Top charts">
          {charts.map((p) => (
            <PlaylistCard key={p.id} playlist={p} />
          ))}
        </Section>
      )}

      {playlists.length > 0 && (
        <Section title="Curated playlists">
          {playlists.map((p) => (
            <PlaylistCard key={p.id} playlist={p} />
          ))}
        </Section>
      )}

      {!data && (
        <div className="surface-card p-10 text-center text-[var(--color-text-muted)]">
          <p className="mb-2">Could not load home data right now.</p>
          <Link href="/search" className="text-[var(--color-accent)] hover:underline">
            Try searching instead →
          </Link>
        </div>
      )}
    </div>
  );
}
