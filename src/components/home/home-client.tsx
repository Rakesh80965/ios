"use client";
import * as React from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import type { HomeData } from "@/lib/types";
import { useLibrary } from "@/store/library";
import { useHydrated } from "@/components/providers";
import { Greeting } from "@/components/home/greeting";
import { QuickPicks } from "@/components/home/quick-picks";
import { ForYou } from "@/components/home/for-you";
import { TopArtists } from "@/components/home/top-artists";
import { TrendingList } from "@/components/home/trending-list";
import { Rail, RailSkeleton } from "@/components/cards/rail";
import { AlbumCard } from "@/components/cards/album-card";
import { SongCard } from "@/components/cards/song-card";
import { PlaylistCard } from "@/components/cards/playlist-card";
import { cn } from "@/lib/utils";

const LANGUAGES = [
  "hindi", "english", "punjabi", "tamil", "telugu", "kannada",
  "malayalam", "marathi", "bengali", "gujarati", "bhojpuri", "haryanvi",
];
const DEFAULT_LANGS = "hindi,english";

export function HomeClient({ initial }: { initial: HomeData | null }) {
  const hydrated = useHydrated();
  const languages = useLibrary((s) => s.languages);
  const profileName = useLibrary((s) => s.profile?.name?.split(" ")[0]);
  const langKey = languages.join(",");

  // The server rendered the default languages; refetch only if they differ.
  const [data, setData] = React.useState<HomeData | null>(initial);
  const [dataKey, setDataKey] = React.useState(DEFAULT_LANGS);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!hydrated || (langKey === dataKey && data)) return;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/home?langs=${encodeURIComponent(langKey)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: HomeData | null) => {
        if (cancelled || !d) return;
        setData(d);
        setDataKey(langKey);
      })
      .catch(() => {})
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [hydrated, langKey, dataKey, data]);

  return (
    <div className="animate-fade-in">
      <header className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-[34px] sm:text-[42px] leading-none font-extrabold tracking-tight">
            <Greeting />
            {hydrated && profileName ? <span className="text-brand">, {profileName}</span> : null}
          </h1>
          <p className="text-sm text-text-muted mt-2">Fresh picks, tuned to what you actually listen to.</p>
        </div>
        <LanguagePicker />
      </header>

      <QuickPicks />
      <ForYou />
      <TopArtists />

      <div className={cn("transition-opacity", loading && "opacity-50")}>
        {!data ? (
          <>
            <RailSkeleton />
            <RailSkeleton />
          </>
        ) : (
          <>
            <TrendingList songs={data.trending.songs} />
            {(data.newSongs?.length ?? 0) + data.newAlbums.length > 0 && (
              <Rail title="New releases" subtitle="Fresh singles and albums">
                {(data.newSongs ?? []).map((s) => (
                  <SongCard key={s.id} song={s} queue={data.newSongs} showReason={false} />
                ))}
                {data.newAlbums.map((a) => (
                  <AlbumCard key={a.id} album={a} />
                ))}
              </Rail>
            )}
            {data.trending.albums.length > 0 && (
              <Rail title="Trending albums">
                {data.trending.albums.map((a) => (
                  <AlbumCard key={a.id} album={a} />
                ))}
              </Rail>
            )}
            {data.charts.length > 0 && (
              <Rail title="Top charts" subtitle="Updated weekly">
                {data.charts.map((p) => (
                  <PlaylistCard key={p.id} playlist={p} />
                ))}
              </Rail>
            )}
            {data.playlists.length > 0 && (
              <Rail title="Editor's picks">
                {data.playlists.map((p) => (
                  <PlaylistCard key={p.id} playlist={p} />
                ))}
              </Rail>
            )}
          </>
        )}
        {!data && !loading && hydrated && (
          <div className="surface-card p-10 text-center text-text-muted">
            <p className="mb-2">Couldn&apos;t load charts right now.</p>
            <Link href="/search" className="text-accent hover:underline">
              Try searching instead →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

/** Chips for the content languages that drive charts and new releases. */
function LanguagePicker() {
  const hydrated = useHydrated();
  const languages = useLibrary((s) => s.languages);
  const setLanguages = useLibrary((s) => s.setLanguages);
  const toggle = (lang: string) => {
    if (languages.includes(lang)) {
      if (languages.length > 1) setLanguages(languages.filter((l) => l !== lang));
    } else {
      setLanguages([...languages, lang].slice(-4));
    }
  };
  return (
    <div className="-mx-4 px-4 md:mx-0 md:px-0 overflow-x-auto scrollbar-none md:max-w-[52%]">
      <div className="flex gap-1.5 w-max md:w-auto md:flex-wrap md:justify-end" role="group" aria-label="Chart languages">
        {LANGUAGES.map((lang) => {
          const on = hydrated && languages.includes(lang);
          return (
            <button
              key={lang}
              onClick={() => toggle(lang)}
              aria-pressed={on}
              className={cn(
                "inline-flex items-center gap-1 h-8 px-3 rounded-full text-[12.5px] font-semibold capitalize transition-all",
                on
                  ? "bg-white text-black"
                  : "bg-white/[0.06] text-text-muted hover:bg-white/[0.12] hover:text-white",
              )}
            >
              {on && <Check className="h-3.5 w-3.5" />}
              {lang}
            </button>
          );
        })}
      </div>
    </div>
  );
}
