import play from "play-dl";
import type { Song } from "@/lib/types";

interface YtSearchResult {
  id?: string;
  url?: string;
  title?: string;
  thumbnails?: { url: string }[];
  durationInSec?: number;
  channel?: { name?: string; verified?: boolean };
  views?: number;
  type?: string;
}

/** Search YouTube for videos. Returns a normalized Song[] (no streamable URLs —
 *  those are resolved on-demand via `/api/youtube/stream`). */
export async function ytSearch(query: string, limit = 20): Promise<Song[]> {
  if (!query.trim()) return [];
  const raw = (await play.search(query, { limit, source: { youtube: "video" } })) as YtSearchResult[];
  const songs: Song[] = [];
  for (const r of raw) {
    if (!r.id || !r.title || r.type !== "video") continue;
    if ((r.durationInSec ?? 0) < 30 || (r.durationInSec ?? 0) > 60 * 30) continue; // skip <30s clips and >30min content
    const thumb = r.thumbnails?.[r.thumbnails.length - 1]?.url ?? r.thumbnails?.[0]?.url ?? "";
    songs.push({
      id: `yt_${r.id}`,
      name: r.title,
      duration: r.durationInSec ?? 0,
      image: thumb,
      imageLow: r.thumbnails?.[0]?.url ?? thumb,
      artists: [],
      primaryArtists: r.channel?.name ?? "",
      playCount: r.views,
      downloadUrls: [
        // Single placeholder entry — actual resolution happens at /api/youtube/stream.
        { quality: "320kbps", url: `/api/youtube/stream?id=${r.id}` },
      ],
      url: r.url,
      source: "youtube",
      youtubeId: r.id,
    });
  }
  return songs;
}

/** Resolve a video id to a direct streamable audio URL. */
export async function ytStreamUrl(videoId: string): Promise<string | null> {
  try {
    const info = await play.video_info(`https://www.youtube.com/watch?v=${videoId}`);
    const formats = info.format ?? [];
    // Pick the highest-bitrate audio-only format.
    const audioFormats = formats.filter((f) => f.mimeType?.startsWith("audio/") && f.url);
    audioFormats.sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
    const best = audioFormats[0] ?? formats.find((f) => f.url);
    return best?.url ?? null;
  } catch {
    return null;
  }
}
