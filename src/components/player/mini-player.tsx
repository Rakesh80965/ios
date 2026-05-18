"use client";
import * as React from "react";
import Link from "next/link";
import {
  Maximize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  ListMusic,
  Mic2,
} from "lucide-react";
import { selectCurrent, usePlayer } from "@/store/player";
import { LikeButton } from "@/components/like-button";
import { Slider } from "@/components/ui/slider";
import { cn, formatTime } from "@/lib/utils";

export function MiniPlayer() {
  const current = usePlayer(selectCurrent);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const isLoading = usePlayer((s) => s.isLoading);
  const togglePlay = usePlayer((s) => s.togglePlay);
  const next = usePlayer((s) => s.next);
  const prev = usePlayer((s) => s.prev);
  const currentTime = usePlayer((s) => s.currentTime);
  const duration = usePlayer((s) => s.duration);
  const seek = usePlayer((s) => s.seek);
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const setVolume = usePlayer((s) => s.setVolume);
  const toggleMute = usePlayer((s) => s.toggleMute);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const toggleShuffle = usePlayer((s) => s.toggleShuffle);
  const cycleRepeat = usePlayer((s) => s.cycleRepeat);
  const setFullPlayerOpen = usePlayer((s) => s.setFullPlayerOpen);
  const setQueueOpen = usePlayer((s) => s.setQueueOpen);
  const setLyricsOpen = usePlayer((s) => s.setLyricsOpen);
  const queueOpen = usePlayer((s) => s.queueOpen);
  const lyricsOpen = usePlayer((s) => s.lyricsOpen);
  const fullPlayerOpen = usePlayer((s) => s.fullPlayerOpen);


  if (!current) {
    return (
      <div className="mx-3 mb-3 surface-card px-4 py-3 text-sm text-[var(--color-text-muted)] flex items-center justify-between">
        <span>Pick a song to start playing</span>
      </div>
    );
  }

  return (
    <div className="mx-3 mb-3 surface-card px-3 py-2.5 grid grid-cols-3 items-center gap-3 backdrop-blur">
      {/* Now playing meta */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={() => setFullPlayerOpen(true)}
          className="relative h-14 w-14 rounded-md overflow-hidden bg-white/4 shrink-0 group"
          aria-label="Open full player"
        >
          {current.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={current.image} alt="" className="w-full h-full object-cover" />
          ) : null}
          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 grid place-items-center transition-opacity">
            <Maximize2 className="h-4 w-4 text-white" />
          </div>
        </button>
        <div className="min-w-0">
          <div className="text-sm font-semibold line-clamp-1">{current.name}</div>
          <div className="text-xs text-[var(--color-text-muted)] line-clamp-1">
            {current.primaryArtists}
          </div>
        </div>
        <LikeButton song={current} size="md" className="shrink-0" />
      </div>

      {/* Controls + progress */}
      <div className="flex flex-col items-center gap-1 min-w-0">
        <div className="flex items-center gap-1">
          <button
            onClick={toggleShuffle}
            className={cn(
              "h-8 w-8 grid place-items-center rounded-full hover:bg-white/8 text-[var(--color-text-muted)] hover:text-white relative",
              shuffle && "text-[var(--color-accent)] hover:text-[var(--color-accent)]",
            )}
            aria-label="Shuffle"
          >
            <Shuffle className="h-4 w-4" />
            {shuffle && (
              <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 h-0.5 w-1 rounded-full bg-[var(--color-accent)]" />
            )}
          </button>
          <button
            onClick={prev}
            className="h-9 w-9 grid place-items-center rounded-full hover:bg-white/8 text-[var(--color-text-muted)] hover:text-white"
            aria-label="Previous"
          >
            <SkipBack className="h-5 w-5 fill-current" />
          </button>
          <button
            onClick={togglePlay}
            className="btn-3d h-11 w-11 grid place-items-center rounded-full bg-white text-black hover:scale-105 active:scale-95 transition-transform"
            aria-label={isPlaying ? "Pause" : "Play"}
          >
            {isLoading ? (
              <span className="h-4 w-4 rounded-full border-2 border-black/30 border-t-black animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-[18px] w-[18px] fill-black" />
            ) : (
              <Play className="h-[18px] w-[18px] fill-black ml-0.5" />
            )}
          </button>
          <button
            onClick={next}
            className="h-9 w-9 grid place-items-center rounded-full hover:bg-white/8 text-[var(--color-text-muted)] hover:text-white"
            aria-label="Next"
          >
            <SkipForward className="h-5 w-5 fill-current" />
          </button>
          <button
            onClick={cycleRepeat}
            className={cn(
              "h-8 w-8 grid place-items-center rounded-full hover:bg-white/8 text-[var(--color-text-muted)] hover:text-white relative",
              repeat !== "off" && "text-[var(--color-accent)] hover:text-[var(--color-accent)]",
            )}
            aria-label="Repeat"
          >
            {repeat === "one" ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
            {repeat !== "off" && (
              <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 h-0.5 w-1 rounded-full bg-[var(--color-accent)]" />
            )}
          </button>
        </div>
        <div className="flex items-center gap-2 w-full max-w-[480px]">
          <span className="text-[11px] text-[var(--color-text-muted)] tabular-nums w-10 text-right">
            {formatTime(currentTime)}
          </span>
          <Slider
            value={[currentTime]}
            max={Math.max(duration, 1)}
            step={0.1}
            onValueChange={(v) => seek(v[0])}
            className="flex-1"
          />
          <span className="text-[11px] text-[var(--color-text-muted)] tabular-nums w-10">
            {formatTime(duration)}
          </span>
        </div>
      </div>

      {/* Right side: volume, queue, lyrics, expand */}
      <div className="flex items-center justify-end gap-1.5">
        <Link
          href={current.album?.id ? `/album/${current.album.id}` : "#"}
          className="hidden xl:flex items-center gap-1 px-2 h-8 rounded-full hover:bg-white/8 text-xs text-[var(--color-text-muted)] hover:text-white"
        >
          <span className="truncate max-w-[140px]">{current.album?.name}</span>
        </Link>
        <button
          onClick={() => {
            if (!fullPlayerOpen) setFullPlayerOpen(true);
            setLyricsOpen(!lyricsOpen);
          }}
          className={cn(
            "h-8 w-8 grid place-items-center rounded-full hover:bg-white/8 text-[var(--color-text-muted)] hover:text-white",
            lyricsOpen && "text-[var(--color-accent)]",
          )}
          aria-label="Lyrics"
        >
          <Mic2 className="h-4 w-4" />
        </button>
        <button
          onClick={() => {
            if (!fullPlayerOpen) setFullPlayerOpen(true);
            setQueueOpen(!queueOpen);
          }}
          className={cn(
            "h-8 w-8 grid place-items-center rounded-full hover:bg-white/8 text-[var(--color-text-muted)] hover:text-white",
            queueOpen && "text-[var(--color-accent)]",
          )}
          aria-label="Queue"
        >
          <ListMusic className="h-4 w-4" />
        </button>
        <div className="hidden md:flex items-center gap-1.5 max-w-[150px]">
          <button
            onClick={toggleMute}
            className="h-8 w-8 grid place-items-center rounded-full hover:bg-white/8 text-[var(--color-text-muted)] hover:text-white shrink-0"
            aria-label={muted ? "Unmute" : "Mute"}
          >
            {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <Slider
            value={[muted ? 0 : volume * 100]}
            max={100}
            step={1}
            onValueChange={(v) => setVolume(v[0] / 100)}
            className="w-24"
          />
        </div>
        <button
          onClick={() => setFullPlayerOpen(true)}
          className="h-8 w-8 grid place-items-center rounded-full hover:bg-white/8 text-[var(--color-text-muted)] hover:text-white"
          aria-label="Expand"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
