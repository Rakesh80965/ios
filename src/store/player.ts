"use client";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { RecRequest, Song } from "@/lib/types";
import { useLibrary } from "@/store/library";
import { buildProfile, exclusions, pickRadioSeeds } from "@/lib/taste";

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
  /**
   * Ask the recommender for songs that follow the current one and append them.
   * `advance: true` means playback has run off the end of the queue and should
   * jump to the first suggestion when it arrives; the default just tops the
   * queue up in the background without disturbing what's playing.
   */
  loadSuggestionsAndAppend: (opts?: { advance?: boolean }) => Promise<void>;
  /** Replace the queue with `song` and keep it going with similar songs. */
  startRadio: (song: Song) => void;
  /** Drop the upcoming autoplay suggestions and fetch a fresh set. */
  refreshSuggestions: () => void;
  /** Remove saved suggestions outside the listener's selected languages. */
  filterSuggestions: (preferredLanguages: string[]) => void;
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

/**
 * Set when the listener reaches the end of the queue while a suggestion fetch
 * is already in flight — that fetch should advance playback when it lands.
 */
let pendingAdvance = false;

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
          // Queue ended — fetch suggestions and resume playback when they land.
          void get().loadSuggestionsAndAppend({ advance: true });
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

      loadSuggestionsAndAppend: async (opts) => {
        if (opts?.advance) pendingAdvance = true;
        const { queue, index, loadingSuggestions } = get();
        if (loadingSuggestions) return; // the in-flight fetch will honour pendingAdvance
        const current = queue[index];
        if (!current) {
          pendingAdvance = false;
          return;
        }

        const stop = () => {
          const shouldStop = pendingAdvance;
          pendingAdvance = false;
          set(shouldStop ? { isPlaying: false, loadingSuggestions: false } : { loadingSuggestions: false });
        };

        set({ loadingSuggestions: true });
        try {
          const lib = useLibrary.getState();
          const preferredLanguages = [...lib.languages];
          const body: RecRequest = {
            seeds: pickRadioSeeds(lib, current),
            profile: buildProfile(lib),
            preferredLanguages,
            // Nothing already queued, recently heard or disliked.
            ...exclusions(lib, queue),
            mode: "radio",
            limit: 20,
          };
          const r = await fetch("/api/recommend", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          if (!r.ok) throw new Error("recommend failed");
          const { results } = (await r.json()) as { results: Song[] };

          if (useLibrary.getState().languages.join(",") !== preferredLanguages.join(",")) {
            set({ loadingSuggestions: false });
            void get().loadSuggestionsAndAppend(pendingAdvance ? { advance: true } : undefined);
            return;
          }

          const cur = get();
          const queued = new Set(cur.queue.map((s) => s.id));
          const allowed = new Set(preferredLanguages.map((language) => language.toLowerCase()));
          const fresh = (Array.isArray(results) ? results : []).filter(
            (song) =>
              !queued.has(song.id) &&
              song.language &&
              allowed.has(song.language.toLowerCase()),
          );
          if (fresh.length === 0) {
            stop();
            return;
          }
          const suggestedIds = { ...cur.suggestedIds };
          for (const s of fresh) suggestedIds[s.id] = true;

          // Only jump if playback is actually waiting at the end of the queue.
          const advance = pendingAdvance && cur.index >= cur.queue.length - 1;
          pendingAdvance = false;
          set({
            queue: [...cur.queue, ...fresh],
            originalQueue: [...cur.originalQueue, ...fresh],
            suggestedIds,
            loadingSuggestions: false,
            ...(advance ? { index: cur.index + 1, currentTime: 0, isPlaying: true } : {}),
          });
        } catch {
          stop();
        }
      },

      startRadio: (song) => {
        pendingAdvance = false;
        set({
          queue: [song],
          originalQueue: [song],
          index: 0,
          isPlaying: true,
          currentTime: 0,
          suggestedIds: {},
        });
        void get().loadSuggestionsAndAppend();
      },

      refreshSuggestions: () => {
        const { queue, originalQueue, index, suggestedIds } = get();
        const keep = (s: Song, i: number) => i <= index || !suggestedIds[s.id];
        const dropped = new Set(queue.filter((s, i) => !keep(s, i)).map((s) => s.id));
        const nextSuggested = { ...suggestedIds };
        for (const id of dropped) delete nextSuggested[id];
        set({
          queue: queue.filter(keep),
          originalQueue: originalQueue.filter((s) => !dropped.has(s.id) || s.id === queue[index]?.id),
          suggestedIds: nextSuggested,
        });
        void get().loadSuggestionsAndAppend();
      },

      filterSuggestions: (preferredLanguages) => {
        const { queue, originalQueue, index, suggestedIds, autoplay } = get();
        const allowed = new Set(preferredLanguages.map((language) => language.toLowerCase()));
        const dropped = new Set(
          queue
            .filter(
              (song, i) =>
                i > index &&
                suggestedIds[song.id] &&
                (!song.language || !allowed.has(song.language.toLowerCase())),
            )
            .map((song) => song.id),
        );
        if (!dropped.size) return;

        const nextSuggested = { ...suggestedIds };
        for (const id of dropped) delete nextSuggested[id];
        set({
          queue: queue.filter((song) => !dropped.has(song.id)),
          originalQueue: originalQueue.filter((song) => !dropped.has(song.id)),
          suggestedIds: nextSuggested,
        });
        if (autoplay && get().queue[get().index]) void get().loadSuggestionsAndAppend();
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
      skipHydration: true,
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
