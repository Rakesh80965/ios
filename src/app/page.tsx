import { isEmptyHome, loadHome } from "@/lib/catalog";
import type { HomeData } from "@/lib/types";
import { HomeClient } from "@/components/home/home-client";

// Rebuilt in the background at most every 5 minutes, so Home is served from
// cache instead of waiting on JioSaavn for every visitor.
export const revalidate = 300;

/**
 * Charts for the default languages are rendered on the server so Home paints
 * with content. Everything personal (quick picks, mixes, top artists, the
 * listener's own chart languages) is filled in on the client from localStorage.
 *
 * null (JioSaavn unreachable or empty) makes the client fetch /api/home itself,
 * so a failed render never leaves a blank Home behind for the cache lifetime.
 */
async function getHome(): Promise<HomeData | null> {
  try {
    const data = await loadHome();
    return isEmptyHome(data) ? null : data;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const data = await getHome();
  return <HomeClient initial={data} />;
}
