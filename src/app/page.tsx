import { selfOrigin } from "@/lib/self-origin";
import type { HomeData } from "@/lib/types";
import { HomeClient } from "@/components/home/home-client";

/**
 * Charts for the default languages are rendered on the server so Home paints
 * with content. Everything personal (quick picks, mixes, top artists, the
 * listener's own chart languages) is filled in on the client from localStorage.
 */
async function getHome(): Promise<HomeData | null> {
  try {
    const res = await fetch(`${await selfOrigin()}/api/home?langs=hindi,english`, {
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as HomeData;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const data = await getHome();
  return <HomeClient initial={data} />;
}
