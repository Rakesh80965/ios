import { Suspense } from "react";
import { LibraryClient } from "./library-client";

export default function LibraryPage() {
  return (
    <Suspense fallback={<div className="text-text-muted text-sm">Loading…</div>}>
      <LibraryClient />
    </Suspense>
  );
}
