"use client";
import * as React from "react";
import { AlertTriangle, Check, Copy, X } from "lucide-react";
import { usePlaybackIssue } from "@/store/playback-issue";

/** Copy without assuming the async clipboard API exists (embedded browsers often lack it). */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const el = document.createElement("textarea");
      el.value = text;
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand("copy");
      el.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/**
 * A strip across the top of the app that says, in plain words, why no music is
 * coming out — instead of the player skipping from song to song in silence.
 */
export function PlaybackNotice() {
  const issue = usePlaybackIssue((s) => s.issue);
  const song = usePlaybackIssue((s) => s.song);
  const hint = usePlaybackIssue((s) => s.hint);
  const dismissed = usePlaybackIssue((s) => s.dismissed);
  const dismiss = usePlaybackIssue((s) => s.dismiss);
  const [copied, setCopied] = React.useState(false);

  // `issue` is only ever set in the browser, after mount — never during the server render.
  if (!issue || dismissed) return null;
  const origin = window.location.origin;

  return (
    <div
      role="alert"
      data-playback-notice={issue}
      className="shrink-0 flex items-start gap-3 px-4 py-2.5 text-sm leading-snug bg-[#2a1218] text-[#ffd5db] border-b border-danger/40"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
      {issue === "no-aac" ? (
        <p className="flex-1 min-w-0">
          <strong className="font-semibold text-white">This browser can&apos;t play the music.</strong>{" "}
          <span className="hidden sm:inline">
            It has no AAC audio decoder, which every song here needs — VS Code&apos;s built-in browser is one of
            these.{" "}
          </span>
          Open the app in Chrome, Edge or Brave instead:{" "}
          <a href={origin} target="_blank" rel="noreferrer" className="font-medium text-white underline">
            {origin}
          </a>
        </p>
      ) : (
        <p className="flex-1 min-w-0">
          <strong className="font-semibold text-white">Playback stopped.</strong>{" "}
          {`Several songs in a row couldn't be played${song ? ` — the last was “${song}”` : ""}. `}
          {hint || "Check your internet connection, then press play to try again."}
        </p>
      )}
      {issue === "no-aac" && (
        <button
          onClick={async () => {
            if (await copyText(origin)) {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2000);
            }
          }}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white hover:bg-white/20"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy link"}
        </button>
      )}
      <button
        onClick={dismiss}
        aria-label="Dismiss"
        className="shrink-0 grid h-7 w-7 place-items-center rounded-full hover:bg-white/10"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
