export interface Artist {
  id: string;
  name: string;
  image?: string;
  role?: string;
}

export interface DownloadUrl {
  quality: "12kbps" | "48kbps" | "96kbps" | "160kbps" | "320kbps";
  url: string;
}

/**
 * Where a song was scraped from.
 *  - "jiosaavn": JioSaavn's internal API. Plays straight off their CDN.
 *  - "ytmusic":  YouTube Music's InnerTube API (proper song metadata). Audio is
 *                resolved through the local yt-dlp binary.
 *  - "youtube":  Plain YouTube video search. Same audio path as ytmusic.
 */
export type SongSource = "jiosaavn" | "youtube" | "ytmusic";

export interface Song {
  id: string;
  name: string;
  album?: { id?: string; name?: string };
  duration: number;
  image: string;
  imageLow?: string;
  artists: Artist[];
  primaryArtists: string;
  language?: string;
  year?: string;
  playCount?: number;
  hasLyrics?: boolean;
  downloadUrls: DownloadUrl[];
  url?: string;
  /** Defaults to "jiosaavn" if absent. */
  source?: SongSource;
  /** YouTube / YouTube Music video id. Present on yt tracks, and on JioSaavn
   *  tracks that the recommender matched to a YouTube Music recording. */
  youtubeId?: string;
  /** Set by the recommender: a short human explanation of why this was picked. */
  reason?: string;
}

export interface Album {
  id: string;
  name: string;
  image: string;
  imageLow?: string;
  language?: string;
  year?: string;
  artists: Artist[];
  primaryArtists: string;
  songCount?: number;
  songs?: Song[];
  url?: string;
}

export interface Playlist {
  id: string;
  name: string;
  image: string;
  imageLow?: string;
  language?: string;
  subtitle?: string;
  songCount?: number;
  songs?: Song[];
  followerCount?: number;
  url?: string;
}

export interface ArtistDetail {
  id: string;
  name: string;
  image: string;
  followerCount?: number;
  bio?: string;
  topSongs?: Song[];
  topAlbums?: Album[];
  url?: string;
}

export interface SearchAllResults {
  songs: Song[];
  albums: Album[];
  artists: ArtistDetail[];
  playlists: Playlist[];
  topQuery?: { type: string; id: string; name: string; image?: string };
}

export interface HomeData {
  trending: { songs: Song[]; albums: Album[] };
  playlists: Playlist[];
  charts: Playlist[];
  newAlbums: Album[];
  /** New singles. JioSaavn's "new releases" feed is mostly songs, not albums. */
  newSongs: Song[];
}

export interface LyricLine {
  /** Seconds from the start of the track. Only meaningful when hasSync. */
  time: number;
  text: string;
}

export interface Lyrics {
  hasSync: boolean;
  lines: LyricLine[];
  plain?: string;
  copyright?: string;
  /** Which provider the lyrics came from. */
  provider?: "lrclib" | "jiosaavn" | "ytmusic";
}

/* ───────────────────────── Recommendations ───────────────────────── */

/** A song the listener has engaged with, used to seed recommendations. */
export interface SeedInput {
  id: string;
  source?: SongSource;
  name: string;
  primaryArtists: string;
  duration: number;
  youtubeId?: string;
  language?: string;
  /** Relative importance, 0–1. The engine normalizes these. */
  weight: number;
}

/** Compact, privacy-light summary of taste computed in the browser. */
export interface TasteProfile {
  /** Lower-cased artist name → affinity in [-1, 1]. */
  artists: Record<string, number>;
  /** Language → share of positive listening in [0, 1]. */
  languages: Record<string, number>;
}

export type RecMode = "radio" | "mix" | "discover";

export interface RecRequest {
  seeds: SeedInput[];
  profile?: TasteProfile;
  preferredLanguages?: string[];
  /** Song ids to never return (queue, recently played, disliked). */
  excludeIds?: string[];
  /** Recording fingerprints (see `songKey`) to never return. */
  excludeKeys?: string[];
  limit?: number;
  mode?: RecMode;
}

export interface RecSection {
  id: string;
  title: string;
  subtitle?: string;
  kind: "mix" | "because" | "discover" | "trending";
  songs: Song[];
}

export interface RecHomeResponse {
  sections: RecSection[];
  tookMs: number;
}
