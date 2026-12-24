"use client";
import * as React from "react";
import { GripVertical, RefreshCw, Sparkles, Trash2, X } from "lucide-react";
import { selectCurrent, usePlayer } from "@/store/player";
import type { Song } from "@/lib/types";
import { Cover } from "@/components/ui/cover";
import { cn, formatTime } from "@/lib/utils";

function formatTotalTime(seconds: number) {
  if (seconds <= 0) return "0 min";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return hours ? `${hours} hr ${minutes} min` : `${minutes} min`;
}

export function QueuePanel({ className }: { className?: string }) {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const jumpTo = usePlayer((s) => s.jumpTo);
  const removeFromQueue = usePlayer((s) => s.removeFromQueue);
  const clearQueue = usePlayer((s) => s.clearQueue);
  const moveQueueItem = usePlayer((s) => s.moveQueueItem);
  const current = usePlayer(selectCurrent);
  const autoplay = usePlayer((s) => s.autoplay);
  const toggleAutoplay = usePlayer((s) => s.toggleAutoplay);
  const loadingSuggestions = usePlayer((s) => s.loadingSuggestions);
  const refreshSuggestions = usePlayer((s) => s.refreshSuggestions);
  const loadSuggestions = usePlayer((s) => s.loadSuggestionsAndAppend);
  const suggestedIds = usePlayer((s) => s.suggestedIds);

  // "Next up" = what the listener queued or picked; "Suggested" = autoplay.
  const upcoming = queue.slice(index + 1).map((song, i) => ({
    song,
    absoluteIndex: index + 1 + i,
    isSuggested: !!suggestedIds[song.id],
  }));
  const upNext = upcoming.filter((u) => !u.isSuggested);
  const suggested = upcoming.filter((u) => u.isSuggested);
  const remaining = queue.slice(index).reduce((sum, s) => sum + (s.duration ?? 0), 0);

  return (
    <div className={cn("flex flex-col min-h-0 h-full", className)}>
      <div className="flex items-center justify-between px-5 py-3">
        <div className="text-[12px] text-white/55">
          {queue.length} {queue.length === 1 ? "track" : "tracks"} · {formatTotalTime(remaining)} left
        </div>
        {queue.length > 1 && (
          <button
            onClick={clearQueue}
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[12px] text-white/55 hover:text-white hover:bg-white/10"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-none px-3 pb-4">
        {current && (
          <Section title="Now playing">
            <NowPlayingRow song={current} />
          </Section>
        )}

        {upNext.length > 0 && (
          <Section title={`Next up · ${upNext.length}`}>
            <ReorderableList items={upNext} onMove={moveQueueItem} onJump={jumpTo} onRemove={removeFromQueue} />
          </Section>
        )}

        {suggested.length > 0 && (
          <Section
            title="Autoplay · similar songs"
            icon={<Sparkles className="h-3 w-3 text-accent" />}
            action={
              <button
                onClick={refreshSuggestions}
                disabled={loadingSuggestions}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/55 hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={cn("h-3 w-3", loadingSuggestions && "animate-spin")} /> Refresh
              </button>
            }
          >
            <ReorderableList
              items={suggested}
              onMove={moveQueueItem}
              onJump={jumpTo}
              onRemove={removeFromQueue}
              showReason
            />
          </Section>
        )}

        {upcoming.length === 0 && (
          <div className="text-[13px] text-white/50 text-center py-12 px-6">
            {loadingSuggestions ? (
              <span className="inline-flex items-center gap-2">
                <span className="h-3.5 w-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                Finding songs that fit…
              </span>
            ) : autoplay ? (
              <>
                When this song ends, autoplay keeps going with similar music.
                <button
                  onClick={() => void loadSuggestions()}
                  className="block mx-auto mt-3 h-8 px-4 rounded-full bg-white/10 hover:bg-white/15 text-white text-xs font-semibold"
                >
                  Show them now
                </button>
              </>
            ) : (
              "End of the queue. Turn autoplay on to keep the music going."
            )}
          </div>
        )}
        {upcoming.length > 0 && loadingSuggestions && (
          <div className="flex items-center justify-center gap-2 py-4 text-[12px] text-white/50">
            <span className="h-3 w-3 rounded-full border-2 border-white/30 border-t-white animate-spin" />
            Adding similar songs…
          </div>
        )}
      </div>

      <div className="border-t border-white/[0.06] px-5 py-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold">Autoplay</div>
          <div className="text-[11.5px] text-white/50 truncate">Learns from what you finish and skip</div>
        </div>
        <button
          role="switch"
          aria-checked={autoplay}
          onClick={toggleAutoplay}
          className={cn(
            "relative h-6 w-11 shrink-0 rounded-full transition-colors",
            autoplay ? "bg-brand" : "bg-white/15",
          )}
          aria-label="Autoplay"
        >
          <span
            className={cn(
              "absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform",
              autoplay && "translate-x-5",
            )}
          />
        </button>
      </div>
    </div>
  );
}

function Section({
  title,
  icon,
  action,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="py-2">
      <div className="flex items-center justify-between px-2 mb-1.5">
        <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-white/45 font-bold">
          {icon}
          {title}
        </div>
        {action}
      </div>
      <div className="flex flex-col">{children}</div>
    </div>
  );
}

function NowPlayingRow({ song }: { song: Song }) {
  const isPlaying = usePlayer((s) => s.isPlaying);
  return (
    <div className="flex items-center gap-3 p-2 rounded-xl bg-white/[0.07]">
      <div className="relative">
        <Cover src={song.imageLow || song.image} className="h-12 w-12" rounded="rounded-md" />
        {isPlaying && (
          <div className="absolute inset-0 rounded-md bg-black/45 grid place-items-center">
            <span className="equalizer">
              <span />
              <span />
              <span />
              <span />
            </span>
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-accent truncate">{song.name}</div>
        <div className="text-xs text-white/60 truncate mt-0.5">{song.primaryArtists}</div>
      </div>
    </div>
  );
}

function ReorderableList({
  items,
  onMove,
  onJump,
  onRemove,
  showReason,
}: {
  items: { song: Song; absoluteIndex: number }[];
  onMove: (from: number, to: number) => void;
  onJump: (queueIndex: number) => void;
  onRemove: (queueIndex: number) => void;
  showReason?: boolean;
}) {
  const [dragging, setDragging] = React.useState<number | null>(null);
  const [target, setTarget] = React.useState<number | null>(null);

  return (
    <>
      {items.map(({ song, absoluteIndex }) => (
        <div
          key={`${song.id}-${absoluteIndex}`}
          draggable
          onDragStart={(e) => {
            setDragging(absoluteIndex);
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", String(absoluteIndex)); // Firefox needs data
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            setTarget(absoluteIndex);
          }}
          onDragLeave={() => setTarget((t) => (t === absoluteIndex ? null : t))}
          onDrop={(e) => {
            e.preventDefault();
            if (dragging !== null && dragging !== absoluteIndex) onMove(dragging, absoluteIndex);
            setDragging(null);
            setTarget(null);
          }}
          onDragEnd={() => {
            setDragging(null);
            setTarget(null);
          }}
          onClick={(e) => {
            if (!(e.target as HTMLElement).closest("button")) onJump(absoluteIndex);
          }}
          className={cn(
            "group flex items-center gap-2.5 p-1.5 pr-2 rounded-xl hover:bg-white/[0.06] cursor-pointer transition-all",
            dragging === absoluteIndex && "opacity-40",
            target === absoluteIndex && dragging !== absoluteIndex && "ring-1 ring-accent/60 bg-accent/10",
          )}
        >
          {/* Drag and drop needs a mouse; the handle would do nothing on a phone. */}
          <div className="h-8 w-4 grid touch:hidden place-items-center text-white/25 group-hover:text-white/55 cursor-grab active:cursor-grabbing">
            <GripVertical className="h-4 w-4" />
          </div>
          <Cover src={song.imageLow || song.image} className="h-11 w-11" rounded="rounded-md" />
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-medium truncate">{song.name}</div>
            <div className="text-[12px] text-white/55 truncate">{song.primaryArtists}</div>
            {showReason && song.reason && (
              <div className="text-[11px] text-accent/85 truncate mt-0.5">{song.reason}</div>
            )}
          </div>
          <div className="text-[11.5px] text-white/45 tabular-nums shrink-0 group-hover:hidden touch:hidden">
            {song.duration ? formatTime(song.duration) : ""}
          </div>
          <button
            onClick={() => onRemove(absoluteIndex)}
            className="h-7 w-7 touch:h-9 touch:w-9 hidden group-hover:grid touch:grid place-items-center rounded-full hover:bg-white/10 text-white/60 shrink-0"
            aria-label={`Remove ${song.name} from queue`}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </>
  );
}
