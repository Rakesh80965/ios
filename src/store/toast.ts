"use client";
import { create } from "zustand";

export interface Toast {
  id: number;
  message: string;
  /** Optional single action, e.g. "Undo". */
  action?: { label: string; run: () => void };
  tone?: "default" | "error";
}

interface ToastState {
  toasts: Toast[];
  push: (t: Omit<Toast, "id">, ttlMs?: number) => void;
  dismiss: (id: number) => void;
}

let nextId = 1;

export const useToasts = create<ToastState>()((set, get) => ({
  toasts: [],
  push: (t, ttlMs = 3200) => {
    const id = nextId++;
    // Keep at most three on screen; newest last.
    set({ toasts: [...get().toasts.slice(-2), { ...t, id }] });
    window.setTimeout(() => get().dismiss(id), ttlMs);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

/** Fire-and-forget toast from anywhere (stores, event handlers). */
export function toast(message: string, opts: Omit<Toast, "id" | "message"> = {}, ttlMs?: number) {
  useToasts.getState().push({ message, ...opts }, ttlMs);
}
