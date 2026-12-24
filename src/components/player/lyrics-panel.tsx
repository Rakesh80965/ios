"use client";
import * as React from "react";
import { Mic2 } from "lucide-react";
import { selectCurrent, usePlayer } from "@/store/player";
import type { Lyrics, Song } from "@/lib/types";
import { cn } from "@/lib/utils";

const PROVIDER_LABEL: Record<NonNullable<Lyrics["provider"]>, string> = {
  lrclib: "Synced lyrics from LRCLIB",
  jiosaavn: "Lyrics from JioSaavn",
  ytmusic: "Lyrics from YouTube Music",
};

const lyricsCache = new Map<string, Lyrics>();

function lyricsUrl(song: Song) {
  const p = new URLSearchParams({
    id: song.id,
    name: song.name,
    artists: song.primaryArtists,
    duration: String(song.duration || 0),
    source: song.source ?? "jiosaavn",
  });
  if (song.youtubeId) p.set("ytid", song.youtubeId);
  return `/api/lyrics?${p}`;
}

/**
 * Lyrics with real line timing when available (LRCLIB): the current line is
 * lit, the view follows along, and tapping a line jumps the song to it.
 */
export function LyricsPanel({ className }: { className?: string }) {
  const current = usePlayer(selectCurrent);
  const currentTime = usePlayer((s) => s.currentTime);
  const seek = usePlayer((s) => s.seek);

  const [lyrics, setLyrics] = React.useState<Lyrics | null>(null);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!current) {
      setLyrics(null);
      return;
    }
    const hit = lyricsCache.get(current.id);
    if (hit) {
      setLyrics(hit);
      setLoading(false); // a request for the previous song may have been cut short
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    setLyrics(null);
    fetch(lyricsUrl(current), { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : { hasSync: false, lines: [] }))
      .then((data: Lyrics) => {
        if (data.lines?.length) lyricsCache.set(current.id, data);
        setLyrics(data);
      })
      .catch(() => {})
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
    // Re-fetch only when the song changes, not when the queue entry is patched.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  const synced = !!lyrics?.hasSync;
  const lines = lyrics?.lines ?? [];

  // Active line: the last one whose timestamp has passed (a touch early feels right).
  let active = -1;
  if (synced) {
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].time <= currentTime + 0.3) active = i;
      else break;
    }
  }

  // Follow the active line, unless the listener has just scrolled by hand.
  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const activeRef = React.useRef<HTMLButtonElement>(null);
  const manualUntil = React.useRef(0);
  React.useEffect(() => {
    if (!synced || Date.now() < manualUntil.current) return;
    activeRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [active, synced]);
  const onManualScroll = () => {
    manualUntil.current = Date.now() + 3500;
  };

  return (
    <div className={cn("flex flex-col min-h-0 h-full", className)}>
      <div
        ref={scrollerRef}
        onWheel={onManualScroll}
        onTouchMove={onManualScroll}
        className="flex-1 overflow-y-auto scrollbar-none px-6 sm:px-8 py-10 [mask-image:linear-gradient(180deg,transparent,black_12%,black_85%,transparent)]"
      >
        {!current ? (
          <Empty text="Nothing playing" />
        ) : loading ? (
          <div className="space-y-5">
            {[72, 55, 84, 63, 78, 46, 69].map((w, i) => (
              <div key={i} className="skeleton h-7 rounded-lg" style={{ width: `${w}%` }} />
            ))}
          </div>
        ) : !lines.length ? (
          <Empty text="No lyrics found for this song" />
        ) : (
          <div className="space-y-1 pb-[30vh]">
            {lines.map((line, i) => {
              const isActive = i === active;
              return (
                <button
                  key={`${i}-${line.time}`}
                  ref={isActive ? activeRef : undefined}
                  onClick={() => synced && seek(line.time)}
                  disabled={!synced}
                  className={cn(
                    "block w-full text-left font-display font-bold tracking-tight leading-snug py-1.5 transition-all duration-500 origin-left",
                    synced ? "text-[22px] sm:text-[28px] cursor-pointer hover:text-white/90" : "text-[19px] sm:text-[22px] text-white/85 cursor-default",
                    synced && (isActive ? "text-white scale-[1.02]" : i < active ? "text-white/40" : "text-white/25"),
                  )}
                >
                  {line.text}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {lyrics && lines.length > 0 && (
        <div className="px-6 sm:px-8 py-3 text-[11px] text-white/40 border-t border-white/[0.06]">
          {lyrics.provider ? PROVIDER_LABEL[lyrics.provider] : "Lyrics"}
          {!synced && " · not time-synced"}
          {lyrics.copyright && <span className="block mt-0.5 line-clamp-1">{lyrics.copyright}</span>}
        </div>
      )}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="h-full min-h-[200px] grid place-items-center text-center text-white/50">
      <div>
        <Mic2 className="h-8 w-8 mx-auto mb-3 opacity-60" />
        <p className="text-sm">{text}</p>
      </div>
    </div>
  );
}
