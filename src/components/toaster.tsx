"use client";
import { AlertCircle, X } from "lucide-react";
import { useToasts } from "@/store/toast";
import { cn } from "@/lib/utils";

/** Bottom-centre toast stack, sitting just above the mini player. */
export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  if (!toasts.length) return null;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-[calc(142px+max(env(safe-area-inset-bottom),6px))] lg:bottom-[104px] z-[60] flex flex-col items-center gap-2 px-4"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            "pointer-events-auto animate-toast-in flex items-center gap-3 max-w-md rounded-full pl-4 pr-1.5 py-1.5 text-sm shadow-2xl",
            "bg-white text-black",
            t.tone === "error" && "bg-[#2a1218] text-[#ffd5db] ring-1 ring-danger/40",
          )}
        >
          {t.tone === "error" && <AlertCircle className="h-4 w-4 shrink-0 text-danger" />}
          <span className="line-clamp-2 py-1">{t.message}</span>
          {t.action && (
            <button
              onClick={() => {
                t.action?.run();
                dismiss(t.id);
              }}
              className="shrink-0 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide hover:bg-black/10"
            >
              {t.action.label}
            </button>
          )}
          <button
            onClick={() => dismiss(t.id)}
            className="shrink-0 h-7 w-7 grid place-items-center rounded-full hover:bg-black/10"
            aria-label="Dismiss"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
