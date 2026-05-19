"use client";
import * as React from "react";
import { Check, Copy, Instagram, Link2, MessageCircle, Share2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { Song } from "@/lib/types";

// Snapchat doesn't ship in lucide; inline SVG keeps the bundle tiny.
function SnapchatIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12 2c4 0 5.2 2.7 5.4 5.9.1.7.1 1.4.1 2.1 0 .3.2.4.5.4.4 0 .8-.2 1.2-.2.5 0 1.1.2 1.1.7 0 .8-1.6 1-2.5 1.3-.2.1-.3.3-.2.6.7 1.7 2.2 3.4 4 4.1.3.1.4.4.3.6-.4 1-2.4 1.1-3.4 1.4-.2.1-.3.3-.4.7-.1.4-.1.9-.7 1.1-.3.1-.7 0-1.1-.1-.7-.1-1.4-.3-2.1.1-.5.3-1 .7-1.6 1.1-.6.5-1.4.9-2.3.9s-1.7-.4-2.3-.9c-.6-.4-1.1-.8-1.6-1.1-.7-.4-1.4-.2-2.1-.1-.4.1-.8.2-1.1.1-.6-.2-.6-.7-.7-1.1-.1-.4-.2-.6-.4-.7-1-.3-3-.4-3.4-1.4-.1-.2 0-.5.3-.6 1.8-.7 3.3-2.4 4-4.1.1-.3 0-.5-.2-.6-.9-.3-2.5-.5-2.5-1.3 0-.5.6-.7 1.1-.7.4 0 .8.2 1.2.2.3 0 .5-.1.5-.4 0-.7 0-1.4.1-2.1.2-3.2 1.4-5.9 5.4-5.9z" />
    </svg>
  );
}

function buildMessage(song: Song): string {
  return `🎵 ${song.name} — ${song.primaryArtists}`;
}

function shareUrl(song: Song): string {
  // Prefer JioSaavn perma_url since it works for any recipient and has a
  // proper og: preview card. Fall back to our app (works only if deployed).
  return song.url || (typeof window !== "undefined" ? `${window.location.origin}${song.album?.id ? `/album/${song.album.id}` : "/"}` : "");
}

export function ShareDialog({
  song,
  open,
  onOpenChange,
}: {
  song: Song;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [copied, setCopied] = React.useState<"link" | "text" | null>(null);
  const [canNativeShare, setCanNativeShare] = React.useState(false);

  React.useEffect(() => {
    setCanNativeShare(
      typeof navigator !== "undefined" && typeof navigator.share === "function",
    );
  }, []);

  const message = buildMessage(song);
  const link = shareUrl(song);
  const fullText = `${message}\n${link}`;

  const copy = async (what: "link" | "text") => {
    try {
      await navigator.clipboard.writeText(what === "link" ? link : fullText);
      setCopied(what);
      setTimeout(() => setCopied(null), 1800);
    } catch {}
  };

  const openWhatsApp = () => {
    // Opens WhatsApp with the message pre-filled. On mobile this launches the
    // native app; on desktop it goes to WhatsApp Web.
    window.open(
      `https://wa.me/?text=${encodeURIComponent(fullText)}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  const openInstagram = () => {
    // Instagram has no web share API; copy the text first so user can paste,
    // then open Instagram (Direct on desktop, app on mobile via the deep link).
    void copy("text");
    window.open(
      "https://www.instagram.com/direct/inbox/",
      "_blank",
      "noopener,noreferrer",
    );
  };

  const openSnapchat = async () => {
    // Snapchat has NO web API for composing a snap (Creative Kit is native-
    // SDK only). Best we can do is copy the link + open Snapchat. The user
    // pastes it into a snap caption manually. The "Share via phone" button
    // above is the only way to actually attach a song to a real Snap.
    await copy("text");
    window.open(
      "https://www.snapchat.com/",
      "_blank",
      "noopener,noreferrer",
    );
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ title: song.name, text: message, url: link });
    } catch {
      // user dismissed or unsupported — fall back silently
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogTitle className="text-base font-semibold mb-1">Share song</DialogTitle>

        {/* Song preview card */}
        <div className="surface-card flex items-center gap-3 p-3 mb-5 mt-3">
          <div className="h-14 w-14 rounded-lg overflow-hidden bg-white/5 shrink-0 shadow-[0_4px_12px_-2px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.1)]">
            {song.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={song.image} alt="" className="w-full h-full object-cover" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold line-clamp-1">{song.name}</div>
            <div className="text-xs text-text-muted line-clamp-1 mt-0.5">
              {song.primaryArtists}
            </div>
          </div>
        </div>

        {/* Native share — the ONLY path to Status / Story / Snap. Phone share
            sheet opens those compose screens directly when those apps are
            installed. Hidden on desktop where navigator.share is unavailable. */}
        {canNativeShare && (
          <button
            onClick={nativeShare}
            className="btn-3d w-full flex items-center justify-center gap-2 h-11 rounded-xl bg-linear-to-r from-accent to-accent-2 text-white font-semibold text-sm mb-2"
          >
            <Share2 className="h-4 w-4" />
            Share to Status · Story · Snap
          </button>
        )}
        {canNativeShare && (
          <p className="text-[11px] text-text-muted text-center mb-4">
            Pick WhatsApp Status, Instagram Story, or Snapchat from the share sheet.
          </p>
        )}

        {/* Platform tiles (best-effort web shortcuts — chat / DM only) */}
        <div className="grid grid-cols-3 gap-2 mb-2">
          <ShareTile
            onClick={openWhatsApp}
            label="WhatsApp"
            sublabel="chat"
            color="bg-[#25D366]"
            icon={<MessageCircle className="h-5 w-5" />}
          />
          <ShareTile
            onClick={openInstagram}
            label="Instagram"
            sublabel="copies link"
            color="bg-linear-to-tr from-[#FEDA77] via-[#F58529] via-50% to-[#DD2A7B]"
            icon={<Instagram className="h-5 w-5" />}
          />
          <ShareTile
            onClick={openSnapchat}
            label="Snapchat"
            sublabel="copies link"
            color="bg-[#FFFC00] text-black"
            icon={<SnapchatIcon className="h-5 w-5" />}
          />
        </div>
        <p className="text-[10px] text-text-dim text-center mb-4 leading-relaxed">
          Web can&apos;t post directly to Stories/Snaps. WhatsApp opens a chat;
          Instagram/Snapchat copy the link — paste it in the app.
        </p>

        {/* Copy buttons */}
        <div className="flex gap-2">
          <button
            onClick={() => copy("link")}
            className="flex-1 flex items-center justify-center gap-2 h-10 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-sm text-text-muted hover:text-white transition-colors"
          >
            {copied === "link" ? (
              <Check className="h-4 w-4 text-emerald-400" />
            ) : (
              <Link2 className="h-4 w-4" />
            )}
            {copied === "link" ? "Copied!" : "Copy link"}
          </button>
          <button
            onClick={() => copy("text")}
            className="flex-1 flex items-center justify-center gap-2 h-10 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-sm text-text-muted hover:text-white transition-colors"
          >
            {copied === "text" ? (
              <Check className="h-4 w-4 text-emerald-400" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            {copied === "text" ? "Copied!" : "Copy text"}
          </button>
        </div>

        {!canNativeShare && (
          <p className="text-[11px] text-text-dim mt-4 leading-relaxed">
            <strong className="text-text-muted">Tip:</strong> open this on your
            phone for the full share sheet with Status / Story / Snap options.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ShareTile({
  onClick,
  label,
  sublabel,
  color,
  icon,
}: {
  onClick: () => void;
  label: string;
  sublabel?: string;
  color: string;
  icon: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className="group flex flex-col items-center justify-center gap-1.5 py-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition-all hover:-translate-y-0.5"
    >
      <span
        className={cn(
          "h-10 w-10 grid place-items-center rounded-full text-white shadow-[0_4px_12px_-2px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.2)]",
          color,
        )}
      >
        {icon}
      </span>
      <span className="text-[11px] font-medium text-text-muted group-hover:text-white">
        {label}
      </span>
      {sublabel && <span className="text-[9px] text-text-dim">{sublabel}</span>}
    </button>
  );
}

// Convenience wrapper: an icon-button that opens the dialog. Drop this anywhere
// you'd previously have written `<Share2 />` ad-hoc.
export function ShareButton({
  song,
  className,
  size = "md",
}: {
  song: Song;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const [open, setOpen] = React.useState(false);
  const dims = {
    sm: { btn: "h-8 w-8", icon: "h-4 w-4" },
    md: { btn: "h-10 w-10", icon: "h-5 w-5" },
    lg: { btn: "h-12 w-12", icon: "h-5 w-5" },
  }[size];

  return (
    <>
      <button
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          setOpen(true);
        }}
        className={cn(
          "grid place-items-center rounded-full hover:bg-white/10 text-text-muted hover:text-white transition-colors",
          dims.btn,
          className,
        )}
        aria-label="Share"
        title="Share"
      >
        <Share2 className={dims.icon} />
      </button>
      <ShareDialog song={song} open={open} onOpenChange={setOpen} />
    </>
  );
}
