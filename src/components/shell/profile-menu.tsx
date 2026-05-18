"use client";
import * as React from "react";
import { LogOut, Pencil, Phone, User } from "lucide-react";
import { useLibrary } from "@/store/library";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : "";
  return (first + last).toUpperCase();
}

export function ProfileMenu({ compact = false }: { compact?: boolean }) {
  const profile = useLibrary((s) => s.profile);
  const signOut = useLibrary((s) => s.signOut);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState(false);

  if (!profile) {
    return (
      <>
        <button
          onClick={() => { setEditing(false); setDialogOpen(true); }}
          className={cn(
            "flex items-center gap-3 px-3 py-2.5 rounded-full bg-white text-black text-sm font-semibold hover:bg-white/90 transition-colors w-full justify-center",
            compact && "h-10 w-10 p-0 justify-center rounded-full",
          )}
          aria-label="Sign in"
        >
          {compact ? <User className="h-4 w-4" /> : "Sign in"}
        </button>
        <SignInDialog open={dialogOpen} onOpenChange={setDialogOpen} editing={false} />
      </>
    );
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className={cn(
              "flex items-center gap-3 px-2 py-1.5 rounded-full bg-white/5 hover:bg-white/10 transition-colors w-full text-left",
              compact && "p-0 w-10 h-10 justify-center",
            )}
            aria-label="Profile menu"
          >
            <div className="h-8 w-8 shrink-0 rounded-full bg-linear-to-br from-accent to-accent-2 text-white font-semibold grid place-items-center text-sm">
              {initials(profile.name || profile.phone)}
            </div>
            {!compact && (
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium truncate">
                  {profile.name || "User"}
                </div>
                <div className="text-[11px] text-text-muted truncate">+{profile.phone}</div>
              </div>
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[220px]">
          <DropdownMenuLabel>Signed in</DropdownMenuLabel>
          <div className="px-3 pb-2">
            <div className="text-sm font-semibold">{profile.name || "User"}</div>
            <div className="text-xs text-text-muted">+{profile.phone}</div>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => { setEditing(true); setDialogOpen(true); }}>
            <Pencil className="h-4 w-4" />
            Edit profile
          </DropdownMenuItem>
          <DropdownMenuItem onClick={signOut} className="text-red-300 focus:bg-red-500/10">
            <LogOut className="h-4 w-4" />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <SignInDialog open={dialogOpen} onOpenChange={setDialogOpen} editing={editing} />
    </>
  );
}

function SignInDialog({
  open,
  onOpenChange,
  editing,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  editing: boolean;
}) {
  const profile = useLibrary((s) => s.profile);
  const signIn = useLibrary((s) => s.signIn);
  const updateProfile = useLibrary((s) => s.updateProfile);

  const [phone, setPhone] = React.useState(profile?.phone ?? "");
  const [name, setName] = React.useState(profile?.name ?? "");
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setPhone(profile?.phone ?? "");
      setName(profile?.name ?? "");
      setError(null);
    }
  }, [open, profile]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.length < 10) {
      setError("Please enter a valid phone number (at least 10 digits).");
      return;
    }
    if (editing && profile) {
      updateProfile({ phone: cleanPhone, name: name.trim() });
    } else {
      signIn(cleanPhone, name.trim());
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle className="text-xl font-bold mb-1">
          {editing ? "Edit your profile" : "Sign in"}
        </DialogTitle>
        <p className="text-sm text-text-muted mb-5">
          {editing
            ? "Update your phone number or display name."
            : "Your details are stored only on this device — no server, no account creation."}
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs uppercase tracking-wider text-text-muted mb-1.5 block">
              Phone number
            </label>
            <div className="relative">
              <Phone className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                autoFocus
                placeholder="e.g. +91 98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full h-11 pl-9 pr-4 rounded-lg bg-white/8 border border-white/10 focus:border-accent/50 focus:outline-none text-sm placeholder:text-text-dim"
              />
            </div>
          </div>
          <div>
            <label className="text-xs uppercase tracking-wider text-text-muted mb-1.5 block">
              Display name (optional)
            </label>
            <div className="relative">
              <User className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
              <input
                type="text"
                autoComplete="name"
                placeholder="What should we call you?"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-11 pl-9 pr-4 rounded-lg bg-white/8 border border-white/10 focus:border-accent/50 focus:outline-none text-sm placeholder:text-text-dim"
              />
            </div>
          </div>
          {error && <div className="text-xs text-red-400">{error}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent">
              {editing ? "Save" : "Sign in"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
