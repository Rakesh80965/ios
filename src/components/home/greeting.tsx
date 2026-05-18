"use client";
import * as React from "react";

/**
 * Renders the time-of-day greeting using the USER's local clock.
 * Was previously a server-rendered string, which is wrong because the server
 * runs on UTC and bakes in whatever bucket UTC-now falls into — so an Indian
 * user in the afternoon was seeing "Good night" (their UTC was ~6:30 AM but
 * the server build snapped to a single time on cache miss).
 */
export function Greeting() {
  // Hydrate-safe: render an empty string on the first paint, then fill in.
  const [text, setText] = React.useState("");

  React.useEffect(() => {
    const update = () => setText(greetForHour(new Date().getHours()));
    update();
    // Re-tick every 5 min so it crosses boundaries while the tab is open.
    const id = window.setInterval(update, 5 * 60 * 1000);
    return () => window.clearInterval(id);
  }, []);

  // Reserve a non-breaking space so the heading retains its height during SSR.
  return <>{text || " "}</>;
}

function greetForHour(h: number): string {
  if (h < 5) return "Good night";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  if (h < 21) return "Good evening";
  return "Good night";
}
