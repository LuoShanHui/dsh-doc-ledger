/** Pure path and query normalization used by routes and tests. */
export function isLocalPath(value) {
  return typeof value === "string" && /^[a-zA-Z]:[\\/]/.test(value);
}

export function nonLocalPathProblem(path) {
  return isLocalPath(path) ? "" : "非本地路径（UNC / 网络路径）未验证，不提供同步预览或打开";
}

export function statRevOf(sessions) {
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
      mix(String(file?.path ?? "") + "=" + (Number.isFinite(bytes) ? String(bytes) : "n") + ";");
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

export function ledgerExtensions(paths) {
  const exts = new Set();
  // The caller passes the path allowlist, which is a Set. An Array-only guard made this loop
  // skip every element and return an empty set, so every extension was rejected as "not in
  // the ledger" and /fileicon answered 400 for every request.
  const items = Array.isArray(paths) ? paths : (paths instanceof Set || paths instanceof Map ? [...paths.keys()] : []);
  for (const raw of items) {
    const name = String(raw ?? "").split(/[\\/]/).pop() ?? "";
    const dot = name.lastIndexOf(".");
    if (dot <= 0 || dot === name.length - 1) continue;
    const ext = name.slice(dot + 1).toLowerCase();
    if (/^[a-z0-9_+-]{1,16}$/.test(ext)) exts.add(ext);
  }
  return exts;
}

export function batchItems(items, size) {
  const limit = Number.isInteger(size) && size > 0 ? size : 1;
  const out = [];
  for (let i = 0; i < items.length; i += limit) out.push(items.slice(i, i + limit));
  return out;
}
