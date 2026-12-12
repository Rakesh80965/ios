"use client";
import { create } from "zustand";

/**
 * Why the player stopped itself (not persisted):
 *  - "no-aac"  — this browser cannot decode the songs' audio format at all
 *  - "failing" — several songs in a row could not be played
 * Shown by components/player/playback-notice.tsx; set by the audio engine.
 */
export type PlaybackIssue = "no-aac" | "failing";

interface PlaybackIssueState {
  issue: PlaybackIssue | null;
  /** For "failing": the last song that failed, and what the listener can do about it. */
  song: string;
  hint: string;
  dismissed: boolean;
  report: (issue: PlaybackIssue, info?: { song?: string; hint?: string }) => void;
  /** Music is audibly playing again. */
  clear: () => void;
  dismiss: () => void;
}

export const usePlaybackIssue = create<PlaybackIssueState>()((set, get) => ({
  issue: null,
  song: "",
  hint: "",
  dismissed: false,
  report: (issue, info = {}) => set({ issue, song: info.song ?? "", hint: info.hint ?? "", dismissed: false }),
  clear: () => {
    if (get().issue) set({ issue: null, song: "", hint: "", dismissed: false });
  },
  dismiss: () => set({ dismissed: true }),
}));
