"use client";
import * as React from "react";
import {
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { usePlayer } from "@/store/player";
import { Slider } from "@/components/ui/slider";
import { cn, formatTime } from "@/lib/utils";

/**
 * Progress bar. While dragging it shows the drag position and only seeks on
 * release — seeking on every pixel makes the audio stutter.
 */
export function SeekBar({ size = "thin", className }: { size?: "thin" | "thick"; className?: string }) {
  const currentTime = usePlayer((s) => s.currentTime);
  const duration = usePlayer((s) => s.duration);
  const seek = usePlayer((s) => s.seek);
  const [drag, setDrag] = React.useState<number | null>(null);
  const shown = drag ?? currentTime;

  return (
    <div className={cn("w-full", className)}>
      <div className={cn("flex items-center gap-2.5", size === "thick" && "flex-col gap-1")}>
        {size === "thin" && (
          <span className="text-[11px] text-text-dim tabular-nums w-10 text-right">{formatTime(shown)}</span>
        )}
        <Slider
          size={size}
          value={[Math.min(shown, duration || 0)]}
          max={Math.max(duration, 1)}
          step={0.5}
          onValueChange={(v) => setDrag(v[0])}
          onValueCommit={(v) => {
            seek(v[0]);
            setDrag(null);
          }}
          aria-label="Seek"
        />
        {size === "thin" && (
          <span className="text-[11px] text-text-dim tabular-nums w-10">{formatTime(duration)}</span>
        )}
        {size === "thick" && (
          <div className="flex w-full justify-between text-[12px] text-white/55 tabular-nums">
            <span>{formatTime(shown)}</span>
            <span>-{formatTime(Math.max(0, (duration || 0) - shown))}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function PlayPauseButton({ size = "md", className }: { size?: "sm" | "md" | "lg"; className?: string }) {
  const isPlaying = usePlayer((s) => s.isPlaying);
  const isLoading = usePlayer((s) => s.isLoading);
  const togglePlay = usePlayer((s) => s.togglePlay);
  const dims = {
    sm: { btn: "h-9 w-9", icon: "h-4 w-4", spin: "h-4 w-4" },
    md: { btn: "h-10 w-10", icon: "h-[18px] w-[18px]", spin: "h-4 w-4" },
    lg: { btn: "h-[68px] w-[68px]", icon: "h-7 w-7", spin: "h-6 w-6" },
  }[size];
  return (
    <button
      onClick={togglePlay}
      className={cn("grid place-items-center rounded-full bg-white text-black btn-3d shrink-0", dims.btn, className)}
      aria-label={isPlaying ? "Pause" : "Play"}
    >
      {isLoading && isPlaying ? (
        <span className={cn("rounded-full border-2 border-black/25 border-t-black animate-spin", dims.spin)} />
      ) : isPlaying ? (
        <Pause className={cn("fill-black", dims.icon)} />
      ) : (
        <Play className={cn("fill-black ml-0.5", dims.icon)} />
      )}
    </button>
  );
}

/** Shuffle · previous · play · next · repeat. */
export function TransportControls({ size = "md" }: { size?: "md" | "lg" }) {
  const next = usePlayer((s) => s.next);
  const prev = usePlayer((s) => s.prev);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const toggleShuffle = usePlayer((s) => s.toggleShuffle);
  const cycleRepeat = usePlayer((s) => s.cycleRepeat);
  const lg = size === "lg";

  const modeBtn = (active: boolean) =>
    cn(
      "relative grid place-items-center rounded-full transition-colors",
      lg ? "h-11 w-11" : "h-8 w-8",
      active ? "text-accent" : lg ? "text-white/70 hover:text-white" : "text-text-muted hover:text-white",
    );
  const dot = <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 h-1 w-1 rounded-full bg-accent" />;

  return (
    <div className={cn("flex items-center", lg ? "justify-between w-full max-w-[360px]" : "gap-2")}>
      <button onClick={toggleShuffle} className={modeBtn(shuffle)} aria-label="Shuffle" aria-pressed={shuffle}>
        <Shuffle className={lg ? "h-5 w-5" : "h-4 w-4"} />
        {shuffle && dot}
      </button>
      <button
        onClick={prev}
        className={cn(
          "grid place-items-center rounded-full transition-colors active:scale-90",
          lg ? "h-12 w-12 text-white" : "h-8 w-8 text-text-muted hover:text-white",
        )}
        aria-label="Previous"
      >
        <SkipBack className={cn("fill-current", lg ? "h-7 w-7" : "h-[18px] w-[18px]")} />
      </button>
      <PlayPauseButton size={lg ? "lg" : "md"} />
      <button
        onClick={next}
        className={cn(
          "grid place-items-center rounded-full transition-colors active:scale-90",
          lg ? "h-12 w-12 text-white" : "h-8 w-8 text-text-muted hover:text-white",
        )}
        aria-label="Next"
      >
        <SkipForward className={cn("fill-current", lg ? "h-7 w-7" : "h-[18px] w-[18px]")} />
      </button>
      <button
        onClick={cycleRepeat}
        className={modeBtn(repeat !== "off")}
        aria-label={`Repeat: ${repeat}`}
      >
        {repeat === "one" ? (
          <Repeat1 className={lg ? "h-5 w-5" : "h-4 w-4"} />
        ) : (
          <Repeat className={lg ? "h-5 w-5" : "h-4 w-4"} />
        )}
        {repeat !== "off" && dot}
      </button>
    </div>
  );
}

export function VolumeControl({ className }: { className?: string }) {
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const setVolume = usePlayer((s) => s.setVolume);
  const toggleMute = usePlayer((s) => s.toggleMute);
  const level = muted ? 0 : volume;
  const Icon = level === 0 ? VolumeX : level < 0.5 ? Volume1 : Volume2;
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <button
        onClick={toggleMute}
        className="h-8 w-8 grid place-items-center rounded-full text-text-muted hover:text-white shrink-0"
        aria-label={muted ? "Unmute" : "Mute"}
      >
        <Icon className="h-[18px] w-[18px]" />
      </button>
      <Slider
        value={[level * 100]}
        max={100}
        step={1}
        onValueChange={(v) => setVolume(v[0] / 100)}
        className="flex-1"
        aria-label="Volume"
      />
    </div>
  );
}
