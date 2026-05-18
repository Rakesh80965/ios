"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Library } from "lucide-react";
import { cn } from "@/lib/utils";

interface Item {
  href: string;
  label: string;
  match: (p: string) => boolean;
  render: (active: boolean) => React.ReactNode;
}

const ITEMS: Item[] = [
  {
    href: "/",
    label: "Home",
    match: (p) => p === "/",
    render: (active) => <Home className={cn("h-5 w-5", active && "text-accent")} />,
  },
  {
    href: "/search",
    label: "Search",
    match: (p) => p.startsWith("/search"),
    render: (active) => (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src="/icons/search.png"
        alt=""
        width={20}
        height={20}
        draggable={false}
        className={cn("transition-all", active ? "opacity-100 drop-shadow-[0_0_6px_rgba(168,85,247,0.6)]" : "opacity-80")}
      />
    ),
  },
  {
    href: "/library",
    label: "Library",
    match: (p) => p.startsWith("/library"),
    render: (active) => <Library className={cn("h-5 w-5", active && "text-accent")} />,
  },
];

/** Mobile/tablet bottom tab bar. Hidden on lg+ where the sidebar is shown instead. */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      className="lg:hidden mx-3 mb-3 glass rounded-2xl px-2 py-2 grid grid-cols-3 gap-1"
      aria-label="Primary"
    >
      {ITEMS.map(({ href, label, match, render }) => {
        const active = match(pathname);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-colors",
              active
                ? "text-white bg-white/10"
                : "text-text-muted hover:text-white hover:bg-white/5",
            )}
            aria-current={active ? "page" : undefined}
          >
            {render(active)}
            <span className="text-[10px] font-medium">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
