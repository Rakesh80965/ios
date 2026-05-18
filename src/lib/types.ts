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

export type SongSource = "jiosaavn" | "youtube";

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
  /** Where this song was scraped from. Defaults to "jiosaavn" if absent. */
  source?: SongSource;
  /** For YouTube tracks: the videoId is the audio resolver key. */
  youtubeId?: string;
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
}

export interface LyricLine {
  time: number;
  text: string;
}

export interface Lyrics {
  hasSync: boolean;
  lines: LyricLine[];
  plain?: string;
  copyright?: string;
}
