/**
 * The existence cache: what the disk looks like right now, and when to ask it again.
 *
 * WHY THIS IS ITS OWN MODULE:
 *   This cluster used to live inside `apply()` in index.js — a 2,500-line function — which
 *   meant the rules below (TTL, batch LRU eviction, the local-path guard) were only
 *   reachable by reading the middle of a huge file, and could only be tested by string-
 *   matching the source. It is now a unit with a real interface, so the rules are testable
 *   as behaviour.
 *
 * THE THREE RULES, and why each exists:
 *
 * 1. TTL. `exists`/`bytes` are properties of the disk right now, not of the log, so they are
 *    resolved per snapshot instead of being baked into the cached ledger. One `statSync`
 *    answers both.
 * 2. The local-path guard. A dead UNC share blocks `statSync` for the whole SMB timeout
 *    (measured 20 s for one bogus row), so only local drive paths are stat_ed and every
 *    other verdict is `exists: null` ("unknown" — neither hidden nor deleted).
 * 3. Batch LRU eviction. A full-table wipe made the next snapshot re-stat every path at
 *    once, which is the exact burst this avoids. One batch of the oldest entries goes at a
 *    time.
 *
 * The per-path TTL jitter that used to sit here was removed after measurement.
 */

import { statSync } from "node:fs";
import { isLocalPath } from "./path-policy.js";
import { dialectOf, localPathKey } from "./path-dialect.js";

/** How long a stat verdict stays fresh. */
export const EXISTS_TTL_MS = 20 * 1000;

/** How many paths are remembered before eviction starts. */
export const EXISTS_CACHE_MAX = 4000;

/**
 * Create an existence cache.
 *
 * @param {object} [options]
 * @param {number} [options.ttlMs]
 * @param {number} [options.maxEntries]
 * @param {(path: string) => void} [options.onEvict] optional observer, used by the tests
 * @returns {{statOf: (path: string) => {at: number, exists: boolean|null, bytes: number|null},
 *           remember: (path: string, entry: object) => void,
 *           clear: () => void, size: () => number}}
 */
export function createExistsCache(options = {}) {
  const platform = options.platform;
  const dialect = dialectOf(platform);
  const keyOf = (path) => {
    const identity = localPathKey(path, platform);
    return dialect + "|" + (identity === "" ? "~" + String(path ?? "") : identity);
  };
  const ttlMs = Number.isFinite(options.ttlMs) && options.ttlMs > 0 ? options.ttlMs : EXISTS_TTL_MS;
  const maxEntries = Number.isFinite(options.maxEntries) && options.maxEntries > 0
    ? options.maxEntries
    : EXISTS_CACHE_MAX;
  const onEvict = typeof options.onEvict === "function" ? options.onEvict : null;
  const cache = new Map();

  /**
   * Record a verdict. `delete` + `set` moves a refreshed path to the end: Map order is
   * approximate LRU.
   */
  function remember(path, entry) {
    const key = keyOf(path);
    cache.delete(key);
    cache.set(key, entry);
    if (cache.size <= maxEntries) return;
    const target = Math.max(1, maxEntries - Math.floor(maxEntries / 10));
    while (cache.size > target) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
      if (onEvict !== null) onEvict(oldest);
    }
  }

  /**
   * `{ at, exists, bytes }`; `bytes` is null for a missing file or a stat failure.
   *
   * A non-local path is answered `exists: null` ("unknown") WITHOUT touching the disk —
   * that is the UNC-timeout guard.
   */
  function statOf(path, now = Date.now()) {
    const key = keyOf(path);
    const hit = cache.get(key);
    if (hit !== undefined && now - hit.at < ttlMs) return hit;
    const local = platform === undefined ? isLocalPath(path) : isLocalPath(path, platform);
    if (!local) {
      const unknown = { at: now, exists: null, bytes: null };
      remember(path, unknown);
      return unknown;
    }
    let entry = { at: now, exists: false, bytes: null };
    try {
      const info = statSync(path);
      if (info.isFile()) {
        entry = { at: now, exists: true, bytes: info.size };
      }
    } catch {
      /* missing, unreadable or gone: the row shows as deleted */
    }
    remember(path, entry);
    return entry;
  }

  return {
    statOf,
    remember,
    clear: () => cache.clear(),
    size: () => cache.size,
  };
}

export default { createExistsCache, EXISTS_TTL_MS, EXISTS_CACHE_MAX };
