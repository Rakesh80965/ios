"use client";
import { useShallow } from "zustand/react/shallow";
import { useLibrary } from "@/store/library";
import type { TasteSource } from "@/lib/taste";

/** The parts of the library that taste is computed from, re-rendering only when they change. */
export function useTasteSource(): TasteSource {
  return useLibrary(
    useShallow((s) => ({
      stats: s.stats,
      liked: s.liked,
      disliked: s.disliked,
      recent: s.recent,
      playlists: s.playlists,
    })),
  );
}
