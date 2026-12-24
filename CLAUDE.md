# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

Bun is the package manager and runtime — do **not** use npm/pnpm/yarn.

- `bun install` — install deps
- `bun run dev` — Next.js dev server on :3000 (Turbopack). Genuinely slow; use `start` after a `build` for actually using the app.
- `bun run build` — production build (also runs TypeScript check)
- `bun run start` — serve the production build on :3000

There is no test suite or linter configured. Don't invent commands for either.

The Windows dev/prod cycle on port 3000:

```
Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
bun run build
bun run start
```

## Tech stack

Next.js 16 (App Router, Turbopack) · React 19 · Tailwind v4 (`@theme` block in `src/app/globals.css`, no `tailwind.config.*`) · Zustand v5 with `persist` · Radix primitives · lucide-react · crypto-js. See `package.json`.

## High-level architecture

A music player UI sitting on top of JioSaavn's internal (unofficial) API, with YouTube Music's InnerTube API as a second catalog and recommendation signal. There is no database, no auth, no user accounts. All "library" state (likes, playlists, recents, recent searches, listening stats, dislikes) lives in `localStorage` via Zustand `persist`.

### Data flow

```
src/lib/saavn.ts          Thin client around www.jiosaavn.com/api.php
                          - Sends ctx=web6dot0 by default, api_version=4,
                            and an `L` cookie for content languages
                          - Returns `null` on empty/malformed body (do NOT
                            throw — many endpoints return "" for a wrong-type
                            lookup; routes turn null → 404)
                          - Bodies may be objects OR bare arrays
                            (content.getTrending / getCharts) — parseLoose
                            handles both
src/lib/ytmusic.ts        YouTube Music InnerTube client (POST
                          music.youtube.com/youtubei/v1/*, WEB_REMIX):
                          songs-only search, suggestions, radio
                          (RDAMVM<videoId>), lyrics. YTM songs get
                          id `ytm_<videoId>`, source "ytmusic".
        │
        ▼
src/lib/normalize.ts      Maps raw JioSaavn shapes → clean Song/Album/…
                          - `pickId(raw)` extracts the URL slug from
                            perma_url. This is the ONLY id that
                            webapi.get?token=... accepts. The numeric
                            `raw.id` is useless for navigation.
                          - normalizeSong decrypts encrypted_media_url
                            (DES-ECB, key "38346591") and expands to
                            5 quality variants by swapping _<bitrate>.mp4
        │
        ▼
src/lib/catalog.ts        Loaders shared by pages and routes: loadHome,
                          loadAlbum, loadArtist, loadPlaylist, loadSong
                          (null = JioSaavn has nothing for that id)
                          - loadSong falls back from song.getDetails
                            to webapi.get?type=song when slug ≠ short id
        │
        ▼
src/app/api/*/route.ts    Thin proxies for the browser: /album /playlist
                          /artist /song /lyrics /search /home /stream
                          /ytmusic/search /ytmusic/suggest /youtube/*
                          /match plus POST /recommend and /recommend/home
                          - /api/stream is the audio proxy (see below)
        │
        ▼
UI / Pages                Server components call the lib/catalog.ts
                          loaders directly, never this app's own /api
                          routes. The album page redirects when the slug
                          is actually a song slug (album/[id]/page.tsx).
                          Client components in `components/**` consume
                          Zustand stores and fetch the /api routes.
```

### Critical gotchas

**Slug vs numeric ID.** JioSaavn returns `id` as a numeric DB id (e.g. `"70263177"`), but every detail endpoint (`webapi.get?token=…`) expects the URL slug (e.g. `"ft4MGKjYem0_"`) found in `perma_url`. All normalizers use `pickId(raw)` to extract the slug. A `song.album.id` set to the numeric `more_info.album_id` is a bug — use `slugFromUrl(more.album_url)`.

**Many "albums" are actually songs.** JioSaavn's "new releases" and autocomplete feeds mix `/album/<slug>` and `/song/<slug>` entries both labelled type="album". The home/search routes filter on `url.includes("/album/")`; the home route keeps the launch feed's `type: "song"` entries as `newSongs` (they are most of "new releases"). The album page additionally calls `loadSong(<slug>)` as a fallback and `redirect()`s to the song's real album.

**Encrypted media URLs.** `more_info.encrypted_media_url` decrypts with DES-ECB, key `"38346591"`, PKCS7 padding (see `decryptMediaUrl` in `lib/saavn.ts`). The decrypted URL ends in `_96.mp4`; `expandQualities()` swaps the suffix to produce 12/48/96/160/320 kbps variants pointing at the same CDN file at different bitrates.

**Audio must go through the same-origin proxy** at `/api/stream?url=<encoded saavncdn url>`. Direct `<audio src="https://aac.saavncdn.com/...">` is blocked by Brave Shield (the most common dev-browser issue we hit) and may surprise CORS-strict environments. The proxy passes Range headers through (206 Partial Content) so seeking works. Allow-list is `.saavncdn.com` only.

**Some songs return without `encrypted_media_url`** (autocomplete, the launch feed's new singles and other "summary" endpoints). Don't fail — `components/player/audio-engine.tsx` calls `/api/song?id=<id>` to hydrate whichever song is about to play. **Do not** hydrate the entire queue in a `Promise.all` — that fires N parallel requests and tanks responsiveness on big lists.

**`play()` is requested in `loadUrl()`, right after `load()`, when `wantPlayRef` is true.** The promise stays pending until data arrives. Waiting for `canplay` alone left the queue silent between songs on phones that ignore `preload` or have the screen off, because `canplay` never fires there. `onCanPlay` still calls `safePlay` as a backup (a no-op when already playing). A NotSupportedError rejection only means that stream is bad; the `error` event handles it.

**Moving through the queue.** `next()` is the listener asking (ignores repeat-one); `songEnded()` is the song finishing (honours it). The engine reloads only when the song *id* changes, so the store's `moveTo()` adds a seek to 0 when the target is the same song again (repeat-all on one song, duplicates). Set `index` through `moveTo()`, never directly. Replacing the queue must call `abandonSuggestions()`, or a suggestion fetch for the old queue lands in the new one.

**Screen off / interruptions.** A `pause` the listener didn't ask for keeps `isPlaying` true (`interruptedPauseRef`) and resumes when the page is visible. While hidden it is retried once, only within `LOCK_PAUSE_MS` of hiding, so calls and other music apps aren't fought. The lock screen's play action must call `play()` on the element itself, because `isPlaying` may already be true. The next song is downloaded whole (`bufferedRef`, a blob URL) while the current one plays, so changing songs needs no network.

**Playback failure handling (audio-engine.tsx).** A `play()` rejected with NotAllowedError (the browser wants a fresh tap) sets `isPlaying` false and shows a toast, so the UI never sits in a silent "playing" state. A stream that isn't playable within 15s (30s for yt-dlp) is treated like a codec error: step down a quality, then skip. When the next song needs async work first (JioSaavn twin lookup, `/api/song` hydration), the engine clears the old `src` and calls `load()` immediately, inside the tap. That silences the old song and counts as the user gesture phones require. If `isPlaying` turns on while the element sits idle with a `src` but no data (phones often ignore `preload`), the engine calls `play()` directly, because `canplay` would never fire.

Every "this song can't be played" path ends in `failSong()`. It skips to the next song, but stops the player (and reports to `store/playback-issue.ts`, shown by `components/player/playback-notice.tsx` as a strip across the top) when 3 songs in a row fail, so a dead connection never races through the queue. A failure while paused (a restored song that can't preload) leaves the queue alone. After a stop, pressing play reloads the current song from scratch (`retryOnPlayRef` + `reloadToken`); the `playing` event clears the notice.

**Browsers without AAC cannot play anything.** JioSaavn serves AAC-in-MP4 only (no MP3/Opus variant exists on the CDN or via `song.generateAuthToken`). Chromium builds without licensed codecs — VS Code's built-in browser is the one we hit — answer `canPlayType('audio/mp4; codecs="mp4a.40.2"')` with `""` and fail every stream with error code 4 "no supported streams". `lib/codec.ts` detects this; the engine shows the "no-aac" notice at boot and stops after one failed attempt instead of stepping through qualities and songs. Test playback in Chrome, Edge or Brave, never in an embedded preview. Making such browsers work would need a server-side AAC decoder (transcode to WAV/Opus); nothing does that today.

**CDN connections hang now and then.** `lib/cdn-fetch.ts` (used by `/api/stream`) retries until response headers arrive (4s, 7s, 10s timeouts) and returns 502 when the CDN stays unreachable; the client abort signal is passed upstream.

**Pages must not fetch this app's own `/api/*` routes.** Server components call the loaders in `lib/catalog.ts`; the routes are thin wrappers around the same loaders for the browser. A server-side fetch to the app's own address broke twice: guessing https turned every album, artist and playlist page into a 404 when the app was opened from a phone at the LAN address, and on Vercel a deployment address behind Deployment Protection answers the server's request with a login page. Because Home no longer reads request headers it is static with `revalidate = 300` (ISR); it passes `null` to `HomeClient` when JioSaavn returned nothing, and the client then fetches `/api/home` itself.

**Deployment (Vercel).** `vercel.json` pins functions to `bom1` (Mumbai; Hobby allows one region). Vercel installs with Bun because of `bun.lock`; no env vars. Vercel builds on Linux, so import paths must match file names case-exactly. `bin/yt-dlp` does not exist there, so `hasYtDlp()` is false and YouTube-only tracks are marked unplayable. `/api/stream` responses are streamed (no 4.5 MB cap), but a function lives at most 300s on Hobby, so a download the browser holds open longer than that is cut; how the player copes with such a cut has not been tested on a real deployment. In-process caches (`TtlCache`) are per function instance. On Hobby, a private repo's commits deploy only when their author is the GitHub account connected to the Vercel account ("commit author did not have contributing access" otherwise).

**Quality fallback for codec issues.** When `audio.error.code === 4` (MEDIA_ERR_SRC_NOT_SUPPORTED), the engine retries the same song at the next-lower bitrate (320 → 160 → 96 → 48 → 12) before giving up. Some 320kbps JioSaavn tracks use codecs Chromium can't decode.

**Recommendation endpoints only answer under `ctx=android`.** `reco.getreco` (→ `{ "<pid>": [songs] }`), `webradio.createEntityStation` (`entity_type=queue`, → `{stationid}`) and `webradio.getSong` (→ `{"0":{song},…}`) return nothing under the web context. `saavn.reco / createStation / stationSongs` set it.

**Artist names.** Prefer `more_info.artistMap.primary_artists`; under the web context `subtitle` is "Artists - Album". `primaryArtistNames()` in normalize.ts handles the fallbacks.

**YouTube Music songs play from JioSaavn when possible.** Before streaming a `ytmusic` song through yt-dlp, the audio engine asks `/api/match` for a JioSaavn twin (`lib/match.ts`: title similarity + artist overlap + duration, variant words like remix/lofi must agree; ACCEPT ≥ 0.68) and patches the queue entry with the twin's `downloadUrls`, keeping the song's id. Only YouTube-only tracks need `bin/yt-dlp` (`lib/ytdlp.ts`, `hasYtDlp()` re-checks every 5s).

**Tailwind v4 only.** Theme tokens live in `@theme { … }` inside `src/app/globals.css`. There is no `tailwind.config.*`. Custom utilities (`text-accent`, `bg-surface-2`, `text-text-muted`, `text-gradient`, `glass`, `surface-card`, `hover-lift`, `accent-glow`, `animate-spin-slow`, `animate-pulse-glow`, `animate-fade-in`, `animate-slide-up`, `equalizer`) are defined there too. Both `text-text-muted` and `text-[var(--color-text-muted)]` work — the IDE warns about the latter as "non-canonical" but they're equivalent. A class that must take a variant (e.g. `lg:panel`) has to be an `@utility`, not a class in `@layer components`.

**Ambient colour.** `components/player/ambient.tsx` extracts the current cover's colour (`lib/color.ts`, canvas; saavncdn and googleusercontent send `Access-Control-Allow-Origin: *`) and sets `--ambient` on `<html>`. It's a registered `@property` (`<color>`), so it cross-fades; the body glow, mini-player and full player read it.

### State

Two Zustand stores, both `persist`-wrapped against `localStorage`:

- `src/store/player.ts` — queue, index, isPlaying, shuffle/repeat, volume, full-player/lyrics/queue panel open flags. `playSong(song, queue?)` and `playQueue(queue, startIndex)` are the entry points. Seeks are token-based: `seek(t)` increments `seekToken` which the audio engine watches in an effect.
- `src/store/library.ts` — `liked`, `likedOrder`, `recent` (capped 80), `searchedSongs`, `playlists` (each with denormalized `songs`), `languages`, and the recommender's inputs: `stats` (per song: plays / completes / skips / listenSec / last, pruned to 400) written by `recordListen(song, sec, outcome)` from the audio engine, and `disliked` ("Not for me", stores a `SongLite`). Persist `version: 2` with a migration from v1's `playCounts`.

Both stores persist through `lib/safe-storage.ts` (skips writes when no persisted field changed, and survives a full localStorage).

Both stores use `skipHydration: true`; `components/providers.tsx` rehydrates them in an effect and exposes `useHydrated()`. This keeps the server render and first client render identical — gate anything that reads persisted state on `useHydrated()` instead of reading it during the first render.

Toasts: `toast(message, { action? })` from `src/store/toast.ts`, rendered by `components/toaster.tsx`.

The hidden `<audio>` element lives in `components/player/audio-engine.tsx`, mounted once in the root layout. All playback control flows through the Zustand store; the engine just reflects state into the DOM element and forwards element events back to the store.

### Recommendations

```
browser  lib/taste.ts        stats + likes + playlists + dislikes
                             → buildProfile() {artists, languages}
                             → pickHomeSeeds() / pickRadioSeeds()
                             → exclusions() (recent, queued, disliked ids + title keys)
   │  POST /api/recommend        (autoplay radio: store.loadSuggestionsAndAppend)
   │  POST /api/recommend/home   (Home "For you": components/home/for-you.tsx)
   ▼
server   lib/recommend.ts    per seed, in parallel (9s timeout each):
                               JioSaavn station · JioSaavn reco · YTM radio
                             → merge by recording (songKey + duration ±4s)
                             → score: source/seed agreement, artist affinity,
                               language share, popularity, small noise
                             → diversify (artist/album/seed-share decay)
                             → resolve YTM-only picks to JioSaavn twins
```

Affinity per song (taste.ts): finished +1, partial +0.4, early skip −0.7 (fading with a 21-day half-life), like +3, playlist save +1.5, "not for me" −6. Only the summary profile and seed songs leave the browser. `lib/rec-request.ts` caps and validates request bodies. Home caches its sections in `sessionStorage` (`home-recs-v1`, 30 min, keyed on a coarse taste fingerprint). Library → "Your taste" shows the learned artists/languages and the dislike list, and can reset.

### Lyrics

`lib/lyrics.ts`: LRCLIB `/api/get` (exact name+artist+duration) → LRCLIB `/api/search` (title similarity ≥ 0.6, duration ±3s for synced) → JioSaavn → YouTube Music. Only non-empty results are cached (12h). `/api/lyrics` always returns 200. The lyrics panel highlights the line at `currentTime + 0.3`, auto-scrolls (paused ~3.5s after a manual scroll) and seeks on tap.

### Layout shell

`src/app/layout.tsx` wires: `Sidebar` (desktop only, `hidden lg:flex`) + a `<main>` panel whose scroller is `#main-scroll` (holds the sticky, transparent `TopBar` and the page) + `MiniPlayer` + `BottomNav` (mobile only, `lg:hidden`) + `FullPlayer` (Radix Dialog) + `AudioEngine` + `Ambient` + `Toaster`.

Pages sit in `px-4 lg:px-8 pt-2`. Detail heroes (`components/detail/hero.tsx`) bleed with `-mx-4 lg:-mx-8 -mt-[72px] pt-[72px]` to slide under the top bar — keep those in sync if the shell padding or top-bar height (h-16) changes.

Full player: on desktop the lyrics/queue panel docks right; on mobile it replaces the cover. It is rendered once and re-ordered with CSS `order`, so it never mounts twice. The dialog focuses itself on open (not the close button) so Space toggles playback. Dropdown menus use `z-[70]` to sit above it.

Phones: controls revealed with `group-hover` need a `touch:` counterpart (no hover there), `short:` targets a phone held sideways, single-column grids need `grid-cols-1` (otherwise long titles widen the page), and inputs are forced to 16px on touch because iOS zooms the page into anything smaller.

### Search dedupe + ranking

JioSaavn returns the same recording across many compilation albums (Best of 2025, Wedding Love Songs, …), each with a different numeric id. `dedupeSongs` collapses by `name + duration` — that's the real recording fingerprint. `search.getResults` is used (not autocomplete) for the songs list so we get `playCount` for sorting by popularity. The "All" tab calls both `autocomplete.get` (top-query, artists, playlists) and `search.getResults` (songs) in parallel.

### Debug

`/audio-test` is a harness page with direct-CDN vs through-proxy `<audio>` tags for known good/bad tracks. Useful when "songs don't play" — isolates whether the issue is the file, the proxy, or the browser.

Player diagnostics: the audio engine calls `plog(event, data)` (`lib/player-log.ts`), which batches to `POST /api/debug/log`; the route prints `[player <session>] <time> <event> <json>` in the server console. The `boot` line carries the user agent and `canPlay` (what the browser can decode); then `tap`, `song`, `load`, `want-play`, `canplay`, `playing`, `audio-error`, `stalled`, `fail`, `retry`. When someone reports "songs don't play", read these lines for their session first — the problem is usually specific to their browser and won't reproduce in yours.
