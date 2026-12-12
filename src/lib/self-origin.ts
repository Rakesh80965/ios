import { headers } from "next/headers";

/**
 * Hosts reached over plain http: this machine, the local network (phones on
 * the same Wi-Fi use e.g. 192.168.x.x or 10.x.x.x), and bare / .local names.
 */
const LOCAL_HOST =
  /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1?\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[a-z0-9-]+|[a-z0-9.-]+\.local)(:\d+)?$/i;

/**
 * Origin a server component should use to call this app's own /api routes.
 * A proxy's x-forwarded-proto wins; otherwise local and private-network hosts
 * are http and everything else is assumed to sit behind https.
 */
export async function selfOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host")?.split(",")[0]?.trim() || h.get("host") || "localhost:3000";
  const forwarded = h.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = forwarded === "http" || forwarded === "https" ? forwarded : LOCAL_HOST.test(host) ? "http" : "https";
  return `${proto}://${host}`;
}
