"use client";
import * as React from "react";
import { Pause, Play } from "lucide-react";
import type { Album, Playlist, Song } from "@/lib/types";
import { selectCurrent, usePlayer } from "@/store/player";
import { toast } from "@/store/toast";
import { cn } from "@/lib/utils";

/** Song lists fetched for card play buttons, kept for the session. */
const loaded = new Map<string, Song[]>();

/**
 * Round play button for album / playlist cards. Fetches the tracks on first
 * press (cards only carry a summary), then plays them; pauses / resumes when
 * the collection is already what's playing.
 */
export function PlayCollectionButton({
  kind,
  id,
  className,
  size = "md",
}: {
  kind: "album" | "playlist";
  id: string;
  className?: string;
  size?: "md" | "lg";
}) {
  const key = `${kind}:${id}`;
  const [busy, setBusy] = React.useState(false);
  const currentId = usePlayer((s) => selectCurrent(s)?.id);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const songs = loaded.get(key);
  const isThis = !!currentId && !!songs?.some((s) => s.id === currentId);

  const onClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const p = usePlayer.getState();
    if (isThis) {
      p.togglePlay();
      return;
    }
    let list = loaded.get(key);
    if (!list) {
      setBusy(true);
      try {
        const r = await fetch(`/api/${kind}?id=${encodeURIComponent(id)}`);
        const data = r.ok ? ((await r.json()) as Album | Playlist) : null;
        list = (data?.songs ?? []).filter((s) => s.id);
        if (list.length) loaded.set(key, list);
      } catch {
        list = [];
      } finally {
        setBusy(false);
      }
    }
    if (!list?.length) {
      toast(`Couldn't load this ${kind}`, { tone: "error" });
      return;
    }
    p.playQueue(list, 0);
  };

  const dims = size === "lg" ? "h-14 w-14" : "h-11 w-11";
  return (
    <button
      onClick={onClick}
      aria-label={isThis && isPlaying ? "Pause" : `Play ${kind}`}
      className={cn(
        "grid place-items-center rounded-full bg-white text-black btn-3d",
        dims,
        className,
      )}
    >
      {busy ? (
        <span className="h-4 w-4 rounded-full border-2 border-black/25 border-t-black animate-spin" />
      ) : isThis && isPlaying ? (
        <Pause className="h-5 w-5 fill-black" />
      ) : (
        <Play className="h-5 w-5 fill-black ml-0.5" />
      )}
    </button>
  );
}
