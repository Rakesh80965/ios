"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

export function PlaylistNameDialog({
  open,
  onOpenChange,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (name: string) => void;
}) {
  const [name, setName] = React.useState("");

  React.useEffect(() => {
    if (open) setName("");
  }, [open]);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreate(trimmed);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle className="text-xl font-bold mb-1">New playlist</DialogTitle>
        <DialogDescription className="text-sm text-text-muted mb-5">
          Give your playlist a name.
        </DialogDescription>
        <form onSubmit={submit} className="space-y-4">
          <input
            autoFocus
            autoComplete="off"
            aria-label="Playlist name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Playlist name"
            className="w-full h-11 px-4 rounded-lg bg-white/8 border border-white/10 focus:border-accent/50 focus:outline-none text-sm placeholder:text-text-dim"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" disabled={!name.trim()}>
              Create playlist
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
