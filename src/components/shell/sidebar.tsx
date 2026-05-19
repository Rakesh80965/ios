"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Library, ListMusic, Plus, Search, Sparkles, Heart, Music2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLibrary } from "@/store/library";
import { ProfileMenu } from "@/components/shell/profile-menu";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/search", label: "Search", icon: Search },
  { href: "/library", label: "Your Library", icon: Library },
];

export function Sidebar() {
  const pathname = usePathname();
  const playlists = useLibrary((s) => s.playlists);
  const likedCount = useLibrary((s) => s.likedOrder.length);
  const createPlaylist = useLibrary((s) => s.createPlaylist);

  return (
    <aside className="hidden lg:flex flex-col h-full w-[280px] shrink-0 p-3 gap-3">
      <div className="surface-card p-2">
        <Link
          href="/"
          className="flex items-center gap-2 px-3 py-3 hover:opacity-90 transition-opacity"
        >
          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[var(--color-accent)] to-[var(--color-accent-2)] grid place-items-center accent-glow">
            <Music2 className="h-4 w-4 text-white" />
          </div>
          <span
            className="font-extrabold tracking-tight text-lg leading-none"
            style={{ fontFamily: "var(--font-devanagari), var(--font-geist-sans)" }}
            lang="hi"
          >
            सारा सॉन्ग्स
          </span>
        </Link>
        <nav className="flex flex-col gap-0.5 mt-1">
          {NAV.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors",
                  active
                    ? "bg-white/8 text-white"
                    : "text-[var(--color-text-muted)] hover:text-white hover:bg-white/5",
                )}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="surface-card flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <div className="flex items-center gap-2 text-[var(--color-text-muted)]">
            <ListMusic className="h-5 w-5" />
            <span className="text-sm font-semibold">Your Playlists</span>
          </div>
          <button
            onClick={() => {
              const name = window.prompt("Playlist name?");
              if (name && name.trim()) createPlaylist(name.trim());
            }}
            className="h-7 w-7 grid place-items-center rounded-full hover:bg-white/8 text-[var(--color-text-muted)] hover:text-white"
            aria-label="New playlist"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 px-2 pb-3">
          <Link
            href="/library?tab=liked"
            className={cn(
              "flex items-center gap-3 px-3 py-2 rounded-md hover:bg-white/5",
              pathname.startsWith("/library") && "bg-white/4",
            )}
          >
            <div className="h-10 w-10 rounded-md bg-gradient-to-br from-[var(--color-accent)] to-[var(--color-accent-2)] grid place-items-center">
              <Heart className="h-4 w-4 text-white fill-white" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium">Liked Songs</div>
              <div className="text-xs text-[var(--color-text-muted)]">
                {likedCount} {likedCount === 1 ? "song" : "songs"}
              </div>
            </div>
          </Link>

          {playlists.length === 0 ? (
            <div className="mt-4 px-3 py-6 rounded-md border border-dashed border-white/10 text-center">
              <Sparkles className="h-5 w-5 text-[var(--color-text-muted)] mx-auto mb-2" />
              <div className="text-xs text-[var(--color-text-muted)]">
                Create your first playlist
              </div>
            </div>
          ) : (
            playlists.map((p) => (
              <Link
                key={p.id}
                href={`/library?playlist=${p.id}`}
                className="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-white/5 mt-0.5"
              >
                <div className="h-10 w-10 rounded-md bg-white/5 grid place-items-center">
                  <ListMusic className="h-4 w-4 text-[var(--color-text-muted)]" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{p.name}</div>
                  <div className="text-xs text-[var(--color-text-muted)]">
                    {p.songIds.length} {p.songIds.length === 1 ? "song" : "songs"}
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      </div>

      <div className="surface-card p-2">
        <ProfileMenu />
      </div>
    </aside>
  );
}
