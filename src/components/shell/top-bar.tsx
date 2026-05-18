"use client";
import * as React from "react";
import { useRouter, usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ProfileMenu } from "@/components/shell/profile-menu";

export function TopBar() {
  const router = useRouter();
  const pathname = usePathname();
  const isSearch = pathname.startsWith("/search");
  const [q, setQ] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);

  // sync query from URL on mount/route change
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    setQ(params.get("q") ?? "");
  }, [pathname]);

  // Debounced navigation while typing
  React.useEffect(() => {
    if (!isSearch) return;
    const id = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      router.replace(`/search${params.toString() ? `?${params.toString()}` : ""}`);
    }, 250);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, isSearch]);

  return (
    <div className="sticky top-0 z-30 flex items-center gap-3 px-4 py-3 glass rounded-b-2xl mx-3 mt-3">
      <div className="flex items-center gap-1">
        <button
          onClick={() => router.back()}
          className="h-9 w-9 grid place-items-center rounded-full bg-black/40 hover:bg-black/60 text-white"
          aria-label="Back"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          onClick={() => router.forward()}
          className="h-9 w-9 grid place-items-center rounded-full bg-black/40 hover:bg-black/60 text-white"
          aria-label="Forward"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div
        className={cn(
          "flex items-center gap-2 max-w-[480px] flex-1 rounded-full bg-white/8 border border-white/10 transition-all",
          "focus-within:bg-white/12 focus-within:border-[var(--color-accent)]/40",
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icons/search.png"
          alt=""
          width={16}
          height={16}
          className="ml-3.5 opacity-70"
          draggable={false}
        />
        <input
          ref={inputRef}
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => {
            if (!isSearch) router.push("/search");
          }}
          placeholder="Search songs, albums, artists, playlists…"
          className="bg-transparent border-0 outline-none flex-1 py-2 text-sm placeholder:text-[var(--color-text-muted)]"
        />
        {q && (
          <button
            onClick={() => {
              setQ("");
              inputRef.current?.focus();
            }}
            className="h-7 w-7 grid place-items-center rounded-full hover:bg-white/10 mr-1 text-[var(--color-text-muted)]"
            aria-label="Clear"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="ml-auto flex items-center gap-3">
        <div className="hidden md:flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
          <span className="hidden xl:inline">Press</span>
          <kbd className="px-1.5 py-0.5 rounded bg-white/10 border border-white/12">Space</kbd>
          <span className="hidden xl:inline">to play/pause</span>
        </div>
        {/* Compact profile button — only on mobile/tablet (sidebar carries it on desktop). */}
        <div className="lg:hidden">
          <ProfileMenu compact />
        </div>
      </div>
    </div>
  );
}
