"use client";
import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function SectionHeader({
  title,
  subtitle,
  eyebrow,
  href,
  action,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  eyebrow?: React.ReactNode;
  href?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-end justify-between gap-4 mb-3", className)}>
      <div className="min-w-0">
        {eyebrow && (
          <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-text-dim mb-1">{eyebrow}</div>
        )}
        <h2 className="text-[22px] sm:text-2xl font-bold tracking-tight truncate">
          {href ? (
            <Link href={href} className="hover:underline underline-offset-4">
              {title}
            </Link>
          ) : (
            title
          )}
        </h2>
        {subtitle && <p className="text-[13px] text-text-muted mt-0.5 truncate">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/**
 * Horizontal, snap-scrolling row with arrow buttons on desktop. Children are
 * laid out as equal-width columns (`itemWidth`).
 */
export function Rail({
  title,
  subtitle,
  eyebrow,
  href,
  action,
  children,
  itemWidth = "clamp(148px, 40vw, 192px)",
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  eyebrow?: React.ReactNode;
  href?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  itemWidth?: string;
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [edges, setEdges] = React.useState({ start: true, end: false });

  const update = React.useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setEdges({
      start: el.scrollLeft < 8,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8,
    });
  }, []);

  React.useEffect(() => {
    update();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [update, children]);

  const scrollBy = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: "smooth" });
  };

  return (
    <section className={cn("mb-10", className)}>
      <SectionHeader
        title={title}
        subtitle={subtitle}
        eyebrow={eyebrow}
        href={href}
        action={
          <div className="flex items-center gap-2 shrink-0">
            {action}
            <div className="hidden md:flex items-center gap-1.5">
              <button
                onClick={() => scrollBy(-1)}
                disabled={edges.start}
                className="h-8 w-8 grid place-items-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-30 disabled:pointer-events-none transition"
                aria-label="Scroll left"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => scrollBy(1)}
                disabled={edges.end}
                className="h-8 w-8 grid place-items-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-30 disabled:pointer-events-none transition"
                aria-label="Scroll right"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        }
      />
      <div
        ref={ref}
        onScroll={update}
        className="rail -mx-2.5"
        style={{ gridAutoColumns: itemWidth }}
      >
        {children}
      </div>
    </section>
  );
}

export function RailSkeleton({ count = 6, round = false }: { count?: number; round?: boolean }) {
  return (
    <section className="mb-10">
      <div className="skeleton h-6 w-48 rounded-md mb-4" />
      <div className="rail" style={{ gridAutoColumns: "clamp(148px, 40vw, 192px)" }}>
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="p-2.5">
            <div className={cn("skeleton aspect-square w-full", round ? "rounded-full" : "rounded-xl")} />
            <div className="skeleton h-3.5 w-4/5 rounded mt-3" />
            <div className="skeleton h-3 w-3/5 rounded mt-2" />
          </div>
        ))}
      </div>
    </section>
  );
}
