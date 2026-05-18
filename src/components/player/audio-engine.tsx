"use client";
import * as React from "react";
import { selectCurrent, usePlayer } from "@/store/player";
import { useLibrary } from "@/store/library";
import type { Song } from "@/lib/types";

// Try higher quality first; fall back on codec-not-supported errors.
const QUALITY_PREF = ["320kbps", "160kbps", "96kbps", "48kbps", "12kbps"] as const;

function urlAt(song: Song | undefined, qIndex: number): string {
  if (!song) return "";
  const urls = song.downloadUrls ?? [];
  const want = QUALITY_PREF[qIndex];
  const hit = want ? urls.find((u) => u.quality === want) : urls[0];
  const raw = hit?.url ?? "";
  if (!raw) return "";
  // YouTube sources already point at our same-origin /api/youtube/stream proxy
  // (or an absolute /api/* path). Don't double-wrap them.
  if (raw.startsWith("/api/")) return raw;
  return `/api/stream?url=${encodeURIComponent(raw)}`;
}

export function AudioEngine() {
  const audioRef = React.useRef<HTMLAudioElement>(null);
  const current = usePlayer(selectCurrent);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const seekTo = usePlayer((s) => s.seekTo);
  const seekToken = usePlayer((s) => s.seekToken);
  const setPlaying = usePlayer((s) => s.setPlaying);
  const setLoading = usePlayer((s) => s.setLoading);
  const setCurrentTime = usePlayer((s) => s.setCurrentTime);
  const setDuration = usePlayer((s) => s.setDuration);
  const next = usePlayer((s) => s.next);
  const pushRecent = useLibrary((s) => s.pushRecent);

  const qualityIdxRef = React.useRef(0);
  const lastIdRef = React.useRef<string>("");
  // Keep the latest isPlaying in a ref so the canplay handler always sees fresh value
  const wantPlayRef = React.useRef(false);
  React.useEffect(() => { wantPlayRef.current = isPlaying; }, [isPlaying]);

  const safePlay = (a: HTMLAudioElement) => {
    const p = a.play();
    if (p) p.catch((e) => {
      // AbortError = expected when src changes mid-play; ignore.
      if (e.name === "AbortError") return;
      console.warn("[player] play() rejected:", e.name, e.message);
    });
  };

  // Pre-fetch suggestions when we hit the last song in the queue, so the next
  // track is ready by the time this one ends (gapless autoplay).
  const prefetchedForRef = React.useRef<string>("");
  React.useEffect(() => {
    if (!current) return;
    const state = usePlayer.getState();
    if (!state.autoplay) return;
    if (state.index < state.queue.length - 1) return; // still songs after us
    if (state.repeat !== "off") return;
    if (state.loadingSuggestions) return;
    if (prefetchedForRef.current === current.id) return;
    prefetchedForRef.current = current.id;
    // Fire-and-forget; if it lands before the song ends, next() finds songs queued.
    void state.loadSuggestionsAndAppend();
  }, [current?.id]);

  // Load src when song changes — do NOT call play() here. canplay handler does it.
  React.useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    if (!current) {
      a.removeAttribute("src");
      a.load();
      lastIdRef.current = "";
      return;
    }
    if (current.id === lastIdRef.current) return;
    lastIdRef.current = current.id;
    qualityIdxRef.current = 0;
    pushRecent(current);

    const loadSong = (s: Song) => {
      const u = urlAt(s, 0);
      if (!u) return false;
      console.log("[player] loading", s.name, "[" + QUALITY_PREF[0] + "]");
      a.src = u;
      a.load();
      return true;
    };

    if (loadSong(current)) return;

    // No download URLs in the current Song object — hydrate lazily.
    let cancelled = false;
    console.log("[player] hydrating", current.name);
    setLoading(true);
    fetch(`/api/song?id=${encodeURIComponent(current.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((full: Song | null) => {
        if (cancelled || !full) return;
        // Replace the song in the queue with the hydrated version, in place.
        const state = usePlayer.getState();
        const idx = state.queue.findIndex((s) => s.id === current.id);
        if (idx >= 0) {
          const newQueue = state.queue.slice();
          newQueue[idx] = full;
          // Use a tiny direct setState so we don't disturb other player state.
          usePlayer.setState({ queue: newQueue });
        }
        // Set src directly — the new render will refresh `current` but we need this NOW.
        const u = urlAt(full, 0);
        if (u && audioRef.current) {
          audioRef.current.src = u;
          audioRef.current.load();
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  // play/pause sync — only operates when src exists. Otherwise canplay starts playback.
  React.useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    if (isPlaying) {
      if (a.readyState >= 2) safePlay(a);
      // else: canplay will pick up wantPlayRef
    } else {
      a.pause();
    }
  }, [isPlaying]);

  // volume sync
  React.useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.volume = muted ? 0 : volume;
  }, [volume, muted]);

  // explicit seeks
  React.useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.currentTime = seekTo;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seekToken]);

  // Media Session API
  React.useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    if (!current) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: current.name,
      artist: current.primaryArtists,
      album: current.album?.name ?? "",
      artwork: current.image ? [{ src: current.image, sizes: "500x500", type: "image/jpeg" }] : [],
    });
  }, [current]);

  React.useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    ms.setActionHandler("play", () => setPlaying(true));
    ms.setActionHandler("pause", () => setPlaying(false));
    ms.setActionHandler("nexttrack", () => next());
    ms.setActionHandler("previoustrack", () => usePlayer.getState().prev());
    return () => {
      ms.setActionHandler("play", null);
      ms.setActionHandler("pause", null);
      ms.setActionHandler("nexttrack", null);
      ms.setActionHandler("previoustrack", null);
    };
  }, [setPlaying, next]);

  // Keyboard shortcuts
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement)?.isContentEditable) return;
      if (e.code === "Space") {
        e.preventDefault();
        usePlayer.getState().togglePlay();
      } else if (e.code === "ArrowRight" && e.shiftKey) {
        usePlayer.getState().next();
      } else if (e.code === "ArrowLeft" && e.shiftKey) {
        usePlayer.getState().prev();
      } else if (e.code === "ArrowRight") {
        const s = usePlayer.getState();
        s.seek(Math.min(s.currentTime + 5, s.duration || 0));
      } else if (e.code === "ArrowLeft") {
        const s = usePlayer.getState();
        s.seek(Math.max(s.currentTime - 5, 0));
      } else if (e.code === "KeyM") {
        usePlayer.getState().toggleMute();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleError = (a: HTMLAudioElement) => {
    const code = a.error?.code;
    const msg = a.error?.message ?? "";
    console.error("[player] audio error", { code, msg, src: a.currentSrc });
    setLoading(false);
    if (code === 4 && current) {
      // Codec unsupported — try next lower quality
      const nextIdx = qualityIdxRef.current + 1;
      if (nextIdx < QUALITY_PREF.length) {
        const fallback = urlAt(current, nextIdx);
        if (fallback) {
          qualityIdxRef.current = nextIdx;
          console.warn(
            `[player] retrying at ${QUALITY_PREF[nextIdx]} (was ${QUALITY_PREF[nextIdx - 1]})`,
          );
          a.src = fallback;
          a.load();
          return;
        }
      }
      console.warn("[player] all qualities failed — skipping to next song");
      setTimeout(() => next(), 250);
    }
  };

  return (
    <audio
      ref={audioRef}
      preload="metadata"
      onLoadStart={() => setLoading(true)}
      onCanPlay={(e) => {
        setLoading(false);
        if (wantPlayRef.current) safePlay(e.target as HTMLAudioElement);
      }}
      onLoadedMetadata={(e) => setDuration((e.target as HTMLAudioElement).duration || 0)}
      onTimeUpdate={(e) => setCurrentTime((e.target as HTMLAudioElement).currentTime || 0)}
      onEnded={() => next()}
      onError={(e) => handleError(e.target as HTMLAudioElement)}
    />
  );
}
