"use client";
import * as React from "react";

export type Rgb = [number, number, number];

/** Fallback when there is no artwork, or it can't be read. Brand violet. */
export const DEFAULT_AMBIENT: Rgb = [124, 92, 255];

const cache = new Map<string, Rgb>();

function rgbToHsl([r, g, b]: Rgb): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  if (s === 0) return [l * 255, l * 255, l * 255].map(Math.round) as Rgb;
  const hue = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue(p, q, h + 1 / 3), hue(p, q, h), hue(p, q, h - 1 / 3)].map((v) =>
    Math.round(v * 255),
  ) as Rgb;
}

/**
 * The colour a cover "feels" like: an average that favours saturated,
 * mid-brightness pixels (so a white border or black background doesn't win),
 * then nudged to a lightness that glows nicely on a near-black UI.
 */
export async function extractColor(src: string): Promise<Rgb> {
  const hit = cache.get(src);
  if (hit) return hit;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.decoding = "async";
  img.src = src;
  await img.decode();

  const size = 28;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return DEFAULT_AMBIENT;
  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  let r = 0;
  let g = 0;
  let b = 0;
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    const px: Rgb = [data[i], data[i + 1], data[i + 2]];
    const [, s, l] = rgbToHsl(px);
    const weight = 0.05 + s * s * (1 - Math.abs(l - 0.5) * 1.6);
    if (weight <= 0) continue;
    r += px[0] * weight;
    g += px[1] * weight;
    b += px[2] * weight;
    total += weight;
  }
  if (!total) return DEFAULT_AMBIENT;
  const [h, s, l] = rgbToHsl([r / total, g / total, b / total]);
  const out = hslToRgb(h, Math.min(0.85, Math.max(0.35, s * 1.25)), Math.min(0.62, Math.max(0.45, l)));
  cache.set(src, out);
  return out;
}

/** Dominant colour of an image, or the brand default while loading / on failure. */
export function useImageColor(src: string | undefined): Rgb {
  const [color, setColor] = React.useState<Rgb>(() => (src && cache.get(src)) || DEFAULT_AMBIENT);
  React.useEffect(() => {
    if (!src) {
      setColor(DEFAULT_AMBIENT);
      return;
    }
    let cancelled = false;
    extractColor(src)
      .then((c) => !cancelled && setColor(c))
      .catch(() => !cancelled && setColor(DEFAULT_AMBIENT));
    return () => {
      cancelled = true;
    };
  }, [src]);
  return color;
}

export const rgb = ([r, g, b]: Rgb, alpha = 1) => `rgb(${r} ${g} ${b} / ${alpha})`;
