"use client";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { Song } from "@/lib/types";
import { useLibrary } from "@/store/library";

export type RepeatMode = "off" | "all" | "one";

interface PlayerState {
  // Queue management
  queue: Song[];
  originalQueue: Song[]; // for un-shuffling
  index: number;
  // Playback
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  // Modes
  shuffle: boolean;
  repeat: RepeatMode;
  autoplay: boolean; // when queue ends, fetch & append suggested songs
  loadingSuggestions: boolean;
  /** Map of song-id → true for songs that were added by the autoplay engine.
   *  Used by the queue panel to render them under a "Suggested" header.
   *  (Map kept as record so Zustand persist serializes cleanly.) */
  suggestedIds: Record<string, true>;
  // UI
  fullPlayerOpen: boolean;
  queueOpen: boolean;
  lyricsOpen: boolean;
  // Internal: increments when external code requests a seek (audio engine watches this)
  seekToken: number;
  seekTo: number;

  // Actions
  playSong: (song: Song, queue?: Song[]) => void;
  playQueue: (queue: Song[], startIndex?: number) => void;
  togglePlay: () => void;
  setPlaying: (v: boolean) => void;
  setLoading: (v: boolean) => void;
  setCurrentTime: (t: number) => void;
  setDuration: (d: number) => void;
  seek: (t: number) => void;
  next: () => void;
  prev: () => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  toggleAutoplay: () => void;
  /** Internal: triggered when next() would stop. Fetches suggestions and appends them. */
  loadSuggestionsAndAppend: () => Promise<void>;
  addToQueue: (song: Song) => void;
  playNext: (song: Song) => void;
  removeFromQueue: (queueIndex: number) => void;
  clearQueue: () => void;
  /** Move a song within the queue. Keeps `index` pointing at the same song. */
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  setFullPlayerOpen: (v: boolean) => void;
  setQueueOpen: (v: boolean) => void;
  setLyricsOpen: (v: boolean) => void;
  jumpTo: (queueIndex: number) => void;
}

function shuffleArray<T>(arr: T[], pinIndex = 0): T[] {
  // Keep current track first, shuffle the rest.
  const result = [...arr];
  if (result.length <= 1) return result;
  const pinned = result.splice(pinIndex, 1)[0];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return [pinned, ...result];
}

export const usePlayer = create<PlayerState>()(
  persist(
    (set, get) => ({
      queue: [],
      originalQueue: [],
      index: 0,
      isPlaying: false,
      isLoading: false,
      currentTime: 0,
      duration: 0,
      volume: 0.85,
      muted: false,
      shuffle: false,
      repeat: "off",
      autoplay: true,
      loadingSuggestions: false,
      suggestedIds: {},
      fullPlayerOpen: false,
      queueOpen: false,
      lyricsOpen: false,
      seekToken: 0,
      seekTo: 0,

      playSong: (song, queue) => {
        const q = queue && queue.length ? queue : [song];
        const idx = q.findIndex((s) => s.id === song.id);
        const startIdx = idx >= 0 ? idx : 0;
        const final = get().shuffle ? shuffleArray(q, startIdx) : q;
        const finalIdx = final.findIndex((s) => s.id === song.id);
        set({
          queue: final,
          originalQueue: q,
          index: finalIdx >= 0 ? finalIdx : 0,
          isPlaying: true,
          currentTime: 0,
        });
      },

      playQueue: (queue, startIndex = 0) => {
        if (!queue.length) return;
        const final = get().shuffle ? shuffleArray(queue, startIndex) : queue;
        const startSongId = queue[startIndex]?.id;
        const finalIdx = startSongId ? final.findIndex((s) => s.id === startSongId) : 0;
        set({
          queue: final,
          originalQueue: queue,
          index: finalIdx >= 0 ? finalIdx : 0,
          isPlaying: true,
          currentTime: 0,
        });
      },

      togglePlay: () => set({ isPlaying: !get().isPlaying }),
      setPlaying: (v) => set({ isPlaying: v }),
      setLoading: (v) => set({ isLoading: v }),
      setCurrentTime: (t) => set({ currentTime: t }),
      setDuration: (d) => set({ duration: d }),

      seek: (t) => set({ seekTo: t, seekToken: get().seekToken + 1, currentTime: t }),

      next: () => {
        const { queue, index, repeat, autoplay } = get();
        if (!queue.length) return;
        if (repeat === "one") {
          set({ seekTo: 0, seekToken: get().seekToken + 1, currentTime: 0, isPlaying: true });
          return;
        }
        if (index + 1 < queue.length) {
          set({ index: index + 1, currentTime: 0, isPlaying: true });
        } else if (repeat === "all") {
          set({ index: 0, currentTime: 0, isPlaying: true });
        } else if (autoplay) {
          // Queue ended — fetch suggestions in the background and resume playback.
          void get().loadSuggestionsAndAppend();
        } else {
          set({ isPlaying: false });
        }
      },

      prev: () => {
        const { index, currentTime } = get();
        if (currentTime > 3) {
          set({ seekTo: 0, seekToken: get().seekToken + 1, currentTime: 0 });
          return;
        }
        if (index > 0) set({ index: index - 1, currentTime: 0, isPlaying: true });
      },

      setVolume: (v) => set({ volume: Math.max(0, Math.min(1, v)), muted: false }),
      toggleMute: () => set({ muted: !get().muted }),

      toggleShuffle: () => {
        const { shuffle, queue, originalQueue, index } = get();
        const next = !shuffle;
        if (!queue.length) {
          set({ shuffle: next });
          return;
        }
        const currentSong = queue[index];
        if (next) {
          const shuffled = shuffleArray(queue, index);
          set({ shuffle: true, queue: shuffled, index: 0 });
        } else {
          // Restore original order, find current song in it
          const newIdx = originalQueue.findIndex((s) => s.id === currentSong?.id);
          set({ shuffle: false, queue: originalQueue, index: newIdx >= 0 ? newIdx : 0 });
        }
      },

      cycleRepeat: () => {
        const order: RepeatMode[] = ["off", "all", "one"];
        const i = order.indexOf(get().repeat);
        set({ repeat: order[(i + 1) % order.length] });
      },
      toggleAutoplay: () => set({ autoplay: !get().autoplay }),

      loadSuggestionsAndAppend: async () => {
        const { queue, index, loadingSuggestions } = get();
        if (loadingSuggestions) return;
        const current = queue[index];

        // Build a multi-seed list from the user's actual listening history:
        // current track (recent context) + top-played (taste) + a random liked
        // (curated favorite). YouTube-sourced ids can't seed JioSaavn.
        const lib = useLibrary.getState();
        const top = lib.topPlayed(3);
        const likedSongs = Object.values(lib.liked);
        const randomLiked = likedSongs.length
          ? likedSongs[Math.floor(Math.random() * likedSongs.length)]
          : null;
        const recent = lib.recent.slice(0, 2);

        const candidateSeeds = [current, ...top, randomLiked, ...recent]
          .filter((s): s is Song => !!s && !!s.id && s.source !== "youtube")
          .map((s) => s.id);
        const seedIds = Array.from(new Set(candidateSeeds)).slice(0, 4);
        if (seedIds.length === 0) {
          set({ isPlaying: false });
          return;
        }

        set({ loadingSuggestions: true });
        try {
          // Exclude the current queue AND the user's recently-played to keep things fresh.
          const excludeIds = new Set<string>();
          for (const s of queue) excludeIds.add(s.id);
          for (const s of lib.recent.slice(0, 30)) excludeIds.add(s.id);
          const exclude = Array.from(excludeIds).join(",");

          const r = await fetch(
            `/api/suggest?ids=${seedIds.map(encodeURIComponent).join(",")}&exclude=${encodeURIComponent(exclude)}&n=25`,
          );
          if (!r.ok) throw new Error("suggest failed");
          const { results } = (await r.json()) as { results: Song[] };
          if (!Array.isArray(results) || results.length === 0) {
            set({ isPlaying: false, loadingSuggestions: false });
            return;
          }
          const cur = get();
          const newQueue = [...cur.queue, ...results];
          const suggestedIds = { ...cur.suggestedIds };
          for (const s of results) suggestedIds[s.id] = true;
          // Advance only if the user is currently AT the end of the queue
          // (this also runs from pre-fetch, where we should NOT jump).
          const atEnd = cur.index >= cur.queue.length - 1;
          set({
            queue: newQueue,
            originalQueue: [...cur.originalQueue, ...results],
            index: atEnd ? cur.index + 1 : cur.index,
            currentTime: atEnd ? 0 : cur.currentTime,
            isPlaying: atEnd ? true : cur.isPlaying,
            suggestedIds,
            loadingSuggestions: false,
          });
        } catch {
          set({ isPlaying: false, loadingSuggestions: false });
        }
      },

      addToQueue: (song) => set({ queue: [...get().queue, song], originalQueue: [...get().originalQueue, song] }),

      playNext: (song) => {
        const { queue, index, originalQueue } = get();
        const newQueue = [...queue];
        newQueue.splice(index + 1, 0, song);
        set({ queue: newQueue, originalQueue: [...originalQueue, song] });
      },

      removeFromQueue: (queueIndex) => {
        const { queue, index, suggestedIds } = get();
        if (queueIndex === index) return; // skip removing currently-playing
        const removed = queue[queueIndex];
        const newQueue = queue.filter((_, i) => i !== queueIndex);
        const newIndex = queueIndex < index ? index - 1 : index;
        const newSuggested = { ...suggestedIds };
        if (removed) delete newSuggested[removed.id];
        set({ queue: newQueue, index: newIndex, suggestedIds: newSuggested });
      },

      clearQueue: () =>
        set({
          queue: [],
          originalQueue: [],
          index: 0,
          isPlaying: false,
          currentTime: 0,
          suggestedIds: {},
        }),

      moveQueueItem: (fromIndex, toIndex) => {
        const { queue, index } = get();
        if (
          fromIndex === toIndex ||
          fromIndex < 0 ||
          fromIndex >= queue.length ||
          toIndex < 0 ||
          toIndex >= queue.length
        ) {
          return;
        }
        const newQueue = queue.slice();
        const [moved] = newQueue.splice(fromIndex, 1);
        newQueue.splice(toIndex, 0, moved);
        // Keep `index` pointing at the same song after the move.
        const currentSong = queue[index];
        const newIndex = currentSong
          ? newQueue.indexOf(currentSong)
          : Math.min(index, newQueue.length - 1);
        set({ queue: newQueue, index: newIndex });
      },

      setFullPlayerOpen: (v) => set({ fullPlayerOpen: v, queueOpen: v ? get().queueOpen : false, lyricsOpen: v ? get().lyricsOpen : false }),
      setQueueOpen: (v) => set({ queueOpen: v }),
      setLyricsOpen: (v) => set({ lyricsOpen: v }),

      jumpTo: (queueIndex) => {
        if (queueIndex < 0 || queueIndex >= get().queue.length) return;
        set({ index: queueIndex, currentTime: 0, isPlaying: true });
      },
    }),
    {
      name: "player-state",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        volume: s.volume,
        muted: s.muted,
        shuffle: s.shuffle,
        repeat: s.repeat,
        autoplay: s.autoplay,
        queue: s.queue,
        originalQueue: s.originalQueue,
        index: s.index,
        suggestedIds: s.suggestedIds,
      }),
    },
  ),
);

export function selectCurrent(state: PlayerState): Song | undefined {
  return state.queue[state.index];
}
