"use client";
import * as React from "react";
import Link from "next/link";
import { ChevronDown, ListMusic, Mic2, MoreHorizontal, Sparkles, ThumbsDown, X } from "lucide-react";
import { Dialog, DialogContent, DialogOverlay, DialogPortal, DialogTitle } from "@radix-ui/react-dialog";
import { selectCurrent, usePlayer } from "@/store/player";
import { LikeButton } from "@/components/like-button";
import { ShareButton, ShareDialog } from "@/components/share-dialog";
import { SongActionsMenu, dislikeSong } from "@/components/song-actions";
import { Cover } from "@/components/ui/cover";
import { SourceBadge } from "@/components/source-badge";
import { SeekBar, TransportControls, VolumeControl } from "./controls";
import { LyricsPanel } from "./lyrics-panel";
import { QueuePanel } from "./queue-panel";
import type { Song } from "@/lib/types";
import { cn } from "@/lib/utils";

type PanelKind = "lyrics" | "queue";

function usePanel(): [PanelKind | null, (p: PanelKind | null) => void] {
  const lyricsOpen = usePlayer((s) => s.lyricsOpen);
  const queueOpen = usePlayer((s) => s.queueOpen);
  const panel: PanelKind | null = lyricsOpen ? "lyrics" : queueOpen ? "queue" : null;
  const setPanel = React.useCallback((p: PanelKind | null) => {
    const s = usePlayer.getState();
    s.setLyricsOpen(p === "lyrics");
    s.setQueueOpen(p === "queue");
  }, []);
  return [panel, setPanel];
}

export function FullPlayer() {
  const open = usePlayer((s) => s.fullPlayerOpen);
  const setOpen = usePlayer((s) => s.setFullPlayerOpen);
  const current = usePlayer(selectCurrent);
  const contentRef = React.useRef<HTMLDivElement>(null);

  if (!current) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogPortal>
        <DialogOverlay className="fixed inset-0 z-40 bg-black/70 data-[state=open]:animate-fade-in" />
        <DialogContent
          ref={contentRef}
          tabIndex={-1}
          aria-describedby={undefined}
          // Focus the sheet itself, not the close button — otherwise Space
          // would "click" close instead of toggling playback.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            contentRef.current?.focus();
          }}
          className="fixed inset-0 z-50 isolate outline-none overflow-hidden data-[state=open]:animate-slide-up"
        >
          <DialogTitle className="sr-only">Now playing: {current.name}</DialogTitle>
          <Backdrop image={current.image} />
          <Sheet song={current} onClose={() => setOpen(false)} />
        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
}

/** Blurred artwork washed with the cover's own colour. Cross-fades per song. */
function Backdrop({ image }: { image?: string }) {
  return (
    <div className="absolute inset-0 -z-10 bg-bg" aria-hidden>
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={image}
          src={image}
          alt=""
          className="absolute inset-0 h-full w-full object-cover scale-125 blur-[90px] saturate-150 opacity-45 animate-fade-in"
        />
      )}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, color-mix(in srgb, var(--ambient) 38%, transparent) 0%, rgb(7 7 11 / 0.55) 45%, rgb(7 7 11 / 0.92) 100%)",
        }}
      />
    </div>
  );
}

function Sheet({ song, onClose }: { song: Song; onClose: () => void }) {
  const [panel, setPanel] = usePanel();

  return (
    <div className="relative h-full flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      <Header song={song} onClose={onClose} />

      <div className="flex-1 min-h-0 flex flex-col short:flex-row lg:flex-row gap-2 sm:gap-4 lg:gap-8 px-4 sm:px-8 lg:px-12 pb-4 lg:pb-8 overflow-y-auto overscroll-contain lg:overflow-visible">
        {/* Lyrics / queue. Mobile: takes the cover's place. Desktop: docks right. */}
        {panel && (
          <aside className="order-1 short:order-2 lg:order-2 flex-1 lg:flex-none min-h-0 lg:w-[440px] flex flex-col rounded-3xl bg-black/25 border border-white/[0.08] backdrop-blur-xl overflow-hidden animate-fade-in">
            <PanelTabs panel={panel} setPanel={setPanel} />
            <div className="flex-1 min-h-0">{panel === "lyrics" ? <LyricsPanel /> : <QueuePanel />}</div>
          </aside>
        )}

        <div
          className={cn(
            "order-2 short:order-1 lg:order-1 min-w-0 flex flex-col items-center",
            panel ? "shrink-0 short:flex-1 short:shrink short:justify-center lg:flex-1 lg:justify-center" : "flex-1 justify-center",
          )}
        >
          <div className={cn(
              "w-full min-h-0 max-w-[480px] flex flex-col",
              // Sideways phone: cover on the left, everything else beside it.
              !panel &&
                "flex-1 lg:flex-none short:flex-none short:max-w-[760px] short:grid short:grid-cols-[auto_minmax(0,1fr)] short:gap-x-8 short:items-center",
            )}>
            <div className={cn(
                "flex-1 min-h-0 items-center justify-center py-2 sm:py-6 short:py-0",
                panel ? "hidden lg:flex short:hidden" : "flex short:row-span-4 short:w-[56dvh]",
              )}>
              <Artwork song={song} />
            </div>

            <SongMeta song={song} compact={!!panel} />
            <SeekBar size="thick" className="mt-4 short:mt-2" />
            <div className="flex justify-center mt-3 short:mt-0">
              <TransportControls size="lg" />
            </div>
            <ActionRow song={song} panel={panel} setPanel={setPanel} />
            {!panel && <UpNextPeek onOpen={() => setPanel("queue")} />}
          </div>
        </div>
      </div>
    </div>
  );
}

function Header({ song, onClose }: { song: Song; onClose: () => void }) {
  const isSuggested = usePlayer((s) => !!s.suggestedIds[song.id]);
  const [shareOpen, setShareOpen] = React.useState(false);

  const label = isSuggested ? "Autoplay radio" : song.album?.name ? "Playing from album" : "Playing from your queue";
  const title = isSuggested ? song.reason || "Songs like what you're playing" : song.album?.name || "Now playing";

  return (
    <div className="flex items-center justify-between gap-3 px-3 sm:px-6 h-16 short:h-12 shrink-0">
      <button
        onClick={onClose}
        className="h-10 w-10 grid place-items-center rounded-full hover:bg-white/10 text-white shrink-0"
        aria-label="Close player"
      >
        <ChevronDown className="h-6 w-6" />
      </button>

      <div className="min-w-0 text-center">
        <div className="flex items-center justify-center gap-1.5 text-[10.5px] uppercase tracking-[0.16em] text-white/60 font-semibold">
          {isSuggested && <Sparkles className="h-3 w-3 text-accent" />}
          {label}
        </div>
        {song.album?.id && !isSuggested ? (
          <Link
            href={`/album/${song.album.id}`}
            onClick={onClose}
            className="block text-[13.5px] font-semibold truncate hover:underline"
          >
            {title}
          </Link>
        ) : (
          <div className="text-[13.5px] font-semibold truncate">{title}</div>
        )}
      </div>

      <SongActionsMenu
        song={song}
        onShare={() => setShareOpen(true)}
        contentClassName="w-60"
        trigger={
          <button
            className="h-10 w-10 grid place-items-center rounded-full hover:bg-white/10 text-white shrink-0"
            aria-label="More options"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>
        }
      />
      <ShareDialog song={song} open={shareOpen} onOpenChange={setShareOpen} />
    </div>
  );
}

function Artwork({ song }: { song: Song }) {
  const isPlaying = usePlayer((s) => s.isPlaying);
  return (
    <div
      className={cn(
        "relative aspect-square w-[min(100%,460px,40dvh)] short:w-full transition-transform duration-700 ease-[var(--ease-out-expo)]",
        isPlaying ? "scale-100" : "scale-[0.9]",
      )}
    >
      <div
        className={cn(
          "absolute inset-0 rounded-2xl",
          isPlaying ? "animate-pulse-glow" : "shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)]",
        )}
      />
      <Cover
        key={song.id}
        src={song.image}
        alt={song.name}
        eager
        className={cn("absolute inset-0 ring-1 ring-white/10 animate-fade-in", isPlaying && "animate-breathe")}
        rounded="rounded-2xl"
      />
    </div>
  );
}

function SongMeta({ song, compact }: { song: Song; compact: boolean }) {
  const close = () => usePlayer.getState().setFullPlayerOpen(false);
  const firstArtist = song.primaryArtists.split(/,|&/)[0]?.trim();

  const artists = firstArtist ? (
    <Link
      href={`/search?q=${encodeURIComponent(firstArtist)}`}
      onClick={close}
      className="hover:underline hover:text-white"
    >
      {song.primaryArtists}
    </Link>
  ) : (
    song.primaryArtists
  );

  return (
    <div className={cn("flex items-center gap-3", compact ? "mt-1" : "mt-4")}>
      {compact && <Cover src={song.imageLow || song.image} className="h-12 w-12 lg:hidden" rounded="rounded-md" />}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          <h2
            className={cn(
              "font-display font-bold tracking-tight truncate",
              compact ? "text-lg lg:text-[28px] lg:leading-tight" : "text-[24px] sm:text-[28px] leading-tight",
            )}
          >
            {song.name}
          </h2>
          {(song.source === "ytmusic" || song.source === "youtube") && <SourceBadge source={song.source} />}
        </div>
        <div className={cn("text-white/65 truncate", compact ? "text-[13px] lg:text-base" : "text-base mt-0.5")}>
          {artists}
        </div>
      </div>
      <button
        onClick={() => dislikeSong(song)}
        className="h-10 w-10 grid place-items-center rounded-full text-white/55 hover:text-white hover:bg-white/10 shrink-0"
        aria-label="Not for me"
        title="Not for me — play less like this"
      >
        <ThumbsDown className="h-5 w-5" />
      </button>
      <LikeButton song={song} size="md" className="shrink-0" />
    </div>
  );
}

function ActionRow({
  song,
  panel,
  setPanel,
}: {
  song: Song;
  panel: PanelKind | null;
  setPanel: (p: PanelKind | null) => void;
}) {
  const toggle = (p: PanelKind) => setPanel(panel === p ? null : p);
  const btn = (active: boolean) =>
    cn(
      "h-10 px-3 inline-flex items-center gap-2 rounded-full text-[13px] font-semibold transition-colors",
      active ? "bg-white text-black" : "text-white/70 hover:text-white hover:bg-white/10",
    );
  return (
    <div className="flex items-center justify-between gap-2 mt-4 short:mt-0">
      <ShareButton song={song} className="text-white/70" />
      <VolumeControl className="hidden lg:flex w-40" />
      <div className="flex items-center gap-1">
        <button onClick={() => toggle("lyrics")} className={btn(panel === "lyrics")} aria-pressed={panel === "lyrics"}>
          <Mic2 className="h-4 w-4" />
          <span className="hidden sm:inline">Lyrics</span>
        </button>
        <button onClick={() => toggle("queue")} className={btn(panel === "queue")} aria-pressed={panel === "queue"}>
          <ListMusic className="h-4 w-4" />
          <span className="hidden sm:inline">Up next</span>
        </button>
      </div>
    </div>
  );
}

function PanelTabs({ panel, setPanel }: { panel: PanelKind; setPanel: (p: PanelKind | null) => void }) {
  const tab = (p: PanelKind, label: string) => (
    <button
      onClick={() => setPanel(p)}
      className={cn(
        "h-8 px-3.5 rounded-full text-[13px] font-semibold transition-colors",
        panel === p ? "bg-white text-black" : "text-white/65 hover:text-white hover:bg-white/10",
      )}
      aria-pressed={panel === p}
    >
      {label}
    </button>
  );
  return (
    <div className="flex items-center justify-between px-3 py-2.5 border-b border-white/[0.06] shrink-0">
      <div className="flex items-center gap-1">
        {tab("lyrics", "Lyrics")}
        {tab("queue", "Up next")}
      </div>
      <button
        onClick={() => setPanel(null)}
        className="h-8 w-8 grid place-items-center rounded-full text-white/60 hover:text-white hover:bg-white/10"
        aria-label="Close panel"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/** One-line hint of what plays next, so the queue is never a surprise. */
function UpNextPeek({ onOpen }: { onOpen: () => void }) {
  const nextSong = usePlayer((s) => s.queue[s.index + 1]);
  const isSuggested = usePlayer((s) => (nextSong ? !!s.suggestedIds[nextSong.id] : false));
  if (!nextSong) return null;
  return (
    <button
      onClick={onOpen}
      className="hidden sm:flex short:hidden items-center gap-3 mt-5 p-2 pr-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.06] text-left transition-colors"
    >
      <Cover src={nextSong.imageLow || nextSong.image} className="h-10 w-10" rounded="rounded-md" />
      <div className="min-w-0 flex-1">
        <div className="text-[10.5px] uppercase tracking-[0.14em] text-white/50 font-semibold">
          {isSuggested ? "Up next · autoplay" : "Up next"}
        </div>
        <div className="text-[13px] font-medium truncate">
          {nextSong.name} <span className="text-white/50">· {nextSong.primaryArtists}</span>
        </div>
      </div>
    </button>
  );
}
