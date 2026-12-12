/**
 * Fetching audio from JioSaavn's CDN for the stream proxy. Connections to the
 * CDN occasionally hang or reset (one of its addresses not answering is
 * enough); a single failed attempt must not turn into a song that "won't
 * play", so requests are retried until response headers have arrived.
 */

export const CDN_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
  Accept: "*/*",
  Referer: "https://www.jiosaavn.com/",
};

/**
 * Only JioSaavn's CDN may be fetched through this app — it must not become an
 * open relay. `null` means `url` is not a URL at all.
 */
export function cdnHostAllowed(url: string): boolean | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    return /\.saavncdn\.com$/i.test(u.hostname);
  } catch {
    return null;
  }
}

/** How long each attempt may wait for response headers. Normally they arrive in well under a second. */
const HEADER_TIMEOUTS_MS = [4000, 7000, 10000];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * GET `url` from the CDN. Network failures, slow connects and 5xx responses
 * are retried until response headers arrive; after that the body is the
 * caller's to read. Aborting `signal` cancels at any stage, body included.
 */
export async function cdnFetch(
  url: string,
  opts: { range?: string; signal?: AbortSignal } = {},
): Promise<Response> {
  const { range, signal } = opts;
  const attempts = HEADER_TIMEOUTS_MS.length;
  let lastError: unknown = new Error("cdn fetch failed");

  for (let attempt = 0; attempt < attempts; attempt++) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const ctrl = new AbortController();
    const onAbort = () => ctrl.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    const timer = setTimeout(() => ctrl.abort(), HEADER_TIMEOUTS_MS[attempt]);
    try {
      const res = await fetch(url, {
        headers: range ? { ...CDN_HEADERS, Range: range } : CDN_HEADERS,
        cache: "no-store",
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      // Headers are in. The abort link stays, so a listener who leaves also
      // ends the download of the body.
      if (res.status < 500 || attempt + 1 === attempts) return res;
      await res.body?.cancel().catch(() => {});
      signal?.removeEventListener("abort", onAbort);
      lastError = new Error(`cdn responded ${res.status}`);
    } catch (e) {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      if (signal?.aborted) throw e;
      lastError = e;
    }
    if (attempt + 1 < attempts) await sleep(200 * (attempt + 1));
  }
  throw lastError;
}
