import { existsSync } from "node:fs";
import path from "node:path";

/** Project-local yt-dlp binary. Lives in <root>/bin/ and is gitignored. */
export const YT_DLP =
  process.platform === "win32"
    ? path.join(process.cwd(), "bin", "yt-dlp.exe")
    : path.join(process.cwd(), "bin", "yt-dlp");

let checkedAt = 0;
let present = false;

/**
 * Whether YouTube / YouTube Music audio can actually be played on this machine.
 * Re-checked every few seconds so dropping the binary in doesn't need a restart.
 */
export function hasYtDlp(): boolean {
  const now = Date.now();
  if (now - checkedAt > 5000) {
    present = existsSync(YT_DLP);
    checkedAt = now;
  }
  return present;
}
