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
    render: (active) => <Home className={cn("h-[22px] w-[22px]", active && "fill-white/15")} />,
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
        width={21}
        height={21}
        draggable={false}
        className={cn("transition-all", active ? "opacity-100" : "opacity-70")}
      />
    ),
  },
  {
    href: "/library",
    label: "Library",
    match: (p) => p.startsWith("/library"),
    render: (active) => <Library className={cn("h-[22px] w-[22px]", active && "fill-white/15")} />,
  },
];

/** Mobile/tablet tab bar. Hidden on lg+ where the sidebar is shown instead. */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      className="lg:hidden grid grid-cols-3 border-t border-white/[0.06] bg-[#07070b]/90 backdrop-blur-2xl pb-[max(env(safe-area-inset-bottom),6px)] pt-1.5 short:pt-0"
      aria-label="Primary"
    >
      {ITEMS.map(({ href, label, match, render }) => {
        const active = match(pathname);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "relative flex flex-col items-center justify-center gap-1 py-1.5 short:flex-row short:gap-2 transition-colors",
              active ? "text-white" : "text-text-dim hover:text-white",
            )}
            aria-current={active ? "page" : undefined}
          >
            {render(active)}
            <span className="text-[10.5px] font-semibold">{label}</span>
            {active && <span className="absolute top-0 h-[3px] w-8 rounded-full bg-brand" />}
          </Link>
        );
      })}
    </nav>
  );
}
