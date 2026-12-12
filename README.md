# सारा सॉन्ग्स · Sara Songs — a personal music player

A music player built on JioSaavn's unofficial API, with **YouTube Music** as a
second catalog. Sidebar nav (desktop) / bottom tab bar (mobile), persistent
mini-player, full-screen player with time-synced lyrics and a queue panel, and a
recommendation engine that learns from what you finish, skip and like.

Built with **Bun · Next.js 16 · React 19 · Tailwind v4 · Zustand**.

## Features

- **Full song playback** from JioSaavn (their internal API, DES-decrypted media
  URLs) streamed through a same-origin proxy
- **YouTube Music as a second source**: search suggestions, a "YouTube Music"
  search tab, and YTM's own radio as a recommendation signal. A YTM track that
  also exists on JioSaavn is matched to it automatically and plays from
  JioSaavn, so no extra setup is needed. YouTube-only tracks need a local
  `yt-dlp` binary (see below)
- **Recommendations that learn**: Home builds "Your mix", "Because you played…"
  and "Discover" rails, and autoplay keeps the queue going with similar songs.
  Candidates come from JioSaavn's station and reco endpoints plus YouTube Music
  radio, and are ranked by how many sources agree, your favourite artists and
  languages, and a diversity pass so one artist doesn't take over
- **Learns from behaviour, not just play counts**: finishing a song counts for
  it, skipping in the first quarter counts against it, and likes count most.
  "Not for me" hides a song and down-weights its artists. Everything stays in
  `localStorage`, and Library → *Your taste* shows what has been learned, with
  a reset button
- **Time-synced lyrics** from LRCLIB (falls back to JioSaavn, then YouTube
  Music). The current line is highlighted and follows playback; tap a line to
  jump to it
- **Search ranked by popularity** (play count) with name+duration dedupe across
  compilation albums
- **Drag-to-reorder queue** with Now playing / Next up / Autoplay sections
- **Cover-colour theming**: the UI's glow follows the current song's artwork
- **Keyboard shortcuts**: Space play/pause, Shift+←/→ prev/next, ←/→ seek 5s,
  M mute, L like, / search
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

Then open <http://localhost:3000> in a regular browser — **Chrome, Edge or Brave**.

### Songs don't play?

- **Don't use VS Code's built-in browser (or any other embedded preview) to
  listen.** Every JioSaavn stream is AAC audio, and those browsers ship without
  an AAC decoder, so no song can play there. The app shows a red notice across
  the top when it runs in such a browser. Browsing and searching still work.
- If several songs in a row fail (connection trouble), the player stops and
  says so instead of skipping through the queue. Press play to try again.
- The player reports what it does (song picked, stream loaded, errors) to the
  server console, as lines starting with `[player …]`. Run `bun run start` in a
  terminal and read them there while reproducing a problem; the first line of
  a session (`boot`) lists the browser and the formats it can decode.

## YouTube playback (optional, local only)

Searching YouTube Music, its suggestions and its radio work without any setup.
Playing a YouTube Music track also works without setup whenever the same
recording exists on JioSaavn, because the player plays the JioSaavn copy. Only
tracks that exist **only** on YouTube need `yt-dlp`.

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

If `bin/yt-dlp[.exe]` is missing, YouTube search still works and the app shows
a note. Playing a YouTube-only track shows a toast and skips to the next song;
JioSaavn playback is unaffected. The recommender also leaves YouTube-only
tracks out of mixes until `yt-dlp` is present (it re-checks every few seconds,
so no restart is needed).

## Deploying to Vercel

The repo deploys as it is, with no settings to change and no environment
variables:

1. Push the code to GitHub.
2. On [vercel.com](https://vercel.com), choose **Add New → Project** and import
   the repository. Leave every setting at its default (Vercel recognises
   Next.js, and installs with Bun because of `bun.lock`), then press **Deploy**.
3. From then on, every `git push` to `main` deploys again by itself.

What the repo already does for it:

- `vercel.json` runs the server code in Mumbai (`bom1`), next to JioSaavn's
  servers. The free (Hobby) plan allows one region; change it there if your
  listeners are elsewhere.
- Pages read JioSaavn directly (`src/lib/catalog.ts`) instead of calling the
  app's own `/api` routes, so they also work on the login-protected preview
  addresses Vercel creates for each deployment.
- Home is served from cache and rebuilt in the background at most every
  5 minutes.

What is different from running it on your own machine:

- **YouTube-only tracks can't play.** `yt-dlp` can't run inside a serverless
  function. The YouTube search tabs say so, such a track is skipped if you
  play it, and mixes leave them out; tracks that also exist on JioSaavn play
  as usual.
- **JioSaavn may rate-limit or block data-center addresses.** If Home is empty
  or songs fail on the deployed site but work locally, that is the likely
  cause.
- **Audio counts against the plan's data transfer**, because every song is
  streamed through `/api/stream` (about 10 MB for a 4-minute song at 320 kbps).

For everything, including YouTube-only tracks, run `bun run build && bun run
start` on your own machine.

## Architecture

See [CLAUDE.md](./CLAUDE.md) for the architectural overview, gotchas, and
data-flow diagram.

## License

Personal use only. Not affiliated with JioSaavn, Saregama, or any rights
holder. Don't redistribute audio that's not yours to redistribute.
