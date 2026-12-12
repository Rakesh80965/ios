"use client";
import * as React from "react";
import Link from "next/link";
import { ChevronUp, ListMusic, Maximize2, Mic2, Pause, Play } from "lucide-react";
import { selectCurrent, usePlayer } from "@/store/player";
import { LikeButton } from "@/components/like-button";
import { Cover } from "@/components/ui/cover";
import { SeekBar, TransportControls, VolumeControl } from "@/components/player/controls";
import { cn } from "@/lib/utils";

export function MiniPlayer() {
  const current = usePlayer(selectCurrent);
  if (!current) {
    return (
      <div className="hidden lg:flex mx-2 my-2 h-[72px] items-center justify-center gap-6 rounded-2xl panel text-[12.5px] text-text-dim">
        <span>Pick a song to start playing</span>
        <span className="hidden xl:flex items-center gap-4">
          <Hint k="Space" label="play / pause" />
          <Hint k="Shift →" label="next" />
          <Hint k="/" label="search" />
          <Hint k="L" label="like" />
        </span>
      </div>
    );
  }
  return (
    <>
      <DesktopBar />
      <MobileBar />
    </>
  );
}

function Hint({ k, label }: { k: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <kbd className="px-1.5 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[11px] text-text-muted">{k}</kbd>
      {label}
    </span>
  );
}

function PanelButton({ kind }: { kind: "lyrics" | "queue" }) {
  const fullPlayerOpen = usePlayer((s) => s.fullPlayerOpen);
  const open = usePlayer((s) => (kind === "lyrics" ? s.lyricsOpen : s.queueOpen));
  const onClick = () => {
    const p = usePlayer.getState();
    if (!fullPlayerOpen) p.setFullPlayerOpen(true);
    p.setLyricsOpen(kind === "lyrics" ? !(fullPlayerOpen && open) : false);
    p.setQueueOpen(kind === "queue" ? !(fullPlayerOpen && open) : false);
  };
  const Icon = kind === "lyrics" ? Mic2 : ListMusic;
  return (
    <button
      onClick={onClick}
      className={cn(
        "h-8 w-8 grid place-items-center rounded-full transition-colors",
        open && fullPlayerOpen ? "text-accent" : "text-text-muted hover:text-white",
      )}
      aria-label={kind === "lyrics" ? "Lyrics" : "Queue"}
      title={kind === "lyrics" ? "Lyrics" : "Queue"}
    >
      <Icon className="h-[18px] w-[18px]" />
    </button>
  );
}

/** Desktop: three-column bar under the main panel. */
function DesktopBar() {
  const current = usePlayer(selectCurrent)!;
  const setFullPlayerOpen = usePlayer((s) => s.setFullPlayerOpen);

  return (
    <div className="hidden lg:grid relative mx-2 my-2 h-[76px] grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)] items-center gap-4 rounded-2xl panel px-3 overflow-hidden">
      {/* Ambient wash from the cover, bleeding in from the left. */}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-[45%] bg-[radial-gradient(80%_140%_at_0%_50%,color-mix(in_srgb,var(--ambient)_28%,transparent),transparent_70%)]" />

      <div className="relative flex items-center gap-3 min-w-0">
        <button
          onClick={() => setFullPlayerOpen(true)}
          className="group relative shrink-0"
          aria-label="Open full player"
        >
          <Cover src={current.image} className="h-14 w-14 shadow-lg" rounded="rounded-lg" />
          <span className="absolute inset-0 grid place-items-center rounded-lg bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity">
            <ChevronUp className="h-5 w-5" />
          </span>
        </button>
        <div className="min-w-0">
          <button
            onClick={() => setFullPlayerOpen(true)}
            className="block text-[14px] font-semibold truncate max-w-full hover:underline text-left"
          >
            {current.name}
          </button>
          <div className="text-[12.5px] text-text-muted truncate">
            {current.album?.id ? (
              <Link href={`/album/${current.album.id}`} className="hover:underline hover:text-white">
                {current.primaryArtists}
              </Link>
            ) : (
              current.primaryArtists
            )}
          </div>
        </div>
        <LikeButton song={current} size="sm" className="shrink-0" />
      </div>

      <div className="relative flex flex-col items-center gap-0.5 min-w-0">
        <TransportControls />
        <SeekBar className="max-w-[560px]" />
      </div>

      <div className="relative flex items-center justify-end gap-1">
        <PanelButton kind="lyrics" />
        <PanelButton kind="queue" />
        <VolumeControl className="w-32 ml-1" />
        <button
          onClick={() => setFullPlayerOpen(true)}
          className="h-8 w-8 grid place-items-center rounded-full text-text-muted hover:text-white"
          aria-label="Full screen player"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

/** Mobile: compact floating card above the tab bar. Tap to expand. */
function MobileBar() {
  const current = usePlayer(selectCurrent)!;
  const isPlaying = usePlayer((s) => s.isPlaying);
  const isLoading = usePlayer((s) => s.isLoading);
  const togglePlay = usePlayer((s) => s.togglePlay);
  const setFullPlayerOpen = usePlayer((s) => s.setFullPlayerOpen);
  const progress = usePlayer((s) => (s.duration ? Math.min(1, s.currentTime / s.duration) : 0));

  return (
    <div className="lg:hidden px-2 pb-1.5">
      <div
        onClick={(e) => {
          if (!(e.target as HTMLElement).closest("button")) setFullPlayerOpen(true);
        }}
        className="relative flex items-center gap-3 rounded-xl p-2 pr-2.5 overflow-hidden cursor-pointer shadow-[0_12px_30px_-12px_rgba(0,0,0,0.8)]"
        style={{
          background:
            "linear-gradient(90deg, color-mix(in srgb, var(--ambient) 55%, #0b0b12) 0%, color-mix(in srgb, var(--ambient) 30%, #0b0b12) 100%)",
        }}
      >
        <Cover src={current.imageLow || current.image} className="h-11 w-11 shadow-md" rounded="rounded-md" />
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-semibold truncate">{current.name}</div>
          <div className="text-[12px] text-white/70 truncate">{current.primaryArtists}</div>
        </div>
        <LikeButton song={current} size="sm" />
        <button
          onClick={togglePlay}
          className="h-10 w-10 grid place-items-center rounded-full text-white"
          aria-label={isPlaying ? "Pause" : "Play"}
        >
          {isLoading && isPlaying ? (
            <span className="h-5 w-5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
          ) : isPlaying ? (
            <Pause className="h-6 w-6 fill-white" />
          ) : (
            <Play className="h-6 w-6 fill-white" />
          )}
        </button>
        <div className="absolute left-2 right-2 bottom-0 h-[2px] rounded-full bg-white/20 overflow-hidden">
          <div className="h-full bg-white rounded-full" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
    </div>
  );
}
