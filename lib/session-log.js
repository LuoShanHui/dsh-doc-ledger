/**
 * The one place this project binds to the host's on-disk session format.
 *
 * The review's O11: `tools/report.mjs` used to implement its own zstd multi-frame decoder, its own
 * session-directory walk and its own `session_projcache` reader, while the plugin read the same
 * information through `ctx.sessionQuery`. Two parallel bindings to an undocumented host layout mean
 * a host change breaks both chains and degrades silently in each. This module is the single binding
 * for the on-disk half: the report generator uses it directly, and the plugin's own host API is the
 * other (documented) half — the parity assertion in `report-check.mjs` pins the two together by
 * comparing the rows they produce for one log.
 *
 * Pure Node, no plugin context, no dependencies beyond zlib and fs.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { zstdDecompressSync } from "node:zlib";
import { join } from "node:path";

/**
 * Decode a log that concatenates one zstd frame per append.
 *
 * The runtime appends a frame per batch, so the file is a sequence of independent frames rather
 * than one stream. Splitting on the frame magic is what makes partial reads work; a torn tail line
 * (a frame written mid-flush) is skipped rather than failing the whole session.
 */
export function decodeLog(file) {
  const raw = readFileSync(file);
  const magic = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);
  const offsets = [];
  let from = 0;
  while (true) {
    const at = raw.indexOf(magic, from);
    if (at < 0) break;
    offsets.push(at);
    from = at + 4;
  }
  let text = "";
  for (let i = 0; i < offsets.length; i++) {
    const start = offsets[i];
    const end = i + 1 < offsets.length ? offsets[i + 1] : raw.length;
    try {
      text += zstdDecompressSync(raw.subarray(start, end)).toString("utf8");
    } catch {
      // The first frame failing means this is not a log we understand; later frames are torn writes.
      if (i === 0) return [];
    }
  }
  const events = [];
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue;
    try { events.push(JSON.parse(line)); } catch { /* torn tail line */ }
  }
  return events;
}

/** Title / createdAt / cwd from the host's per-session projection cache, when it exists. */
export function cachedMeta(rootDir, sessionId) {
  const file = join(rootDir, "storages", "session_projcache", "sessions", sessionId + ".json");
  if (!existsSync(file)) return null;
  try {
    const record = JSON.parse(readFileSync(file, "utf8")).record;
    return {
      title: record?.rows?.title?.val ?? null,
      createdAt: record?.identity?.createdAt ?? null,
      cwd: record?.identity?.cwd ?? null
    };
  } catch {
    return null;
  }
}

/**
 * The session title, in the two shapes a log actually carries it: a `session/title` event (last
 * one wins) or, failing that, the first user message. Returns null when neither exists.
 */
export function titleFromEvents(events) {
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    if (event.type === "session/title" && typeof event.data?.title === "string" && event.data.title.trim() !== "") {
      return event.data.title.trim();
    }
  }
  for (const event of events) {
    if (event.type === "user/message") {
      const text = JSON.stringify(event.data ?? "").replace(/\\n/g, " ").slice(0, 70);
      if (text.length > 0) return text;
    }
  }
  return null;
}

/** Every session log under `<root>/sessions/<project>/<id>/session.v4.jsonl.zstd`, newest first. */
export function listLogs(rootDir) {
  const sessionsRoot = join(rootDir, "sessions");
  if (!existsSync(sessionsRoot)) return [];
  const logs = [];
  for (const project of readdirSync(sessionsRoot)) {
    const projectDir = join(sessionsRoot, project);
    let entries;
    try { entries = readdirSync(projectDir); } catch { continue; }
    for (const entry of entries) {
      const file = join(projectDir, entry, "session.v4.jsonl.zstd");
      if (!existsSync(file)) continue;
      const id = entry.startsWith("session-") ? entry : "session-" + entry;
      try { logs.push({ id, file, mtime: statSync(file).mtimeMs }); } catch { /* unreadable entry */ }
    }
  }
  logs.sort((a, b) => b.mtime - a.mtime);
  return logs;
}
