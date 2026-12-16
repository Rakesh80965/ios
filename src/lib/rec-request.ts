import type { RecMode, RecRequest, SeedInput, SongSource, TasteProfile } from "@/lib/types";

/**
 * Parse an untrusted JSON body into a RecRequest. Everything is capped so a
 * malformed (or huge) payload can't fan out into hundreds of upstream calls.
 */
export function parseRecRequest(body: unknown): RecRequest {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const str = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : "");
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

  const seeds: SeedInput[] = [];
  for (const raw of Array.isArray(b.seeds) ? b.seeds.slice(0, 8) : []) {
    const s = (raw ?? {}) as Record<string, unknown>;
    const id = str(s.id, 80);
    const name = str(s.name);
    if (!id || !name) continue;
    const source = str(s.source, 12);
    seeds.push({
      id,
      name,
      source: (["jiosaavn", "youtube", "ytmusic"].includes(source) ? source : "jiosaavn") as SongSource,
      primaryArtists: str(s.primaryArtists, 300),
      duration: num(s.duration),
      youtubeId: /^[A-Za-z0-9_-]{6,20}$/.test(str(s.youtubeId, 24)) ? str(s.youtubeId, 24) : undefined,
      language: str(s.language, 24) || undefined,
      weight: num(s.weight) || 0.5,
    });
  }

  const record = (v: unknown, maxKeys: number): Record<string, number> => {
    const out: Record<string, number> = {};
    if (!v || typeof v !== "object") return out;
    for (const [k, val] of Object.entries(v as Record<string, unknown>).slice(0, maxKeys)) {
      if (typeof val === "number" && Number.isFinite(val)) out[k.slice(0, 80).toLowerCase()] = val;
    }
    return out;
  };
  const p = (b.profile ?? {}) as Record<string, unknown>;
  const profile: TasteProfile = {
    artists: record(p.artists, 200),
    languages: record(p.languages, 20),
  };

  const strings = (v: unknown, max: number) =>
    (Array.isArray(v) ? v : [])
      .filter((x): x is string => typeof x === "string")
      .slice(0, max)
      .map((x) => x.slice(0, 120));

  const mode = str(b.mode, 12);
  const preferredLanguages = Array.isArray(b.preferredLanguages)
    ? b.preferredLanguages
        .filter((lang): lang is string => typeof lang === "string")
        .map((lang) => lang.toLowerCase())
        .filter((lang) => ["hindi", "telugu", "english"].includes(lang))
        .slice(0, 3)
    : [];
  return {
    seeds,
    profile,
    preferredLanguages,
    excludeIds: strings(b.excludeIds, 500),
    excludeKeys: strings(b.excludeKeys, 500),
    limit: num(b.limit) || undefined,
    mode: (["radio", "mix", "discover"].includes(mode) ? mode : "radio") as RecMode,
  };
}
