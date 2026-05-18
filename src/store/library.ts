"use client";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { Song } from "@/lib/types";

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

interface LibraryState {
  liked: Record<string, Song>;
  likedOrder: string[];
  recent: Song[];
  searchedSongs: Song[];
  playCounts: Record<string, number>; // song.id → number of times played
  playlists: LocalPlaylist[];
  profile: UserProfile | null;

  toggleLike: (song: Song) => void;
  isLiked: (id: string) => boolean;
  pushRecent: (song: Song) => void;
  clearRecent: () => void;
  pushSearchedSong: (song: Song) => void;
  removeSearchedSong: (id: string) => void;
  clearSearchedSongs: () => void;
  /** Returns the user's most-listened-to songs in descending play count order. */
  topPlayed: (limit?: number) => Song[];

  createPlaylist: (name: string) => LocalPlaylist;
  deletePlaylist: (id: string) => void;
  renamePlaylist: (id: string, name: string) => void;
  addSongToPlaylist: (playlistId: string, song: Song) => void;
  removeSongFromPlaylist: (playlistId: string, songId: string) => void;

  signIn: (phone: string, name: string) => void;
  signOut: () => void;
  updateProfile: (patch: Partial<Omit<UserProfile, "createdAt">>) => void;
}

const RECENT_MAX = 60;
const SEARCHED_SONGS_MAX = 30;

export const useLibrary = create<LibraryState>()(
  persist(
    (set, get) => ({
      liked: {},
      likedOrder: [],
      recent: [],
      searchedSongs: [],
      playCounts: {},
      playlists: [],
      profile: null,

      toggleLike: (song) => {
        const { liked, likedOrder } = get();
        if (liked[song.id]) {
          const { [song.id]: _omit, ...rest } = liked;
          void _omit;
          set({ liked: rest, likedOrder: likedOrder.filter((i) => i !== song.id) });
        } else {
          set({
            liked: { ...liked, [song.id]: song },
            likedOrder: [song.id, ...likedOrder],
          });
        }
      },
      isLiked: (id) => !!get().liked[id],

      pushRecent: (song) => {
        const { recent, playCounts } = get();
        const filtered = recent.filter((s) => s.id !== song.id);
        set({
          recent: [song, ...filtered].slice(0, RECENT_MAX),
          playCounts: { ...playCounts, [song.id]: (playCounts[song.id] ?? 0) + 1 },
        });
      },
      clearRecent: () => set({ recent: [], playCounts: {} }),

      topPlayed: (limit = 20) => {
        const { recent, liked, playCounts } = get();
        // Build a quick lookup of all songs we know about (recent + liked).
        const byId: Record<string, Song> = { ...liked };
        for (const s of recent) if (!byId[s.id]) byId[s.id] = s;
        return Object.entries(playCounts)
          .filter(([id]) => byId[id])
          .sort((a, b) => b[1] - a[1])
          .slice(0, limit)
          .map(([id]) => byId[id]);
      },

      pushSearchedSong: (song) => {
        const filtered = get().searchedSongs.filter((s) => s.id !== song.id);
        set({ searchedSongs: [song, ...filtered].slice(0, SEARCHED_SONGS_MAX) });
      },
      removeSearchedSong: (id) =>
        set({ searchedSongs: get().searchedSongs.filter((s) => s.id !== id) }),
      clearSearchedSongs: () => set({ searchedSongs: [] }),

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
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
