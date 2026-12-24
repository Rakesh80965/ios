"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { safeStorage } from "@/lib/safe-storage";
import { timeoutSignal } from "@/lib/player-log";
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
  /** The listener asked for the next song: moves on even in repeat-one. */
  next: () => void;
  /** The current song played to its end: honours repeat-one. */
  songEnded: () => void;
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

/**
 * Bumped whenever the queue is replaced. A suggestion fetch started for an
 * earlier queue must neither append to the new one nor advance it.
 */
let queueGeneration = 0;
function abandonSuggestions() {
  queueGeneration += 1;
  pendingAdvance = false;
}

/** How long the recommender may take before the fetch counts as failed. */
const SUGGEST_TIMEOUT_MS = 20_000;

/**
 * State change that plays queue entry `i` from the start. The audio engine
 * reloads when the song id changes; when the entry is the same song again
 * (repeat-all on one song, duplicates in the queue) it needs a seek to 0
 * instead, or nothing would happen and the player would sit there in silence.
 */
function moveTo(s: PlayerState, i: number): Partial<PlayerState> {
  const same = !!s.queue[i] && s.queue[i].id === s.queue[s.index]?.id;
  return {
    index: i,
    currentTime: 0,
    isPlaying: true,
    ...(same ? { seekTo: 0, seekToken: s.seekToken + 1 } : {}),
  };
}

/** `suggestedIds` without `id`: the listener queued this song themselves. */
function unsuggest(suggestedIds: Record<string, true>, id: string): Record<string, true> {
  if (!suggestedIds[id]) return suggestedIds;
  const { [id]: _omit, ...rest } = suggestedIds;
  void _omit;
  return rest;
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
        abandonSuggestions();
        set({
          suggestedIds: {},
          loadingSuggestions: false,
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
        abandonSuggestions();
        set({
          suggestedIds: {},
          loadingSuggestions: false,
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
        if (index + 1 < queue.length) {
          set(moveTo(get(), index + 1));
        } else if (repeat === "all") {
          set(moveTo(get(), 0));
        } else if (autoplay) {
          // Queue ended — fetch suggestions and resume playback when they land.
          void get().loadSuggestionsAndAppend({ advance: true });
        } else {
          set({ isPlaying: false });
        }
      },

      songEnded: () => {
        const s = get();
        if (s.repeat === "one" && s.queue.length) set(moveTo(s, s.index));
        else s.next();
      },

      prev: () => {
        const { index, currentTime } = get();
        pendingAdvance = false;
        if (currentTime > 3 || index === 0) {
          set({ seekTo: 0, seekToken: get().seekToken + 1, currentTime: 0 });
          return;
        }
        set(moveTo(get(), index - 1));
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
          // Remember the order as it is now, including songs added or moved.
          set({ shuffle: true, queue: shuffled, originalQueue: queue, index: 0 });
        } else {
          // Restore original order, find current song in it
          const newIdx = originalQueue.findIndex((s) => s.id === currentSong?.id);
          // Never swap out the song that's playing just because the order changed.
          if (newIdx < 0) set({ shuffle: false });
          else set({ shuffle: false, queue: originalQueue, index: newIdx });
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

        const generation = queueGeneration;
        const stale = () => generation !== queueGeneration;
        const stop = () => {
          if (stale()) return;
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
          const ask = async () => {
            const r = await fetch("/api/recommend", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
              // Without a limit a hung request blocks every later attempt.
              signal: timeoutSignal(SUGGEST_TIMEOUT_MS),
            });
            if (!r.ok) throw new Error("recommend failed");
            return (await r.json()) as { results: Song[] };
          };
          // One dropped request shouldn't end the music: try twice.
          const { results } = await ask().catch((e) => {
            if (stale()) throw e;
            return ask();
          });
          if (stale()) return;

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
        abandonSuggestions();
        set({
          loadingSuggestions: false,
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
          queue: queue.filter((song, i) => i <= index || !dropped.has(song.id)),
          originalQueue: originalQueue.filter((song) => !dropped.has(song.id) || song.id === queue[index]?.id),
          suggestedIds: nextSuggested,
        });
        if (autoplay && get().queue[get().index]) void get().loadSuggestionsAndAppend();
      },

      addToQueue: (song) => {
        const { queue, originalQueue, index, suggestedIds } = get();
        // Songs the listener picks play before autoplay's suggestions, which is
        // also how the queue panel lists them.
        const firstSuggested = queue.findIndex((s, i) => i > index && suggestedIds[s.id]);
        const at = firstSuggested < 0 ? queue.length : firstSuggested;
        set({
          queue: [...queue.slice(0, at), song, ...queue.slice(at)],
          originalQueue: [...originalQueue, song],
          suggestedIds: unsuggest(suggestedIds, song.id),
        });
      },

      playNext: (song) => {
        const { queue, index, originalQueue, suggestedIds } = get();
        const newQueue = [...queue];
        newQueue.splice(index + 1, 0, song);
        set({
          queue: newQueue,
          originalQueue: [...originalQueue, song],
          suggestedIds: unsuggest(suggestedIds, song.id),
        });
      },

      removeFromQueue: (queueIndex) => {
        const { queue, originalQueue, index, suggestedIds } = get();
        if (queueIndex === index) return; // skip removing currently-playing
        const removed = queue[queueIndex];
        const newQueue = queue.filter((_, i) => i !== queueIndex);
        const newIndex = queueIndex < index ? index - 1 : index;
        const newSuggested = { ...suggestedIds };
        if (removed) delete newSuggested[removed.id];
        // Also from the unshuffled order, or turning shuffle off brings it back.
        const inOriginal = originalQueue.findIndex((s) => s.id === removed?.id);
        set({
          queue: newQueue,
          originalQueue: originalQueue.filter((_, i) => i !== inOriginal),
          index: newIndex,
          suggestedIds: newSuggested,
        });
      },

      clearQueue: () => {
        abandonSuggestions();
        set({
          loadingSuggestions: false,
          queue: [],
          originalQueue: [],
          index: 0,
          isPlaying: false,
          currentTime: 0,
          suggestedIds: {},
        });
      },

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
        let newIndex = index;
        if (fromIndex === index) newIndex = toIndex;
        else if (fromIndex < index && toIndex >= index) newIndex = index - 1;
        else if (fromIndex > index && toIndex <= index) newIndex = index + 1;
        set({ queue: newQueue, index: newIndex });
      },

      setFullPlayerOpen: (v) => set({ fullPlayerOpen: v, queueOpen: v ? get().queueOpen : false, lyricsOpen: v ? get().lyricsOpen : false }),
      setQueueOpen: (v) => set({ queueOpen: v }),
      setLyricsOpen: (v) => set({ lyricsOpen: v }),

      jumpTo: (queueIndex) => {
        if (queueIndex < 0 || queueIndex >= get().queue.length) return;
        pendingAdvance = false;
        set(moveTo(get(), queueIndex));
      },
    }),
    {
      name: "player-state",
      storage: safeStorage(),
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
