"use client";
import * as React from "react";
import {
  ChevronDown,
  ListMusic,
  Maximize2,
  Mic2,
  Minimize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { selectCurrent, usePlayer } from "@/store/player";
import { LikeButton } from "@/components/like-button";
import { ShareButton } from "@/components/share-dialog";
import { Slider } from "@/components/ui/slider";
import { Dialog, DialogContent, DialogPortal, DialogOverlay } from "@radix-ui/react-dialog";
import { cn, formatTime } from "@/lib/utils";
import { QueuePanel } from "./queue-panel";
import { LyricsPanel } from "./lyrics-panel";

export function FullPlayer() {
  const open = usePlayer((s) => s.fullPlayerOpen);
  const setOpen = usePlayer((s) => s.setFullPlayerOpen);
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
  const queueOpen = usePlayer((s) => s.queueOpen);
  const lyricsOpen = usePlayer((s) => s.lyricsOpen);
  const setQueueOpen = usePlayer((s) => s.setQueueOpen);
  const setLyricsOpen = usePlayer((s) => s.setLyricsOpen);


  if (!current) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogPortal>
        <DialogOverlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-md data-[state=open]:animate-fade-in" />
        <DialogContent
          className="fixed inset-0 z-50 outline-none data-[state=open]:animate-slide-up"
          aria-describedby={undefined}
        >
          <div
            className="absolute inset-0 -z-10"
            style={{
              background: current.image
                ? `linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.95) 100%), url(${current.image}) center/cover no-repeat`
                : "linear-gradient(180deg, #0a0a0d, #000)",
              filter: "saturate(120%)",
            }}
          />
          <div className="absolute inset-0 backdrop-blur-2xl -z-10" />

          <div className="h-full w-full flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between px-6 pt-5">
              <button
                onClick={() => setOpen(false)}
                className="h-10 w-10 grid place-items-center rounded-full hover:bg-white/8 text-white"
                aria-label="Close player"
              >
                <ChevronDown className="h-5 w-5" />
              </button>
              <div className="text-center">
                <div className="text-[11px] uppercase tracking-wider text-white/60">
                  Playing from {current.album?.name ? "album" : "queue"}
                </div>
                <div className="text-sm font-semibold text-white">
                  {current.album?.name ?? "Now Playing"}
                </div>
              </div>
              <div className="w-10" />
            </div>

            {/* Main */}
            <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-y-auto md:overflow-hidden">
              <div
                className={cn(
                  "flex-1 flex items-center justify-center px-4 md:px-8 py-6 transition-all",
                  (queueOpen || lyricsOpen) && "lg:justify-start lg:pl-16",
                )}
              >
                <div className="w-full max-w-[640px] flex flex-col items-center gap-8">
                  <div
                    className={cn(
                      "relative w-full max-w-[420px] aspect-square rounded-2xl overflow-hidden",
                      "shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.06)]",
                      isPlaying && "animate-pulse-glow animate-tilt-breathe",
                    )}
                  >
                    {current.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={current.image}
                        alt={current.name}
                        className={cn(
                          "w-full h-full object-cover transition-transform duration-700",
                          isPlaying ? "scale-100" : "scale-95",
                        )}
                      />
                    )}
                  </div>

                  <div className="w-full text-center">
                    <div className="text-3xl font-bold text-gradient line-clamp-2 mb-2">
                      {current.name}
                    </div>
                    <div className="text-base text-white/70 line-clamp-1">
                      {current.primaryArtists}
                    </div>
                  </div>

                  <div className="w-full">
                    <Slider
                      value={[currentTime]}
                      max={Math.max(duration, 1)}
                      step={0.1}
                      onValueChange={(v) => seek(v[0])}
                    />
                    <div className="flex justify-between mt-2 text-xs text-white/60 tabular-nums">
                      <span>{formatTime(currentTime)}</span>
                      <span>{formatTime(duration)}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-3 w-full">
                    <button
                      onClick={toggleShuffle}
                      className={cn(
                        "h-10 w-10 grid place-items-center rounded-full hover:bg-white/8 text-white/70 hover:text-white",
                        shuffle && "text-[var(--color-accent)] hover:text-[var(--color-accent)]",
                      )}
                      aria-label="Shuffle"
                    >
                      <Shuffle className="h-5 w-5" />
                    </button>
                    <button
                      onClick={prev}
                      className="h-12 w-12 grid place-items-center rounded-full hover:bg-white/8 text-white"
                      aria-label="Previous"
                    >
                      <SkipBack className="h-6 w-6 fill-current" />
                    </button>
                    <button
                      onClick={togglePlay}
                      className="btn-3d h-16 w-16 grid place-items-center rounded-full bg-white text-black hover:scale-105 active:scale-95 transition-transform"
                      aria-label={isPlaying ? "Pause" : "Play"}
                    >
                      {isLoading ? (
                        <span className="h-6 w-6 rounded-full border-2 border-black/30 border-t-black animate-spin" />
                      ) : isPlaying ? (
                        <Pause className="h-7 w-7 fill-black" />
                      ) : (
                        <Play className="h-7 w-7 fill-black ml-0.5" />
                      )}
                    </button>
                    <button
                      onClick={next}
                      className="h-12 w-12 grid place-items-center rounded-full hover:bg-white/8 text-white"
                      aria-label="Next"
                    >
                      <SkipForward className="h-6 w-6 fill-current" />
                    </button>
                    <button
                      onClick={cycleRepeat}
                      className={cn(
                        "h-10 w-10 grid place-items-center rounded-full hover:bg-white/8 text-white/70 hover:text-white",
                        repeat !== "off" && "text-[var(--color-accent)] hover:text-[var(--color-accent)]",
                      )}
                      aria-label="Repeat"
                    >
                      {repeat === "one" ? <Repeat1 className="h-5 w-5" /> : <Repeat className="h-5 w-5" />}
                    </button>
                  </div>

                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-1">
                      <LikeButton song={current} size="lg" />
                      <ShareButton song={current} size="lg" />
                    </div>
                    <div className="flex items-center gap-2 w-44">
                      <button
                        onClick={toggleMute}
                        className="h-8 w-8 grid place-items-center rounded-full hover:bg-white/8 text-white/70 hover:text-white"
                        aria-label={muted ? "Unmute" : "Mute"}
                      >
                        {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                      </button>
                      <Slider
                        value={[muted ? 0 : volume * 100]}
                        max={100}
                        step={1}
                        onValueChange={(v) => setVolume(v[0] / 100)}
                        className="flex-1"
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setLyricsOpen(!lyricsOpen);
                          if (queueOpen) setQueueOpen(false);
                        }}
                        className={cn(
                          "h-10 w-10 grid place-items-center rounded-full hover:bg-white/8 text-white/70 hover:text-white",
                          lyricsOpen && "text-[var(--color-accent)] bg-white/8",
                        )}
                        aria-label="Lyrics"
                      >
                        <Mic2 className="h-5 w-5" />
                      </button>
                      <button
                        onClick={() => {
                          setQueueOpen(!queueOpen);
                          if (lyricsOpen) setLyricsOpen(false);
                        }}
                        className={cn(
                          "h-10 w-10 grid place-items-center rounded-full hover:bg-white/8 text-white/70 hover:text-white",
                          queueOpen && "text-[var(--color-accent)] bg-white/8",
                        )}
                        aria-label="Queue"
                      >
                        <ListMusic className="h-5 w-5" />
                      </button>
                      <button
                        onClick={() => setOpen(false)}
                        className="h-10 w-10 grid place-items-center rounded-full hover:bg-white/8 text-white/70 hover:text-white"
                        aria-label="Minimize"
                      >
                        <Minimize2 className="h-5 w-5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Side panels */}
              {lyricsOpen && <LyricsPanel />}
              {queueOpen && <QueuePanel />}
            </div>
          </div>
        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
}
