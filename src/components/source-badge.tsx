import { Music2, Youtube } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SongSource } from "@/lib/types";

/** Small pill showing which catalog a song came from. */
export function SourceBadge({
  source,
  className,
  showLabel = true,
}: {
  source: SongSource | undefined;
  className?: string;
  showLabel?: boolean;
}) {
  const s = source ?? "jiosaavn";
  if (s === "youtube" || s === "ytmusic") {
    const label = s === "ytmusic" ? "YT Music" : "YouTube";
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full bg-red-500/15 border border-red-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-red-300",
          className,
        )}
        title={s === "ytmusic" ? "From YouTube Music" : "From YouTube"}
      >
        <Youtube className="h-3 w-3" />
        {showLabel && label}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300",
        className,
      )}
      title="From JioSaavn"
    >
      <Music2 className="h-3 w-3" />
      {showLabel && "JioSaavn"}
    </span>
  );
}
