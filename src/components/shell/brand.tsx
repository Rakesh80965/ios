import Link from "next/link";
import { cn } from "@/lib/utils";

/** Logo mark: a stylised waveform in the brand gradient. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <div className={cn("relative grid place-items-center rounded-xl bg-brand accent-glow", className)}>
      <svg viewBox="0 0 24 24" className="h-[55%] w-[55%]" fill="none" aria-hidden>
        <path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export function Brand({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <Link href="/" className={cn("group flex items-center gap-2.5", className)} aria-label="Sara Songs — home">
      <BrandMark className="h-9 w-9 transition-transform duration-500 group-hover:rotate-[8deg]" />
      {!compact && (
        <div className="leading-none">
          <div className="font-hindi text-[17px] font-extrabold tracking-tight" lang="hi">
            सारा सॉन्ग्स
          </div>
          <div className="mt-1 text-[9.5px] font-semibold uppercase tracking-[0.22em] text-text-dim">
            Sara Songs
          </div>
        </div>
      )}
    </Link>
  );
}
