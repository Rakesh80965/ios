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

A music player UI sitting on top of JioSaavn's internal (unofficial) API. There is no database, no auth, no user accounts. All "library" state (likes, playlists, recents, recent searches) lives in `localStorage` via Zustand `persist`.

### Data flow

```
src/lib/saavn.ts          Thin client around www.jiosaavn.com/api.php
                          - Always sends ctx=web6dot0, api_version=4
                          - Returns `null` on empty/malformed body (do NOT
                            throw — many endpoints return "" for a wrong-type
                            lookup; routes turn null → 404)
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
src/app/api/*/route.ts    Thin proxies: /album /playlist /artist /song
                          /lyrics /search /home /stream
                          - /album smart-redirects when the slug is
                            actually a song slug (album/[id]/page.tsx)
                          - /api/song falls back from song.getDetails
                            to webapi.get?type=song when slug ≠ short id
                          - /api/stream is the audio proxy (see below)
        │
        ▼
UI / Pages                Server components fetch via internal API routes
                          (use next/headers to build `${proto}://${host}`).
                          Client components in `components/**` consume
                          Zustand stores.
```

### Critical gotchas

**Slug vs numeric ID.** JioSaavn returns `id` as a numeric DB id (e.g. `"70263177"`), but every detail endpoint (`webapi.get?token=…`) expects the URL slug (e.g. `"ft4MGKjYem0_"`) found in `perma_url`. All normalizers use `pickId(raw)` to extract the slug. A `song.album.id` set to the numeric `more_info.album_id` is a bug — use `slugFromUrl(more.album_url)`.

**Many "albums" are actually songs.** JioSaavn's "new releases" and autocomplete feeds mix `/album/<slug>` and `/song/<slug>` entries both labelled type="album". The home/search routes filter on `url.includes("/album/")`. The album page additionally calls `/api/song?id=<slug>` as a fallback and `redirect()`s to the song's real album.

**Encrypted media URLs.** `more_info.encrypted_media_url` decrypts with DES-ECB, key `"38346591"`, PKCS7 padding (see `decryptMediaUrl` in `lib/saavn.ts`). The decrypted URL ends in `_96.mp4`; `expandQualities()` swaps the suffix to produce 12/48/96/160/320 kbps variants pointing at the same CDN file at different bitrates.

**Audio must go through the same-origin proxy** at `/api/stream?url=<encoded saavncdn url>`. Direct `<audio src="https://aac.saavncdn.com/...">` is blocked by Brave Shield (the most common dev-browser issue we hit) and may surprise CORS-strict environments. The proxy passes Range headers through (206 Partial Content) so seeking works. Allow-list is `.saavncdn.com` only.

**Some songs return without `encrypted_media_url`** (autocomplete and other "summary" endpoints). Don't fail — call `/api/song?id=<id>` to hydrate on demand. `components/cards/song-row.tsx` does this when the user clicks play; `components/player/audio-engine.tsx` does it again when the queue auto-advances to a non-hydrated song. **Do not** hydrate the entire queue in a `Promise.all` — that fires N parallel requests and tanks responsiveness on big lists.

**Audio playback must wait for `canplay`, not call `play()` after `load()`.** The audio engine sets `src` + `load()` but does NOT call `play()` from the load effect. A ref (`wantPlayRef`) tracks the desired play state; the `onCanPlay` handler calls `play()` if true. Calling `play()` immediately after `load()` rejects with NotSupportedError because no data has arrived yet — this is the bug that caused "songs don't play."

**Quality fallback for codec issues.** When `audio.error.code === 4` (MEDIA_ERR_SRC_NOT_SUPPORTED), the engine retries the same song at the next-lower bitrate (320 → 160 → 96 → 48 → 12) before giving up. Some 320kbps JioSaavn tracks use codecs Chromium can't decode.

**Tailwind v4 only.** Theme tokens live in `@theme { … }` inside `src/app/globals.css`. There is no `tailwind.config.*`. Custom utilities (`text-accent`, `bg-surface-2`, `text-text-muted`, `text-gradient`, `glass`, `surface-card`, `hover-lift`, `accent-glow`, `animate-spin-slow`, `animate-pulse-glow`, `animate-fade-in`, `animate-slide-up`, `equalizer`) are defined there too. Both `text-text-muted` and `text-[var(--color-text-muted)]` work — the IDE warns about the latter as "non-canonical" but they're equivalent.

### State

Two Zustand stores, both `persist`-wrapped against `localStorage`:

- `src/store/player.ts` — queue, index, isPlaying, shuffle/repeat, volume, full-player/lyrics/queue panel open flags. `playSong(song, queue?)` and `playQueue(queue, startIndex)` are the entry points. Seeks are token-based: `seek(t)` increments `seekToken` which the audio engine watches in an effect.
- `src/store/library.ts` — `liked`, `likedOrder`, `recent` (capped 60), `recentSearches` (capped 20), `playlists` (each with denormalized `songs` for offline lookup).

The hidden `<audio>` element lives in `components/player/audio-engine.tsx`, mounted once in the root layout. All playback control flows through the Zustand store; the engine just reflects state into the DOM element and forwards element events back to the store.

### Layout shell

`src/app/layout.tsx` wires: `Sidebar` (desktop only, `hidden lg:flex`) + `TopBar` + page content + `MiniPlayer` + `BottomNav` (mobile only, `lg:hidden`) + `FullPlayer` (Radix Dialog) + `AudioEngine`. The full-player is `flex-col md:flex-row` so the lyrics & queue side panels stack below the controls on mobile and dock to the right on desktop.

### Search dedupe + ranking

JioSaavn returns the same recording across many compilation albums (Best of 2025, Wedding Love Songs, …), each with a different numeric id. `dedupeSongs` collapses by `name + duration` — that's the real recording fingerprint. `search.getResults` is used (not autocomplete) for the songs list so we get `playCount` for sorting by popularity. The "All" tab calls both `autocomplete.get` (top-query, artists, playlists) and `search.getResults` (songs) in parallel.

### Debug

`/audio-test` is a harness page with direct-CDN vs through-proxy `<audio>` tags for known good/bad tracks. Useful when "songs don't play" — isolates whether the issue is the file, the proxy, or the browser.
