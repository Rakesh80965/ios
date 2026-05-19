# सारा सॉन्ग्स · Sara Songs — a personal music player

A premium-feeling music player built on JioSaavn's unofficial API, with optional
YouTube fallback. Spotify-style layout: sidebar nav (desktop) / bottom tab bar
(mobile), persistent mini-player, full-screen player with synced lyrics & queue
panels, smart autoplay that builds suggestions from your listening history.

Built with **Bun · Next.js 16 · React 19 · Tailwind v4 · Zustand**.

## Features

- **Full song playback** from JioSaavn (their internal API, DES-decrypted media
  URLs) streamed through a same-origin proxy
- **YouTube fallback** for songs not on JioSaavn (requires a local `yt-dlp`
  binary — see below)
- **Search ranked by popularity** (play count) with name+duration dedupe across
  compilation albums
- **Smart autoplay** seeded from your top-played + liked + currently-playing
  tracks; cross-seed scoring + weighted shuffle
- **Drag-to-reorder queue** with Now Playing / Up Next / Suggested sections
- **Synced-position lyrics**, responsive (right panel on desktop, stacked on
  mobile)
- **Local-only "account"** by phone number (just a profile chip — no server)
- **Likes, playlists, recently-played, recent-searches** all persisted to
  `localStorage` via Zustand `persist`

## Quick start

Bun is the package manager and runtime — don't use npm/pnpm/yarn:

```bash
bun install
bun run dev      # dev server on :3000 (slow; for changes only)
bun run build    # production build
bun run start    # serve the production build on :3000 (use this to actually use the app)
```

## YouTube playback (optional, local only)

YouTube blocked unauthenticated stream extraction in Aug 2024 (PO-token wall).
The only reliable way to play YouTube audio is via the `yt-dlp` binary, which
is run as a subprocess from `/api/youtube/stream`.

To enable:

```powershell
# Windows
mkdir bin
Invoke-WebRequest `
  -Uri "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe" `
  -OutFile "bin\yt-dlp.exe"
```

```bash
# macOS / Linux
mkdir -p bin
curl -L -o bin/yt-dlp \
  https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp
chmod +x bin/yt-dlp
```

The binary is in `.gitignore` (per-machine, not portable across OSes).

If `bin/yt-dlp[.exe]` is missing the YouTube tab still searches but playback
returns 502 (graceful — JioSaavn playback is unaffected).

## Hosting notes

This app is designed for **local / self-hosted use**:

- On **Vercel and other serverless platforms**, `yt-dlp` will not work
  (serverless functions can't run binaries). YouTube playback will return 502
  in production deployments; everything else (JioSaavn search/playback, the
  full UI, library, autoplay, lyrics) still works.
- JioSaavn may rate-limit data-center IPs. Local IPs are unaffected.

For full functionality: run `bun run build && bun run start` on your own
machine.

## Architecture

See [CLAUDE.md](./CLAUDE.md) for the architectural overview, gotchas, and
data-flow diagram.

## License

Personal use only. Not affiliated with JioSaavn, Saregama, or any rights
holder. Don't redistribute audio that's not yours to redistribute.
