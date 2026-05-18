"use client";
import * as React from "react";
import { GripVertical, Sparkles, Trash2, X } from "lucide-react";
import { selectCurrent, usePlayer } from "@/store/player";
import type { Song } from "@/lib/types";
import { cn, formatTime } from "@/lib/utils";

function totalSeconds(songs: Song[]) {
  return songs.reduce((sum, s) => sum + (s.duration ?? 0), 0);
}

function formatTotalTime(seconds: number) {
  if (seconds <= 0) return "0 min";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  if (hours) return `${hours} hr ${minutes} min`;
  return `${minutes} min`;
}

export function QueuePanel() {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const jumpTo = usePlayer((s) => s.jumpTo);
  const removeFromQueue = usePlayer((s) => s.removeFromQueue);
  const clearQueue = usePlayer((s) => s.clearQueue);
  const moveQueueItem = usePlayer((s) => s.moveQueueItem);
  const current = usePlayer(selectCurrent);
  const setQueueOpen = usePlayer((s) => s.setQueueOpen);
  const autoplay = usePlayer((s) => s.autoplay);
  const toggleAutoplay = usePlayer((s) => s.toggleAutoplay);
  const loadingSuggestions = usePlayer((s) => s.loadingSuggestions);
  const loadSuggestions = usePlayer((s) => s.loadSuggestionsAndAppend);
  const suggestedIds = usePlayer((s) => s.suggestedIds);

  // Split upcoming songs into "Up next" (manually queued + from the original
  // playlist/album) and "Suggested" (added by the autoplay engine).
  const upcoming = queue.slice(index + 1).map((song, i) => ({
    song,
    absoluteIndex: index + 1 + i,
    isSuggested: !!suggestedIds[song.id],
  }));
  const upNext = upcoming.filter((u) => !u.isSuggested);
  const suggested = upcoming.filter((u) => u.isSuggested);

  const totalTime = formatTotalTime(totalSeconds(queue.slice(index)));

  return (
    <div className="w-full md:w-[380px] md:h-full glass md:border-l border-t md:border-t-0 border-white/8 flex flex-col md:max-h-none max-h-[55vh]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-white/8">
        <div className="min-w-0">
          <div className="text-base font-semibold">Queue</div>
          <div className="text-xs text-text-muted mt-0.5">
            {queue.length} {queue.length === 1 ? "track" : "tracks"} · {totalTime}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {queue.length > 1 && (
            <button
              onClick={clearQueue}
              className="h-8 w-8 grid place-items-center rounded-full hover:bg-white/8 text-text-muted hover:text-white"
              aria-label="Clear queue"
              title="Clear queue"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <button
            onClick={() => setQueueOpen(false)}
            className="h-8 w-8 grid place-items-center rounded-full hover:bg-white/8 text-text-muted hover:text-white"
            aria-label="Close queue"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scroll area */}
      <div className="flex-1 overflow-y-auto">
        {current && (
          <Section title="Now playing">
            <NowPlayingRow song={current} />
          </Section>
        )}

        {upNext.length > 0 && (
          <Section
            title={upNext.length === 1 ? "Next up · 1 track" : `Next up · ${upNext.length} tracks`}
          >
            <ReorderableList
              items={upNext}
              onMove={moveQueueItem}
              onJump={jumpTo}
              onRemove={removeFromQueue}
            />
          </Section>
        )}

        {suggested.length > 0 && (
          <Section
            title="Suggested for you"
            icon={<Sparkles className="h-3 w-3 text-accent" />}
            subtitle="Based on what you've been playing"
          >
            <ReorderableList
              items={suggested}
              onMove={moveQueueItem}
              onJump={jumpTo}
              onRemove={removeFromQueue}
            />
          </Section>
        )}

        {upcoming.length === 0 && (
          <div className="text-xs text-text-muted text-center py-12 px-6">
            {loadingSuggestions ? (
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-3 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                Finding songs you might like…
              </span>
            ) : autoplay ? (
              "Autoplay will pick similar songs when this one ends."
            ) : (
              "End of queue. Turn autoplay on to keep the music going."
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-white/8 px-4 py-3 flex items-center gap-3">
        <button
          onClick={toggleAutoplay}
          className={cn(
            "flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full transition-colors",
            autoplay
              ? "bg-accent/15 text-accent hover:bg-accent/25"
              : "bg-white/5 text-text-muted hover:bg-white/10",
          )}
          aria-pressed={autoplay}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Autoplay {autoplay ? "on" : "off"}
        </button>
        {current && current.source !== "youtube" && (
          <button
            onClick={() => loadSuggestions()}
            disabled={loadingSuggestions}
            className="ml-auto text-xs text-text-muted hover:text-white disabled:opacity-50"
          >
            {loadingSuggestions ? "Loading…" : "Add suggestions"}
          </button>
        )}
      </div>
    </div>
  );
}

function Section({
  title,
  subtitle,
  icon,
  children,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="px-3 py-3">
      <div className="flex items-center gap-2 px-2 mb-2">
        {icon}
        <div className="text-[11px] uppercase tracking-wider text-text-dim font-semibold">
          {title}
        </div>
      </div>
      {subtitle && (
        <div className="text-[11px] text-text-muted px-2 mb-2 -mt-1">{subtitle}</div>
      )}
      <div className="flex flex-col gap-0.5">{children}</div>
    </div>
  );
}

function NowPlayingRow({ song }: { song: Song }) {
  const isPlaying = usePlayer((s) => s.isPlaying);
  return (
    <div className="flex items-center gap-3 p-2 rounded-lg bg-accent/10 border border-accent/15">
      <div className="relative h-12 w-12 rounded-md overflow-hidden bg-white/4 shrink-0">
        {song.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={song.image} alt="" className="w-full h-full object-cover" />
        )}
        {isPlaying && (
          <div className="absolute inset-0 bg-black/40 grid place-items-center">
            <span className="equalizer">
              <span /><span /><span /><span />
            </span>
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-accent line-clamp-1">{song.name}</div>
        <div className="text-xs text-text-muted line-clamp-1 mt-0.5">{song.primaryArtists}</div>
      </div>
    </div>
  );
}

function ReorderableList({
  items,
  onMove,
  onJump,
  onRemove,
}: {
  items: { song: Song; absoluteIndex: number; isSuggested?: boolean }[];
  onMove: (from: number, to: number) => void;
  onJump: (queueIndex: number) => void;
  onRemove: (queueIndex: number) => void;
}) {
  const [draggingIdx, setDraggingIdx] = React.useState<number | null>(null);
  const [dropTargetIdx, setDropTargetIdx] = React.useState<number | null>(null);

  return (
    <>
      {items.map((item, i) => {
        const { song, absoluteIndex } = item;
        const isDragging = draggingIdx === absoluteIndex;
        const isDropTarget = dropTargetIdx === absoluteIndex && draggingIdx !== absoluteIndex;
        return (
          <div
            key={`${song.id}-${absoluteIndex}`}
            draggable
            onDragStart={(e) => {
              setDraggingIdx(absoluteIndex);
              e.dataTransfer.effectAllowed = "move";
              // Required for Firefox
              e.dataTransfer.setData("text/plain", String(absoluteIndex));
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setDropTargetIdx(absoluteIndex);
            }}
            onDragLeave={() => {
              setDropTargetIdx((current) => (current === absoluteIndex ? null : current));
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (draggingIdx !== null && draggingIdx !== absoluteIndex) {
                onMove(draggingIdx, absoluteIndex);
              }
              setDraggingIdx(null);
              setDropTargetIdx(null);
            }}
            onDragEnd={() => {
              setDraggingIdx(null);
              setDropTargetIdx(null);
            }}
            onDoubleClick={() => onJump(absoluteIndex)}
            className={cn(
              "group flex items-center gap-2 p-2 rounded-lg hover:bg-white/5 transition-all",
              isDragging && "opacity-40",
              isDropTarget && "ring-1 ring-accent/60 bg-accent/5",
            )}
          >
            <div
              className="h-7 w-5 grid place-items-center text-text-dim group-hover:text-text-muted cursor-grab active:cursor-grabbing"
              title="Drag to reorder"
            >
              <GripVertical className="h-4 w-4" />
            </div>
            <button
              onClick={() => onJump(absoluteIndex)}
              className="h-12 w-12 rounded-md overflow-hidden bg-white/4 shrink-0"
              aria-label={`Play ${song.name}`}
            >
              {song.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={song.image} alt="" className="w-full h-full object-cover" />
              )}
            </button>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium line-clamp-1">{song.name}</div>
              <div className="text-xs text-text-muted line-clamp-1 mt-0.5">
                {song.primaryArtists}
              </div>
            </div>
            <div className="text-xs text-text-muted tabular-nums shrink-0">
              {formatTime(song.duration)}
            </div>
            <button
              onClick={() => onRemove(absoluteIndex)}
              className="h-7 w-7 grid place-items-center rounded-full hover:bg-white/8 text-text-muted opacity-0 group-hover:opacity-100 shrink-0"
              aria-label="Remove from queue"
              title="Remove"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
      {/* Trailing drop zone — lets the user drop at the very end of the list */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (items.length > 0) setDropTargetIdx(items[items.length - 1].absoluteIndex + 1);
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (draggingIdx !== null && items.length > 0) {
            onMove(draggingIdx, items[items.length - 1].absoluteIndex);
          }
          setDraggingIdx(null);
          setDropTargetIdx(null);
        }}
        className={cn(
          "h-2 rounded-md transition-all",
          dropTargetIdx !== null &&
            items.length > 0 &&
            dropTargetIdx === items[items.length - 1].absoluteIndex + 1 &&
            "h-6 bg-accent/15 border border-dashed border-accent/40",
        )}
      />
    </>
  );
}
