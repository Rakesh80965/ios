"use client";
import * as React from "react";
import { Mic2, X } from "lucide-react";
import { selectCurrent, usePlayer } from "@/store/player";
import type { Lyrics } from "@/lib/types";
import { cn } from "@/lib/utils";

export function LyricsPanel() {
  const current = usePlayer(selectCurrent);
  const setLyricsOpen = usePlayer((s) => s.setLyricsOpen);
  const currentTime = usePlayer((s) => s.currentTime);
  const duration = usePlayer((s) => s.duration);

  const [lyrics, setLyrics] = React.useState<Lyrics | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    if (!current?.id) {
      setLyrics(null);
      return;
    }
    if (current.hasLyrics === false) {
      setLyrics({ hasSync: false, lines: [], plain: "" });
      return;
    }
    setLoading(true);
    setError(null);
    fetch(`/api/lyrics?id=${encodeURIComponent(current.id)}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        setLyrics(data);
      })
      .catch(() => !cancelled && setError("Could not load lyrics"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [current?.id, current?.hasLyrics]);

  // Pseudo-sync: highlight a line based on currentTime / duration ratio.
  const activeLine =
    lyrics && lyrics.lines.length > 0 && duration > 0
      ? Math.min(lyrics.lines.length - 1, Math.floor((currentTime / duration) * lyrics.lines.length))
      : -1;

  const activeRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    activeRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [activeLine]);

  return (
    <div className="w-full md:w-[420px] md:h-full glass md:border-l border-t md:border-t-0 border-white/8 flex flex-col md:max-h-none max-h-[55vh]">
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/8">
        <div className="flex items-center gap-2">
          <Mic2 className="h-4 w-4" />
          <div className="text-sm font-semibold">Lyrics</div>
        </div>
        <button
          onClick={() => setLyricsOpen(false)}
          className="h-8 w-8 grid place-items-center rounded-full hover:bg-white/8 text-[var(--color-text-muted)] hover:text-white"
          aria-label="Close lyrics"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-8">
        {!current ? (
          <div className="text-center text-[var(--color-text-muted)] text-sm">No song playing</div>
        ) : loading ? (
          <div className="space-y-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-5 rounded bg-white/4 animate-pulse" style={{ width: `${50 + Math.random() * 40}%` }} />
            ))}
          </div>
        ) : error ? (
          <div className="text-center text-[var(--color-text-muted)] text-sm">{error}</div>
        ) : !lyrics || lyrics.lines.length === 0 ? (
          <div className="text-center text-[var(--color-text-muted)] text-sm">
            No lyrics available for this song
          </div>
        ) : (
          <div className="space-y-4">
            {lyrics.lines.map((line, i) => (
              <div
                key={i}
                ref={i === activeLine ? activeRef : undefined}
                className={cn(
                  "text-lg font-semibold leading-snug transition-all duration-300",
                  i === activeLine
                    ? "text-white scale-[1.02]"
                    : "text-[var(--color-text-muted)]",
                  i < activeLine && "opacity-60",
                )}
              >
                {line.text}
              </div>
            ))}
            {lyrics.copyright && (
              <div className="text-xs text-[var(--color-text-dim)] pt-6">{lyrics.copyright}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
