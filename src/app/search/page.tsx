import { Suspense } from "react";
import { SearchClient } from "./search-client";

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="text-[var(--color-text-muted)] text-sm">Loading…</div>}>
      <SearchClient />
    </Suspense>
  );
}
