import { Music2, Youtube } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SongSource } from "@/lib/types";

/** Small pill showing where a song was scraped from. */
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
  if (s === "youtube") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full bg-red-600/15 border border-red-600/25 px-2 py-0.5 text-[10px] font-medium text-red-300",
          className,
        )}
        title="From YouTube"
      >
        <Youtube className="h-3 w-3" />
        {showLabel && "YouTube"}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/25 px-2 py-0.5 text-[10px] font-medium text-emerald-300",
        className,
      )}
      title="From JioSaavn"
    >
      <Music2 className="h-3 w-3" />
      {showLabel && "JioSaavn"}
    </span>
  );
}
