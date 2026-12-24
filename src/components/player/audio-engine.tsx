"use client";
import * as React from "react";
import { selectCurrent, usePlayer } from "@/store/player";
import { useLibrary, type ListenOutcome } from "@/store/library";
import { useHydrated } from "@/components/providers";
import { toast } from "@/store/toast";
import type { Song } from "@/lib/types";
import { plog, timeoutSignal } from "@/lib/player-log";
import { canPlayAac, codecSupport } from "@/lib/codec";
import { usePlaybackIssue } from "@/store/playback-issue";

// Try higher quality first; fall back on codec-not-supported errors.
const QUALITY_PREF = ["320kbps", "160kbps", "96kbps", "48kbps", "12kbps"] as const;

/** If a stream hasn't become playable after this long, drop a quality level (then skip). */
const STALL_MS = 15_000;

/** After this many songs in a row fail, stop instead of skipping through the whole queue. */
const MAX_FAILED_SONGS = 3;

/** A pause this soon after the page is hidden comes from the screen turning off. */
const LOCK_PAUSE_MS = 2000;

/** Download the next song once this one has played for a bit (not while flicking through songs). */
const BUFFER_DELAY_MS = 8000;
/** Longer tracks (hour-long mixes) are streamed: too big to hold in a phone's memory. */
const MAX_BUFFER_SEC = 12 * 60;

function setLockScreenState(state: MediaSessionPlaybackState) {
  if ("mediaSession" in navigator) navigator.mediaSession.playbackState = state;
}

/** Start lower on slow or data-saver connections so playback begins quickly. */
function startQuality(): number {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  const type = c?.effectiveType ?? "";
  if (c?.saveData || /(^|-)2g$/.test(type)) return 2; // 96kbps
  if (type === "3g") return 1; // 160kbps — browsers often report 3g on a merely busy line
  return 0;
}

function urlAt(song: Song | undefined, qIndex: number): string {
  if (!song) return "";
  const urls = song.downloadUrls ?? [];
  const want = QUALITY_PREF[qIndex];
  const hit = want ? urls.find((u) => u.quality === want) : urls[0];
  const raw = hit?.url ?? "";
  if (!raw) return "";
  // YouTube sources already point at our same-origin /api/youtube/stream proxy.
  if (raw.startsWith("/api/")) return raw;
  return `/api/stream?url=${encodeURIComponent(raw)}`;
}

/** The first stream at or below the preferred quality (or any stream at all), with its index. */
function firstUrl(song: Song, startIdx: number): [string, number] {
  for (let i = startIdx; i < QUALITY_PREF.length; i++) {
    const u = urlAt(song, i);
    if (u) return [u, i];
  }
  for (let i = startIdx - 1; i >= 0; i--) {
    const u = urlAt(song, i);
    if (u) return [u, i];
  }
  // Unlabelled qualities: just take the first stream.
  const any = song.downloadUrls?.[0]?.url;
  if (!any) return ["", 0];
  return [any.startsWith("/api/") ? any : `/api/stream?url=${encodeURIComponent(any)}`, QUALITY_PREF.length - 1];
}

/** Still pointing at the yt-dlp proxy (i.e. not yet swapped for a JioSaavn stream). */
const needsYtDlp = (s: Song) => !!s.downloadUrls[0]?.url.startsWith("/api/youtube/");

/** Replace one song in the queue in place, without touching anything else. */
function patchQueueSong(id: string, patch: (s: Song) => Song) {
  const state = usePlayer.getState();
  let changed = false;
  const swap = (list: Song[]) =>
    list.map((s) => {
      if (s.id !== id) return s;
      changed = true;
      return patch(s);
    });
  const queue = swap(state.queue);
  const originalQueue = swap(state.originalQueue);
  if (changed) usePlayer.setState({ queue, originalQueue });
}

/**
 * Same recording on JioSaavn for a YouTube / YouTube Music track. JioSaavn
 * streams start instantly at 320kbps and don't need yt-dlp at all.
 */
async function findSaavnTwin(song: Song): Promise<Song | null> {
  const params = new URLSearchParams({
    name: song.name,
    artists: song.primaryArtists,
    duration: String(song.duration || 0),
  });
  if (song.youtubeId) params.set("ytid", song.youtubeId);
  try {
    const r = await fetch(`/api/match?${params}`, { signal: timeoutSignal(4000) });
    return r.ok ? ((await r.json()) as Song) : null;
  } catch {
    return null;
  }
}

/** `s` playing from its JioSaavn copy. Keeps the song's identity (likes, stats). */
function withTwin(s: Song, twin: Song): Song {
  return {
    ...s,
    downloadUrls: twin.downloadUrls,
    language: s.language || twin.language,
    album: s.album?.id ? s.album : twin.album,
    hasLyrics: twin.hasLyrics,
  };
}

export function AudioEngine() {
  const hydrated = useHydrated();
  const preferredLanguages = useLibrary((s) => s.languages);
  const preferredLanguageKey = preferredLanguages.join(",");
  const audioRef = React.useRef<HTMLAudioElement>(null);
  const current = usePlayer(selectCurrent);
  const queueLength = usePlayer((s) => s.queue.length);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const seekTo = usePlayer((s) => s.seekTo);
  const seekToken = usePlayer((s) => s.seekToken);
  const setPlaying = usePlayer((s) => s.setPlaying);
  const setLoading = usePlayer((s) => s.setLoading);
  const setCurrentTime = usePlayer((s) => s.setCurrentTime);
  const setDuration = usePlayer((s) => s.setDuration);

  React.useEffect(() => {
    if (hydrated) {
      usePlayer.getState().filterSuggestions(preferredLanguageKey.split(","));
    }
  }, [hydrated, preferredLanguageKey]);

  const qualityIdxRef = React.useRef(0);
  const lastIdRef = React.useRef<string>("");
  // Keep the latest isPlaying in a ref so the canplay handler always sees fresh value
  const wantPlayRef = React.useRef(false);
  React.useEffect(() => {
    wantPlayRef.current = isPlaying;
  }, [isPlaying]);

  // Tell iOS this is a music player (Safari 16.4+), so it keeps going with the
  // screen off and the silent switch on.
  React.useEffect(() => {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    try {
      if (nav.audioSession) nav.audioSession.type = "playback";
    } catch {}
  }, []);

  /* ───────────── diagnostics (see lib/player-log.ts) ───────────── */

  React.useEffect(() => {
    const s = usePlayer.getState();
    const nav = navigator as Navigator & { getAutoplayPolicy?: (t: string) => string };
    let autoplayPolicy = "unknown";
    try {
      autoplayPolicy = nav.getAutoplayPolicy?.("mediaelement") ?? "unknown";
    } catch {}
    plog("boot", {
      ua: navigator.userAgent,
      url: location.href,
      volume: s.volume,
      muted: s.muted,
      queue: s.queue.length,
      autoplayPolicy,
      canPlay: codecSupport(),
    });
    // Say so up front instead of letting every song fail one by one.
    if (!canPlayAac()) usePlaybackIssue.getState().report("no-aac");
    const onErr = (e: ErrorEvent) => plog("js-error", { msg: e.message, at: `${e.filename}:${e.lineno}` });
    const onRej = (e: PromiseRejectionEvent) => plog("js-rejection", { msg: String(e.reason?.message ?? e.reason) });
    // Where taps land — tells "the click never reached the song" apart from "it did, but…".
    const onTap = (e: PointerEvent) => {
      const el = e.target as HTMLElement | null;
      const hit = el?.closest("button, a, [role=option], .cursor-pointer") as HTMLElement | null;
      plog("tap", {
        on: `${el?.tagName?.toLowerCase()}${hit ? ` in ${hit.tagName.toLowerCase()}` : ""}`,
        label: (hit?.getAttribute("aria-label") || hit?.textContent || el?.textContent || "").trim().slice(0, 50),
      });
    };
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    document.addEventListener("pointerdown", onTap, true);
    return () => {
      window.removeEventListener("error", onErr);
      window.removeEventListener("unhandledrejection", onRej);
      document.removeEventListener("pointerdown", onTap, true);
    };
  }, []);

  /* ───────────── listening history (what the recommender learns from) ───────────── */

  const listenRef = React.useRef<{ song: Song | null; seconds: number; lastPos: number }>({
    song: null,
    seconds: 0,
    lastPos: 0,
  });

  const flushListen = React.useCallback((outcome: ListenOutcome) => {
    const l = listenRef.current;
    if (l.song) useLibrary.getState().recordListen(l.song, l.seconds, outcome);
    l.seconds = 0;
  }, []);

  // Count only real playback: small forward steps between timeupdates.
  // Seeks show up as big jumps and are ignored.
  const trackProgress = (pos: number) => {
    const l = listenRef.current;
    const delta = pos - l.lastPos;
    if (delta > 0 && delta < 2.5) l.seconds += delta;
    l.lastPos = pos;
  };

  // A reload or closed tab mid-song is neither a skip nor a full listen.
  React.useEffect(() => {
    const onHide = () => flushListen("interrupted");
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [flushListen]);

  const safePlay = (a: HTMLAudioElement, resumingInterruption = false) => {
    if (!a.paused && !a.ended) return; // already playing, or about to
    const p = a.play();
    if (p)
      p.catch((e: DOMException) => {
        // AbortError = expected when src changes mid-play; ignore.
        if (e.name === "AbortError") return;
        plog("play-rejected", { name: e.name, msg: e.message });
        if (e.name === "NotAllowedError") {
          // Hidden (screen off, other app): nobody can tap now. Keep the intent
          // and resume when the app is back, instead of ending up paused.
          if (resumingInterruption || document.visibilityState === "hidden") {
            // Keep the original play intent: mobile browsers can reject a
            // resume while the phone still owns audio focus.
            interruptedPauseRef.current = true;
            return;
          }
          // The browser wants a fresh tap first (phones, or a tab that was in
          // the background). Show the real state instead of a silent "playing" UI.
          setPlaying(false);
          setLoading(false);
          toast("Tap play to start the music");
          return;
        }
        console.warn("[player] play() rejected:", e.name, e.message);
      });
  };

  /* ───────────── stalled streams ───────────── */

  // A stream that never becomes playable would otherwise spin forever.
  const stallTimerRef = React.useRef(0);
  // Where to pick the song up again after its stream broke off part-way.
  const resumeAtRef = React.useRef(0);
  const clearStall = () => window.clearTimeout(stallTimerRef.current);
  const armStall = (ms: number) => {
    clearStall();
    stallTimerRef.current = window.setTimeout(() => {
      const a = audioRef.current;
      if (!a || a.readyState >= 3 || !wantPlayRef.current) return;
      // Offline (a tunnel, a lift): no other stream would do better. Keep waiting.
      if (!navigator.onLine) return armStall(ms);
      // Only the last moments are missing: call it finished.
      if (a.duration && a.currentTime > 0 && a.duration - a.currentTime < 3) {
        plog("stalled-at-end", { t: Math.round(a.currentTime) });
        finishSong();
        return;
      }
      console.warn("[player] stream stalled", a.currentSrc);
      plog("stalled", { ready: a.readyState, net: a.networkState, src: a.currentSrc.slice(-60) });
      void handleError(a, true);
    }, ms);
  };

  /** Point the element at `url` (a stream for the current song) and start buffering. */
  const loadUrl = (url: string, song: Song) => {
    const a = audioRef.current;
    if (!a) return;
    plog("load", { song: song.name, url: url.slice(0, 160) });
    retryOnPlayRef.current = false;
    interruptedPauseRef.current = false;
    a.src = url;
    a.load();
    // Free the previous song's downloaded copy, now that nothing plays it.
    if (playingBlobRef.current && playingBlobRef.current !== url) URL.revokeObjectURL(playingBlobRef.current);
    playingBlobRef.current = url.startsWith("blob:") ? url : "";
    armStall(needsYtDlp(song) ? STALL_MS * 2 : STALL_MS);
    // Ask for playback right away; the promise settles once data arrives. A
    // locked or backgrounded phone may not buffer (so never fire canplay) for
    // an element nobody asked to play, and the queue would stop between songs.
    if (wantPlayRef.current) safePlay(a);
  };

  /* ───────────── songs that can't be played ───────────── */

  // Songs in a row that failed. Any song that audibly plays resets it.
  const failStreakRef = React.useRef(0);
  // The player stopped itself on a failure; the next press of play means "try again".
  const retryOnPlayRef = React.useRef(false);
  const interruptedPauseRef = React.useRef(false);
  // When the page was last hidden, and when the phone last paused us.
  const hiddenAtRef = React.useRef(0);
  const pausedAtRef = React.useRef(0);
  // Object URL of the downloaded song in the element, if it plays from one.
  const playingBlobRef = React.useRef("");
  const resumeAfterInterruptionRef = React.useRef<() => void>(() => {});
  const [reloadToken, setReloadToken] = React.useState(0);

  /**
   * `song` can't be played. Normally: say so and move on to the next one. But
   * when nothing can play at all — this browser has no decoder for the format
   * (`unsupported`), or several songs in a row failed — stop and explain,
   * rather than racing through the queue in silence.
   */
  const failSong = (
    song: Song,
    message: string,
    opts: { unsupported?: boolean; ttl?: number; hint?: string } = {},
  ) => {
    // Nobody is listening yet (e.g. the song restored after a reload failed to
    // preload): leave the queue where it is and try again when play is pressed.
    if (!wantPlayRef.current && !opts.unsupported) {
      plog("fail-idle", { song: song.name });
      retryOnPlayRef.current = true;
      clearStall();
      setLoading(false);
      return;
    }
    failStreakRef.current += 1;
    const stop = !!opts.unsupported || failStreakRef.current >= MAX_FAILED_SONGS;
    plog("fail", { song: song.name, streak: failStreakRef.current, stop, unsupported: !!opts.unsupported });
    if (!stop) {
      toast(message, { tone: "error" }, opts.ttl);
      setTimeout(() => {
        // The listener may have picked something else in the meantime.
        const playingId = () => selectCurrent(usePlayer.getState())?.id;
        if (playingId() !== song.id) return;
        usePlayer.getState().next();
        // Nowhere to skip to (e.g. repeat-all on this one song).
        if (playingId() === song.id && !usePlayer.getState().loadingSuggestions) {
          retryOnPlayRef.current = true;
          clearStall();
          setLoading(false);
          setPlaying(false);
        }
      }, 400);
      return;
    }
    failStreakRef.current = 0;
    retryOnPlayRef.current = true;
    clearStall();
    setLoading(false);
    setPlaying(false);
    usePlaybackIssue
      .getState()
      .report(opts.unsupported ? "no-aac" : "failing", { song: song.name, hint: opts.hint });
  };

  /* ───────────── autoplay prefetch ───────────── */

  // Top the queue up while the second-to-last song is playing, so the next
  // track is already there when this one ends.
  const prefetchedForRef = React.useRef<string>("");
  React.useEffect(() => {
    if (!current) return;
    const state = usePlayer.getState();
    if (!state.autoplay || state.repeat !== "off" || state.loadingSuggestions) return;
    if (state.queue.length - 1 - state.index > 1) return;
    if (prefetchedForRef.current === current.id) return;
    prefetchedForRef.current = current.id;
    void state.loadSuggestionsAndAppend();
  }, [current?.id, queueLength, current]);

  /* ───────────── prepare the next song ───────────── */

  // Some songs need a lookup before they have a stream. Do that for the next
  // one (only that one) while this one plays: a phone with its screen off may
  // suspend the page if there is silence while a request runs between songs.
  const nextSong = usePlayer((s) => s.queue[s.index + 1] ?? (s.repeat === "all" ? s.queue[0] : undefined));
  const preparedRef = React.useRef("");
  React.useEffect(() => {
    if (!isPlaying || !nextSong || nextSong.id === current?.id || preparedRef.current === nextSong.id) return;
    const viaYouTube = needsYtDlp(nextSong);
    if (!viaYouTube && nextSong.downloadUrls?.length) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      preparedRef.current = nextSong.id;
      if (viaYouTube) {
        const twin = await findSaavnTwin(nextSong);
        if (!cancelled && twin?.downloadUrls.length) patchQueueSong(nextSong.id, (s) => withTwin(s, twin));
        return;
      }
      try {
        const r = await fetch(`/api/song?id=${encodeURIComponent(nextSong.id)}`, { signal: timeoutSignal(15_000) });
        const full = r.ok ? ((await r.json()) as Song) : null;
        if (!cancelled && full?.downloadUrls?.length) {
          patchQueueSong(nextSong.id, (s) => ({ ...full, id: s.id, reason: s.reason }));
        }
      } catch {
        // Not fatal: the song is looked up again when its turn comes.
      }
    }, 2000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isPlaying, nextSong, current?.id]);

  // Then download it whole. With the screen off a phone may freeze the page
  // the moment one song ends, before a new request gets an answer; a song that
  // is already here starts without the network.
  const bufferedRef = React.useRef<{ stream: string; blobUrl: string } | null>(null);
  const nextStream =
    nextSong &&
    nextSong.id !== current?.id &&
    nextSong.downloadUrls?.length &&
    !needsYtDlp(nextSong) &&
    (nextSong.duration || 0) <= MAX_BUFFER_SEC
      ? nextSong
      : undefined;
  const nextStreamKey = nextStream ? `${nextStream.id}|${nextStream.downloadUrls[0].url}` : "";
  React.useEffect(() => {
    // Not on slow or data-saver connections: the current song needs the line.
    if (!isPlaying || !nextStream || startQuality() > 0) return;
    const [stream] = firstUrl(nextStream, 0);
    if (!stream || bufferedRef.current?.stream === stream) return;
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const r = await fetch(stream, { signal: ctrl.signal });
        if (r.status !== 200) return;
        const blob = await r.blob();
        if (ctrl.signal.aborted || !blob.size) return;
        const old = bufferedRef.current?.blobUrl;
        if (old && old !== playingBlobRef.current) URL.revokeObjectURL(old);
        bufferedRef.current = { stream, blobUrl: URL.createObjectURL(blob) };
        plog("buffered", { song: nextStream.name, bytes: blob.size });
      } catch {
        // Not fatal: the song is streamed as usual.
      }
    }, BUFFER_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, nextStreamKey]);

  /* ───────────── load the current song ───────────── */

  // Which load is the latest. An async lookup only counts while it still is.
  const loadSeqRef = React.useRef(0);

  // Load src when song changes — do NOT call play() here. canplay handler does it.
  React.useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    if (!current) {
      loadSeqRef.current += 1;
      clearStall();
      a.removeAttribute("src");
      a.load();
      lastIdRef.current = "";
      return;
    }
    if (current.id === lastIdRef.current) return;

    // Moving off a song before it ended: record it as a switch.
    if (listenRef.current.song && listenRef.current.song.id !== current.id) {
      flushListen("switched");
    }
    listenRef.current = { song: current, seconds: 0, lastPos: 0 };
    lastIdRef.current = current.id;
    useLibrary.getState().pushRecent(current);
    plog("song", {
      id: current.id,
      name: current.name,
      source: current.source ?? "jiosaavn",
      urls: current.downloadUrls?.length ?? 0,
      wantPlay: wantPlayRef.current,
    });

    retryOnPlayRef.current = false;
    resumeAtRef.current = 0;
    // Not an effect cleanup: `current` also changes when its queue entry is
    // patched, and that must not cancel the lookup for the same song.
    const seq = ++loadSeqRef.current;
    const superseded = () => seq !== loadSeqRef.current;
    const load = (s: Song) => {
      const [u, idx] = firstUrl(s, startQuality());
      if (!u) return false;
      qualityIdxRef.current = idx;
      const ready = bufferedRef.current;
      if (ready?.stream === u) {
        bufferedRef.current = null; // loadUrl owns (and later frees) it from here
        loadUrl(ready.blobUrl, s);
      } else {
        loadUrl(u, s);
      }
      return true;
    };
    // Silence the previous song right away while the next one is prepared.
    // This runs inside the tap that changed songs, which also counts as the
    // user gesture phones require before audio may start later on.
    const stopPrevious = () => {
      clearStall();
      a.pause();
      a.removeAttribute("src");
      a.load();
      setLoading(true);
    };
    const giveUp = () => {
      plog("give-up", { song: current.name });
      failSong(current, `Couldn't load “${current.name}” — skipped`);
    };

    // YouTube / YouTube Music: prefer the JioSaavn copy, use yt-dlp otherwise.
    if (needsYtDlp(current)) {
      stopPrevious();
      findSaavnTwin(current).then((twin) => {
        if (superseded()) return;
        plog("twin", { song: current.name, found: !!twin?.downloadUrls.length });
        if (twin?.downloadUrls.length) {
          // Keep the song's identity (likes, stats) — only borrow the audio.
          patchQueueSong(current.id, (s) => withTwin(s, twin));
          load(withTwin(current, twin));
        } else {
          load(current);
        }
      });
      return;
    }

    if (load(current)) return;

    // No download URLs (autocomplete-shaped songs) — hydrate lazily.
    stopPrevious();
    fetch(`/api/song?id=${encodeURIComponent(current.id)}`, { signal: timeoutSignal(15_000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((full: Song | null) => {
        if (superseded()) return;
        if (!full?.downloadUrls?.length) return giveUp();
        // Keep the id: a different one would look like another song and load twice.
        patchQueueSong(current.id, () => ({ ...full, id: current.id, reason: current.reason }));
        load(full);
      })
      .catch(() => {
        if (!superseded()) giveUp();
      });
    // `reloadToken` re-runs this for the same song (see the play/pause effect).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, flushListen, setLoading, reloadToken]);

  // play/pause sync — only operates when src exists. Otherwise canplay starts playback.
  React.useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    plog(isPlaying ? "want-play" : "want-pause", { ready: a.readyState, net: a.networkState, hasSrc: !!a.getAttribute("src") });
    if (isPlaying) {
      if (retryOnPlayRef.current || a.error) {
        // The last attempt at this song failed and the player stopped itself.
        // Load it again from scratch; canplay then starts it.
        plog("retry", { error: a.error?.code ?? null });
        retryOnPlayRef.current = false;
        lastIdRef.current = "";
        setReloadToken((n) => n + 1);
        return;
      }
      // Data ready → play now. Otherwise canplay will start playback — except
      // when the browser skipped preloading (phones often ignore preload) and
      // is sitting idle: then play() itself is what starts the download.
      if (a.readyState >= 2 || (a.getAttribute("src") && a.networkState === HTMLMediaElement.NETWORK_IDLE)) {
        safePlay(a, interruptedPauseRef.current);
      }
    } else {
      interruptedPauseRef.current = false;
      a.pause();
    }
  }, [isPlaying]);

  // Mobile operating systems pause media when a call takes audio focus. Keep
  // the user's play intent and resume once the app is active again.
  React.useEffect(() => {
    const resumeAfterInterruption = () => {
      if (
        !interruptedPauseRef.current ||
        !usePlayer.getState().isPlaying ||
        document.visibilityState !== "visible"
      ) {
        return;
      }
      const a = audioRef.current;
      if (!a?.paused) return;
      safePlay(a, true);
    };
    resumeAfterInterruptionRef.current = resumeAfterInterruption;
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        resumeAfterInterruption();
        return;
      }
      hiddenAtRef.current = Date.now();
      // Some phones report the pause before saying that the page went away.
      const a = audioRef.current;
      if (a?.paused && interruptedPauseRef.current && Date.now() - pausedAtRef.current < LOCK_PAUSE_MS) {
        safePlay(a, true);
      }
    };
    window.addEventListener("focus", resumeAfterInterruption);
    window.addEventListener("pageshow", resumeAfterInterruption);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("focus", resumeAfterInterruption);
      window.removeEventListener("pageshow", resumeAfterInterruption);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  React.useEffect(() => {
    const a = audioRef.current;
    if (a) a.volume = muted ? 0 : volume;
  }, [volume, muted]);

  // explicit seeks
  React.useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.currentTime = seekTo;
    listenRef.current.lastPos = seekTo;
    // A song that has ended stays paused after a seek, so replaying it
    // (repeat) needs an explicit play.
    if (a.ended || (a.paused && a.readyState > 0)) {
      if (wantPlayRef.current) safePlay(a, interruptedPauseRef.current);
    }
  }, [seekToken, seekTo]);

  /* ───────────── Media Session (lock screen / media keys) ───────────── */

  React.useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !current) return;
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
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      [
        "play",
        () => {
          setPlaying(true);
          // After an interruption `isPlaying` is still true, so the line above
          // changes nothing. Start the element here, inside the tap.
          const a = audioRef.current;
          if (a?.getAttribute("src") && !a.error && !retryOnPlayRef.current) safePlay(a);
        },
      ],
      ["pause", () => setPlaying(false)],
      ["nexttrack", () => usePlayer.getState().next()],
      ["previoustrack", () => usePlayer.getState().prev()],
      ["seekto", (d) => d.seekTime != null && usePlayer.getState().seek(d.seekTime)],
    ];
    for (const [action, fn] of handlers) {
      try {
        ms.setActionHandler(action, fn);
      } catch {
        // Older browsers throw for actions they don't support.
      }
    }
    return () => {
      for (const [action] of handlers) {
        try {
          ms.setActionHandler(action, null);
        } catch {}
      }
    };
  }, [setPlaying]);

  // Says "playing" through the short gap between songs too, so the phone keeps
  // the lock-screen controls (and this page) alive.
  React.useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    navigator.mediaSession.playbackState = !current ? "none" : isPlaying ? "playing" : "paused";
  }, [isPlaying, current]);

  /* ───────────── keyboard shortcuts ───────────── */

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || el?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const s = usePlayer.getState();
      if (e.code === "Space") {
        // Let focused buttons handle their own Space press.
        if (tag === "BUTTON" || el?.getAttribute("role") === "slider") return;
        e.preventDefault();
        s.togglePlay();
      } else if (e.code === "ArrowRight" && e.shiftKey) {
        s.next();
      } else if (e.code === "ArrowLeft" && e.shiftKey) {
        s.prev();
      } else if (e.code === "ArrowRight" && el?.getAttribute("role") !== "slider") {
        s.seek(Math.min(s.currentTime + 5, s.duration || 0));
      } else if (e.code === "ArrowLeft" && el?.getAttribute("role") !== "slider") {
        s.seek(Math.max(s.currentTime - 5, 0));
      } else if (e.code === "KeyM") {
        s.toggleMute();
      } else if (e.code === "KeyL" && s.queue[s.index]) {
        useLibrary.getState().toggleLike(s.queue[s.index]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ───────────── errors ───────────── */

  /** A stream failed (`stalled`: never became playable). Try a lower quality, else skip. */
  const handleError = async (a: HTMLAudioElement, stalled = false) => {
    // Clearing the source between songs is not an error.
    if (!a.getAttribute("src")) return;
    clearStall();
    const code = a.error?.code;
    console.error("[player] audio error", { code, stalled, msg: a.error?.message, src: a.currentSrc });
    plog("audio-error", { code, stalled, msg: a.error?.message, src: a.currentSrc.slice(-80) });
    setLoading(false);
    const song = usePlayer.getState().queue[usePlayer.getState().index];
    if (!song) return;

    // A YouTube stream failed (most often: yt-dlp isn't installed).
    if (needsYtDlp(song)) {
      failSong(song, `“${song.name}” isn't playable here — install yt-dlp to play YouTube-only songs`, {
        ttl: 5000,
        hint: "These songs are only on YouTube, which needs yt-dlp installed (see the README). Pick a JioSaavn song to keep listening.",
      });
      return;
    }

    // The browser said up front that it has no AAC decoder, and this error
    // confirms it. Every JioSaavn stream is AAC, so neither a lower quality
    // nor the next song can work: stop and say why.
    if (code === 4 && !stalled && !canPlayAac()) {
      failSong(song, "", { unsupported: true });
      return;
    }

    // Unsupported codec (code 4), a stream that never started, or one that broke
    // off part-way (code 2, or stalled): step down in quality and carry on from
    // where the song had got to.
    if (code === 4 || code === 2 || stalled) {
      if (a.currentTime > 0) resumeAtRef.current = a.currentTime;
      for (let i = qualityIdxRef.current + 1; i < QUALITY_PREF.length; i++) {
        const fallback = urlAt(song, i);
        if (!fallback) continue;
        qualityIdxRef.current = i;
        console.warn(`[player] retrying at ${QUALITY_PREF[i]}`);
        loadUrl(fallback, song);
        return;
      }
    }
    failSong(song, `Couldn't play “${song.name}” — skipped`);
  };

  /** The current song is over: count it as heard, then replay it or move on. */
  const finishSong = () => {
    clearStall();
    flushListen("finished");
    interruptedPauseRef.current = false;
    // Repeat-one replays the same song, which must count as a new listen.
    listenRef.current.lastPos = 0;
    usePlayer.getState().songEnded();
  };

  return (
    <audio
      ref={audioRef}
      preload="auto"
      onLoadStart={() => setLoading(true)}
      onCanPlay={(e) => {
        plog("canplay", { wantPlay: wantPlayRef.current });
        clearStall();
        setLoading(false);
        if (wantPlayRef.current) safePlay(e.target as HTMLAudioElement, interruptedPauseRef.current);
      }}
      onWaiting={(e) => {
        setLoading(true);
        // Ran dry in the middle of a song. (Before that, loadUrl's timer is on.)
        if ((e.target as HTMLAudioElement).readyState >= 1) armStall(STALL_MS);
      }}
      onPlaying={(e) => {
        clearStall();
        setLoading(false);
        interruptedPauseRef.current = false;
        setLockScreenState("playing");
        const a = e.target as HTMLAudioElement;
        plog("playing", { t: Math.round(a.currentTime), volume: a.volume, muted: a.muted });
        // Sound is coming out: whatever was wrong before is over.
        failStreakRef.current = 0;
        usePlaybackIssue.getState().clear();
      }}
      onLoadedMetadata={(e) => {
        const a = e.target as HTMLAudioElement;
        setDuration(a.duration || 0);
        if (resumeAtRef.current > 0) {
          a.currentTime = resumeAtRef.current;
          resumeAtRef.current = 0;
        }
      }}
      onTimeUpdate={(e) => {
        const t = (e.target as HTMLAudioElement).currentTime || 0;
        trackProgress(t);
        setCurrentTime(t);
      }}
      onEnded={finishSong}
      onPause={(e) => {
        // Reaching the end, or clearing the source between songs, also fires
        // "pause". Those are not interruptions by the phone.
        const a = e.target as HTMLAudioElement;
        if (a.ended || a.readyState === 0 || !a.getAttribute("src")) return;
        interruptedPauseRef.current = usePlayer.getState().isPlaying;
        if (interruptedPauseRef.current) {
          setLoading(false);
          pausedAtRef.current = Date.now();
          // Really paused: the lock screen must offer "play", not "pause".
          setLockScreenState("paused");
          plog("interrupted", { t: Math.round(a.currentTime), hidden: document.hidden });
          // Turning the screen off can itself pause the music. Carry on at once,
          // while the page still runs. A later pause is a call or another app
          // taking over the sound, and must not be fought.
          if (document.hidden && Date.now() - hiddenAtRef.current < LOCK_PAUSE_MS) {
            hiddenAtRef.current = 0; // once per screen-off
            safePlay(a, true);
          }
          // Some phones dispatch the focus/visibility event before this pause
          // event. Retry once after the event order has settled in that case.
          window.setTimeout(() => resumeAfterInterruptionRef.current(), 500);
        }
      }}
      onError={(e) => void handleError(e.target as HTMLAudioElement)}
    />
  );
}
