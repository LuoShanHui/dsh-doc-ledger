/** Resolve the one DSH_HOME root used by logs and derived caches. */
import { homedir } from "node:os";
import { resolve, join } from "node:path";

export function dshHome(env = process.env) {
  const raw = env?.DSH_HOME;
  if (typeof raw === "string" && raw.length > 0 && !raw.includes("\0")) {
    try {
      return resolve(raw);
    } catch {
      /* an unusable override is ignored rather than taking the plugin down */
    }
  }
  return join(homedir(), ".dsh");
}

export default dshHome;
