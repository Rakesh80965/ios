"use client";
import * as React from "react";
import Link from "next/link";
import {
  Disc3,
  Heart,
  ListEnd,
  ListPlus,
  ListStart,
  Radio,
  Share2,
  ThumbsDown,
  ExternalLink,
} from "lucide-react";
import type { Song } from "@/lib/types";
import { selectCurrent, usePlayer } from "@/store/player";
import { useLibrary } from "@/store/library";
import { toast } from "@/store/toast";
import { PlaylistNameDialog } from "@/components/playlist-name-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * True when a click landed on a nested control rather than the card / row
 * itself. React events bubble through portals, so menu items and dialogs
 * rendered elsewhere in the DOM still reach the row's onClick.
 */
export function isFromControl(e: React.MouseEvent) {
  return !!(e.target as HTMLElement).closest(
    "button, a, input, [role=menuitem], [role=menu], [role=dialog]",
  );
}

/** Play `song` within `queue`, or toggle pause if it's already the current song. */
export function usePlaySong(song: Song, queue?: Song[], playedFrom?: "search") {
  const isCurrent = usePlayer((s) => selectCurrent(s)?.id === song.id);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const play = React.useCallback(() => {
    const p = usePlayer.getState();
    if (playedFrom === "search") useLibrary.getState().pushSearchedSong(song);
    if (selectCurrent(p)?.id === song.id) {
      p.togglePlay();
      return;
    }
    p.playSong(song, queue);
  }, [song, queue, playedFrom]);
  return { play, isCurrent, isPlaying: isCurrent && isPlaying };
}

/** "Not for me": stop recommending it, skip it if it's playing, offer undo. */
export function dislikeSong(song: Song) {
  const lib = useLibrary.getState();
  lib.dislike(song);
  const player = usePlayer.getState();
  // Drop it from what's coming up, and move on if it's playing right now.
  if (selectCurrent(player)?.id === song.id) player.next();
  const queued = player.queue.findIndex((s, i) => s.id === song.id && i > player.index);
  if (queued >= 0) usePlayer.getState().removeFromQueue(queued);
  toast("Got it — you'll hear less like this", {
    action: { label: "Undo", run: () => useLibrary.getState().undoDislike(song.id) },
  });
}

export function SongActionsMenu({
  song,
  trigger,
  onShare,
  contentClassName,
}: {
  song: Song;
  trigger: React.ReactElement;
  onShare?: () => void;
  contentClassName?: string;
}) {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [createPlaylistOpen, setCreatePlaylistOpen] = React.useState(false);

  const createPlaylist = (name: string) => {
    const playlist = useLibrary.getState().createPlaylist(name);
    useLibrary.getState().addSongToPlaylist(playlist.id, song);
    toast(`Added to ${playlist.name}`);
  };

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={contentClassName}>
          <SongMenuItems
            song={song}
            onShare={onShare}
            onCreatePlaylist={() => {
              setMenuOpen(false);
              setCreatePlaylistOpen(true);
            }}
          />
        </DropdownMenuContent>
      </DropdownMenu>
      <PlaylistNameDialog
        open={createPlaylistOpen}
        onOpenChange={setCreatePlaylistOpen}
        onCreate={createPlaylist}
      />
    </>
  );
}

/**
 * Menu items shared by every song context menu (rows, cards, the full player).
 * Render inside a <DropdownMenuContent>.
 */
function SongMenuItems({
  song,
  onShare,
  onCreatePlaylist,
}: {
  song: Song;
  onShare?: () => void;
  onCreatePlaylist: () => void;
}) {
  const liked = useLibrary((s) => !!s.liked[song.id]);
  const playlists = useLibrary((s) => s.playlists);

  const addToPlaylist = (playlistId: string, name: string) => {
    useLibrary.getState().addSongToPlaylist(playlistId, song);
    toast(`Added to ${name}`);
  };

  return (
    <>
      <DropdownMenuItem
        onClick={() => {
          usePlayer.getState().startRadio(song);
          toast(`Starting radio from “${song.name}”`);
        }}
      >
        <Radio className="h-4 w-4" /> Start radio
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => {
          usePlayer.getState().playNext(song);
          toast("Playing next");
        }}
      >
        <ListStart className="h-4 w-4" /> Play next
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => {
          usePlayer.getState().addToQueue(song);
          toast("Added to queue");
        }}
      >
        <ListEnd className="h-4 w-4" /> Add to queue
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => useLibrary.getState().toggleLike(song)}>
        <Heart className={liked ? "h-4 w-4 fill-accent-2 text-accent-2" : "h-4 w-4"} />
        {liked ? "Remove from Liked Songs" : "Save to Liked Songs"}
      </DropdownMenuItem>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <ListPlus className="h-4 w-4" /> Add to playlist
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
          {playlists.length === 0 && (
            <DropdownMenuItem disabled>No playlists yet</DropdownMenuItem>
          )}
          {playlists.length > 0 && <DropdownMenuSeparator />}
          <DropdownMenuItem onSelect={onCreatePlaylist}>
            <ListPlus className="h-4 w-4" /> Create new playlist
          </DropdownMenuItem>
          {playlists.map((p) => (
            <DropdownMenuItem key={p.id} onClick={() => addToPlaylist(p.id, p.name)}>
              {p.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuItem onClick={() => dislikeSong(song)}>
        <ThumbsDown className="h-4 w-4" /> Not for me
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      {onShare && (
        <DropdownMenuItem onClick={onShare}>
          <Share2 className="h-4 w-4" /> Share
        </DropdownMenuItem>
      )}
      {song.album?.id && (
        <DropdownMenuItem asChild>
          {/* From the full player, the page would open hidden behind it. */}
          <Link href={`/album/${song.album.id}`} onClick={() => usePlayer.getState().setFullPlayerOpen(false)}>
            <Disc3 className="h-4 w-4" /> Go to album
          </Link>
        </DropdownMenuItem>
      )}
      {song.youtubeId && (
        <DropdownMenuItem asChild>
          <a href={`https://music.youtube.com/watch?v=${song.youtubeId}`} target="_blank" rel="noreferrer">
            <ExternalLink className="h-4 w-4" /> Open in YouTube Music
          </a>
        </DropdownMenuItem>
      )}
    </>
  );
}
