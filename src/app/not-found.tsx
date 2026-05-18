import Link from "next/link";
import { Disc3, Home, Search } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center text-center px-6 animate-fade-in">
      <div className="relative mb-8">
        <div className="absolute inset-0 -z-10 blur-3xl bg-linear-to-br from-accent/40 to-accent-2/40 rounded-full" />
        <Disc3 className="h-24 w-24 text-white/90 animate-spin-slow" />
      </div>
      <div className="text-6xl font-extrabold tracking-tight text-gradient mb-2">404</div>
      <h1 className="text-xl font-semibold mb-2">This track has gone offline</h1>
      <p className="text-sm text-text-muted max-w-md mb-8">
        The album, playlist, or page you&apos;re looking for either moved, was a malformed entry
        upstream, or never existed.
      </p>
      <div className="flex items-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-5 h-10 rounded-full bg-white text-black text-sm font-medium hover:bg-white/90"
        >
          <Home className="h-4 w-4" />
          Back to Home
        </Link>
        <Link
          href="/search"
          className="inline-flex items-center gap-2 px-5 h-10 rounded-full border border-white/12 text-sm font-medium hover:bg-white/8"
        >
          <Search className="h-4 w-4" />
          Search
        </Link>
      </div>
    </div>
  );
}
