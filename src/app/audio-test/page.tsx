"use client";
import * as React from "react";

const TESTS = [
  {
    label: "Dhurandhar Title (was reportedly working)",
    direct:
      "https://aac.saavncdn.com/475/d17530d821c3c948ffbbad38a8cd2f08_320.mp4",
  },
  {
    label: "Failing track 033a3a45 @ 320",
    direct:
      "https://aac.saavncdn.com/475/033a3a45636f562154ac3bc0cf712042_320.mp4",
  },
  {
    label: "Failing track 033a3a45 @ 160 (fallback)",
    direct:
      "https://aac.saavncdn.com/475/033a3a45636f562154ac3bc0cf712042_160.mp4",
  },
  {
    label: "Failing track 033a3a45 @ 96",
    direct:
      "https://aac.saavncdn.com/475/033a3a45636f562154ac3bc0cf712042_96.mp4",
  },
];

function Row({ label, direct }: { label: string; direct: string }) {
  const proxied = `/api/stream?url=${encodeURIComponent(direct)}`;
  return (
    <div className="surface-card p-4 space-y-3">
      <div className="text-sm font-semibold">{label}</div>
      <div>
        <div className="text-xs text-text-muted mb-1">Via proxy (/api/stream)</div>
        <audio controls src={proxied} className="w-full" />
      </div>
      <div>
        <div className="text-xs text-text-muted mb-1">Direct CDN (no proxy)</div>
        <audio controls src={direct} className="w-full" />
      </div>
    </div>
  );
}

export default function AudioTest() {
  return (
    <div className="space-y-4 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold mb-1">Audio test harness</h1>
        <p className="text-sm text-text-muted">
          Open browser DevTools → Console, then hit play on each. Tell me which
          ones play and which ones throw an error. This isolates whether the
          issue is the proxy, the CDN, or specific files.
        </p>
      </div>
      {TESTS.map((t) => (
        <Row key={t.direct} {...t} />
      ))}
    </div>
  );
}
