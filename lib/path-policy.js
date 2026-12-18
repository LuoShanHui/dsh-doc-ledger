/** Pure path and query normalization used by routes and tests. */
import { baseName, dialectOf, extOf, canonicalLocalPath, localPathKey } from "./path-dialect.js";

export function isLocalPath(value, platform = process.platform) {
  const dialect = dialectOf(platform);
  return typeof value === "string" && canonicalLocalPath(value, dialect) !== "";
}

export function nonLocalPathProblem(path, platform = process.platform) {
  if (isLocalPath(path, platform)) return "";
  return dialectOf(platform) === "win32"
    ? "非本地路径（UNC / 网络路径）未验证，不提供同步预览或打开"
    : "非本地路径（非本机绝对路径）未验证，不提供同步预览或打开";
}

export function statRevOf(sessions, platform = process.platform) {
  let hash = 2166136261;
  const mix = (text) => {
    for (let i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
  };
  for (const session of Array.isArray(sessions) ? sessions : []) {
    for (const file of session?.files ?? []) {
      const bytes = file?.bytes;
      const path = String(file?.path ?? "");
      const identity = localPathKey(path, platform);
      mix((identity === "" ? "~" + path : identity) + "=" + (Number.isFinite(bytes) ? String(bytes) : "n") + ";");
    }
  }
  return hash >>> 0;
}

export function previewIntParam(raw, fallback, min, max) {
  if (raw === null || raw === undefined || raw === "") return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function ledgerExtensions(paths, platform = process.platform) {
  const exts = new Set();
  // The caller passes the path allowlist, which is a Set. An Array-only guard made this loop
  // skip every element and return an empty set, so every extension was rejected as "not in
  // the ledger" and /fileicon answered 400 for every request.
  const items = Array.isArray(paths) ? paths : (paths instanceof Set || paths instanceof Map ? [...paths.keys()] : []);
  for (const raw of items) {
    const ext = extOf(baseName(String(raw ?? ""), platform), platform);
    if (ext !== "") exts.add(ext);
  }
  return exts;
}

export function batchItems(items, size) {
  const limit = Number.isInteger(size) && size > 0 ? size : 1;
  const out = [];
  for (let i = 0; i < items.length; i += limit) out.push(items.slice(i, i + limit));
  return out;
}
