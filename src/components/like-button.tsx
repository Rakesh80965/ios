"use client";
import * as React from "react";
import { useLibrary } from "@/store/library";
import { cn } from "@/lib/utils";
import type { Song } from "@/lib/types";

/**
 * Animated like button. Two clearly distinct states:
 *   - Unliked: muted gray outline heart, transparent background.
 *   - Liked:   vivid pink-red heart on a soft pink background pill, with glow.
 *
 * On false→true: pop scale + 5 floating-heart particles + brief glow.
 * On true→false: gentle fade. (No celebration for unliking.)
 */
export function LikeButton({
  song,
  size = "md",
  className,
  ariaLabel,
}: {
  song: Song;
  size?: "sm" | "md" | "lg";
  className?: string;
  ariaLabel?: string;
}) {
  const liked = useLibrary((s) => !!s.liked[song.id]);
  const toggleLike = useLibrary((s) => s.toggleLike);

  const [burstKey, setBurstKey] = React.useState(0);

  const dims = {
    sm: { btn: "h-8 w-8", img: 16 },
    md: { btn: "h-10 w-10", img: 20 },
    lg: { btn: "h-12 w-12", img: 24 },
  }[size];

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const wasLiked = liked;
    toggleLike(song);
    if (!wasLiked) setBurstKey((k) => k + 1);
  };

  return (
    <button
      onClick={handleClick}
      aria-label={ariaLabel ?? (liked ? "Unlike" : "Like")}
      aria-pressed={liked}
      className={cn(
        "relative inline-grid place-items-center rounded-full transition-all",
        dims.btn,
        liked
          ? "bg-pink-500/15 hover:bg-pink-500/25 ring-1 ring-pink-500/30 shadow-[0_4px_14px_-4px_rgba(255,45,106,0.55)]"
          : "hover:bg-white/10",
        className,
      )}
    >
      <span className="relative inline-block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={liked ? "/icons/like-filled.png" : "/icons/like-outline.png"}
          alt=""
          width={dims.img}
          height={dims.img}
          draggable={false}
          key={`heart-${liked ? "f" : "o"}-${burstKey}`}
          className={cn(
            "transition-transform duration-200",
            liked && "drop-shadow-[0_0_8px_rgba(255,45,106,0.7)]",
            burstKey > 0 && liked && "animate-like-pop",
          )}
        />
      </span>

      {burstKey > 0 && liked && (
        <span
          key={`burst-${burstKey}`}
          className="pointer-events-none absolute inset-0"
          aria-hidden
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
              style={{
                animation: `like-float 700ms ease-out forwards`,
                animationDelay: `${i * 30}ms`,
                ["--angle" as never]: `${-90 + (i - 2) * 22}deg`,
                ["--distance" as never]: `${22 + Math.random() * 8}px`,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icons/like-filled.png"
                alt=""
                width={Math.max(12, dims.img - 6)}
                height={Math.max(12, dims.img - 6)}
                draggable={false}
              />
            </span>
          ))}
        </span>
      )}
    </button>
  );
}
