"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Heart, Home, Library, Plus, Search, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLibrary } from "@/store/library";
import { selectCurrent, usePlayer } from "@/store/player";
import { ProfileMenu } from "@/components/shell/profile-menu";
import { Brand } from "@/components/shell/brand";
import { Mosaic } from "@/components/ui/cover";
import { PlaylistNameDialog } from "@/components/playlist-name-dialog";

const NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/search", label: "Search", icon: Search },
  { href: "/library", label: "Your Library", icon: Library },
] as const;

export function Sidebar() {
  return (
    <aside className="hidden lg:flex flex-col h-full w-[264px] shrink-0 gap-2">
      <div className="panel rounded-2xl px-3 pt-4 pb-2">
        <Brand className="px-2 mb-4" />
        <nav className="flex flex-col gap-0.5">
          <NavLinks />
        </nav>
      </div>

      <div className="panel rounded-2xl flex-1 flex flex-col min-h-0">
        <React.Suspense fallback={null}>
          <PlaylistList />
        </React.Suspense>
      </div>

      <div className="panel rounded-2xl p-2 mb-2">
        <ProfileMenu />
      </div>
    </aside>
  );
}

function NavLinks() {
  const pathname = usePathname();
  return (
    <>
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex items-center gap-3.5 px-3 py-2.5 rounded-xl text-[14px] font-semibold transition-colors",
              active ? "text-white bg-white/[0.07]" : "text-text-muted hover:text-white hover:bg-white/[0.04]",
            )}
          >
            {active && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-full bg-brand" />
            )}
            <Icon className={cn("h-[19px] w-[19px]", active && "text-accent")} />
            {label}
          </Link>
        );
      })}
    </>
  );
}

function PlaylistList() {
  const pathname = usePathname();
  const params = useSearchParams();
  const playlists = useLibrary((s) => s.playlists);
  const likedCount = useLibrary((s) => s.likedOrder.length);
  const createPlaylist = useLibrary((s) => s.createPlaylist);
  const [createPlaylistOpen, setCreatePlaylistOpen] = React.useState(false);
  const current = usePlayer(selectCurrent);
  const playingIds = React.useMemo(() => new Set(current ? [current.id] : []), [current]);

  const activePlaylist = pathname.startsWith("/library") ? params.get("playlist") : null;
  const likedActive = pathname.startsWith("/library") && params.get("tab") === "liked";

  return (
    <>
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-text-dim">
          Your collection
        </span>
        <button
          onClick={() => setCreatePlaylistOpen(true)}
          className="h-7 w-7 grid place-items-center rounded-full text-text-muted hover:text-white hover:bg-white/8 transition-colors"
          aria-label="New playlist"
          title="New playlist"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <div className="overflow-y-auto flex-1 px-2 pb-3 scrollbar-none">
        <Link
          href="/library?tab=liked"
          className={cn(
            "flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-white/[0.05] transition-colors",
            likedActive && "bg-white/[0.06]",
          )}
        >
          <div className="h-11 w-11 rounded-lg bg-brand grid place-items-center shrink-0 shadow-lg">
            <Heart className="h-[18px] w-[18px] text-white fill-white" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold">Liked Songs</div>
            <div className="text-xs text-text-muted">
              Playlist · {likedCount} {likedCount === 1 ? "song" : "songs"}
            </div>
          </div>
        </Link>

        {playlists.length === 0 ? (
          <div className="mt-3 mx-1 px-4 py-5 rounded-xl border border-dashed border-white/10 text-center">
            <Sparkles className="h-5 w-5 text-accent mx-auto mb-2" />
            <div className="text-sm font-semibold mb-1">Make your first playlist</div>
            <div className="text-xs text-text-muted">Use the + above, or “Add to playlist” on any song.</div>
          </div>
        ) : (
          playlists.map((p) => {
            const covers = p.songIds.map((id) => p.songs[id]?.image).filter(Boolean) as string[];
            const hasCurrent = p.songIds.some((id) => playingIds.has(id));
            return (
              <Link
                key={p.id}
                href={`/library?playlist=${p.id}`}
                className={cn(
                  "flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-white/[0.05] transition-colors mt-0.5",
                  activePlaylist === p.id && "bg-white/[0.06]",
                )}
              >
                <Mosaic images={covers} className="h-11 w-11" />
                <div className="min-w-0 flex-1">
                  <div className={cn("text-sm font-semibold truncate", hasCurrent && "text-accent")}>
                    {p.name}
                  </div>
                  <div className="text-xs text-text-muted">
                    Playlist · {p.songIds.length} {p.songIds.length === 1 ? "song" : "songs"}
                  </div>
                </div>
              </Link>
            );
          })
        )}
      </div>
      <PlaylistNameDialog
        open={createPlaylistOpen}
        onOpenChange={setCreatePlaylistOpen}
        onCreate={(name) => {
          createPlaylist(name);
        }}
      />
    </>
  );
}
