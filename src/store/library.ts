"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { safeStorage } from "@/lib/safe-storage";
import type { Song, SongSource } from "@/lib/types";

export interface LocalPlaylist {
  id: string;
  name: string;
  createdAt: number;
  songIds: string[];
  songs: Record<string, Song>;
}

export interface UserProfile {
  phone: string;
  name: string;
  createdAt: number;
}

export const PREFERRED_LANGUAGES = ["hindi", "telugu", "english"] as const;
const PREFERRED_LANGUAGE_SET: ReadonlySet<string> = new Set(PREFERRED_LANGUAGES);

/** Just enough of a song to seed recommendations and draw a tile. */
export interface SongLite {
  id: string;
  name: string;
  primaryArtists: string;
  duration: number;
  image: string;
  language?: string;
  source?: SongSource;
  youtubeId?: string;
}

/**
 * How the listener has actually behaved with one song. This — not a raw play
 * counter — is what the recommender learns from: finishing a song is a vote
 * for it, bailing in the first quarter is a vote against.
 */
export interface SongStat {
  /** Times playback started. */
  plays: number;
  /** Times it was heard (nearly) to the end. */
  completes: number;
  /** Times it was abandoned in the first quarter. */
  skips: number;
  /** Total seconds actually listened. */
  listenSec: number;
  /** Timestamp of the last listen. */
  last: number;
  song: SongLite;
}

export type ListenOutcome = "finished" | "switched" | "interrupted";

interface LibraryState {
  liked: Record<string, Song>;
  likedOrder: string[];
  recent: Song[];
  searchedSongs: Song[];
  stats: Record<string, SongStat>;
  /** Songs the listener explicitly said "not for me" to (kept so they can be listed and undone). */
  disliked: Record<string, SongLite>;
  /** Content languages for Home's charts, e.g. ["hindi", "english"]. */
  languages: string[];
  playlists: LocalPlaylist[];
  profile: UserProfile | null;

  toggleLike: (song: Song) => void;
  isLiked: (id: string) => boolean;
  pushRecent: (song: Song) => void;
  clearRecent: () => void;
  pushSearchedSong: (song: Song) => void;
  removeSearchedSong: (id: string) => void;
  clearSearchedSongs: () => void;

  /**
   * Record one listening session of a song. Called by the audio engine.
   *   finished    — played through to the end
   *   switched    — the listener moved on to another song
   *   interrupted — the tab was closed / reloaded mid-song (never a skip)
   */
  recordListen: (song: Song, listenedSec: number, outcome: ListenOutcome) => void;
  dislike: (song: Song) => void;
  undoDislike: (id: string) => void;
  /** Forget everything the recommender has learned. Likes and playlists stay. */
  resetTaste: () => void;
  setLanguages: (langs: string[]) => void;

  createPlaylist: (name: string) => LocalPlaylist;
  deletePlaylist: (id: string) => void;
  renamePlaylist: (id: string, name: string) => void;
  addSongToPlaylist: (playlistId: string, song: Song) => void;
  removeSongFromPlaylist: (playlistId: string, songId: string) => void;

  signIn: (phone: string, name: string) => void;
  signOut: () => void;
  updateProfile: (patch: Partial<Omit<UserProfile, "createdAt">>) => void;
}

const RECENT_MAX = 80;
const SEARCHED_SONGS_MAX = 10;
const STATS_MAX = 400;

export function toLite(song: Song): SongLite {
  return {
    id: song.id,
    name: song.name,
    primaryArtists: song.primaryArtists,
    duration: song.duration,
    image: song.image,
    language: song.language || undefined,
    source: song.source,
    youtubeId: song.youtubeId,
  };
}

/** Keep the stats table bounded: drop the songs heard longest ago. */
function prune(stats: Record<string, SongStat>): Record<string, SongStat> {
  const entries = Object.entries(stats);
  if (entries.length <= STATS_MAX) return stats;
  entries.sort((a, b) => b[1].last - a[1].last);
  return Object.fromEntries(entries.slice(0, STATS_MAX));
}

export const useLibrary = create<LibraryState>()(
  persist(
    (set, get) => ({
      liked: {},
      likedOrder: [],
      recent: [],
      searchedSongs: [],
      stats: {},
      disliked: {},
      languages: [...PREFERRED_LANGUAGES],
      playlists: [],
      profile: null,

      toggleLike: (song) => {
        const { liked, likedOrder, disliked } = get();
        if (liked[song.id]) {
          const { [song.id]: _omit, ...rest } = liked;
          void _omit;
          set({ liked: rest, likedOrder: likedOrder.filter((i) => i !== song.id) });
        } else {
          // Liking something overrides an earlier "not for me".
          const { [song.id]: _d, ...stillDisliked } = disliked;
          void _d;
          set({
            liked: { ...liked, [song.id]: song },
            likedOrder: [song.id, ...likedOrder],
            disliked: stillDisliked,
          });
        }
      },
      isLiked: (id) => !!get().liked[id],

      pushRecent: (song) => {
        const filtered = get().recent.filter((s) => s.id !== song.id);
        set({ recent: [song, ...filtered].slice(0, RECENT_MAX) });
      },
      clearRecent: () => set({ recent: [] }),

      pushSearchedSong: (song) => {
        const filtered = get().searchedSongs.filter((s) => s.id !== song.id);
        set({ searchedSongs: [song, ...filtered].slice(0, SEARCHED_SONGS_MAX) });
      },
      removeSearchedSong: (id) =>
        set({ searchedSongs: get().searchedSongs.filter((s) => s.id !== id) }),
      clearSearchedSongs: () => set({ searchedSongs: [] }),

      recordListen: (song, listenedSec, outcome) => {
        // Under two seconds is a mis-tap or a track that never loaded.
        if (!song?.id || listenedSec < 2) return;
        const duration = song.duration || 0;
        const fraction = duration > 0 ? listenedSec / duration : 0;
        const completed = outcome === "finished" || fraction >= 0.8;
        const skipped =
          outcome === "switched" && !completed && duration > 0 && fraction < 0.25;

        const { stats } = get();
        const prev = stats[song.id];
        const next: SongStat = {
          plays: (prev?.plays ?? 0) + 1,
          completes: (prev?.completes ?? 0) + (completed ? 1 : 0),
          skips: (prev?.skips ?? 0) + (skipped ? 1 : 0),
          listenSec: Math.round((prev?.listenSec ?? 0) + listenedSec),
          last: Date.now(),
          song: toLite(song),
        };
        set({ stats: prune({ ...stats, [song.id]: next }) });
      },

      dislike: (song) => {
        const { disliked, liked, likedOrder } = get();
        const { [song.id]: _omit, ...restLiked } = liked;
        void _omit;
        set({
          disliked: { ...disliked, [song.id]: toLite(song) },
          liked: restLiked,
          likedOrder: likedOrder.filter((i) => i !== song.id),
        });
      },
      undoDislike: (id) => {
        const { [id]: _omit, ...rest } = get().disliked;
        void _omit;
        set({ disliked: rest });
      },
      resetTaste: () => set({ stats: {}, disliked: {} }),
      setLanguages: (langs) => {
        const selected = Array.from(new Set(langs)).filter((lang) => PREFERRED_LANGUAGE_SET.has(lang));
        set({ languages: selected.length ? selected : [...PREFERRED_LANGUAGES] });
      },

      createPlaylist: (name) => {
        const p: LocalPlaylist = {
          id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          name,
          createdAt: Date.now(),
          songIds: [],
          songs: {},
        };
        set({ playlists: [p, ...get().playlists] });
        return p;
      },
      deletePlaylist: (id) =>
        set({ playlists: get().playlists.filter((p) => p.id !== id) }),
      renamePlaylist: (id, name) =>
        set({ playlists: get().playlists.map((p) => (p.id === id ? { ...p, name } : p)) }),

      addSongToPlaylist: (playlistId, song) => {
        set({
          playlists: get().playlists.map((p) => {
            if (p.id !== playlistId) return p;
            if (p.songIds.includes(song.id)) return p;
            return {
              ...p,
              songIds: [...p.songIds, song.id],
              songs: { ...p.songs, [song.id]: song },
            };
          }),
        });
      },
      removeSongFromPlaylist: (playlistId, songId) => {
        set({
          playlists: get().playlists.map((p) => {
            if (p.id !== playlistId) return p;
            const { [songId]: _omit, ...rest } = p.songs;
            void _omit;
            return { ...p, songIds: p.songIds.filter((i) => i !== songId), songs: rest };
          }),
        });
      },

      signIn: (phone, name) =>
        set({ profile: { phone: phone.trim(), name: name.trim(), createdAt: Date.now() } }),
      signOut: () => set({ profile: null }),
      updateProfile: (patch) => {
        const p = get().profile;
        if (!p) return;
        set({ profile: { ...p, ...patch } });
      },
    }),
    {
      name: "library-state",
      version: 4,
      storage: safeStorage<LibraryState>(),
      // Rehydrated from <Providers> after mount, so the first client render
      // matches the server render (see components/providers.tsx).
      skipHydration: true,
      /**
       * v1 → v2: the old `playCounts` (song id → number of starts) becomes
       * `stats`. We can't know how those plays ended, so each is credited as a
       * completed listen — the listener did choose to play it that many times.
       */
      migrate: (persisted, version) => {
        const state = (persisted ?? {}) as Record<string, unknown>;
        if (version < 2) {
          const counts = (state.playCounts ?? {}) as Record<string, number>;
          const liked = (state.liked ?? {}) as Record<string, Song>;
          const recent = (state.recent ?? []) as Song[];
          const known: Record<string, Song> = { ...liked };
          for (const s of recent) if (s?.id && !known[s.id]) known[s.id] = s;

          const stats: Record<string, SongStat> = {};
          const now = Date.now();
          for (const [id, n] of Object.entries(counts)) {
            const song = known[id];
            if (!song || !n) continue;
            const recency = recent.findIndex((s) => s.id === id);
            stats[id] = {
              plays: n,
              completes: n,
              skips: 0,
              listenSec: Math.round(n * (song.duration || 180)),
              // Preserve the order of the recent list as approximate recency.
              last: now - (recency >= 0 ? recency : recent.length) * 60 * 60 * 1000,
              song: toLite(song),
            };
          }
          delete state.playCounts;
          state.stats = stats;
          state.disliked = {};
          state.languages = [...PREFERRED_LANGUAGES];
        }
        if (version < 3) {
          const languages = Array.isArray(state.languages) ? state.languages : [];
          const selected = Array.from(new Set(languages)).filter(
            (lang): lang is string => typeof lang === "string" && PREFERRED_LANGUAGE_SET.has(lang),
          );
          state.languages = selected.length ? selected : [...PREFERRED_LANGUAGES];
        }
        if (version < 4) {
          state.searchedSongs = Array.isArray(state.searchedSongs)
            ? (state.searchedSongs as Song[]).slice(0, SEARCHED_SONGS_MAX)
            : [];
        }
        return state as unknown as LibraryState;
      },
    },
  ),
);
