"use client";
import * as React from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search, X, ArrowUpLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { ProfileMenu } from "@/components/shell/profile-menu";
import { Brand } from "@/components/shell/brand";

/**
 * Reports ?q= whenever it changes. Separate and inside <Suspense> because
 * useSearchParams would otherwise stop pages from being prerendered.
 */
function QuerySync({ onQuery }: { onQuery: (q: string) => void }) {
  const query = useSearchParams().get("q") ?? "";
  React.useEffect(() => onQuery(query), [query, onQuery]);
  return null;
}

/**
 * Sticky top bar inside the main scroll area. Transparent over page headers,
 * frosted once the page scrolls. Hosts the search box, which offers YouTube
 * Music's search-as-you-type completions.
 */
export function TopBar() {
  const router = useRouter();
  const pathname = usePathname();
  const isSearch = pathname.startsWith("/search");
  const [q, setQ] = React.useState("");
  const [scrolled, setScrolled] = React.useState(false);
  // The query this box itself last put in the URL. Hearing about it again must
  // not overwrite what has been typed since.
  const sentRef = React.useRef<string | null>(null);
  const syncQuery = React.useCallback((query: string) => {
    if (query !== sentRef.current) setQ(query);
    sentRef.current = null;
  }, []);

  // Frost the bar once the main panel scrolls.
  React.useEffect(() => {
    const scroller = document.getElementById("main-scroll");
    if (!scroller) return;
    const onScroll = () => setScrolled(scroller.scrollTop > 12);
    onScroll();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, []);

  // New page → back to the top.
  React.useEffect(() => {
    document.getElementById("main-scroll")?.scrollTo({ top: 0 });
  }, [pathname]);

  // Live results while typing on the search page.
  React.useEffect(() => {
    if (!isSearch) return;
    const id = window.setTimeout(() => {
      const current = new URLSearchParams(window.location.search).get("q") ?? "";
      if (current === q) return;
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      sentRef.current = q;
      router.replace(`/search${params.toString() ? `?${params}` : ""}`, { scroll: false });
    }, 280);
    return () => window.clearTimeout(id);
  }, [q, isSearch, router]);

  return (
    <div
      className={cn(
        "sticky top-0 z-30 flex items-center gap-3 px-4 lg:px-8 h-16 transition-[background,box-shadow,backdrop-filter] duration-300",
        scrolled
          ? "bg-[#0b0b12]/75 backdrop-blur-2xl shadow-[0_1px_0_rgba(255,255,255,0.05)]"
          : "bg-transparent",
      )}
    >
      {/* Keeps the box in step with links and back/forward. */}
      <React.Suspense fallback={null}>
        <QuerySync onQuery={syncQuery} />
      </React.Suspense>
      <div className="hidden lg:flex items-center gap-1.5">
        <button
          onClick={() => router.back()}
          className="h-8 w-8 grid place-items-center rounded-full bg-black/40 hover:bg-black/60 text-white/90 transition-colors"
          aria-label="Back"
        >
          <ChevronLeft className="h-[18px] w-[18px]" />
        </button>
        <button
          onClick={() => router.forward()}
          className="h-8 w-8 grid place-items-center rounded-full bg-black/40 hover:bg-black/60 text-white/90 transition-colors"
          aria-label="Forward"
        >
          <ChevronRight className="h-[18px] w-[18px]" />
        </button>
      </div>

      {/* Mobile: logo on every page except search, where the box takes the row. */}
      {!isSearch && <Brand className="lg:hidden" compact />}

      <SearchBox
        q={q}
        setQ={setQ}
        isSearch={isSearch}
        className={cn(isSearch ? "flex" : "hidden lg:flex")}
        onSubmit={(value) => router.push(`/search?q=${encodeURIComponent(value)}`)}
      />

      <div className="ml-auto flex items-center gap-2">
        {!isSearch && (
          <Link
            href="/search"
            className="lg:hidden h-10 w-10 grid place-items-center rounded-full bg-white/8 text-white"
            aria-label="Search"
          >
            <Search className="h-[18px] w-[18px]" />
          </Link>
        )}
        <div className="lg:hidden">
          <ProfileMenu compact />
        </div>
      </div>
    </div>
  );
}

function SearchBox({
  q,
  setQ,
  isSearch,
  className,
  onSubmit,
}: {
  q: string;
  setQ: (v: string) => void;
  isSearch: boolean;
  className?: string;
  onSubmit: (value: string) => void;
}) {
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [focused, setFocused] = React.useState(false);
  // Suggestions only while the listener is actually typing — never just
  // because the page loaded with ?q= — so they don't cover the results.
  const [typing, setTyping] = React.useState(false);
  const [suggestions, setSuggestions] = React.useState<string[]>([]);
  const [active, setActive] = React.useState(-1);

  // Focus the box when landing on /search with nothing typed yet.
  React.useEffect(() => {
    if (isSearch && !q && window.matchMedia("(hover: hover)").matches) inputRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSearch]);

  // "/" focuses search from anywhere, like most music apps.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA") {
        e.preventDefault();
        if (!isSearch) router.push("/search");
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isSearch, router]);

  // Search-as-you-type completions from YouTube Music.
  React.useEffect(() => {
    const query = q.trim();
    if (!focused || !typing || query.length < 2) {
      setSuggestions([]);
      return;
    }
    const ctrl = new AbortController();
    const id = window.setTimeout(() => {
      fetch(`/api/ytmusic/suggest?q=${encodeURIComponent(query)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : { suggestions: [] }))
        .then((d: { suggestions?: string[] }) => {
          setSuggestions(d.suggestions ?? []);
          setActive(-1);
        })
        .catch(() => {});
    }, 160);
    return () => {
      window.clearTimeout(id);
      ctrl.abort();
    };
  }, [q, focused, typing]);

  const choose = (value: string) => {
    setQ(value);
    setTyping(false);
    setSuggestions([]);
    inputRef.current?.blur();
    onSubmit(value);
  };

  const open = focused && typing && suggestions.length > 0;

  // Scrolling the results, or pressing anywhere outside the box, means the
  // listener is done with suggestions: get them out of the way.
  const boxRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const close = () => setTyping(false);
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) close();
    };
    const scroller = document.getElementById("main-scroll");
    scroller?.addEventListener("scroll", close, { passive: true });
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      scroller?.removeEventListener("scroll", close);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, [open]);

  return (
    <div ref={boxRef} className={cn("relative flex-1 min-w-0 max-w-[520px]", className)}>
      <div
        className={cn(
          "flex w-full items-center gap-2 rounded-full bg-white/[0.07] border border-white/[0.08] transition-all h-11",
          "focus-within:bg-white/[0.1] focus-within:border-white/20 focus-within:shadow-[0_0_0_4px_rgba(139,108,255,0.15)]",
          open && "rounded-b-none rounded-t-[22px]",
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/search.png" alt="" width={16} height={16} className="ml-4 opacity-70" draggable={false} />
        <input
          ref={inputRef}
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setTyping(true);
          }}
          onFocus={() => {
            setFocused(true);
            if (!isSearch) router.push("/search");
          }}
          onBlur={() =>
            window.setTimeout(() => {
              setFocused(false);
              setTyping(false);
            }, 120)
          }
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && suggestions.length) {
              e.preventDefault();
              setActive((i) => (i + 1) % suggestions.length);
            } else if (e.key === "ArrowUp" && suggestions.length) {
              e.preventDefault();
              setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
            } else if (e.key === "Enter") {
              const value = active >= 0 ? suggestions[active] : q.trim();
              if (value) choose(value);
            } else if (e.key === "Escape") {
              setTyping(false);
              setSuggestions([]);
            }
          }}
          placeholder="What do you want to listen to?"
          aria-label="Search"
          aria-expanded={open}
          aria-autocomplete="list"
          className="bg-transparent border-0 outline-none flex-1 min-w-0 text-[14px] placeholder:text-text-dim [&::-webkit-search-cancel-button]:hidden"
        />
        {q ? (
          <button
            onClick={() => {
              setQ("");
              inputRef.current?.focus();
            }}
            className="h-8 w-8 grid place-items-center rounded-full hover:bg-white/10 mr-1.5 text-text-muted"
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <kbd className="hidden lg:grid mr-3 h-6 min-w-6 place-items-center rounded-md border border-white/12 bg-white/5 px-1.5 text-[11px] text-text-dim">
            /
          </kbd>
        )}
      </div>

      {open && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 top-full z-40 overflow-hidden rounded-b-[22px] border border-t-0 border-white/20 bg-[#14141e]/95 backdrop-blur-2xl py-1.5 shadow-2xl"
        >
          {suggestions.map((s, i) => (
            <li key={s} role="option" aria-selected={i === active}>
              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(s)}
                className={cn(
                  "group flex w-full items-center gap-3 px-4 py-2 text-left text-sm transition-colors",
                  i === active ? "bg-white/10" : "hover:bg-white/[0.06]",
                )}
              >
                <Search className="h-4 w-4 text-text-dim shrink-0" />
                <span className="flex-1 truncate">
                  <Highlight text={s} query={q} />
                </span>
                <ArrowUpLeft
                  className="h-4 w-4 text-text-dim opacity-0 group-hover:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    setQ(s);
                    inputRef.current?.focus();
                  }}
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Bold the part of a suggestion the listener hasn't typed yet. */
function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase();
  if (q && text.toLowerCase().startsWith(q)) {
    return (
      <>
        <span className="text-text-muted">{text.slice(0, q.length)}</span>
        <span className="font-semibold text-white">{text.slice(q.length)}</span>
      </>
    );
  }
  return <span className="text-white">{text}</span>;
}
