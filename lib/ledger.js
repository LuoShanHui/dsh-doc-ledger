/**
 * doc-ledger engine: fold a DSH session event log into a per-file ledger.
 *
 * Pure functions, no dependencies, no I/O. The same fold runs in three places:
 * the host projection (live session), the host history service (cold replay of
 * persisted logs) and the standalone report generator (tools/report.mjs).
 *
 * A ledger answers two questions about one session: which documents were *used*
 * (read), and which were *created or modified* (written), with the timestamp of
 * every occurrence so the UI can sort by time, draw a timeline and search.
 */

import {
  baseName,
  categoryOf,
  dialectOf,
  extOf,
  identityKey,
  relativeTo,
  resolvePath,
  scanProgram,
} from "./path-dialect.js";

export {
  baseName,
  categoryOf,
  dialectOf,
  extOf,
  fromFileUri,
  identityKey,
  relativeTo,
  resolvePath,
  scanProgram,
} from "./path-dialect.js";

/** Built-in tool names whose path argument is a document read. */
const READ_TOOLS = new Set(["read", "read_file", "read_text_file", "read_image"]);
/** Built-in tool names whose path argument is a document write, with the stored label. */
const WRITE_TOOLS = new Map([["write", "write"], ["edit", "edit"]]);

/**
 * IDE / refactoring tools whose *write* is a file operation, with the label to store.
 *
 * These were falling through both tables: `mcp__intellij__create_new_file`, `apply_patch` and
 * `rename_refactoring` write files through the IDE instead of the fs tools, so a session that
 * created a class through the IDE showed no created file at all. On this machine the IDE
 * reads were already covered (they end in `read_file`) but `read_image` and
 * `modlens_read_image` were not, which hid 165 image reads.
 *
 * Their path argument may be workspace-relative (`pathInProject`), which is the same shape a
 * session-relative path has, so the existing resolver handles both.
 */
const WRITE_TOOLS_EXTRA = new Map([
  ["mcp__intellij__create_new_file", "write"],
  ["mcp__intellij__apply_patch", "edit"],
  ["mcp__intellij__rename_refactoring", "edit"],
  ["mcp__intellij__move_file", "edit"],
  ["mcp__intellij__refactor_safe_delete", "delete"],
  ["mcp__index__ide_refactor_rename", "edit"],
  ["mcp__index__ide_refactor_safe_delete", "delete"],
  ["mcp__index__ide_move_file", "edit"]
]);

/** Tools that read a whole image rather than a text document, but are still a document use. */
const IMAGE_READ_TOOLS = new Set(["read_image", "modlens_read_image"]);

function pathArgumentOf(args) {
  if (!args || typeof args !== "object") return "";
  if (typeof args.file_path === "string") return args.file_path;
  if (typeof args.filePath === "string") return args.filePath;
  if (typeof args.path === "string") return args.path;
  if (typeof args.file === "string") return args.file;
  if (typeof args.target_file === "string") return args.target_file;
  // IDE tools address files relative to the project root.
  if (typeof args.pathInProject === "string") return args.pathInProject;
  return "";
}

/** Drop heuristic uses for one path that the same program later reported precisely. */
function dropScannedUses(state, identity, parentCallId) {
  const key = identityKey(identity, state.platform);
  const entry = state.files.get(key);
  if (entry === undefined) return;
  entry.uses = entry.uses.filter((use) => !(use.via === "code" && use.callId === parentCallId));
  if (entry.uses.length === 0) state.files.delete(key);
}

function parseArguments(raw) {
  if (typeof raw !== "string") return raw && typeof raw === "object" ? raw : null;
  try { return JSON.parse(raw); } catch { return null; }
}

function readKind(name) {
  if (READ_TOOLS.has(name)) return "read";
  // MCP filesystem and IDE readers all end in read_file, e.g. mcp__intellij__read_file.
  if (name.endsWith("read_file") || name.endsWith("read_text_file")) return "read";
  if (name.endsWith("read_image")) return "read";
  return "";
}

function writeKind(name) {
  return WRITE_TOOLS.get(name) ?? WRITE_TOOLS_EXTRA.get(name) ?? "";
}


/**
 * Tool calls that carry a JS program which itself calls the fs tools. The PTC
 * runtime executes these programs in the host, so the session log only records
 * the program text: the individual reads and writes have to be recovered from
 * it. This is a heuristic scanner, not a parser: it recognises the literal
 * argument object of a call and ignores anything computed at runtime.
 */
const PROGRAM_TOOLS = new Set(["run_code"]);

const CALL_PATTERN = /\btools\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*["']([^"']+)["']\s*\])\s*\(/g;
const PATH_FIELD_PATTERN = /\b(?:file_path|filePath|path|target_file|file)\s*:\s*(["'])((?:\\.|(?!\1).)*)\1/s;
const PATH_IDENT_FIELD_PATTERN = /\b(?:file_path|filePath|path|target_file|file)\s*:\s*([A-Za-z_$][\w$]*)\s*[,}]/;

/**
 * `const target = "dir/File.java"` followed by `fs.writeFileSync(target, ...)` is how
 * these programs usually create a file: the path never sits next to the write call, so
 * both the fs-call scan and the absolute-literal scan miss it.
 */
const PATH_VARIABLE_PATTERN = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(["'])([^"'\r\n]{2,300})\2/g;
const FS_CALL_ANY_PATTERN = /\b(readFileSync|readFile|writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream)\s*\(\s*([A-Za-z_$][\w$]*|["'][^"']+["'])/g;

/** Empty ledger state for one session. */
export function createLedger(header = {}, options = {}) {
  // Live sessions hand back the header folded into data, persisted logs keep it flat.
  const meta = header !== null && typeof header.data === "object" && header.data !== null ? header.data : header;
  const platform = dialectOf(options?.platform);
  return {
    platform,
    sessionId: meta.id ?? "",
    cwd: typeof meta.cwd === "string" ? meta.cwd : "",
    createdAt: meta.createdAt ?? null,
    agentPreset: meta.agentPreset ?? null,
    /**
     * Durable creation label from the last `subagent/descriptor` event. DSH stores the child's
     * short delegation description here "so enumeration can identify the conversation" (see
     * @deepseek-ai/dsh-subagent descriptor.ts); it is the only human-readable name a subagent
     * session has when DSH's title service never ran for it.
     */
    subagentLabel: null,
    /** callId -> call site, kept until the matching result settles. */
    calls: new Map(),
    files: new Map(),
    eventCount: 0,
    lastSeq: 0,
  };
}

function touchFile(state, identity, time) {
  const key = identityKey(identity, state.platform);
  let entry = state.files.get(key);
  if (entry === undefined) {
    entry = {
      path: identity,
      aliases: [],
      uses: [],
      firstSeenAt: time,
      lastSeenAt: time,
    };
    state.files.set(key, entry);
  } else if (entry.path !== identity && entry.aliases.includes(identity) !== true) {
    entry.aliases.push(identity);
  }
  if (time < entry.firstSeenAt) entry.firstSeenAt = time;
  if (time > entry.lastSeenAt) entry.lastSeenAt = time;
  return entry;
}

function addUse(state, identity, use) {
  const entry = touchFile(state, identity, use.time);
  entry.uses.push(use);
  return entry;
}

/**
 * Fold one committed session event into the state. Events that cannot change the
 * ledger return the same state reference, which the projection registry needs to
 * suppress downstream work.
 */
export function applyEvent(state, event) {
  // New Agent-Teams subagents receive their first prompt as `source.kind = "agent-message"`, and
  // DSH's title service only titles sessions that contain a human-source message; so they never
  // get a `session/title` event and readTitleSnapshots() returns nothing for them. The descriptor
  // label is the host's own durable display name for exactly this "enumerate the child" case.
  // Last non-empty label wins (a resumed child can append a newer descriptor).
  if (event.type === "subagent/descriptor") {
    const data = event.data ?? {};
    const label = typeof data.label === "string" ? data.label.trim() : "";
    if (label !== "" && label !== state.subagentLabel) {
      state.subagentLabel = label;
      state.eventCount += 1;
      state.lastSeq = event.seq ?? state.lastSeq;
    }
    return state;
  }
  const platform = state.platform;
  if (event.type === "tool/call") {
    const data = event.data ?? {};
    const name = typeof data.name === "string" ? data.name : "";
    const args = parseArguments(data.arguments);
    const callId = data.callId ?? "";
    if (name === "working_directory" && args && typeof args.cd === "string") {
      state.calls.set(callId, { cwdCandidate: resolvePath(args.cd, state.cwd, state.platform) });
      return state;
    }
    if (PROGRAM_TOOLS.has(name)) {
      const code = args && typeof args.code === "string" ? args.code : "";
      const found = scanProgram(code, state.platform);
      if (found.length === 0) return state;
      // `callId` is kept on the record so a failed program can be rolled back: the scanner
      // cannot know at fold time whether the program eventually threw, and a program that
      // failed halfway still contributed a use per scanned path (measured: 73 failed
      // programs left 146 rows behind, so a `.md` whose write threw still showed as created).
      state.calls.set(callId, { program: true, callId });
      for (const call of found) {
        const identity = resolvePath(call.path, state.cwd, state.platform);
        if (identity === "") continue;
        addUse(state, identity, {
          callId,
          kind: call.kind,
          op: call.op,
          via: call.via,
          time: event.time,
          seq: event.seq,
          turn: data.turn ?? null,
          step: data.step ?? null,
        });
      }
      state.eventCount += 1;
      state.lastSeq = event.seq;
      return state;
    }
    const read = readKind(name);
    const write = writeKind(name);
    if (read === "" && write === "") return state;
    const raw = pathArgumentOf(args);
    if (raw === "") return state;
    const identity = resolvePath(raw, state.cwd, state.platform);
    if (identity === "") return state;
    state.calls.set(callId, { path: identity });
    addUse(state, identity, {
      callId,
      kind: read || write,
      op: read ? "read" : write,
      // A direct tool call is exact evidence, the same confidence tier as a ptc-dispatch event
      // (the "dispatch" channel); only program-text / literal scans below are heuristic.
      via: "dispatch",
      time: event.time,
      seq: event.seq,
      turn: data.turn ?? null,
      step: data.step ?? null,
    });
    state.eventCount += 1;
    state.lastSeq = event.seq;
    return state;
  }
  if (event.type === "tool/ptc-dispatch") {
    // The PTC runtime records every tool the program called, with its real
    // arguments: the exact ledger source for ptc sessions.
    const data = event.data ?? {};
    if (data.isError === true) return state;
    const name = typeof data.name === "string" ? data.name : "";
    const read = readKind(name);
    const write = writeKind(name);
    if (read === "" && write === "") return state;
    const args = parseArguments(data.arguments);
    const raw = pathArgumentOf(args);
    if (raw === "") return state;
    const identity = resolvePath(raw, state.cwd, state.platform);
    if (identity === "") return state;
    const parent = typeof data.parentCallId === "string" ? data.parentCallId : "";
    dropScannedUses(state, identity, parent);
    addUse(state, identity, {
      callId: typeof data.subCallId === "string" ? data.subCallId : parent,
      kind: read || write,
      op: read ? "read" : write,
      via: "dispatch",
      time: event.time,
      seq: event.seq,
      turn: data.turn ?? null,
      step: null,
    });
    return state;
  }
  if (event.type === "tool/result") {
    const data = event.data ?? {};
    const callId = data.toolCallId ?? data.message?.toolCallId ?? "";
    const call = state.calls.get(callId);
    if (call === undefined) return state;
    state.calls.delete(callId);
    const failed = data.message?.isError === true || data.isError === true;
    if (!failed) {
      // A successful working_directory call moves the session working directory.
      if (call.cwdCandidate !== undefined) state.cwd = call.cwdCandidate;
      return state;
    }
    // Roll a failed call back out of the ledger.
    // `call.path` is a resolved (cased) path; the map is keyed by its folded identity.
    const touched = call.path !== undefined ? [identityKey(call.path, state.platform)] : [...state.files.keys()];
    for (const key of touched) {
      const entry = state.files.get(key);
      if (entry === undefined) continue;
      entry.uses = entry.uses.filter((use) => use.callId !== callId);
      if (entry.uses.length === 0) state.files.delete(key);
    }
    return state;
  }
  if (event.type === "deliverables/presented") {
    const data = event.data ?? {};
    for (const file of data.files ?? []) {
      const raw = typeof file?.path === "string" ? file.path : "";
      if (raw === "") continue;
      const identity = resolvePath(raw, state.cwd, state.platform);
      addUse(state, identity, {
        callId: data.callId ?? "",
        kind: "present",
        op: "present",
        time: event.time,
        seq: event.seq,
        turn: data.turn ?? null,
        step: null,
        description: typeof file.description === "string" ? file.description : null,
      });
    }
    state.eventCount += 1;
    state.lastSeq = event.seq;
    return state;
  }
  return state;
}

function safeStat(stat, path) {
  try { return stat(path); } catch { return null; }
}

/**
 * Min/max of a use list's timestamps without `Math.min(...array)` / `Math.max(...array)` (P3-01).
 *
 * A long PTC session can attach tens of thousands of uses to one file; spreading that array into
 * Math.max throws RangeError once it exceeds the engine's argument limit, which silently dropped
 * the session from the ledger. A loop has no argument limit and keeps the same NaN behaviour when
 * a malformed timestamp is present.
 */
function timeExtreme(uses, wantMax) {
  if (uses.length === 0) return null;
  let best = uses[0]?.time;
  for (let i = 1; i < uses.length; i += 1) {
    const time = uses[i]?.time;
    if (typeof time !== "number" || Number.isNaN(time)) return NaN;
    if (wantMax ? time > best : time < best) best = time;
  }
  return best;
}

/**
 * Derive the UI-facing file records of a folded ledger.
 *
 * created is deliberately three-valued: "confirmed" when the agent explicitly
 * presented the file, "inferred" when the first write happened before any read
 * of that path (the fs observation policy requires a read before an overwrite,
 * so a first-touch write is a new file in practice), and null when the file was
 * only ever modified.
 */
export function finalize(state, options = {}) {
  const stat = options.stat ?? null;
  const platform = dialectOf(state.platform);
  if (options.platform !== undefined && dialectOf(options.platform) !== platform) {
    throw new TypeError("platform cannot change during one ledger fold");
  }
  const files = [];
  for (const entry of state.files.values()) {
    const reads = entry.uses.filter((use) => use.kind === "read");
    // `delete` is a write-class operation: an IDE refactor that removes a file changes the
    // session's documents just as a `write` does, so it must not be dropped from the counters.
    const writes = entry.uses.filter((use) => use.op === "write" || use.op === "edit" || use.op === "delete");
    const presents = entry.uses.filter((use) => use.kind === "present");
    const firstUse = timeExtreme(reads, false);
    const lastUse = timeExtreme(reads, true);
    const firstWrite = timeExtreme(writes, false);
    const lastWrite = timeExtreme(writes, true);
    // The first touch decides: a whole-file write before any read of that path is a new
    // file; an edit can only apply to a file that already existed. Reads AFTER the write
    // are verification, not evidence of an older file — requiring "never read" classified
    // every created-then-inspected file as merely modified.
    const firstWriteUse = writes.length > 0 ? writes.reduce((best, use) => (use.time < best.time ? use : best)) : null;
    const wholeFileFirst = firstWriteUse !== null && firstWriteUse.op === "write";
    // "Presented" alone is not "created": a session can hand the user a document it only read
    // (or one that already existed). 14 of 38 confirmed rows on this machine had writes 0 and
    // still showed under "Created", which is a claim the log does not support. Confirmation
    // therefore requires a write *in this session*; a presentation with no write stays a
    // presentation (presented stays 1, created stays null).
    const created = presents.length > 0 && writes.length > 0
      ? "confirmed"
      : wholeFileFirst && (firstUse === null || firstWrite <= firstUse)
        ? "inferred"
        : null;
    const presentedAt = timeExtreme(presents, false);
    const fileStat = stat === null ? null : safeStat(stat, entry.path);
    // One file can be touched through several channels. The row-level channel is the *worst*
    // evidence present, because that is what a reader must discount the row by: a single
    // heuristic (code-text or literal) touch makes the row partially inferred even when a later
    // exact dispatch replaced/added another use. A row with no channel evidence is `unknown`, not
    // `dispatch`: an absent proof must never become the strongest proof.
    const channels = new Set(entry.uses.map((use) => use.via).filter(Boolean));
    const via = channels.has("literal")
      ? "literal"
      : channels.has("code")
        ? "code"
        : channels.has("dispatch")
          ? "dispatch"
          : "unknown";
    files.push({
      path: entry.path,
      // Every other spelling of the same file this session used (Windows is case-insensitive, so
      // `Notes.MD` and `notes.md` are one document). Empty for the common single-spelling case;
      // kept out of `slimFile`/disk cache unless it is non-empty, since it costs bytes per row.
      aliases: entry.aliases.slice(),
      rel: relativeTo(entry.path, state.cwd, platform),
      name: baseName(entry.path, platform),
      ext: extOf(entry.path, platform),
      category: categoryOf(entry.path, platform),
      reads: reads.length,
      writes: writes.length,
      presented: presents.length,
      firstUsedAt: firstUse,
      lastUsedAt: lastUse,
      // A presented-only file was not created by this session, so it has no created time.
      createdAt: created === null ? null : (presentedAt ?? firstWrite),
      updatedAt: lastWrite,
      created,
      via,
      description: presents.find((use) => use.description)?.description ?? null,
      mtime: fileStat?.mtime ?? null,
      birthtime: fileStat?.birthtime ?? null,
      exists: fileStat?.exists ?? null,
      uses: entry.uses.map((use) => ({ kind: use.kind, op: use.op, time: use.time, seq: use.seq, turn: use.turn })),
    });
  }
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const used = files.filter((file) => file.reads > 0);
  const created = files.filter((file) => file.created !== null);
  const modified = files.filter((file) => file.writes > 0 && file.created === null);
  return {
    sessionId: state.sessionId,
    cwd: state.cwd,
    createdAt: state.createdAt,
    agentPreset: state.agentPreset,
    subagentLabel: typeof state.subagentLabel === "string" && state.subagentLabel !== "" ? state.subagentLabel : null,
    lastSeq: state.lastSeq,
    files,
    counts: {
      files: files.length,
      used: used.length,
      created: created.length,
      confirmed: created.filter((file) => file.created === "confirmed").length,
      modified: modified.length,
      reads: files.reduce((sum, file) => sum + file.reads, 0),
      writes: files.reduce((sum, file) => sum + file.writes, 0),
    },
  };
}

/** Fold every event of one session log into a finalized ledger. */
export function buildLedger(events, options = {}) {
  // A live observation may omit the header event, so callers can seed it.
  const header = options.header ?? events.find((event) => event.type === "session") ?? {};
  const state = createLedger(header, options);
  for (const event of events) {
    if (event.type === "session") continue;
    applyEvent(state, event);
  }
  return finalize(state, options);
}

/**
 * The title the panel shows for one session, in priority order:
 *
 *   1. DSH's own `session/title` snapshot, when the host has one (old subagents do, and their
 *      descriptor labels are often internal names like "doc-ledger-audit child 3", so the host
 *      title wins when present);
 *   2. the durable `subagent/descriptor` label, for subagent sessions DSH never titled;
 *   3. the session id, the last resort (never render an empty title).
 *
 * @param {string} sessionId - the session's id
 * @param {string|null|undefined} dshTitle - title from readTitleSnapshots(), if any
 * @param {{subagentLabel?: string|null}|null|undefined} ledger - the folded ledger
 * @returns {string} a non-empty display title
 */
export function displayTitleOf(sessionId, dshTitle, ledger) {
  const explicit = typeof dshTitle === "string" ? dshTitle.trim() : "";
  if (explicit !== "") return explicit;
  const label = typeof ledger?.subagentLabel === "string" ? ledger.subagentLabel.trim() : "";
  if (label !== "") return label;
  return String(sessionId ?? "");
}
