"use client";
import * as React from "react";
import { selectCurrent, usePlayer } from "@/store/player";
import { rgb, useImageColor } from "@/lib/color";

/**
 * Publishes the current cover's colour as `--ambient` on <html>. The app's
 * backdrop, the mini player glow and the full player all read it, so the whole
 * UI takes on the mood of what's playing. `--ambient` is a registered
 * property (see globals.css), so changes cross-fade.
 */
export function Ambient() {
  const current = usePlayer(selectCurrent);
  const color = useImageColor(current?.imageLow || current?.image);
  React.useEffect(() => {
    document.documentElement.style.setProperty("--ambient", rgb(color));
  }, [color]);
  return null;
}
