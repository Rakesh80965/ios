import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function formatPlays(n: number | string | undefined): string {
  const v = typeof n === "string" ? parseInt(n, 10) : n ?? 0;
  if (!v) return "";
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return v.toString();
}

const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&quot;": '"',
  "&#039;": "'",
  "&apos;": "'",
  "&lt;": "<",
  "&gt;": ">",
  "&nbsp;": " ",
};

export function decodeHtml(s: string | undefined | null): string {
  if (!s) return "";
  return s.replace(/&(?:amp|quot|#039|apos|lt|gt|nbsp);/g, (m) => HTML_ENTITIES[m] ?? m);
}

export function upscaleImage(url: string | undefined | null): string {
  if (!url) return "";
  return url
    .replace("150x150", "500x500")
    .replace("50x50", "500x500")
    .replace("http://", "https://");
}
