"use client";
import * as React from "react";
import { Pause, Play, Shuffle } from "lucide-react";
import type { Song } from "@/lib/types";
import { selectCurrent, usePlayer } from "@/store/player";
import { toast } from "@/store/toast";
import { Cover } from "@/components/ui/cover";
import { rgb, useImageColor } from "@/lib/color";
import { cn } from "@/lib/utils";

/**
 * Page hero for albums, playlists and artists. Bleeds edge-to-edge and slides
 * up under the (transparent) sticky top bar, tinted with the artwork's colour.
 */
export function DetailHero({
  image,
  label,
  title,
  meta,
  shape = "square",
  actions,
}: {
  image?: string;
  label: string;
  title: string;
  meta?: React.ReactNode;
  shape?: "square" | "round";
  actions?: React.ReactNode;
}) {
  const color = useImageColor(image);
  const long = title.length > 28;

  return (
    <section className="relative isolate -mx-4 lg:-mx-8 -mt-[72px] pt-[72px] mb-2">
      <div
        aria-hidden
        className="absolute inset-0 -z-10 transition-[background] duration-700"
        style={{
          background: `linear-gradient(180deg, ${rgb(color, 0.62)} 0%, ${rgb(color, 0.32)} 55%, transparent 100%)`,
        }}
      />
      {shape === "round" && image && (
        // Artists get their photo as a soft banner on the right.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt=""
          aria-hidden
          className="absolute right-0 top-0 -z-10 h-full w-full sm:w-[60%] object-cover object-[center_25%] opacity-40 [mask-image:linear-gradient(90deg,transparent,black_45%),linear-gradient(180deg,black_60%,transparent)] [mask-composite:intersect]"
        />
      )}

      <div className="px-4 lg:px-8 pt-6 pb-6 flex flex-col sm:flex-row items-center sm:items-end gap-5 sm:gap-7">
        <Cover
          src={image}
          alt={title}
          eager
          className={cn(
            "h-44 w-44 sm:h-52 sm:w-52 lg:h-56 lg:w-56 shadow-[0_24px_60px_-18px_rgba(0,0,0,0.85)]",
          )}
          rounded={shape === "round" ? "rounded-full" : "rounded-xl"}
        />
        <div className="min-w-0 w-full text-center sm:text-left">
          <div className="text-[11px] uppercase tracking-[0.18em] font-bold text-white/75">{label}</div>
          <h1
            className={cn(
              "font-display font-extrabold tracking-tight leading-[1.02] mt-2 line-clamp-2 break-words",
              long ? "text-[32px] sm:text-5xl" : "text-[40px] sm:text-6xl lg:text-7xl",
            )}
          >
            {title}
          </h1>
          {meta && <div className="text-[13.5px] text-white/75 mt-3 line-clamp-2">{meta}</div>}
        </div>
      </div>

      {actions && (
        <div className="px-4 lg:px-8 pb-4 flex items-center justify-center sm:justify-start gap-2">{actions}</div>
      )}
    </section>
  );
}

/** Big play button: plays the collection, or pauses it if it's what's playing. */
export function HeroPlayButton({ songs, label = "Play" }: { songs: Song[]; label?: string }) {
  const current = usePlayer(selectCurrent);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const ids = React.useMemo(() => new Set(songs.map((s) => s.id)), [songs]);
  const fromHere = !!current && ids.has(current.id);
  const playingHere = fromHere && isPlaying;

  return (
    <button
      onClick={() => {
        const p = usePlayer.getState();
        if (fromHere) p.togglePlay();
        else if (songs.length) p.playQueue(songs, 0);
      }}
      disabled={!songs.length}
      className="h-14 w-14 grid place-items-center rounded-full bg-brand text-white btn-3d accent-glow disabled:opacity-50 mr-2"
      aria-label={playingHere ? "Pause" : label}
    >
      {playingHere ? <Pause className="h-6 w-6 fill-white" /> : <Play className="h-6 w-6 fill-white ml-0.5" />}
    </button>
  );
}

export function HeroShuffleButton({ songs }: { songs: Song[] }) {
  return (
    <HeroIconButton
      label="Shuffle play"
      disabled={songs.length < 2}
      onClick={() => {
        const copy = [...songs];
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        usePlayer.getState().playQueue(copy, 0);
      }}
    >
      <Shuffle className="h-5 w-5" />
    </HeroIconButton>
  );
}

export function HeroIconButton({
  label,
  onClick,
  disabled,
  active,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={cn(
        "h-11 w-11 grid place-items-center rounded-full border transition-colors disabled:opacity-40",
        active
          ? "border-accent/50 bg-accent/15 text-accent"
          : "border-white/15 text-white/80 hover:text-white hover:border-white/40 hover:bg-white/[0.06]",
      )}
    >
      {children}
    </button>
  );
}

export function HeroPillButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className="h-11 px-4 inline-flex items-center gap-2 rounded-full border border-white/15 text-[13.5px] font-semibold text-white/90 hover:text-white hover:border-white/40 hover:bg-white/[0.06] transition-colors"
    >
      {children}
    </button>
  );
}

/** Native share sheet where available, clipboard otherwise. */
export async function shareLink(url: string | undefined, title: string) {
  const link = url || (typeof window !== "undefined" ? window.location.href : "");
  if (!link) return;
  try {
    if (typeof navigator.share === "function") {
      await navigator.share({ title, url: link });
      return;
    }
    await navigator.clipboard.writeText(link);
    toast("Link copied");
  } catch {
    // User dismissed the share sheet, or clipboard access was denied.
  }
}
