"use client";
import * as React from "react";
import { Play, RefreshCw, Sparkles, Wand2 } from "lucide-react";
import type { RecHomeResponse, RecRequest, RecSection } from "@/lib/types";
import { useLibrary } from "@/store/library";
import { usePlayer } from "@/store/player";
import { buildProfile, exclusions, pickHomeSeeds, totalPlays } from "@/lib/taste";
import { HOME_RECS_CACHE_KEY } from "@/lib/home-recs-cache";
import { useHydrated } from "@/components/providers";
import { Rail, RailSkeleton } from "@/components/cards/rail";
import { SongCard } from "@/components/cards/song-card";
import { Mosaic } from "@/components/ui/cover";
import { cn } from "@/lib/utils";

/**
 * Personalised half of Home. Mixes take several seconds to build (dozens of
 * upstream lookups), so the result is kept for the session and only rebuilt
 * when the listener's taste has moved on or they ask for a fresh mix.
 */
interface Cached {
  key: string;
  at: number;
  sections: RecSection[];
}
const MAX_AGE = 30 * 60 * 1000;

function readCache(): Cached | null {
  try {
    const raw = sessionStorage.getItem(HOME_RECS_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Cached) : null;
  } catch {
    return null;
  }
}
function writeCache(c: Cached) {
  try {
    sessionStorage.setItem(HOME_RECS_CACHE_KEY, JSON.stringify(c));
  } catch {}
}

/** Rebuild when ~6 more listens or a few new likes have come in. */
function tasteKey(plays: number, likes: number, dislikes: number, languages: string[]) {
  return `${Math.floor(plays / 6)}:${Math.floor(likes / 3)}:${dislikes}:${languages.join(",")}`;
}

export function ForYou() {
  const hydrated = useHydrated();
  const plays = useLibrary((s) => totalPlays(s));
  const likes = useLibrary((s) => s.likedOrder.length);
  const dislikes = useLibrary((s) => Object.keys(s.disliked).length);
  const languages = useLibrary((s) => s.languages);
  const key = tasteKey(plays, likes, dislikes, languages);

  const [sections, setSections] = React.useState<RecSection[] | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [hasSeeds, setHasSeeds] = React.useState(true);
  const reqId = React.useRef(0);

  const load = React.useCallback(
    async (force: boolean) => {
      const lib = useLibrary.getState();
      const seeds = pickHomeSeeds(lib);
      setHasSeeds(seeds.length > 0);
      if (!seeds.length) {
        setSections([]);
        return;
      }
      const cached = readCache();
      if (!force && cached && cached.key === key && Date.now() - cached.at < MAX_AGE) {
        setSections(cached.sections);
        return;
      }
      const id = ++reqId.current;
      setLoading(true);
      try {
        const body: RecRequest = {
          seeds,
          profile: buildProfile(lib),
          preferredLanguages: lib.languages,
          ...exclusions(lib),
          mode: "mix",
        };
        const r = await fetch("/api/recommend/home", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = r.ok ? ((await r.json()) as RecHomeResponse) : null;
        if (id !== reqId.current) return;
        const allowedLanguages = new Set(lib.languages.map((language) => language.toLowerCase()));
        const next = (data?.sections ?? [])
          .map((section) => ({
            ...section,
            songs: section.songs.filter(
              (song) => song.language && allowedLanguages.has(song.language.toLowerCase()),
            ),
          }))
          .filter((section) => section.songs.length >= (section.kind === "mix" ? 4 : 5));
        setSections(next);
        if (next.length) writeCache({ key, at: Date.now(), sections: next });
      } catch {
        if (id === reqId.current) setSections((s) => s ?? []);
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    },
    [key],
  );

  React.useEffect(() => {
    if (hydrated) void load(false);
  }, [hydrated, load]);

  const allowedLanguages = new Set(languages.map((language) => language.toLowerCase()));
  const visibleSections = sections?.map((section) => ({
    ...section,
    songs: section.songs.filter(
      (song) => song.language && allowedLanguages.has(song.language.toLowerCase()),
    ),
  })).filter((section) => section.songs.length >= (section.kind === "mix" ? 4 : 5));

  if (!hydrated || (sections === null && hasSeeds)) {
    return <ForYouSkeleton />;
  }
  if (!hasSeeds) return <Onboarding />;
  if (!visibleSections?.length) {
    return loading ? <ForYouSkeleton /> : null;
  }

  const [first, ...rest] = visibleSections;
  const refresh = (
    <button
      onClick={() => void load(true)}
      disabled={loading}
      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-text-muted hover:text-white disabled:opacity-60 transition"
    >
      <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
      {loading ? "Mixing…" : "New mix"}
    </button>
  );

  return (
    <div className={cn("transition-opacity", loading && "opacity-60")}>
      {first.kind === "mix" ? (
        <MixFeature section={first} action={refresh} />
      ) : (
        <SectionRail section={first} action={refresh} />
      )}
      {rest.map((s) => (
        <SectionRail key={s.id} section={s} />
      ))}
    </div>
  );
}

function SectionRail({ section, action }: { section: RecSection; action?: React.ReactNode }) {
  return (
    <Rail
      title={section.title}
      subtitle={section.subtitle}
      eyebrow={section.kind === "discover" ? "New to you" : section.kind === "because" ? "More like this" : undefined}
      action={action}
    >
      {section.songs.map((s) => (
        <SongCard key={s.id} song={s} queue={section.songs} showReason={section.kind !== "because"} />
      ))}
    </Rail>
  );
}

/** "Your mix": a big feature card plus the rail of its songs. */
function MixFeature({ section, action }: { section: RecSection; action: React.ReactNode }) {
  const playQueue = usePlayer((s) => s.playQueue);
  const covers = section.songs.map((s) => s.image);
  const artists = Array.from(
    new Set(section.songs.flatMap((s) => s.primaryArtists.split(",").map((a) => a.trim())).filter(Boolean)),
  ).slice(0, 4);
  const minutes = Math.round(section.songs.reduce((t, s) => t + (s.duration || 0), 0) / 60);

  return (
    <section className="mb-10">
      <div className="relative overflow-hidden rounded-3xl border border-white/[0.07] mb-5">
        <div className="absolute inset-0 bg-[radial-gradient(120%_140%_at_0%_0%,color-mix(in_srgb,var(--ambient)_45%,transparent),transparent_60%),radial-gradient(90%_120%_at_100%_100%,rgba(255,92,154,0.22),transparent_60%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.03),rgba(0,0,0,0.25))]" />
        <div className="relative flex flex-col sm:flex-row items-start sm:items-end gap-5 p-5 sm:p-7">
          <div className="relative">
            <Mosaic images={covers} className="h-36 w-36 sm:h-44 sm:w-44 shadow-[0_24px_50px_-18px_rgba(0,0,0,0.9)]" rounded="rounded-2xl" />
            <div className="absolute -bottom-2 -right-2 h-10 w-10 rounded-xl bg-brand grid place-items-center accent-glow">
              <Wand2 className="h-5 w-5 text-white" />
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-white/70 mb-2">
              <Sparkles className="h-3.5 w-3.5 text-accent-3" />
              Made for you
            </div>
            <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight">{section.title}</h2>
            <p className="text-sm text-white/70 mt-2 line-clamp-2">
              {artists.join(", ")} and more · {section.songs.length} songs · {minutes} min
            </p>
            <div className="mt-5 flex items-center gap-3">
              <button
                onClick={() => playQueue(section.songs, 0)}
                className="inline-flex items-center gap-2 h-12 pl-5 pr-6 rounded-full bg-white text-black font-bold btn-3d"
              >
                <Play className="h-5 w-5 fill-black" /> Play mix
              </button>
              {action}
            </div>
          </div>
        </div>
      </div>
      <div className="rail -mx-2.5" style={{ gridAutoColumns: "clamp(148px, 40vw, 192px)" }}>
        {section.songs.map((s) => (
          <SongCard key={s.id} song={s} queue={section.songs} />
        ))}
      </div>
    </section>
  );
}

function ForYouSkeleton() {
  return (
    <div aria-busy="true" aria-label="Building your recommendations">
      <div className="mb-5 rounded-3xl border border-white/[0.06] p-5 sm:p-7 flex flex-col sm:flex-row gap-5 sm:items-end">
        <div className="skeleton h-36 w-36 sm:h-44 sm:w-44 rounded-2xl" />
        <div className="flex-1">
          <div className="skeleton h-3 w-28 rounded mb-3" />
          <div className="skeleton h-10 w-56 rounded-lg mb-3" />
          <div className="text-sm text-text-muted flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent animate-pulse" />
            Mixing songs from what you&apos;ve been playing…
          </div>
        </div>
      </div>
      <RailSkeleton />
    </div>
  );
}

/** First-run: no listening history yet. */
function Onboarding() {
  return (
    <section className="mb-10 relative overflow-hidden rounded-3xl border border-white/[0.07] p-6 sm:p-8">
      <div className="absolute inset-0 bg-[radial-gradient(100%_120%_at_0%_0%,rgba(139,108,255,0.35),transparent_60%),radial-gradient(80%_120%_at_100%_100%,rgba(255,179,92,0.18),transparent_60%)]" />
      <div className="relative max-w-xl">
        <div className="h-11 w-11 rounded-xl bg-brand grid place-items-center accent-glow mb-4">
          <Wand2 className="h-5 w-5 text-white" />
        </div>
        <h2 className="text-3xl font-extrabold tracking-tight">Your mix starts with one song</h2>
        <p className="text-sm text-white/70 mt-2 leading-relaxed">
          Play anything — the songs you finish, like and save shape a mix that&apos;s yours, plus
          &ldquo;Because you played&rdquo; picks and artists you haven&apos;t found yet. Skips count too.
        </p>
      </div>
    </section>
  );
}

