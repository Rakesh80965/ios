"use client";
import * as React from "react";
import { Sparkles } from "lucide-react";
import { useLibrary } from "@/store/library";
import { SongRow } from "@/components/cards/song-row";
import type { Song } from "@/lib/types";

/**
 * Client-only "Made for you" rail. Sends MULTIPLE seeds (top-played + liked +
 * recent) to /api/suggest so the result reflects the user's broader taste,
 * not just the last song they happened to play.
 */
export function MadeForYou() {
  const topPlayed = useLibrary((s) => s.topPlayed);
  const liked = useLibrary((s) => s.liked);
  const recent = useLibrary((s) => s.recent);
  const [songs, setSongs] = React.useState<Song[]>([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    const top = topPlayed(3);
    const likedArr = Object.values(liked);
    const randomLiked = likedArr.length
      ? likedArr[Math.floor(Math.random() * likedArr.length)]
      : null;

    const seedCandidates = [...top, randomLiked, ...recent.slice(0, 2)]
      .filter((s): s is Song => !!s && !!s.id && s.source !== "youtube")
      .map((s) => s.id);
    const seedIds = Array.from(new Set(seedCandidates)).slice(0, 4);

    if (seedIds.length === 0) {
      setSongs([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const excludeIds = new Set<string>();
    for (const s of [...top, ...likedArr, ...recent.slice(0, 30)]) {
      if (s) excludeIds.add(s.id);
    }
    const exclude = Array.from(excludeIds).join(",");
    fetch(
      `/api/suggest?ids=${seedIds.map(encodeURIComponent).join(",")}&exclude=${encodeURIComponent(exclude)}&n=10`,
    )
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => !cancelled && setSongs((d.results as Song[])?.slice(0, 10) ?? []))
      .catch(() => !cancelled && setSongs([]))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
    // Recompute when the user's listening history meaningfully changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recent[0]?.id, Object.keys(liked).length]);

  if (!loading && songs.length === 0) return null;

  return (
    <section className="mb-10">
      <div className="flex items-center gap-2 mb-4">
        <div className="h-7 w-7 rounded-lg bg-linear-to-br from-accent to-accent-2 grid place-items-center">
          <Sparkles className="h-3.5 w-3.5 text-white" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight">Made for you</h2>
        <span className="text-xs text-text-muted ml-1">based on what you&apos;ve been playing</span>
      </div>
      <div className="surface-card p-2">
        {loading
          ? Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-3 py-2">
                <div className="h-11 w-11 rounded-md bg-white/5 animate-pulse shrink-0" />
                <div className="flex-1">
                  <div className="h-3 rounded bg-white/5 animate-pulse mb-2 max-w-[60%]" />
                  <div className="h-2.5 rounded bg-white/5 animate-pulse max-w-[40%]" />
                </div>
              </div>
            ))
          : songs.map((s, i) => (
              <SongRow key={s.id} song={s} index={i} queue={songs} />
            ))}
      </div>
    </section>
  );
}
