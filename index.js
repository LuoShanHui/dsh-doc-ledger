/**
 * dsh-doc-ledger host plugin.
 *
 * Serves the document ledger of the sessions in this profile: which documents a
 * session used (reads) and which it created or modified (writes), with per-file
 * timestamps so the page can order by usage time, creation time or update time,
 * group by document type and search.
 *
 * Data comes from the host through lib/host-compat.js: hostSessions().listSessions() orders the
 * corpus, readSession() replays one log, readTitleSnapshots() supplies the titles. That module is
 * the only place `ctx.get(...)` is called and the only place the declared host surfaces live, so a
 * host call cannot be added here without appearing in the probe and in /api/config. Sessions are
 * replayed lazily and cached; the live session is re-read on a short timer.
 *
 * Sessions produced by the PTC agent preset run their file operations inside a program, so
 * their logs carry program text instead of per-call events. lib/ledger.js folds them through
 * three channels — ptc-dispatch (exact), program-text tool calls, and absolute path literals
 * (heuristic) — with a documented accuracy ceiling; see README's "PTC 预设会话怎么记".
 */
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, realpathSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { applyEvent, buildLedger, createLedger, displayTitleOf, finalize } from "./lib/ledger.js";
import { ORIGIN_SAMPLE_SEEN_MAX, originHeaderSample, recordOriginSample } from "./lib/origin-sample.js";
import {
  batchItems,
  isLocalPath,
  ledgerExtensions,
  nonLocalPathProblem,
  previewIntParam,
  statRevOf
} from "./lib/path-policy.js";
import { countLines, decodePreview } from "./lib/preview-text.js";
import { cachedMeta, decodeLogSince } from "./lib/session-log.js";
import { ROUTE_AUTH, isHostProtocolUrl, isLoopbackHost, originProblem } from "./lib/request-security.js";

export { ROUTE_AUTH };
import { compatibilitySummary, hostSessions, hostWebServer, registerRouteCompat, safeHostCompatibility } from "./lib/host-compat.js";
import { createExistsCache } from "./lib/exists-cache.js";
import { dshHome } from "./lib/dsh-home.js";
import { canonicalLocalPath, dialectOf, extOf, identityKey, localPathKey } from "./lib/path-dialect.js";
import { adaptHostApplications, hostDesktopFiles, isDesktopCancellation } from "./lib/desktop-files.js";
import {
  CONFIG_CONTRACT,
  CONFIG_SCHEMA_FIELDS,
  Config,
  MAX_PREVIEW_BYTES,
  PLUGIN_DSH_RANGE,
  PLUGIN_OS,
  PLUGIN_VERSION,
  hostBuildMarker,
  maxSessionsFromConfig,
  replayConcurrencyFromConfig,
  snapshotTtlMsFromConfig
} from "./lib/runtime-config.js";

export {
  CONFIG_SCHEMA_FIELDS,
  Config,
  buildConfigSchema,
  maxSessionsFromConfig,
  replayConcurrencyFromConfig,
  snapshotTtlMsFromConfig,
  withStandardSchema
} from "./lib/runtime-config.js";
export { isHostProtocolUrl } from "./lib/request-security.js";
export {
  batchItems,
  isLocalPath,
  ledgerExtensions,
  nonLocalPathProblem,
  previewIntParam,
  statRevOf
} from "./lib/path-policy.js";
export { ORIGIN_SAMPLE_SEEN_MAX, originHeaderSample, recordOriginSample } from "./lib/origin-sample.js";

export const name = "doc-ledger";
export const inject = ["webServer"];

const execFileAsync = promisify(execFile);

const BINARY_SNIFF = /[\u0000-\u0008\u000E-\u001F]/;
const LIVE_TTL_MS = 5000;
/**
 * Minimum interval between two full replays of the *same live* session.
 *
 * A working session appends to its log on every streamed token, so the `size:mtime`
 * fingerprint changes on every poll and the exact-stamp cache never hits: each 8 s poll
 * re-read and re-folded the whole log (measured 1 067 ms on a long session). Silent polls
 * inside this window are served from the previous fold; `force=1` and `timing=1` bypass it,
 * and the panel's 刷新 button sends `force=1`.
 */
const LIVE_REPLAY_FLOOR_MS = 15 * 1000;
const COLD_TTL_MS = 300000;
/**
 * Default lifetime of one whole snapshot; 刷新 sends force=1 to bypass it.
 *
 * The panel's silent poll is 8 s (`src/client/114-data.js`), so the old 3 s TTL meant EVERY poll
 * missed and re-folded all 2 908 rows even though `LIVE_REPLAY_FLOOR_MS` had already removed the
 * expensive log decode. 9 s covers one poll period plus scheduling slack, so alternate polls are
 * served straight from memory. TTL alone is not the whole validity rule: `rememberSnapshot` /
 * `handleAll` also compare `snapshotVersion()` (ledgerEpoch + titleVersion), so any real replay or
 * rename invalidates the cached payload immediately instead of waiting for the clock.
 *
 * This is now a CONFIG knob (`config.snapshotTtlMs`, 0..30 000 ms, default 9 000) because a longer
 * snapshot TTL is also a freshness trade-off: a disk deletion that happens during a cache hit has
 * no version signal and is only picked up at the next fold once the TTL expires. Deployments that
 * need faster disk awareness can lower it (0 disables snapshot reuse). `force=1` / `timing=1`
 * bypass the cache entirely and `invalidate("disk")` still clears it, so 刷新 and diagnostics are
 * never served stale data. See fix-log-perf-2026-11-30.md for the measured trade-off.
 *
 * `rev` / `channelRev` / `generatedAt` / `truncated` / `maxSessions` live inside the cached payload
 * and are returned unchanged - the client's "same rev means skip the re-render" contract is intact.
 */
/**
 * Lifetime of one `exists`/`bytes` stat verdict; shared by every path.
 *
 * The deterministic per-path TTL jitter was REMOVED on 2026-11-30 after measurement. QA's probe
 * and `tools/perf-baseline/perf-baseline.mjs` both showed that under the real ~16 s fold cadence
 * (the 9 s snapshot cache makes every other 8 s poll a hit) the jitter does NOT lower the
 * single-poll `statSync` peak, and it makes the totals WORSE:
 *   uniform 20 s   : 4 102 statSync / 163.0 ms over 10 silent polls, peak 2 051
 *   +/-4 s jitter  : 4 102 statSync / 156.7 ms,                      peak 2 051
 *   +/-8 s jitter  : 5 608 statSync / 230.5 ms,                      peak 2 051
 * Widening to 36..60 s does lower the peak to 1 051, but pushes a disk deletion's visibility out
 * to ~56 s (the accepted trade-off here is 24 s) and neutralises the `config.snapshotTtlMs` knob.
 * Rather than keep a mechanism that looks clever and measures zero (or negative), the jitter,
 * its helper function and every entry's per-path lifetime field were rolled back. See the fix log.
 *
 * The guards that measured real are kept: the snapshot cache (whose TTL is the
 * `config.snapshotTtlMs` knob) removes every other fold, and `rememberExists()` evicts one batch
 * of the oldest entries instead of `existsCache.clear()` so an oversized ledger never re-stats
 * the whole table at once.
 */
/**
 * The two path allowlists derived from a set of ledgers.
 *
 * `known` answers "did any ledger mention this path" and gates `/api/open` / `/api/openwith`;
 * `previewable` answers "do we have EVIDENCE this is a document of the session" and gates
 * `/api/file`. They used to be the same set, and QA (2026-12-04) measured the consequence:
 * `GET /api/file?path=C:\Windows\win.ini` returned 200 with the file body, because `win.ini` had
 * appeared as a bare string somewhere and the `literal` channel — 29% of real rows, pure
 * pattern-matching — had turned it into a document row.
 *
 * `via` is a file-level confidence tier: the WORST channel that touched the row. Preview is a
 * narrow capability, so it uses an explicit allowlist: only exact dispatch evidence and
 * program-text code evidence qualify. `literal`, missing and future/unknown values stay known to
 * "open with" but are never treated as readable proof.
 *
 * Pure and exported so `tools/file-uses-check.mjs` can pin both halves without a live host.
 *
 * @param {Array<{files?: Array<{path?: string, via?: string}>}>} ledgers folded ledgers
 * @returns {{ known: Set<string>, previewable: Set<string> }} lower-cased path sets
 */
export function ledgerPathGate(ledgers, platform = process.platform) {
  const dialect = dialectOf(platform);
  const known = new Set();
  const previewable = new Set();
  for (const ledger of Array.isArray(ledgers) ? ledgers : []) {
    for (const file of ledger?.files ?? []) {
      if (typeof file?.path !== "string" || file.path === "") continue;
      const key = dialect === "win32" ? file.path.toLowerCase() : localPathKey(file.path, dialect);
      if (key === "") continue;
      known.add(key);
      if (file.via === "dispatch" || file.via === "code") previewable.add(key);
    }
  }
  return { known, previewable };
}

/**
 * How long a `listSessions()` result may be reused.
 *
 * `scope=current` was measured at 346 ms, of which `listSessions()` was **339 ms (98%)** while the
 * replay it was actually asked for took 4 ms. The listing is not a document read: it is the host's
 * directory walk over `~/.dsh/sessions`, and on this machine it lists 94 sessions to answer a
 * question about ONE of them.
 *
 * Two independent reductions, because they fail differently:
 *   1. `scope=current` + a known id no longer needs the full listing at all — the record can be
 *      synthesized from the id itself and the log index (see `recordForCurrent`), falling back to
 *      the listing only when that session has no log on disk;
 *   2. every caller that *does* need the listing shares it for a few seconds, so the panel's 8 s
 *      silent poll pays for it roughly once per period instead of once per request.
 *
 * The cache holds no data the client acts on beyond ids/headers, so a few seconds of staleness
 * cannot misreport a document; `force=1` / `timing=1` bypass it, and the list is invalidated
 * whenever a ledger changes (see the `sessions` cache in CACHE_GRAPH).
 */
const SESSION_LIST_TTL_MS = 5000;

/** Session titles barely change; re-reading them is the slowest part of a full snapshot. */
const TITLE_TTL_MS = 30 * 60 * 1000;
/** A live session can be renamed at any moment, so its title is re-read sooner. */
const TITLE_TTL_LIVE_MS = 60 * 1000;
/** Even a title that keeps getting refreshed is re-read once a day. */
const TITLE_HARD_TTL_MS = 24 * 60 * 60 * 1000;
/** Persisted so a client restart does not pay the whole storage read again. */
function titleFile() { return join(dshHome(), "doc-ledger-titles.json"); }
/**
 * Folded per-session ledgers, keyed by the log's `size:mtime` stamp. A restart then only
 * replays the sessions whose logs actually changed instead of all of them, and the data
 * it serves is current (unlike a snapshot of the previous response).
 */
function ledgerFileDefault(dialect = dialectOf(process.platform)) {
  const name = dialect === "darwin" ? "doc-ledger-ledgers-darwin.json.gz"
    : dialect === "linux" ? "doc-ledger-ledgers-linux.json.gz"
      : "doc-ledger-ledgers.json.gz";
  return join(dshHome(), name);
}
/**
 * Test-only redirect for the ledger projection, resolved per call (like
 * `originSampleDir`) so a route test can inject a fixture without touching a developer's
 * real cache. Not a user-facing knob: it is not in Config and never enters a response body.
 */
function ledgerCacheFile(dialect = dialectOf(process.platform)) {
  const override = process.env.DOC_LEDGER_CACHE_FILE;
  return typeof override === "string" && override !== "" ? override : ledgerFileDefault(dialect);
}
/**
 * Bumped when the persisted *shape* changes, so an old file is ignored instead of half-read.
 * Exported so route-check can write a fixture cache that this exact build will accept — a
 * hard-coded number in the test would silently stop exercising the path after a bump.
 */
export const LEDGER_VERSION = 6;
export const LEDGER_IDENTITY_VERSION = 1;
/**
 * Bumped whenever the ledger *meaning* changes (scanner rules, how `created` is decided, the
 * category table): cached ledgers carry it, so an upgraded plugin re-derives instead of
 * trusting rows produced by older rules.
 *
 * This is a **manual** bump and it has been forgotten once, with visible damage: the 12-family
 * classifier landed without touching it, so every already-cached ledger kept its pre-0.5
 * labels — `.sql` still under `data`, `.gitignore` still under `other`, 113 of 1 760 live rows
 * (6.4%) showing the wrong filter chip. `ENGINE_FINGERPRINT` below makes forgetting harmless.
 *
 * 5 (0.8.0 QA): the map key became the case-folded Windows identity (`identityKey`), so a
 * document is one row even when its spellings differ. Cached rows produced by rule 4 hold the
 * old split-per-spelling shape and `created` verdicts that trusted it, so they must be rediscarded
 * — the source digest would move on its own, but the meaning changed too and this number is the
 * one a human reads.
 */
export const LEDGER_ENGINE = 5;

/**
 * The classifier tables, as a readable literal rather than by importing `lib/ledger.js`.
 *
 * This kept the fingerprint honest about the category table before the source digest below
 * existed, and `tools/cache-check.mjs` still asserts every entry here agrees with what
 * `categoryOf()` actually returns — so a drift between the two is a test failure, not a
 * silently mislabelled row.
 */
export const ENGINE_RULES = [
  "doc:md,markdown,mdx,txt,rst,pdf,doc,docx,odt,rtf,epub,tex,adoc,org",
  "sheet:xlsx,xls,csv,tsv,ods,numbers,xlsm,xlsb",
  "slide:pptx,ppt,odp,key,pps,ppsx",
  "image:png,jpg,jpeg,gif,webp,svg,bmp,ico,tif,tiff,avif,heic,psd,ai,fig,sketch",
  "code:java,kt,kts,scala,groovy,ts,tsx,js,jsx,mjs,cjs,py,pyi,rb,go,rs,c,h,cc,cpp,cxx,hpp,cs,php,swift,m,mm,lua,dart,sh,bash,zsh,fish,ps1,bat,cmd,pl,r,jl,ex,exs,erl,hs,clj,vue,svelte,astro,sol,zig,sql,graphql,gql,proto,asm,s,vbs,ahk,tcl,awk",
  "web:html,htm,css,scss,sass,less,styl,xhtml",
  "config:json,jsonc,json5,yml,yaml,toml,ini,cfg,conf,xml,properties,env,plist,gradle,mk,cmake,lock,editorconfig,gitignore,gitattributes,npmrc,nvmrc,dockerignore,babelrc,eslintrc",
  "data:db,sqlite,sqlite3,parquet,arrow,avro,orc,log,ndjson,jsonl,diff,patch,dump,bak",
  "media:mp4,mov,avi,mkv,webm,mp3,wav,flac,aac,m4a,ogg,gifv,m4v",
  "archive:zip,tar,gz,tgz,7z,rar,bz2,xz,zst,zstd,jar,war,ear,iso",
  "binary:exe,dll,so,dylib,bin,o,obj,lib,a,pdb,msi,app,deb,rpm,class,pyc,wasm",
  "filename:dockerfile=config,makefile=config,cmakelists.txt=config,procfile=config,vagrantfile=config,gemfile=config,rakefile=config,jenkinsfile=config,brewfile=config,license=doc,licence=doc,notice=doc,copying=doc,authors=doc,contributors=doc,changelog=doc,readme=doc"
];
/**
 * Source digest of the ledger engine, mixed into the fingerprint below.
 *
 * The list above covers the classifier, which is where the previous incident happened. It does
 * **not** cover the scanner — `scanProgram`, `resolvePath`, the `created` rule — and that gap is
 * live damage, not a hypothetical: fixing the concatenation-blind `scanLiterals` left every
 * cached ledger untouched, so the 16 phantom rows it had produced stayed on screen until the
 * engine number was bumped by hand.
 *
 * Reading the source closes the gap permanently. The rules live in `lib/ledger.js` and its pure
 * path/scanning module `lib/path-dialect.js`, so hashing both sets of bytes is a faithful stand-in
 * for hashing their behaviour, and it costs two synchronous reads at module-evaluate time. A
 * change to any rule — a regex, a category, the `created` tri-state, a path/scanning rule — moves
 * the fingerprint, and every cached row is re-derived on the next start without anyone having to
 * remember anything.
 *
 * Deliberately not hashed: this file (`index.js`), whose caching, routing and UI code is not part
 * of what a row means. Editing the transport must not force a full replay.
 */
export const ENGINE_SOURCE_HASH = (() => {
  try {
    const digest = createHash("sha1");
    for (const relative of ["./lib/ledger.js", "./lib/path-dialect.js"]) {
      const source = readFileSync(fileURLToPath(new URL(relative, import.meta.url)));
      digest.update(relative);
      digest.update(String(source.length));
      digest.update(source);
    }
    return digest.digest("hex").slice(0, 12);
  } catch {
    // An unreadable engine only costs a stale cache; it must never stop the plugin from loading.
    return "unreadable";
  }
})();

export const ENGINE_FINGERPRINT = createHash("sha1")
  .update(String(LEDGER_ENGINE) + "\n" + ENGINE_RULES.join("\n") + "\n" + ENGINE_SOURCE_HASH)
  .digest("hex")
  .slice(0, 12);
const LEDGER_KEEP_MAX = 250;
const LEDGER_SAVE_DELAY_MS = 1500;
/** Registry associations change when the user installs software, not every minute. */
const OPENWITH_TTL_MS = 10 * 60 * 1000;

/**
 * The per-file fields the panel renders.
 *
 * `uses` alone is ~30% of the payload and nothing on the client reads it, so it never leaves the
 * host. Three more fields were dropped for the same reason on 2026-12-04, after measuring the real
 * ledger (83 sessions / 3 167 rows / 1 559 457 B):
 *
 *   name      -6.1% raw, -11.6% gzip   derived from `path` (the client already had `baseOf`)
 *   rel      -17.0% raw, -12.8% gzip   derived from `path` + the session's `cwd`
 *   sessionId  -12.0% raw,  -2.5% gzip  the session object above the row already carries it
 *
 * Together: **-38.8% raw / -28.5% gzip**, close to the review's 25-35% estimate, and it survives
 * gzip because these are short repeated strings that the compressor was already deduplicating only
 * partially. `category` is deliberately KEPT: it is decided by a ~200-entry classifier table
 * (extension map + whole-filename map + dotfile rule) and re-implementing that in the client would
 * be a second source of truth for the exact fact the ledger chip shows — the trade the category
 * table's own header warns about.
 */
function slimFile(file, stat) {
  const out = {
    path: file.path,
    category: file.category,
    reads: file.reads,
    writes: file.writes,
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
    firstUsedAt: file.firstUsedAt,
    lastUsedAt: file.lastUsedAt,
    created: file.created,
    // Data channel: dispatch (exact tool call) / code (program-text scan) / literal (path guess).
    // The panel marks the heuristic ones so a reader can tell which rows are inferred.
    via: file.via,
    exists: stat === undefined ? (file.exists ?? null) : stat.exists,
    // Current size on disk, or null when the file is gone. Part of the payload rather than
    // of the cached ledger: a file that grows does not change the log, so a cached size would
    // be wrong the moment the next write lands.
    bytes: stat === undefined ? (file.bytes ?? null) : stat.bytes
  };
  // Only present when the session used more than one spelling of the same Windows path (the
  // engine folds those into one row). Emitting an empty array for every row would cost bytes on
  // the 3 000-row payload for a shape almost no row has.
  if (Array.isArray(file.aliases) && file.aliases.length > 0) out.aliases = file.aliases;
  return out;
}

/**
 * Whether a cached ledger may be reused instead of folding the log again, ignoring the
 * exact-stamp case (which `replay` handles itself, because it also refreshes recency).
 *
 * Two reasons to reuse:
 * - no stamp available (the session directory layout is not the expected one): fall back to
 *   the adaptive TTL;
 * - a live session inside the replay floor: the log is growing while the agent streams, and a
 *   silent poll should cost a cache read rather than a full replay.
 *
 * Exported so `tools/cache-check.mjs` can pin these decisions without a live host.
 */
export function ledgerReusable(hit, options = {}) {
  if (hit === undefined || hit === null) return false;
  const live = options.live === true;
  const stamp = options.stamp ?? null;
  const floor = Number.isFinite(options.floor) ? options.floor : 0;
  const now = Number.isFinite(options.now) ? options.now : Date.now();
  const age = now - (hit.at ?? 0);
  if (stamp === null && hit.live === live && hit.ttl !== undefined && age < hit.ttl) return true;
  if (floor > 0 && live === true && age < floor) return true;
  return false;
}

/**
 * The cache invalidation graph (O05).
 *
 * Six caches were cleared by hand at five call sites, and the review counted what that cost:
 * 0.5.0 and 0.6.0 each shipped a "stale data after upgrade" defect because one of them was
 * forgotten (the 12-family classifier landed without bumping the ledger meaning, so 113 of 1 760
 * rows kept the wrong chip). A bigger TTL is not the fix — declaring, in one place, what each
 * cache is *derived from* is, because then a reason propagates instead of being remembered.
 *
 * The invariant that makes this a graph rather than a table: **a cache must be invalidated by
 * every reason that invalidates anything it is derived from**. `snapshot` is built from ledgers,
 * stats and titles, so it has to die whenever any of those dies; forgetting exactly that is the
 * defect class this table exists to prevent. `cacheGraphProblems()` checks it, and
 * `tools/cache-check.mjs` fails when it returns anything.
 *
 * `registry` is deliberately cleared by nothing: the Windows association tables cannot change
 * under a running process in any way this plugin observes, and re-enumerating them costs a dozen
 * `reg.exe` spawns.
 */
/**
 * Inputs that are not caches of ours: the session log on disk, the engine rules, the filesystem,
 * the host's title service, the Windows registry / shell icon extraction. A `derivedFrom` entry is
 * either another cache's name or one of these, which is why the consistency check needs the list.
 */
export const CACHE_SOURCES = Object.freeze(["logStamp", "engineFingerprint", "disk", "hostTitle", "registryHive", "shellIcon"]);

/**
 * The listing cache's entry point, exported for the boundary assertions.
 *
 * `listSessions()` is the host's directory walk and it was 98% of a `scope=current` request.
 * "Fresh enough" is not a guess here: a page of session *headers* only decides which ids to offer,
 * and every document in them still comes from a replay of that session's own log. So a few
 * seconds of staleness cannot misreport a document — the worst case is a session that was created
 * three seconds ago showing up on the next poll.
 *
 * Exported so `tools/perf-check.mjs` can pin both directions (hit inside the window, miss outside
 * it) without starting a host.
 *
 * @param {{at: number, listed: Array}|undefined} hit current cache entry
 * @param {number} now current clock
 * @param {number} [ttl] reuse window in ms
 * @returns {boolean} true when `hit.listed` may be served instead of calling the host
 */
export function sessionListReusable(hit, now, ttl = SESSION_LIST_TTL_MS) {
  if (hit === undefined || hit === null) return false;
  if (!Array.isArray(hit.listed)) return false;
  if (!Number.isFinite(hit.at) || !Number.isFinite(now)) return false;
  const window = Number.isFinite(ttl) && ttl > 0 ? ttl : SESSION_LIST_TTL_MS;
  const age = now - hit.at;
  return age >= 0 && age < window;
}

export const CACHE_GRAPH = Object.freeze({
  ledger: { medium: "memory+disk", derivedFrom: ["logStamp", "engineFingerprint"], clearedBy: ["engine", "log"] },
  knownPaths: { medium: "memory", derivedFrom: ["ledger"], clearedBy: ["engine", "log"] },
  // The host's session listing, shared across requests for a few seconds (see
  // SESSION_LIST_TTL_MS). It is derived from the log directory itself, so a log change invalidates it.
  sessions: { medium: "memory", derivedFrom: ["logStamp"], clearedBy: ["log"] },
  exists: { medium: "memory", derivedFrom: ["disk"], clearedBy: ["disk"] },
  titles: { medium: "memory+disk", derivedFrom: ["hostTitle"], clearedBy: ["titles"] },
  snapshot: { medium: "memory", derivedFrom: ["ledger", "exists", "titles"], clearedBy: ["engine", "log", "disk", "titles"] },
  uses: { medium: "memory", derivedFrom: ["logStamp", "engineFingerprint"], clearedBy: ["engine", "log"] },
  openWith: { medium: "memory", derivedFrom: ["registry"], clearedBy: ["registry"] },
  icons: { medium: "memory+disk", derivedFrom: ["registry", "shellIcon"], clearedBy: ["registry"] },
  registry: { medium: "memory", derivedFrom: ["registryHive"], clearedBy: [] }
});

/** Every cache a reason must invalidate, in declaration order. */
export function cachesInvalidatedBy(reason) {
  return Object.keys(CACHE_GRAPH).filter((name) => CACHE_GRAPH[name].clearedBy.includes(reason));
}

/**
 * Why the graph is inconsistent, as a list of readable problems. Empty means consistent.
 *
 * Two things are checked: every `derivedFrom` name is a real cache or a declared external source
 * (a typo would silently make a dependency invisible), and the closure above holds.
 */
export function cacheGraphProblems() {
  const problems = [];
  const names = Object.keys(CACHE_GRAPH);
  for (const name of names) {
    const entry = CACHE_GRAPH[name];
    for (const source of entry.derivedFrom) {
      if (CACHE_SOURCES.includes(source)) continue;
      if (!names.includes(source)) {
        problems.push(name + " is derived from unknown source " + source);
        continue;
      }
      for (const reason of CACHE_GRAPH[source].clearedBy) {
        if (!entry.clearedBy.includes(reason)) {
          problems.push(name + " depends on " + source + " but is not cleared by \"" + reason + "\"");
        }
      }
    }
  }
  return problems;
}

/**
 * Remove cache files that earlier versions wrote and nothing reads now.
 *
 * `doc-ledger-snapshot.json.gz` cached the whole `/api/all` response before per-session
 * ledgers replaced it: 32 KB of dead weight that would otherwise sit in `~/.dsh` forever.
 * (The icon directory has its own TTL pruning in `pruneIcons`, so it is not repeated here.)
 *
 * Exported with an explicit `dir` so `tools/cache-check.mjs` can prove the deletion against a
 * temporary directory. Returns the names it actually removed.
 */
export function cleanObsoleteFiles(dir) {
  const target = dir ?? dshHome();
  const gone = [];
  for (const name of ["doc-ledger-snapshot.json.gz", "doc-ledger-snapshot.json"]) {
    try {
      const file = join(target, name);
      if (existsSync(file)) {
        rmSync(file, { force: true });
        gone.push(name);
      }
    } catch {
      /* an undeletable leftover is not worth a warning */
    }
  }
  return gone;
}
  /**
   * `listSessions()` rows -> flat records with a guaranteed non-empty id.
   *
   * The host returns `{ header: { id, createdAt, cwd, agentPreset }, live, persisted }`, but
   * older shapes put those fields at the top level, so every field is read from both. Records
   * without an id are dropped: they cannot be replayed or addressed.
   */
  export function normalizeRecords(listed, limit) {
    const all = Array.isArray(listed) ? listed : [];
    // A falsy/non-positive limit means "every record": the caller wants to filter before paging.
    const page = Number(limit) > 0 ? all.slice(0, limit) : all;
    return page.map((item) => {
      const header = item?.header ?? item ?? {};
      const id = header.id ?? item?.id ?? item?.sessionId ?? "";
      const createdAt = header.createdAt ?? item?.createdAt ?? null;
      const cwd = header.cwd ?? item?.cwd ?? "";
      const agentPreset = header.agentPreset ?? item?.agentPreset ?? null;
      return {
        header: { id, createdAt, cwd, agentPreset },
        id,
        createdAt,
        cwd,
        agentPreset,
        live: item?.live === true,
        // A subagent names its parent here; the panel turns it into "jump to parent".
        parentSession: typeof header.parentSession === "string" ? header.parentSession : null,
      };
    }).filter((record) => record.id !== "");
  }

export function apply(ctx, config = {}) {
  // Validated like the other two knobs: 0 / -5 / NaN used to empty or truncate the panel silently.
  const maxSessions = maxSessionsFromConfig(config.maxSessions);
  // The client bundle hard-codes the same path (`var BASE = "/doc-ledger"` in 00-head.js), so a
  // configurable base path could only ever half-work: the host would serve one prefix while the
  // panel called another. Rather than advertise a setting that breaks the panel, the value is
  // accepted only when it is the one the client was built with; anything else is ignored loudly.
  const DEFAULT_BASE = "/doc-ledger";
  let base = DEFAULT_BASE;
  if (typeof config.basePath === "string" && config.basePath !== "" && config.basePath !== DEFAULT_BASE) {
    const wanted = String(config.basePath).replace(/\/$/, "");
    if (typeof ctx.logger?.warn === "function") {
      ctx.logger.warn("[doc-ledger] basePath=" + wanted + " is ignored: the client bundle is built for " + DEFAULT_BASE);
    }
  }
  /** sessionId -> { ledger, live, at } */
  const cache = new Map();

  /**
   * Paths this ledger knows about. Preview and open only ever address a document from the
   * panel, so anything else — C:\\Windows\\win.ini included — is not this plugin's business.
   * Windows paths compare case-insensitively.
   */
  /**
   * One shared `listSessions()` result: `{ at, listed }`, or null.
   *
   * Declared next to the other caches so the invalidation graph stays readable, and cleared by
   * `invalidate("log")`. `force=1` / `timing=1` bypass it through `invalidate("disk")`… which does
   * NOT clear it, so `handleAll` passes `fresh` explicitly instead — a refresh must not be served
   * the very listing it is trying to replace.
   */
  let sessionListCache = null;
  let ledgerEpoch = 0;
  let knownPaths = new Set();
  /** Subset of `knownPaths` backed by exact evidence (dispatch / code), not a bare guess. */
  let previewPaths = new Set();
  let knownPathsEpoch = -1;
  /** P3-02: extensions that really occur in the ledgers; recomputed with the path allowlist. */
  let ledgerExts = new Set();
  let ledgerExtsEpoch = -1;

  /**
   * Two allowlists, because the two questions are not the same.
   *
   * `knownPaths` answers "did any ledger mention this path" and gates `/api/open` / `/api/openwith`
   * (launching a program on a file the session demonstrably talked about is a user action).
   * `previewPaths` answers "do we have *evidence* this is a document of this session", and it is
   * what `/api/file` reads from.
   *
   * The gap was measured: `GET /api/file?path=C:\Windows\win.ini` returned 200 and the file body,
   * because `win.ini` had appeared as a bare string in some session and the `literal` channel had
   * guessed it was a document. That channel is 29% of all rows on this machine and is pure
   * pattern-matching, so "the ledger mentions it" is not evidence a reader may read arbitrary
   * files through the preview route. `dispatch` (a real tool call) and `code` (a program that
   * names the path next to an fs/tool call) stay previewable; a `literal`-only row keeps
   * "open with" and loses "preview", and the panel greys the preview entry for it.
   */
  function knownPathSet() {
    loadLedgerCache();
    if (knownPathsEpoch === ledgerEpoch) return knownPaths;
    const gate = ledgerPathGate([...cache.values()].map((entry) => entry?.ledger), runtimeDialect);
    knownPaths = gate.known;
    previewPaths = gate.previewable;
    knownPathsEpoch = ledgerEpoch;
    return knownPaths;
  }

  function isKnownPath(path) {
    if (typeof path !== "string" || path === "") return false;
    knownPathSet();
    const key = runtimeDialect === "win32" ? path.toLowerCase() : localPathKey(path, runtimeDialect);
    return key !== "" && knownPaths.has(key);
  }

  /** True when the path is in a ledger AND is not a bare `literal` guess (preview gate). */
  function isPreviewablePath(path) {
    if (typeof path !== "string" || path === "") return false;
    knownPathSet();
    const key = runtimeDialect === "win32" ? path.toLowerCase() : localPathKey(path, runtimeDialect);
    return key !== "" && previewPaths.has(key);
  }

  function readEvents(read) {
    if (Array.isArray(read)) return read;
    return Array.isArray(read?.events) ? read.events : [];
  }

  /**
   * Cheap content fingerprint: enough to tell "nothing happened since the last replay"
   * apart from "a file was read/written again", without diffing the whole ledger.
   */
  function ledgerFingerprint(ledger) {
    let latest = 0;
    for (const file of ledger.files ?? []) {
      if ((file.lastUsedAt ?? 0) > latest) latest = file.lastUsedAt ?? 0;
      if ((file.updatedAt ?? 0) > latest) latest = file.updatedAt ?? 0;
    }
    const counts = ledger.counts ?? {};
    return {
      key: (counts.files ?? 0) + ":" + (counts.reads ?? 0) + ":" + (counts.writes ?? 0) + ":" + latest,
      latest,
    };
  }

  /**
   * Sessions that are open but idle keep their `live` flag forever (crashed or abandoned
   * windows). Re-replaying those on every poll used to cost ~0.8 s; when their documents
   * have not moved for a while they are treated like cold sessions instead.
   */
  const ABANDONED_IDLE_MS = 15 * 60 * 1000;

  /**
   * Replaying a cold session means decompressing one log; on a cold disk that is
   * hundreds of milliseconds each, so a few run at once instead of one after another.
   *
   * Read from `config.replayConcurrency` so a real machine can be measured at several fan-outs
   * with `timing=1` without editing code. The DEFAULT IS STILL 4 — the earlier analysis said
   * "measure first, change later", so no value is silently raised here. Invalid values (missing,
   * non-integer, outside 1..16) fall back to 4; no profile / `cordis.patch.yml` change is needed.
   */
  const REPLAY_CONCURRENCY = replayConcurrencyFromConfig(config.replayConcurrency);
  /** Effective snapshot reuse window; reported by /api/config so timing=1 can prove it. */
  const SNAPSHOT_TTL_MS = snapshotTtlMsFromConfig(config.snapshotTtlMs);

  /** Run `worker` over `items` with at most `limit` in flight; preserves order. */
  async function mapPool(items, limit, worker) {
    const results = new Array(items.length);
    let cursor = 0;
    const runners = [];
    for (let slot = 0; slot < Math.min(limit, items.length); slot += 1) {
      runners.push((async () => {
        while (true) {
          const index = cursor;
          cursor += 1;
          if (index >= items.length) return;
          results[index] = await worker(items[index], index);
        }
      })());
    }
    await Promise.all(runners);
    return results;
  }

  /**
   * A session log never changes once the session is closed, and it grows while one is
   * running. `size + mtime` therefore identifies the exact content of a log: replay only
   * what actually moved instead of replaying every closed session on a 5 minute timer.
   * Returns id -> stamp, or null when the layout is not what we expect (fall back to TTL).
   */
  let sessionLogIndexCache = { at: 0, rootKey: "", map: null };
  function sessionLogIndex() {
    const now = Date.now();
    const rootKey = dshHome();
    if (now - sessionLogIndexCache.at < 1000 && sessionLogIndexCache.rootKey === rootKey) return sessionLogIndexCache.map;
    try {
      const root = join(rootKey, "sessions");
      if (!existsSync(root)) {
        sessionLogIndexCache = { at: now, rootKey, map: null };
        return null;
      }
      const index = new Map();
      for (const project of readdirSync(root, { withFileTypes: true })) {
        if (!project.isDirectory()) continue;
        let entries;
        try {
          entries = readdirSync(join(root, project.name), { withFileTypes: true });
        } catch {
          continue;
        }
        for (const entry of entries) {
          if (!entry.isDirectory()) continue;
          try {
            const file = join(root, project.name, entry.name, "session.v4.jsonl.zstd");
            const info = statSync(file);
            index.set(entry.name, {
              stamp: info.size + ":" + Math.round(info.mtimeMs),
              file,
              size: info.size,
              mtime: info.mtimeMs
            });
          } catch {
            /* a session without a log simply keeps using the TTL */
          }
        }
      }
      sessionLogIndexCache = { at: now, rootKey, map: index.size > 0 ? index : null };
      return sessionLogIndexCache.map;
    } catch {
      sessionLogIndexCache = { at: now, rootKey, map: null };
      return null;
    }
  }

  /**
   * `exists` and `bytes` are properties of the disk right now, not of the log, so they are
   * resolved per snapshot (and cached for a few seconds) instead of being baked into the
   * cached ledger. One `statSync` answers both — asking twice for the same file would double
   * the syscall count on a 900-row table for no reason.
   */
  /**
   * The single invalidation entry point (O05).
   *
   * Every cache in `CACHE_GRAPH` is cleared from here, by reason, so "which caches must die when
   * X changes" is answered by the graph instead of by whoever is editing the call site. The two
   * behaviours this replaces are the ones that caused defects: `force=1` clearing `existsCache`
   * by hand in `handleAll` (one site, easy to forget in the next route), and nothing clearing
   * the snapshot cache when a stat changed.
   *
   * Returns the names actually cleared, which is what the cache-check pins.
   *
   * Runtime only calls `invalidate("disk")` (from force/timing). `log` / `titles` / `engine`
   * have no call site: those changes are represented by the data-version comparison in
   * `handleAll` instead. The declared graph is still the single source of truth.
   */
  function invalidate(reason) {
    const cleared = [];
    for (const name of cachesInvalidatedBy(reason)) {
      if (name === "exists") { existsCache.clear(); cleared.push(name); }
      else if (name === "snapshot") { snapshotCache.clear(); cleared.push(name); }
      else if (name === "uses") { usesCache.clear(); cleared.push(name); }
      else if (name === "knownPaths") { knownPathsEpoch = -1; ledgerExtsEpoch = -1; cleared.push(name); }
      else if (name === "sessions") { sessionListCache = null; cleared.push(name); }
      else if (name === "registry") { regCache.clear(); regRawCache.clear(); cleared.push(name); }
      // ledger / titles are derived from the log or the host and have their own persistence; a
      // blanket clear would throw away work the next request has to redo, so they are only
      // recorded here. Their real invalidation is the fingerprint/stamp comparison in replay().
      else if (name === "ledger" || name === "titles" || name === "icons" || name === "openWith") cleared.push(name);
    }
    return cleared;
  }

  /**
   * The existence cache (TTL + batch LRU + the local-path guard) lives in
   * lib/exists-cache.js — it was a 60-line island inside a 2,500-line apply().
   */
  const runtimeDialect = dialectOf(process.platform);
  const existsCache = createExistsCache({ platform: runtimeDialect });
  const desktopFiles = hostDesktopFiles(ctx);
  const activeDesktopControllers = new Set();
  const statOf = existsCache.statOf;
  const rememberExists = existsCache.remember;


  async function replay(query, record, options = {}) {
    const sessionId = record.id;
    const live = record.live;
    const stamp = options.stamp ?? null;
    const log = options.log ?? null;
    const floor = Number.isFinite(options.floor) ? options.floor : 0;
    const hit = cache.get(sessionId);
    // Exact invalidation: the cached ledger is reused while the log bytes are the same,
    // no matter how old the entry is. Closed sessions therefore never replay twice.
    if (hit !== undefined && stamp !== null && hit.stamp === stamp) {
      hit.at = Date.now();
      return hit.ledger;
    }
    if (ledgerReusable(hit, { live, stamp, floor })) return hit.ledger;
    let ledger = null;
    let state = null;
    let logOffset = null;
    // Standard host logs are multi-frame zstd appends. Keep the folded state and byte offset
    // in memory so a live session pays only for the new tail instead of decoding the full log
    // every time it changes. Any torn/replaced frame falls back to a full rebuild.
    if (hit?.state && log?.file && hit.file === log.file && Number.isInteger(hit.offset)) {
      try {
        const tail = decodeLogSince(log.file, hit.offset);
        if (tail.reset !== true && tail.events.length > 0) {
          state = hit.state;
          for (const event of tail.events) {
            if (event.type !== "session") applyEvent(state, event);
          }
          ledger = finalize(state);
          logOffset = tail.nextOffset;
        }
      } catch {
        /* fall through to a full rebuild */
      }
    }
    if (ledger === null && log?.file) {
      try {
        const full = decodeLogSince(log.file, 0);
        if (full.reset !== true) {
          state = createLedger(record.header, { platform: runtimeDialect });
          for (const event of full.events) {
            if (event.type !== "session") applyEvent(state, event);
          }
          ledger = finalize(state);
          logOffset = full.nextOffset;
        }
      } catch {
        /* host API remains the compatibility fallback */
      }
    }
    if (ledger === null) {
      // Folded inline on purpose: the host decode dominates (measured 446-1 800 ms), while the
      // fold is ~17 ms and a worker's structured clone made it slower.
      const events = readEvents(await query.readSession(sessionId));
      state = createLedger(record.header, { platform: runtimeDialect });
      for (const event of events) {
        if (event.type !== "session") applyEvent(state, event);
      }
      ledger = finalize(state);
    }
    const fingerprint = ledgerFingerprint(ledger);
    const unchanged = hit !== undefined && hit.fingerprint === fingerprint.key;
    const idle = unchanged ? Math.min((hit.idle ?? 0) + 1, 4) : 0;
    let ttl = COLD_TTL_MS;
    if (live === true) {
      const fresh = options.fresh === true;
      if (fresh) ttl = LIVE_TTL_MS;
      else if (fingerprint.latest > 0 && Date.now() - fingerprint.latest > ABANDONED_IDLE_MS) ttl = COLD_TTL_MS;
      else ttl = Math.min(LIVE_TTL_MS * Math.pow(2, idle), 20 * 1000);
    }
    cache.set(sessionId, {
      ledger,
      live,
      at: Date.now(),
      fingerprint: fingerprint.key,
      idle,
      ttl,
      stamp,
      state,
      offset: logOffset,
      file: logOffset === null ? null : log?.file ?? null
    });
    ledgerEpoch += 1;
    ledgerDirty = true;
    return ledger;
  }

  function titlesOf(snapshots, ids) {
    const titles = new Map();
    if (!Array.isArray(snapshots)) return titles;
    for (let i = 0; i < snapshots.length && i < ids.length; i++) {
      const entry = snapshots[i];
      if (entry === null || entry === undefined || entry.status === "rejected") continue;
      const raw = entry.value?.title ?? entry.value?.text;
      const title = typeof raw === "string" ? raw : raw?.title ?? raw?.text ?? raw?.value ?? null;
      if (typeof title === "string" && title.trim() !== "") titles.set(ids[i], title.trim());
    }
    return titles;
  }

  /**
   * id -> { title, at, fetchedAt }. `at` is the last successful read and slides forward on
   * every use, so a title that is being displayed never expires under the user. Entries are
   * persisted: reading 40 titles from storage costs ~1.2 s, and a restart should not pay it.
   */
  const titleCache = new Map();
  /**
   * Bumped only when a fetched title actually differs from the cached one. Together with
   * `ledgerEpoch` it forms `snapshotVersion()`, the data-change half of the snapshot cache's
   * validity rule (TTL alone would let a 9 s TTL hide a rename for the whole period).
   */
  let titleVersion = 0;
  let titleCacheLoaded = false;
  let titleSaveTimer = null;
  let titleRefreshTimer = null;
  let titleRefreshBusy = false;

  function loadTitleCache() {
    if (titleCacheLoaded) return;
    titleCacheLoaded = true;
    try {
      if (!existsSync(titleFile())) return;
      const parsed = JSON.parse(readFileSync(titleFile(), "utf8"));
      for (const [id, entry] of Object.entries(parsed ?? {})) {
        const title = typeof entry?.title === "string" ? entry.title : null;
        const at = Number(entry?.at ?? 0);
        const fetchedAt = Number(entry?.fetchedAt ?? at);
        if (at > 0) titleCache.set(id, { title, at, fetchedAt });
      }
    } catch {
      /* a corrupt cache is not fatal: titles are refetched on demand */
    }
  }

  function saveTitleCacheSoon() {
    if (titleSaveTimer !== null) return;
    titleSaveTimer = setTimeout(() => {
      titleSaveTimer = null;
      try {
        const entries = [...titleCache.entries()].sort((a, b) => b[1].at - a[1].at).slice(0, 300);
        const out = {};
        for (const [id, entry] of entries) out[id] = { title: entry.title, at: entry.at, fetchedAt: entry.fetchedAt };
        mkdirSync(dirname(titleFile()), { recursive: true });
        const tmp = titleFile() + ".tmp";
        writeFileSync(tmp, JSON.stringify(out), "utf8");
        renameSync(tmp, titleFile());
      } catch {
        /* persisting titles is best effort */
      }
    }, 2000);
    if (typeof titleSaveTimer.unref === "function") titleSaveTimer.unref();
  }

  /** Read titles for the given ids and store them; never throws. */
  async function fetchTitles(query, ids) {
    loadTitleCache();
    const now = Date.now();
    let fetched = new Map();
    try {
      fetched = titlesOf(await query.readTitleSnapshots(ids), ids);
    } catch {
      fetched = new Map();
    }
    const failed = fetched.size === 0;
    let changed = false;
    for (const id of ids) {
      const previous = titleCache.get(id);
      const fresh = fetched.get(id);
      if (fresh !== undefined && fresh !== previous?.title) changed = true;
      const title = fresh ?? previous?.title ?? null;
      // On failure keep the old title but retry soon instead of waiting the full TTL.
      const at = failed ? now - TITLE_TTL_MS + 30 * 1000 : now;
      titleCache.set(id, { title, at, fetchedAt: failed ? (previous?.fetchedAt ?? 0) : now });
    }
    // A rename is a data change: the snapshot cache must not keep serving the old title for the
    // rest of its 9 s TTL. `snapshotVersion()` reads this counter on every silent poll.
    if (changed === true) titleVersion += 1;
    saveTitleCacheSoon();
    return fetched;
  }

  /** Stale titles refresh in the background: the response never waits for them. */
  function refreshTitlesSoon(query, ids) {
    if (titleRefreshTimer !== null || titleRefreshBusy) return;
    titleRefreshTimer = setTimeout(() => {
      titleRefreshTimer = null;
      titleRefreshBusy = true;
      fetchTitles(query, ids).catch(() => {}).then(() => {
        titleRefreshBusy = false;
      });
    }, 400);
    if (typeof titleRefreshTimer.unref === "function") titleRefreshTimer.unref();
  }

  let ledgersLoaded = false;
  let ledgerSaveTimer = null;
  let ledgerDirty = false;
  /** Last failed projection write, surfaced through /api/config.degraded (P2-01). */
  let ledgerPersistProblem = null;

  /**
   * Only the fields the panel and the fingerprint read; `uses` is deliberately dropped.
   * `via` is kept: it is one short string per row and it changes what the row means, so a
   * disk-restored cache must not lose it (that was the point of O03-A).
   */
  function ledgerForDisk(ledger) {
    return {
      sessionId: ledger.sessionId,
      createdAt: ledger.createdAt ?? null,
      cwd: ledger.cwd ?? "",
      agentPreset: ledger.agentPreset ?? null,
      // Needed after a restart: an untitled subagent's card falls back to this label, and a
      // disk-restored ledger must not turn back into a raw session id.
      subagentLabel: ledger.subagentLabel ?? null,
      counts: ledger.counts,
      files: (ledger.files ?? []).map((file) => ({
        name: file.name,
        path: file.path,
        rel: file.rel,
        category: file.category,
        reads: file.reads,
        writes: file.writes,
        createdAt: file.createdAt ?? null,
        updatedAt: file.updatedAt ?? null,
        firstUsedAt: file.firstUsedAt ?? null,
        lastUsedAt: file.lastUsedAt ?? null,
        created: file.created ?? null,
        via: file.via ?? null,
        // Windows case folding collapses spellings into one row; the aliases must survive the
        // disk round-trip or a restart would silently drop them again.
        aliases: Array.isArray(file.aliases) && file.aliases.length > 0 ? file.aliases : undefined,
      })),
    };
  }

  function loadLedgerCache() {
    if (ledgersLoaded) return;
    ledgersLoaded = true;
    try {
      const ledgerFile = ledgerCacheFile();
      if (!existsSync(ledgerFile)) return;
      const parsed = JSON.parse(gunzipSync(readFileSync(ledgerFile)).toString("utf8"));
      if (parsed?.version !== LEDGER_VERSION) return;
      // A file written by another dialect/identity algorithm or rules we no longer run is
      // discarded wholesale; cached entries from one platform must never seed another.
      if (parsed.engine !== ENGINE_FINGERPRINT) return;
      if (parsed.dialect !== runtimeDialect || parsed.identityVersion !== LEDGER_IDENTITY_VERSION) return;
      for (const [id, entry] of Object.entries(parsed.entries ?? {})) {
        if (typeof entry?.stamp !== "string" || entry?.ledger?.counts === undefined) continue;
        if (entry.engine !== ENGINE_FINGERPRINT) continue;
        // at: 0 keeps the TTL fallback from trusting a stale entry when no stamp is available.
        cache.set(id, { ledger: entry.ledger, live: false, at: 0, fingerprint: entry.fingerprint ?? "", idle: 0, ttl: COLD_TTL_MS, stamp: entry.stamp });
        ledgerEpoch += 1;
      }
    } catch {
      /* an unreadable cache only costs one slow build */
    }
  }

  function saveLedgerCacheSoon() {
    if (ledgerSaveTimer !== null) return;
    ledgerSaveTimer = setTimeout(() => {
      ledgerSaveTimer = null;
      if (ledgerDirty !== true) return;
      const ledgerFile = ledgerCacheFile();
      try {
        const entries = [...cache.entries()]
          .filter(([, entry]) => typeof entry.stamp === "string")
          .sort((left, right) => (right[1].at ?? 0) - (left[1].at ?? 0))
          .slice(0, LEDGER_KEEP_MAX);
        if (entries.length === 0) {
          // Nothing stamp-backed to write: that is a successful no-op, not a failure.
          ledgerDirty = false;
          ledgerPersistProblem = null;
          return;
        }
        const out = { version: LEDGER_VERSION, engine: ENGINE_FINGERPRINT, dialect: runtimeDialect, identityVersion: LEDGER_IDENTITY_VERSION, savedAt: Date.now(), entries: {} };
        for (const [id, entry] of entries) {
          out.entries[id] = {
            stamp: entry.stamp,
            engine: ENGINE_FINGERPRINT,
            fingerprint: entry.fingerprint ?? "",
            ledger: ledgerForDisk(entry.ledger),
          };
        }
        mkdirSync(dirname(ledgerFile), { recursive: true });
        const tmp = ledgerFile + ".tmp";
        writeFileSync(tmp, gzipSync(Buffer.from(JSON.stringify(out), "utf8")));
        renameSync(tmp, ledgerFile);
        // P2-01: clear the dirty flag ONLY after the atomic rename succeeded. Clearing it before
        // the try (the old code) lost the newest fold forever on a disk-full / permission error,
        // and the next restart silently resumed from the stale stamp.
        ledgerDirty = false;
        ledgerPersistProblem = null;
      } catch (error) {
        // Keep the batch dirty so the next scheduled save retries it, and report the REAL failure
        // through /api/config.degraded instead of swallowing it. The message never contains a
        // credential: this is a filesystem error string only.
        ledgerDirty = true;
        ledgerPersistProblem = String(error?.message ?? error).slice(0, 300);
        if (typeof ctx.logger?.warn === "function") {
          ctx.logger.warn("[doc-ledger] ledger projection not persisted: " + ledgerPersistProblem);
        }
      }
    }, LEDGER_SAVE_DELAY_MS);
    if (typeof ledgerSaveTimer.unref === "function") ledgerSaveTimer.unref();
  }

  /**
   * Remove cache files that earlier versions of this plugin wrote and nothing reads now.
   *
   * `doc-ledger-snapshot.json.gz` cached the whole `/api/all` response before per-session
   * ledgers replaced it. It is 32 KB of dead weight that would otherwise sit in `~/.dsh`
   * forever. (The icon directory has its own pruning in `pruneIcons`, keyed by TTL, so it is
   * deliberately not repeated here.)
   *
   * Best effort: a permission error must never stop the plugin from loading.
   */

  /**
   * @param liveIds ids of sessions that are still running (their title may change)
   *
   * Unknown ids block the response (first run, or a session created a moment ago); stale
   * ones do not — they are returned as-is and refreshed in the background.
   */
  async function titlesFor(query, ids, liveIds) {
    loadTitleCache();
    const now = Date.now();
    const titles = new Map();
    const stale = [];
    const missing = [];
    for (const id of ids) {
      const hit = titleCache.get(id);
      if (hit === undefined) {
        missing.push(id);
        continue;
      }
      if (hit.title !== null) titles.set(id, hit.title);
      const ttl = liveIds?.has(id) === true ? TITLE_TTL_LIVE_MS : TITLE_TTL_MS;
      if (now - hit.at >= ttl || now - hit.fetchedAt >= TITLE_HARD_TTL_MS) stale.push(id);
      else hit.at = now;
    }
    if (missing.length > 0) {
      const fetched = await fetchTitles(query, missing);
      for (const [id, title] of fetched) titles.set(id, title);
    }
    if (stale.length > 0) refreshTitlesSoon(query, stale);
    return titles;
  }

  /**
   * Content fingerprint of a snapshot: counts, latest stamp, missing marks and titles.
   *
   * Deliberately **does not** include the data channel. Polling compares this with what the client
   * already shows, and an unchanged revision means the panel re-renders nothing — that contract is
   * what the optimization review measured (0 DOM mutations across a 17 s poll). Folding `via` in
   * here, as an earlier 0.8.0 build did, meant a single row becoming exact re-rendered the whole
   * table: correct, but it silently rewrote the performance argument the review had accepted.
   *
   * The channel therefore has its own fingerprint below, and the client patches only the rows whose
   * channel actually changed.
   */
  function snapshotRev(sessions) {
    const hash = createHash("sha1");
    for (const session of sessions) {
      let latest = 0;
      let missing = 0;
      for (const file of session.files ?? []) {
        if ((file.lastUsedAt ?? 0) > latest) latest = file.lastUsedAt ?? 0;
        if ((file.updatedAt ?? 0) > latest) latest = file.updatedAt ?? 0;
        // A file disappearing from disk changes what the panel shows but no event, so the
        // revision has to carry it; the title is hashed for the same reason (rename).
        if (file.exists === false) missing += 1;
      }
      const counts = session.counts ?? {};
      hash.update(session.sessionId + ":" + (session.files?.length ?? 0) + ":" + (counts.reads ?? 0) + ":" + (counts.writes ?? 0) + ":" + latest + ":" + missing + ":" + (session.title ?? "") + "\n");
    }
    return hash.digest("hex").slice(0, 12);
  }

  /**
   * The data-channel fingerprint, keyed by path so the client can patch per row.
   *
   * A file's channel changes without any count moving (a program-text guess is later replaced by
   * an exact dispatch record), and the row's badge has to follow. Keeping it out of `rev` means the
   * "nothing changed → nothing re-renders" contract still holds for every other kind of poll, and
   * the client only touches the rows whose channel really moved.
   */
  function channelRev(sessions) {
    const hash = createHash("sha1");
    for (const session of sessions) {
      for (const file of session.files ?? []) {
        hash.update(String(file.path ?? "") + "=" + String(file.via ?? "") + "\n");
      }
    }
    return hash.digest("hex").slice(0, 12);
  }

    /**
     * Replay the wanted sessions and build the panel's `sessions[]`.
     *
     * Replaying is the expensive half, so it happens through `mapPool` (bounded concurrency) and
     * a failed session is skipped rather than failing the whole response.
     */
    async function foldSessions(query, wanted, options) {
      const preferredId = options.preferredId;
      const titles = options.titles ?? new Map();
      const logs = sessionLogIndex();
      // P2-02: a replay failure must not silently remove a session from the panel. Record the
      // REAL error (truncated, never a credential) against the session id; shapePayload carries
      // it as `warnings` so the client can render a per-session error state.
      const warnings = [];
      const ledgers = await mapPool(wanted, REPLAY_CONCURRENCY, async (record) => {
        try {
          return await replay(query, record, {
            fresh: record.id === preferredId,
            log: logs?.get(record.id) ?? null,
            stamp: logs?.get(record.id)?.stamp ?? null,
            floor: options.floor ?? 0
          });
        } catch (error) {
          warnings.push({ sessionId: record.id, reason: String(error?.message ?? error).slice(0, 300) });
          return null;
        }
      });
      const sessions = [];
      for (let index = 0; index < wanted.length; index += 1) {
        const record = wanted[index];
        const ledger = ledgers[index];
        if (ledger === null || ledger === undefined) continue;
        // Keep the session the client asked about even when it has no documents yet, so the
        // panel can say so instead of silently showing a different conversation.
        if (ledger.counts.files === 0 && record.id !== preferredId) continue;
        sessions.push({
          sessionId: ledger.sessionId || record.id,
          // DSH's title snapshot wins; an untitled subagent falls back to its durable descriptor
          // label (new Agent-Teams children have no session/title event); the id is the last
          // resort. Keeping the rule in lib/ledger.js makes it unit-testable without a host.
          title: displayTitleOf(record.id, titles.get(record.id), ledger),
          createdAt: ledger.createdAt ?? record.createdAt,
          cwd: ledger.cwd || record.cwd,
          agentPreset: ledger.agentPreset ?? record.agentPreset,
          live: record.live,
          parentSessionId: record.parentSession,
          counts: ledger.counts,
          // The session id is NOT stamped onto every row: the session object carries it, and
          // dropping it from 3 167 rows saved 12% of the raw payload (see slimFile). The client
          // re-attaches it when it needs a row-level id (the merged view already did).
          files: ledger.files.map((file) => slimFile(file, statOf(file.path))),
        });
      }
      sessions.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      return { sessions, warnings };
    }

    /**
     * How many sessions actually hold at least one document.
     *
     * Only sessions with documents are returned, so the page-size note has to count those or it
     * lies in both directions: this machine lists 64 sessions of which 8 never produced a row,
     * and the old note ("latest 40 of 64") promised 24 more that do not exist.
     *
     * Cost control: the page itself was just folded, and every other session that has ever been
     * served sits in the ledger cache with its `counts.files`. A record with no cached ledger is
     * counted as "may have documents" rather than replayed here — an overcount on a cold start
     * is recoverable (one more click), an extra 20 log replays on every poll is not.
     */
    function countSessionsWithDocuments(allRecords, pageSessions, preferredId) {
      const withFiles = new Set();
      for (const session of pageSessions) {
        if ((session.files?.length ?? 0) > 0) withFiles.add(session.sessionId);
        else if (session.sessionId === preferredId) withFiles.add(session.sessionId);
      }
      let unknown = 0;
      // The scope=current short path never reads the listing, so there is nothing to probe here:
      // the page already contains the one session that exists in this response.
      for (const record of allRecords ?? []) {
        if (withFiles.has(record.id)) continue;
        const hit = cache.get(record.id);
        if (hit === undefined) {
          // Never replayed here. A live session may grow documents at any moment, so it is
          // counted; a cold one is only counted once its cache entry says it has some.
          if (record.live === true) withFiles.add(record.id);
          else unknown += 1;
          continue;
        }
        if ((hit.ledger?.counts?.files ?? 0) > 0) withFiles.add(record.id);
      }
      // `unknown` records are not asserted either way: counting them keeps a cold start from
      // hiding a page the user has not loaded yet.
      return withFiles.size + unknown;
    }

    /**
     * The response body: revision, scope flags and the truncation notice.
     *
     * `totalSessions` is the number of sessions that actually have documents, because that is
     * what the panel counts down. It used to be the raw `listSessions()` length: this machine
     * lists 64 sessions but only 56 hold a document, so the summary claimed "latest 40 of 64"
     * while 8 of those can never appear, and a page that already showed everything still said
     * it was truncated. Both numbers travel now so the note can be honest about the gap.
     */
    function shapePayload(sessions, ctxInfo) {
      const { preferred, preferredId, listedCount, limit, scope } = ctxInfo;
      const withDocuments = ctxInfo.withDocuments ?? sessions.length;
      return {
        generatedAt: Date.now(),
        rev: snapshotRev(sessions),
        // Separate fingerprint for the data channel: a via-only change must not claim the whole
        // table changed (see snapshotRev) but must still be delivered so the badge can update.
        channelRev: channelRev(sessions),
        // Contract v1.1: coarse displayed-size fingerprint. `rev` stays byte-agnostic so a
        // `via` flip cannot re-render the table; this field drives row-tail size refresh only.
        statRev: statRevOf(sessions),
        warnings: Array.isArray(ctxInfo.warnings) ? ctxInfo.warnings : [],
        currentSessionId: preferred ? preferredId : (sessions[0]?.sessionId ?? null),
        sessions,
        partial: scope === "current" && preferred,
        totalSessions: withDocuments,
        listedSessions: listedCount,
        truncated: withDocuments > limit,
        maxSessions: limit,
      };
    }

    /**
     * The host's session listing, shared for `SESSION_LIST_TTL_MS`.
     *
     * `bypass` is for `force=1` / `timing=1`: a deliberate refresh must not be answered by the
     * listing it is trying to replace. Everything else shares one walk, because the panel polls
     * every 8 s and each poll otherwise paid the full 339 ms directory walk for the same 94 ids.
     */
    async function listSessionsShared(query, bypass) {
      const now = Date.now();
      if (bypass !== true && sessionListReusable(sessionListCache, now)) return sessionListCache.listed;
      const listed = await query.listSessions();
      sessionListCache = { at: Date.now(), listed: Array.isArray(listed) ? listed : [] };
      return sessionListCache.listed;
    }

    /**
     * The record for ONE session, built without walking the session directory.
     *
     * This is the `scope=current` short path. The full listing exists to answer "which sessions are
     * there, and in what order" — a question the current-session view does not ask: it already
     * knows the id, and it needs only that session's header and cwd, both of which are in the log
     * it is about to replay anyway. Measured cost of the walk it replaces: 339 ms of a 346 ms
     * request (`timing=1` on a real host, 2026-12-04 QA).
     *
     * Returns null when the claim cannot be honoured, so the caller falls back to the listing:
     *   - the id is unknown to this process AND has no log on disk (a bogus / deleted id);
     *   - the log index is unavailable (unexpected layout) — then "does it exist" is unanswerable.
     *
     * `live` is false here: a session whose log the host can read but whose header it did not
     * describe is by definition not being streamed to us, and the replay below refreshes it anyway
     * if it is.
     */
    // The session header is immutable for one log stamp. Remember the small parsed header
    // separately from the folded ledger so a timer expiry does not decode a long log twice.
    const currentHeaderCache = new Map();
    function currentHeaderFromLog(preferredId, log) {
      if (!log || typeof log.file !== "string" || log.file === "") return {};
      const stamp = log.stamp ?? (String(log.size) + ":" + String(log.mtime));
      const hit = currentHeaderCache.get(preferredId);
      if (hit !== undefined && hit.stamp === stamp && hit.file === log.file) return hit.fields;
      let fields = {};
      try {
        const decoded = decodeLogSince(log.file, 0);
        if (decoded.reset !== true) {
          const event = decoded.events.find((item) => item?.type === "session" && item.data && typeof item.data === "object");
          if (event !== undefined) {
            fields = {
              id: event.data.id,
              createdAt: event.data.createdAt,
              cwd: event.data.cwd,
              agentPreset: event.data.agentPreset,
            };
          }
        }
      } catch {
        /* an unreadable/torn log keeps the projection and cache fallbacks */
      }
      currentHeaderCache.delete(preferredId);
      currentHeaderCache.set(preferredId, { stamp, file: log.file, fields });
      while (currentHeaderCache.size > 256) {
        const oldest = currentHeaderCache.keys().next().value;
        if (oldest === undefined) break;
        currentHeaderCache.delete(oldest);
      }
      return fields;
    }

    function recordForCurrent(preferredId, logs) {
      if (typeof preferredId !== "string" || preferredId === "") return null;
      if (logs === null || logs === undefined) return null;
      const cached = cache.get(preferredId);
      const log = logs.get(preferredId);
      const hasLog = log !== undefined;
      // A session this process has replayed but whose log vanished is still worth showing: its
      // documents are known. Anything else needs a log on disk to be more than a guess.
      if (!hasLog && cached === undefined) return null;
      const known = cached?.ledger;
      const fromLog = hasLog ? currentHeaderFromLog(preferredId, log) : {};
      // Only a readable log may consult its projection metadata. A deleted log uses the existing
      // ledger cache alone, exactly as it did before this correction.
      let fromProjection = {};
      if (hasLog) {
        try { fromProjection = cachedMeta(dshHome(), preferredId) ?? {}; } catch { fromProjection = {}; }
      }
      const pick = (name, fallback) => {
        for (const source of [fromLog, fromProjection, known]) {
          if (source === null || source === undefined) continue;
          const value = source[name];
          if (value === undefined || value === null) continue;
          if (name === "cwd" && typeof value !== "string") continue;
          return value;
        }
        return fallback;
      };
      const createdAt = pick("createdAt", null);
      const cwd = pick("cwd", "");
      const agentPreset = pick("agentPreset", null);
      const headerId = typeof fromLog.id === "string" && fromLog.id !== "" ? fromLog.id : preferredId;
      return {
        header: {
          id: headerId,
          createdAt,
          cwd,
          agentPreset,
        },
        id: preferredId,
        createdAt,
        cwd,
        agentPreset,
        live: false,
        parentSession: null,
      };
    }

    /** Every session with at least one document, newest first. */
    async function snapshot(preferredId, options = {}) {
      const scope = options.scope === "current" ? "current" : "all";
      const requestedLimit = Number(options.limit);
      const limit = requestedLimit > 0 ? Math.min(300, Math.max(1, Math.floor(requestedLimit))) : maxSessions;
      const timing = options.timing === true ? {} : null;
      const bypassList = options.bypassList === true;
      const started = Date.now();
      loadLedgerCache();
      // The host call goes through the adapter (lib/host-compat.js), never through `ctx` directly:
      // a missing service then answers `available === false` here and throws a readable error from
      // any method call, instead of a `TypeError` nobody can act on.
      const query = hostSessions(ctx);
      if (query.available !== true) {
        // Same shape as a normal snapshot (contract v1.1): no `warning` string the client cannot
        // consume, but a `warnings[]` entry naming the unavailable session and the real reason.
        return shapePayload([], {
          preferred: false, preferredId: null, listedCount: 0, limit, scope, withDocuments: 0,
          warnings: [{ sessionId: preferredId ?? "", reason: "sessionQuery is unavailable in this profile" }]
        });
      }
      const preferred = preferredId !== null && preferredId !== undefined && preferredId !== "";

      // scope=current does NOT need the listing: it already knows the id, and the record can be
      // synthesized from the log index (see recordForCurrent). The full directory walk used to run
      // before this branch and was 98% of the request (measured 339 / 346 ms, 2026-12-04).
      let allRecords = null;
      let baseRecords = null;
      let listedCount = null;
      if (scope === "current" && preferred) {
        const record = recordForCurrent(preferredId, sessionLogIndex());
        if (record !== null) baseRecords = [record];
      }
      if (baseRecords === null) {
        const listed = await listSessionsShared(query, bypassList);
        listedCount = Array.isArray(listed) ? listed.length : 0;
        allRecords = normalizeRecords(listed, 0);
      }
      if (timing !== null) timing.listSessions = Date.now() - started;

      // One session asked for: pick it out of the FULL listing, before the page slice.
      //
      // The slice is a page-size limit for "all sessions". Applying it first meant a session
      // outside the top `limit` positions of `listSessions()` could never be opened on its own:
      // the panel showed "no documents in this session" while the same session listed 15 files
      // under "all sessions". Reproduced with a real id that sits at position 35 of 63 while the
      // default limit is 40 and six empty sessions ahead of it are dropped — it fell off the page
      // and `scope=current` filtered an array that no longer contained it.
      const records = baseRecords !== null
        ? baseRecords
        : scope === "current" && preferred
          ? allRecords.filter((record) => record.id === preferredId)
          : allRecords.slice(0, limit);
      const wanted = records;
      const ids = wanted.map((record) => record.id);
      const liveIds = new Set(wanted.filter((record) => record.live === true).map((record) => record.id));
      let titles = new Map();
      try {
        titles = await titlesFor(query, ids, liveIds);
      } catch {
        titles = new Map();
      }
      if (timing !== null) timing.titles = Date.now() - started - timing.listSessions;

      const folded = await foldSessions(query, wanted, { preferredId, titles, floor: options.floor ?? 0 });
      const sessions = folded.sessions;
      if (timing !== null) timing.replay = Date.now() - started - timing.listSessions - timing.titles;
      // Sessions that silently produce no rows (a session with no file activity at all) must not
      // be counted as "there is more to load": they can never appear, however often the user
      // clicks "load earlier". The page slice is `limit` records wide, so the honest total for
      // the truncation notice is the page plus however many of the remaining records still have
      // documents — counted with the cheap "has any document" probe, not a full fold.
      const withDocuments = countSessionsWithDocuments(allRecords, sessions, preferredId);
      const payload = shapePayload(sessions, { preferred, preferredId, listedCount, limit, scope, withDocuments, warnings: folded.warnings });
      if (timing !== null) payload.timings = Object.assign({}, timing, { total: Date.now() - started });
      saveLedgerCacheSoon();
      return payload;
    }

  /** Absolute Windows launcher paths: the host PATH can be scrubbed, so never trust a bare name. */
  const WINDIR = process.env.WINDIR || process.env.SystemRoot || "C:\\Windows";
  const EXPLORER = join(WINDIR, "explorer.exe");
  const RUNDLL = join(WINDIR, "System32", "rundll32.exe");
  const REG = join(WINDIR, "System32", "reg.exe");

  const regCache = new Map();
  const regRawCache = new Map();

  /**
   * One `reg.exe` query, cached forever by its argument list. Async on purpose: the
   * first "open with" enumeration spawns a dozen of these and used to block the whole
   * host event loop for a few hundred milliseconds.
   */
  function regRaw(args) {
    const key = args.join("|");
    const hit = regRawCache.get(key);
    if (hit !== undefined) return hit;
    const promise = execFileAsync(REG, args, { encoding: "utf8", windowsHide: true })
      .then((out) => out.stdout ?? "")
      .catch(() => "");
    regRawCache.set(key, promise);
    return promise;
  }

  /** Read one registry value; empty string when the key or value is absent. */
  async function regValue(key, name) {
    const cacheKey = key + "|" + (name === null ? "" : name);
    const hit = regCache.get(cacheKey);
    if (hit !== undefined) return hit;
    const args = name === null ? ["query", key, "/ve"] : ["query", key, "/v", name];
    const promise = regRaw(args).then((output) => {
      const line = output.split(/\r?\n/).find((row) => /REG_(SZ|EXPAND_SZ)/.test(row));
      if (line === undefined) return "";
      const parts = line.trim().split(/\s{2,}/);
      return parts[parts.length - 1] ?? "";
    });
    regCache.set(cacheKey, promise);
    return promise;
  }

  /**
   * Names declared by one registry key, in either of the two shapes the shell uses:
   * subkeys (HKCR\<progId>) or values (OpenWithProgids / OpenWithList).
   */
  async function regNames(key) {
    const cacheKey = "names|" + key;
    const hit = regCache.get(cacheKey);
    if (hit !== undefined) return hit;
    const promise = regRaw(["query", key]).then((output) => {
      const names = [];
      for (const raw of output.split(/\r?\n/)) {
        const line = raw.trim();
        if (line === "" || /^HKEY_/.test(line)) continue;
        // A value row looks like "Name    REG_SZ    data"; a subkey row is just the name.
        const name = /REG_/.test(line) ? line.split(/\s{2,}/)[0] : line;
        if (name === undefined || name === "" || name === "MRUList") continue;
        names.push(name);
      }
      return names;
    });
    regCache.set(cacheKey, promise);
    return promise;
  }

  /** The executable named by a shell "open" command line, without the %1 placeholder. */
  function exeFromCommand(command) {
    const match = /^\s*"([^"]+)"/.exec(command) ?? /^\s*(\S+\.exe)/i.exec(command);
    return match === null ? "" : match[1];
  }

  const EXE_LABEL = {
    "code.exe": "VS Code",
    "code - insiders.exe": "VS Code Insiders",
    "cursor.exe": "Cursor",
    "idea64.exe": "IntelliJ IDEA",
    "idea.exe": "IntelliJ IDEA",
    "notepad.exe": "记事本",
    "notepad++.exe": "Notepad++",
    "typora.exe": "Typora",
    "workbuddy.exe": "WorkBuddy",
    "wps.exe": "WPS",
    "winword.exe": "Word",
    "excel.exe": "Excel",
    "powerpnt.exe": "PowerPoint",
    "chrome.exe": "Chrome",
    "msedge.exe": "Edge",
    "firefox.exe": "Firefox",
    "git-bash.exe": "Git Bash",
    "explorer.exe": "文件资源管理器",
    "photos.exe": "照片",
    "photolaunch.exe": "照片",
    "iexplore.exe": "Internet Explorer",
    "winrar.exe": "WinRAR",
    "7zfm.exe": "7-Zip",
    "mspaint.exe": "画图"
  };

  /** Friendly program name for an executable path. */
  function exeLabel(exe) {
    if (exe === "") return "";
    const base = (exe.split(/[\\/]/).pop() ?? "").toLowerCase();
    return EXE_LABEL[base] ?? base.replace(/\.exe$/i, "");
  }

  /** Real application icons, extracted from the executable and cached as PNG. */
  const iconDir = () => join(dshHome(), "doc-ledger-icons");
  const ICON_CACHE_MAX = 300;
  const ICON_TTL_MS = 30 * 24 * 60 * 60 * 1000;
  /** exe -> cached PNG path, or null when extraction is known to fail (LRU order). */
  const iconCache = new Map();
  /** exe -> in-flight promise, so concurrent requests spawn PowerShell once. */
  const iconPending = new Map();
  let iconPruned = false;

  function rememberIcon(exe, file) {
    if (iconCache.has(exe)) iconCache.delete(exe);
    iconCache.set(exe, file);
    if (iconCache.size > ICON_CACHE_MAX) {
      const oldest = iconCache.keys().next().value;
      if (oldest !== undefined) iconCache.delete(oldest);
    }
  }

  /** Drop PNGs of uninstalled or upgraded programs so the cache cannot grow forever. */
  function pruneIcons() {
    if (iconPruned === true) return;
    iconPruned = true;
    const timer = setTimeout(() => {
      try {
        const cutoff = Date.now() - ICON_TTL_MS;
        for (const name of readdirSync(iconDir())) {
          const file = join(iconDir(), name);
          try {
            const info = statSync(file);
            if (info.isFile() && info.mtimeMs < cutoff) unlinkSync(file);
          } catch {
            /* a file that vanished mid-scan is fine */
          }
        }
      } catch {
        /* no icon directory yet */
      }
    }, 5000);
    if (typeof timer.unref === "function") timer.unref();
  }

  /** The PNG path one executable would use, without touching the disk beyond stat(). */
  function iconPlan(exe) {
    let stamp;
    try {
      stamp = statSync(exe).mtimeMs;
    } catch {
      return null;
    }
    const name = createHash("sha1").update(exe.toLowerCase() + "|" + stamp).digest("hex") + ".png";
    return { exe, file: join(iconDir(), name) };
  }

  function iconOnDisk(file) {
    try {
      return existsSync(file) && statSync(file).size > 0;
    } catch {
      return false;
    }
  }

  /** One PowerShell start for N icons, then a per-file existence check. */
  function runIconBatch(jobs) {
    return new Promise((resolve) => {
      const listFile = join(tmpdir(), "doc-ledger-icons-" + process.pid + "-" + Date.now() + ".txt");
      const lines = jobs.map((job) => job.exe + "|" + job.file).join("\r\n");
      try {
        mkdirSync(iconDir(), { recursive: true });
        // A BOM keeps Windows PowerShell from re-reading the paths as ANSI.
        writeFileSync(listFile, "\uFEFF" + lines, "utf8");
      } catch {
        resolve(new Set());
        return;
      }
      const powershell = join(WINDIR, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
      const script = [
        "Add-Type -AssemblyName System.Drawing",
        "$out = New-Object System.Collections.Generic.List[string]",
        "foreach ($line in (Get-Content -LiteralPath $env:DOC_LEDGER_ICON_LIST -Encoding UTF8)) {",
        "  $parts = $line.Split([char]124)",
        "  if ($parts.Length -lt 2) { continue }",
        "  try {",
        "    $icon = [System.Drawing.Icon]::ExtractAssociatedIcon($parts[0])",
        "    if ($icon -ne $null) { $icon.ToBitmap().Save($parts[1], [System.Drawing.Imaging.ImageFormat]::Png); $icon.Dispose() }",
        "  } catch { }",
        "}"
      ].join("; ");
      execFileAsync(powershell, ["-NoProfile", "-NonInteractive", "-Command", script], {
        encoding: "utf8",
        timeout: 20000,
        windowsHide: true,
        env: Object.assign(launchEnv(), { DOC_LEDGER_ICON_LIST: listFile })
      }).then(() => {
        const ok = new Set();
        for (const job of jobs) if (iconOnDisk(job.file)) ok.add(job.file);
        resolve(ok);
      }, () => resolve(new Set())).finally(() => {
        try {
          unlinkSync(listFile);
        } catch {
          /* temp file cleanup is best effort */
        }
      });
    });
  }

  /**
   * Real Windows file icons, extracted per *extension* through the shell.
   *
   * `app.getFileIcon` (Electron) would be the obvious route, but the plugin's host half runs in
   * a plain Node child of Electron: `process.versions.electron` is undefined there, so there is
   * no `app` object and no `electron` module to require. `SHGetFileInfo` from shell32 is the
   * association Explorer itself uses, which makes it the honest B tier.
   *
   * Extracted per extension, not per path: the icon is an association, so 40 `.md` files cost
   * one extraction. When this 404s the client falls back to its own drawing (tier C).
   */
  const fileIconDir = () => join(dshHome(), "doc-ledger-fileicons");
  const FILEICON_KEEP_MAX = 200;
  /** ext -> cached PNG path ("" when extraction is known to fail), LRU ordered. */
  const fileIconCache = new Map();
  const fileIconPending = new Map();
  let fileIconPruned = false;

  /**
   * Strip a leading dot, sanity-check the shape, then require the extension to occur in a real
   * ledger row (P3-02). Syntax alone used to let any same-origin request start a fresh PowerShell
   * per novel extension and drop a probe file into %TEMP%; the ledger is the allowlist here too.
   */
  function safeExt(value) {
    const ext = String(value ?? "").toLowerCase().replace(/^\.+/, "");
    if (!/^[a-z0-9_+-]{1,16}$/.test(ext)) return "";
    knownPathSet();
    if (ledgerExtsEpoch !== ledgerEpoch) {
      ledgerExts = ledgerExtensions(knownPaths);
      ledgerExtsEpoch = ledgerEpoch;
    }
    return ledgerExts.has(ext) ? ext : "";
  }

  function fileIconPath(ext) {
    return join(fileIconDir(), ext + "-" + createHash("sha1").update("v1:" + ext).digest("hex").slice(0, 8) + ".png");
  }

  function fileIconOnDisk(file) {
    try {
      return existsSync(file) && statSync(file).size > 0;
    } catch {
      return false;
    }
  }

  /** Drop icons of extensions that stopped appearing, so the directory cannot grow forever. */
  function pruneFileIcons() {
    if (fileIconPruned === true) return;
    fileIconPruned = true;
    const timer = setTimeout(() => {
      try {
        const entries = readdirSync(fileIconDir())
          .map((name) => ({ name, file: join(fileIconDir(), name) }))
          .map((entry) => {
            try {
              return { ...entry, at: statSync(entry.file).mtimeMs };
            } catch {
              return { ...entry, at: 0 };
            }
          })
          .sort((left, right) => right.at - left.at);
        for (const stale of entries.slice(FILEICON_KEEP_MAX)) {
          try {
            unlinkSync(stale.file);
          } catch {
            /* one file */
          }
        }
      } catch {
        /* the directory does not exist yet */
      }
    }, 3000);
    if (typeof timer.unref === "function") timer.unref();
  }

  /**
   * One PowerShell run for a batch of extensions.
   *
   * SHGetFileInfo hands back an HICON that must be cloned and then released with DestroyIcon;
   * skipping the release leaks a GDI handle per icon, which is why the P/Invoke block is spelled
   * out instead of relying on `ExtractAssociatedIcon` (that one only reads executables).
   */
  function runFileIconBatch(jobs) {
    return new Promise((resolve) => {
      const listFile = join(tmpdir(), "doc-ledger-fileicons-" + process.pid + "-" + Date.now() + ".txt");
      const lines = jobs.map((job) => job.ext + "|" + job.file).join("\r\n");
      try {
        mkdirSync(fileIconDir(), { recursive: true });
        writeFileSync(listFile, "\uFEFF" + lines, "utf8");
      } catch {
        resolve(new Set());
        return;
      }
      const powershell = join(WINDIR, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
      const script = [
        "Add-Type -AssemblyName System.Drawing",
        "Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'",
        "using System;",
        "using System.Runtime.InteropServices;",
        "public class DocLedgerShellIcon {",
        "  [DllImport(\"shell32.dll\", CharSet = CharSet.Unicode)]",
        "  public static extern IntPtr SHGetFileInfo(string pszPath, uint dwFileAttributes, ref SHFILEINFO psfi, uint cbFileInfo, uint uFlags);",
        "  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]",
        "  public struct SHFILEINFO {",
        "    public IntPtr hIcon; public int iIcon; public uint dwAttributes;",
        "    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string szDisplayName;",
        "    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 80)] public string szTypeName;",
        "  }",
        "  public static System.Drawing.Icon Get(string path) {",
        "    SHFILEINFO info = new SHFILEINFO();",
        "    IntPtr res = SHGetFileInfo(path, 0, ref info, (uint)Marshal.SizeOf(info), 0x000000100u);",
        "    if (res == IntPtr.Zero || info.hIcon == IntPtr.Zero) return null;",
        "    try { return (System.Drawing.Icon)System.Drawing.Icon.FromHandle(info.hIcon).Clone(); }",
        "    finally { DestroyIcon(info.hIcon); }",
        "  }",
        "  [DllImport(\"user32.dll\")] public static extern bool DestroyIcon(IntPtr hIcon);",
        "}",
        "'@",
        "$out = New-Object System.Collections.Generic.List[string]",
        "foreach ($line in (Get-Content -LiteralPath $env:DOC_LEDGER_FILEICON_LIST -Encoding UTF8)) {",
        "  $parts = $line.Split([char]124)",
        "  if ($parts.Length -lt 2) { continue }",
        "  try {",
        // A probe file on disk makes the shell resolve the extension association; create once.
        "    $probe = Join-Path ([System.IO.Path]::GetTempPath()) ('doc-ledger-probe.' + $parts[0])",
        "    if (-not (Test-Path -LiteralPath $probe)) { [System.IO.File]::WriteAllText($probe, '') }",
        "    $icon = [DocLedgerShellIcon]::Get($probe)",
        "    if ($icon -ne $null) { $icon.ToBitmap().Save($parts[1], [System.Drawing.Imaging.ImageFormat]::Png); $icon.Dispose() }",
        "  } catch { }",
        "}"
        // Real newlines on purpose: the Add-Type here-string (`@'` … `'@`) is line-based and
        // silently fails to compile when the whole script is joined onto one line.
      ].join("\r\n");
      execFileAsync(powershell, ["-NoProfile", "-NonInteractive", "-Command", script], {
        encoding: "utf8",
        timeout: 25000,
        windowsHide: true,
        env: Object.assign(launchEnv(), { DOC_LEDGER_FILEICON_LIST: listFile })
      }).then(() => {
        const ok = new Set();
        for (const job of jobs) if (fileIconOnDisk(job.file)) ok.add(job.ext);
        resolve(ok);
      }, () => resolve(new Set())).finally(() => {
        try {
          unlinkSync(listFile);
        } catch {
          /* temp file cleanup is best effort */
        }
      });
    });
  }

  /** One PowerShell process per batch, and batches run one at a time (P3-02 concurrency cap). */
  const FILEICON_BATCH_MAX = 8;

  /** Resolve file icons for a set of extensions; missing ones share bounded PowerShell runs. */
  async function resolveFileIcons(exts) {
    pruneFileIcons();
    const result = new Map();
    const todo = [];
    for (const raw of Array.isArray(exts) ? exts : []) {
      const ext = safeExt(raw);
      if (ext === "") continue;
      if (fileIconCache.has(ext)) {
        result.set(ext, fileIconCache.get(ext));
        continue;
      }
      const pending = fileIconPending.get(ext);
      if (pending !== undefined) {
        result.set(ext, await pending);
        continue;
      }
      const file = fileIconPath(ext);
      if (fileIconOnDisk(file)) {
        fileIconCache.set(ext, file);
        result.set(ext, file);
        continue;
      }
      todo.push({ ext, file });
    }
    if (todo.length === 0) return result;
    for (const jobs of batchItems(todo, FILEICON_BATCH_MAX)) {
      const batch = runFileIconBatch(jobs).then((ok) => {
        for (const job of jobs) {
          const file = ok.has(job.ext) ? job.file : "";
          fileIconCache.set(job.ext, file);
          fileIconPending.delete(job.ext);
          result.set(job.ext, file);
        }
        return result;
      });
      for (const job of jobs) {
        fileIconPending.set(job.ext, batch.then((map) => map.get(job.ext) ?? ""));
      }
      await batch;
    }
    return result;
  }

  /** Serve one extracted file icon, or 404 so the client draws its own fallback. */
  async function handleFileIcon(res, url) {
    if (runtimeDialect !== "win32") {
      res.writeHead(204, { "cache-control": "no-store" });
      res.end();
      return;
    }
    const ext = safeExt(url.searchParams.get("ext"));
    if (ext === "") {
      sendJson(res, 400, { error: "ext required" });
      return;
    }
    const resolved = await resolveFileIcons([ext]);
    const file = resolved.get(ext) ?? "";
    if (file === "" || !fileIconOnDisk(file)) {
      sendJson(res, 404, { error: "no shell icon for this extension" });
      return;
    }
    try {
      const bytes = readFileSync(file);
      res.writeHead(200, {
        "content-type": "image/png",
        "content-length": String(bytes.length),
        // An extension association changes only when the user installs software.
        "cache-control": "private, max-age=86400",
        "x-content-type-options": "nosniff"
      });
      res.end(bytes);
    } catch {
      sendJson(res, 404, { error: "icon unreadable" });
    }
  }

  /**
   * Resolve icons for a set of executables. Programs already cached or on disk cost
   * nothing; the rest share one PowerShell run (measured: 6 icons in 510 ms serially
   * versus 308 ms batched, and the gap grows with the number of programs).
   */
  function resolveIcons(exes) {
    pruneIcons();
    const result = new Map();
    const todo = [];
    for (const exe of exes) {
      if (typeof exe !== "string" || exe === "") continue;
      if (iconCache.has(exe)) {
        result.set(exe, iconCache.get(exe));
        continue;
      }
      const pending = iconPending.get(exe);
      if (pending !== undefined) {
        result.set(exe, pending);
        continue;
      }
      const plan = iconPlan(exe);
      if (plan === null) {
        rememberIcon(exe, null);
        result.set(exe, null);
        continue;
      }
      if (iconOnDisk(plan.file)) {
        rememberIcon(exe, plan.file);
        result.set(exe, plan.file);
        continue;
      }
      todo.push(plan);
    }
    if (todo.length === 0) return Promise.resolve(result);
    const batch = runIconBatch(todo).then((ok) => {
      for (const job of todo) {
        rememberIcon(job.exe, ok.has(job.file) ? job.file : null);
        iconPending.delete(job.exe);
      }
    }, () => {
      for (const job of todo) {
        rememberIcon(job.exe, null);
        iconPending.delete(job.exe);
      }
    });
    for (const job of todo) {
      iconPending.set(job.exe, batch.then(() => iconCache.get(job.exe) ?? null));
    }
    return batch.then(() => {
      for (const job of todo) result.set(job.exe, iconCache.get(job.exe) ?? null);
      return result;
    });
  }

  /** The PNG icon of one executable (the path used by the /icon route). */
  function iconPath(exe) {
    if (iconCache.has(exe)) {
      const cached = iconCache.get(exe);
      rememberIcon(exe, cached);
      return Promise.resolve(cached);
    }
    return resolveIcons([exe]).then((map) => map.get(exe) ?? null);
  }

  /**
   * Executables this plugin may extract an icon from: the ones the "open with" enumeration
   * actually returned for an extension in the ledger.
   *
   * The route used to accept *any* existing .exe on disk, and extracting an icon starts a
   * PowerShell process, so `?path=C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`
   * was a free "spawn a process" primitive for anything that could reach the port (a DNS
   * rebinding page reached it in testing). A program is allowed only after the enumeration
   * that the panel itself triggers has listed it.
   */
  function isKnownExecutable(exe) {
    const wanted = String(exe ?? "").toLowerCase();
    if (wanted === "") return false;
    for (const entry of openWithCache.values()) {
      for (const app of entry.list ?? []) {
        if (String(app.exe ?? "").toLowerCase() === wanted) return true;
      }
    }
    return false;
  }

  /** Serve the cached PNG icon of one executable. */
  async function handleIcon(res, url) {
    if (runtimeDialect !== "win32") {
      res.writeHead(204, { "cache-control": "no-store" });
      res.end();
      return;
    }
    const exe = url.searchParams.get("path") ?? "";
    if (exe === "" || !isAbsolute(exe) || !/\.(exe|ico|lnk)$/i.test(exe)) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("no icon");
      return;
    }
    // The panel asks for these right after /api/openwith listed them for a ledger file, so a
    // legitimate request always finds its entry here. Anything else gets the fallback badge.
    if (!isKnownExecutable(exe)) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("no icon");
      return;
    }
    if (!existsSync(exe)) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("no icon");
      return;
    }
    const file = await iconPath(exe);
    if (file === null) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("no icon");
      return;
    }
    try {
      const bytes = readFileSync(file);
      // Keyed by the executable that produced it; a cheap revalidation avoids a stale icon
      // when the program is updated in place.
      const etag = '"' + createHash("sha1").update(file).update(String(bytes.length)).digest("hex").slice(0, 16) + '"';
      if (String(res.req?.headers?.["if-none-match"] ?? "") === etag) {
        res.writeHead(304, { etag, "cache-control": "public, max-age=86400" });
        res.end();
        return;
      }
      res.writeHead(200, { "content-type": "image/png", "cache-control": "public, max-age=86400", etag });
      res.end(bytes);
    } catch {
      res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
      res.end("icon read failed");
    }
  }

  /** The application Windows would use for this file: ProgId, executable, and label. */
  async function defaultHandler(filePath) {
    const ext = extname(filePath).toLowerCase();
    if (ext === "") return null;
    let progId = await regValue("HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\" + ext + "\\UserChoice", "ProgId");
    // No UserChoice (fresh profile, or Windows reset it): fall back to the class default,
    // otherwise the menu would show no "（默认）" marker at all.
    if (progId === "") progId = await regValue("HKCR\\" + ext, null);
    if (progId === "") return null;
    const command = await regValue("HKCR\\" + progId + "\\shell\\open\\command", null);
    const exe = exeFromCommand(command);
    return { progId, exe, label: exeLabel(exe) || progId };
  }

  /** One explorer "open with" entry: a ProgId, or an executable name from OpenWithList. */
  async function resolveHandlerName(name) {
    if (name === "" || name === "MRUList") return null;
    if (/\.exe$/i.test(name)) {
      const command = (await regValue("HKCR\\Applications\\" + name + "\\shell\\open\\command", null)) || (await regValue("HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\" + name, null));
      const exe = exeFromCommand(command) || (isAbsolute(command) ? command : "");
      return exe === "" ? null : { progId: name, exe };
    }
    const command = await regValue("HKCR\\" + name + "\\shell\\open\\command", null);
    const exe = exeFromCommand(command);
    return exe === "" ? null : { progId: name, exe };
  }

  const openWithCache = new Map();
  const openWithPending = new Map();
  let openWithLoaded = false;
  let openWithSaveTimer = null;

  /** Extension -> programs changes only when software is installed, so it survives restarts. */
  const openWithFile = () => join(dshHome(), "doc-ledger-openwith.json");
  const OPENWITH_SAVE_MAX = 200;

  function loadOpenWithCache() {
    if (openWithLoaded) return;
    openWithLoaded = true;
    try {
      if (!existsSync(openWithFile())) return;
      const parsed = JSON.parse(readFileSync(openWithFile(), "utf8"));
      for (const [ext, entry] of Object.entries(parsed ?? {})) {
        if (!Array.isArray(entry?.list) || typeof entry.at !== "number") continue;
        if (Date.now() - entry.at >= OPENWITH_TTL_MS) continue;
        openWithCache.set(ext, { at: entry.at, list: entry.list });
      }
    } catch {
      /* a corrupt cache only costs one registry sweep */
    }
  }

  function saveOpenWithCacheSoon() {
    if (openWithSaveTimer !== null) return;
    openWithSaveTimer = setTimeout(() => {
      openWithSaveTimer = null;
      try {
        const out = {};
        const entries = [...openWithCache.entries()].sort((left, right) => right[1].at - left[1].at).slice(0, OPENWITH_SAVE_MAX);
        for (const [ext, entry] of entries) out[ext] = { at: entry.at, list: entry.list };
        mkdirSync(dirname(openWithFile()), { recursive: true });
        const tmp = openWithFile() + ".tmp";
        writeFileSync(tmp, JSON.stringify(out));
        renameSync(tmp, openWithFile());
      } catch {
        /* best effort */
      }
    }, 1000);
    if (typeof openWithSaveTimer.unref === "function") openWithSaveTimer.unref();
  }

  /**
   * Every program Windows would offer for this file: the default handler plus the
   * ProgIds and executables registered under OpenWithProgids / OpenWithList.
   * Concurrent callers share one enumeration.
   */
  function openWithCandidates(filePath) {
    const ext = extname(filePath).toLowerCase();
    if (ext === "") return Promise.resolve([]);
    loadOpenWithCache();
    const cached = openWithCache.get(ext);
    if (cached !== undefined && Date.now() - cached.at < OPENWITH_TTL_MS) return Promise.resolve(cached.list);
    const pending = openWithPending.get(ext);
    if (pending !== undefined) return pending;
    const promise = enumerateOpenWith(ext).then((list) => {
      openWithCache.set(ext, { at: Date.now(), list });
      saveOpenWithCacheSoon();
      openWithPending.delete(ext);
      return list;
    }, (error) => {
      openWithPending.delete(ext);
      throw error;
    });
    openWithPending.set(ext, promise);
    return promise;
  }

  async function enumerateOpenWith(ext) {
    const current = await defaultHandler("x" + ext);
    const defaultProgId = current === null ? "" : current.progId;
    const names = [];
    if (defaultProgId !== "") names.push(defaultProgId);
    for (const name of await regNames("HKCU\\Software\\Classes\\" + ext + "\\OpenWithProgids")) names.push(name);
    for (const name of await regNames("HKCR\\" + ext + "\\OpenWithProgids")) names.push(name);
    const fileExts = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\" + ext;
    for (const valueName of await regNames(fileExts + "\\OpenWithList")) {
      if (valueName === "MRUList") continue;
      const mapped = await regValue(fileExts + "\\OpenWithList", valueName);
      names.push(mapped === "" ? valueName : mapped);
    }
    const handlers = [];
    for (const name of names) {
      const handler = await resolveHandlerName(name);
      if (handler === null) continue;
      if (!existsSync(handler.exe)) continue;
      handlers.push(handler);
    }

    const list = [];
    const seen = new Set();
    for (const handler of handlers) {
      const key = handler.exe.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        id: handler.exe,
        exe: handler.exe,
        label: exeLabel(handler.exe) || handler.progId,
        progId: handler.progId,
        isDefault: defaultProgId !== "" && handler.progId === defaultProgId
      });
    }
    if (list.length > 0 && !list.some((entry) => entry.isDefault)) list[0].isDefault = true;
    return list;
  }

  /**
   * Environment handed to a launched GUI application.
   *
   * The host runs under Electron and carries Electron's own switches in its process
   * environment. `ELECTRON_RUN_AS_NODE` is the harmful one: an Electron-based editor
   * (VS Code, Cursor, ...) started with it runs as plain Node instead of a GUI, so
   * `Code.exe file.md` tries to execute the document as JavaScript and exits with a
   * SyntaxError in milliseconds — no window ever appears. Strip the Electron switches
   * so the child starts as the ordinary desktop application the user picked.
   */
  function launchEnv() {
    const env = {};
    for (const [key, value] of Object.entries(process.env)) {
      if (/^ELECTRON_/i.test(key)) continue;
      env[key] = value;
    }
    return env;
  }

  /**
   * Run one GUI launcher and resolve once Windows accepted the spawn.
   * Never pass windowsHide here: it maps to STARTF_USESHOWWINDOW=SW_HIDE, which makes Explorer
   * and GUI editors create their window hidden — the "click does nothing" symptom.
   */
  function launch(command, args) {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      let child;
      try {
        child = spawn(command, args, { detached: true, stdio: "ignore", windowsHide: false, env: launchEnv() });
      } catch (error) {
        finish({ ok: false, error: error instanceof Error ? error.message : String(error) });
        return;
      }
      child.on("error", (error) => finish({ ok: false, error: error instanceof Error ? error.message : String(error) }));
      child.on("spawn", () => {
        child.unref();
        finish({ ok: true, command });
      });
      setTimeout(() => finish({ ok: true, command, timeout: true }), 1500);
    });
  }

  /** Focus the Explorer window titled after the folder, so a reveal is visible instead of opening behind. */
  function activateExplorer(title) {
    if (title === "") return;
    const safe = title.replace(/'/g, "''");
    const script = "try { $null = (New-Object -ComObject WScript.Shell).AppActivate('" + safe + "') } catch { }";
    try {
      const child = spawn(join(WINDIR, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"), ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", script], { windowsHide: true, detached: true, stdio: "ignore" });
      child.unref();
    } catch (error) {
      /* focus is best effort */
    }
  }

  /** Send a JSON refusal only while the client socket can still receive it. */
  function sendDesktopJson(res, status, payload) {
    if (res === null || res === undefined || res.writableEnded === true || res.destroyed === true) return;
    try {
      sendJson(res, status, payload);
    } catch {
      /* the client disconnected while the host operation was in flight */
    }
  }

  function rejectDesktop(res, status, code, error) {
    sendDesktopJson(res, status, { ok: false, code, error });
  }

  /** Tie an in-flight host call to this request and to the plugin's route lifetime. */
  function beginDesktopRequest(req, res) {
    const controller = new AbortController();
    activeDesktopControllers.add(controller);
    const abort = () => {
      activeDesktopControllers.delete(controller);
      if (!controller.signal.aborted) controller.abort();
    };
    if (typeof req?.once === "function") req.once("aborted", abort);
    if (typeof res?.once === "function") res.once("close", abort);
    if (req?.aborted === true || res?.destroyed === true) abort();
    return {
      signal: controller.signal,
      dispose() {
        activeDesktopControllers.delete(controller);
        if (typeof req?.removeListener === "function") req.removeListener("aborted", abort);
        if (typeof res?.removeListener === "function") res.removeListener("close", abort);
      },
    };
  }

  /**
   * Authorize a POSIX desktop target and return the real path the host may receive.
   *
   * The original candidate C must already be in the ledger allowlist. Let Rraw be
   * realpath(C), and Rc be the realpath of C's lexically normalized spelling.
    * Real paths use the OS-native resolver: Node's JS realpathSync normalizes `..`
    * lexically before walking symlinks, which would mismatch the kernel when `..`
    * follows a symlink.
   * When Rc exists and identity(Rraw) equals identity(Rc), the target is authorized; this
   * includes a listed symlink itself. When those identities differ (for example, a symlink
   * followed by ".." resolves to a different target), or Rc cannot be obtained, authorization
   * additionally requires identity(Rraw) itself to be in the allowlist. Missing paths never
   * fall back to their parent on POSIX, and the host/fs receive only the verified actual
   * path Rraw, never an unverified spelling.
   */
  function verifyPosixDesktopTarget(res, target, allowDirectory) {
    if (typeof target !== "string" || target === "") {
      rejectDesktop(res, 400, "INVALID_PATH", "路径必须是绝对路径");
      return "";
    }
    const lexical = canonicalLocalPath(target, runtimeDialect);
    if (lexical === "") {
      rejectDesktop(res, 400, "INVALID_PATH", "路径必须是本机绝对路径");
      return "";
    }
    if (!isKnownPath(target)) {
      rejectDesktop(res, 403, "PATH_NOT_IN_LEDGER", "只能打开台账里出现过的文件");
      return "";
    }
    const localProblem = nonLocalPathProblem(target, runtimeDialect);
    if (localProblem !== "") {
      rejectDesktop(res, 400, "UNVERIFIED_PATH", localProblem);
      return "";
    }
    let realPath;
    try {
      realPath = realpathSync.native(target);
    } catch {
      rejectDesktop(res, 404, "NOT_FOUND", "文件已不存在或无法访问");
      return "";
    }
    let lexicalReal = "";
    try {
      lexicalReal = realpathSync.native(lexical);
    } catch {
      lexicalReal = "";
    }
    const realLocal = canonicalLocalPath(realPath, runtimeDialect);
    const lexicalRealLocal = lexicalReal === "" ? "" : canonicalLocalPath(lexicalReal, runtimeDialect);
    if (realLocal === "" || (lexicalReal !== "" && lexicalRealLocal === "")) {
      rejectDesktop(res, 400, "UNVERIFIED_PATH", "路径无法验证为本机绝对路径");
      return "";
    }
    if (lexicalReal === "" || identityKey(realLocal, runtimeDialect) !== identityKey(lexicalRealLocal, runtimeDialect)) {
      if (!isKnownPath(realLocal)) {
        rejectDesktop(res, 403, "PATH_NOT_IN_LEDGER", "符号链接指向台账之外的路径");
        return "";
      }
    }
    let info;
    try {
      info = statSync(realPath);
    } catch {
      rejectDesktop(res, 404, "NOT_FOUND", "文件已不存在或无法访问");
      return "";
    }
    if (!info.isFile() && !(allowDirectory && info.isDirectory())) {
      rejectDesktop(res, 400, "UNSUPPORTED_PATH_TYPE", allowDirectory ? "只能打开或定位普通文件与目录" : "只能打开普通文件");
      return "";
    }
    return realPath;
  }

  /** POSIX /api/open: host desktopFiles only, with the same verified path on every call. */
  async function handlePosixOpen(req, res, url) {
    const rawMode = url.searchParams.get("mode") ?? "open";
    if (rawMode !== "open" && rawMode !== "reveal" && rawMode !== "choose") {
      rejectDesktop(res, 400, "INVALID_MODE", "不支持的打开方式");
      return;
    }
    const target = url.searchParams.get("path") ?? "";
    const realPath = verifyPosixDesktopTarget(res, target, rawMode === "reveal");
    if (realPath === "") return;
    if (rawMode === "choose") {
      rejectDesktop(res, 501, "UNSUPPORTED_CAPABILITY", "当前平台无法显示系统「打开方式」对话框");
      return;
    }
    if (!desktopFiles.available) {
      rejectDesktop(res, 503, "DESKTOP_UNAVAILABLE", "宿主未提供可用的桌面文件服务");
      return;
    }
    const request = beginDesktopRequest(req, res);
    try {
      const openable = await desktopFiles.canOpen();
      if (request.signal.aborted) {
        rejectDesktop(res, 499, "DESKTOP_CANCELLED", "桌面请求已取消");
        return;
      }
      if (!openable) {
        rejectDesktop(res, 503, "DESKTOP_UNAVAILABLE", "宿主当前不能打开桌面文件");
        return;
      }
      const appId = rawMode === "open" ? (url.searchParams.get("app") ?? "") : "";
      let chosenId = null;
      let chosenLabel = null;
      if (appId !== "") {
        const rawApps = await desktopFiles.applications({ path: realPath }, request.signal);
        if (request.signal.aborted) {
          rejectDesktop(res, 499, "DESKTOP_CANCELLED", "桌面请求已取消");
          return;
        }
        const apps = adaptHostApplications(rawApps);
        const chosen = apps.find((entry) => entry.id === appId);
        if (chosen === undefined) {
          rejectDesktop(res, 400, "APPLICATION_NOT_LISTED", "所选应用不在宿主为该文件返回的应用列表中");
          return;
        }
        chosenId = chosen.id;
        chosenLabel = chosen.label;
      }
      const params = { path: realPath };
      if (rawMode === "reveal") params.action = "reveal";
      else if (chosenId !== null) params.application = chosenId;
      const result = await desktopFiles.open(params, request.signal);
      if (request.signal.aborted) {
        rejectDesktop(res, 499, "DESKTOP_CANCELLED", "桌面请求已取消");
        return;
      }
      if (result?.opened !== true) {
        rejectDesktop(res, 502, "DESKTOP_ACTION_FAILED", "宿主未能完成桌面操作");
        return;
      }
      sendDesktopJson(res, 200, {
        ok: true,
        data: {
          mode: rawMode,
          path: realPath,
          app: chosenId,
          label: chosenLabel,
          command: null,
          backend: "desktopFiles",
        },
      });
    } catch (error) {
      if (isDesktopCancellation(error, request.signal)) {
        rejectDesktop(res, 499, "DESKTOP_CANCELLED", "桌面请求已取消");
      } else {
        rejectDesktop(res, 502, "DESKTOP_ACTION_FAILED", "宿主未能完成桌面操作");
      }
    } finally {
      request.dispose();
    }
  }

  /** POSIX /api/openwith: adapt the host's authorized application list for the checked file. */
  async function handlePosixOpenWith(req, res, url) {
    const target = url.searchParams.get("path") ?? "";
    const realPath = verifyPosixDesktopTarget(res, target, false);
    if (realPath === "") return;
    if (!desktopFiles.available) {
      rejectDesktop(res, 503, "DESKTOP_UNAVAILABLE", "宿主未提供可用的桌面文件服务");
      return;
    }
    const request = beginDesktopRequest(req, res);
    try {
      const openable = await desktopFiles.canOpen();
      if (request.signal.aborted) {
        rejectDesktop(res, 499, "DESKTOP_CANCELLED", "桌面请求已取消");
        return;
      }
      if (!openable) {
        rejectDesktop(res, 503, "DESKTOP_UNAVAILABLE", "宿主当前不能打开桌面文件");
        return;
      }
      const rawApps = await desktopFiles.applications({ path: realPath }, request.signal);
      if (request.signal.aborted) {
        rejectDesktop(res, 499, "DESKTOP_CANCELLED", "桌面请求已取消");
        return;
      }
      const apps = adaptHostApplications(rawApps);
      const ext = extOf(realPath, runtimeDialect);
      sendDesktopJson(res, 200, {
        ok: true,
        data: {
          ext: ext === "" ? "" : "." + ext,
          apps,
          default: apps.find((entry) => entry.isDefault) ?? null,
        },
      });
    } catch (error) {
      if (isDesktopCancellation(error, request.signal)) {
        rejectDesktop(res, 499, "DESKTOP_CANCELLED", "桌面请求已取消");
      } else {
        rejectDesktop(res, 502, "DESKTOP_ACTION_FAILED", "宿主未能完成桌面操作");
      }
    } finally {
      request.dispose();
    }
  }

  /** Hand one file to a chosen application, reveal it, or show the Windows "open with" dialog. */
  async function handleOpen(req, res, url) {
    // Launching a program must never be a GET: a link, an <img> or a prefetch would be
    // enough to run it. The panel posts to this route, the browser does not preflight it
    // for us, so the method itself is the first line of defence.
    if (String(req?.method ?? "GET").toUpperCase() !== "POST") {
      sendJson(res, 405, { ok: false, error: "请用 POST 调用" });
      return;
    }
    if (runtimeDialect !== "win32") {
      await handlePosixOpen(req, res, url);
      return;
    }
    const rawMode = url.searchParams.get("mode") ?? "open";
    const mode = rawMode === "reveal" || rawMode === "choose" ? rawMode : "open";
    const target = url.searchParams.get("path") ?? "";
    let appId = url.searchParams.get("app") ?? "";
    if (target === "" || !isAbsolute(target)) {
      sendJson(res, 400, { ok: false, error: "路径必须是绝对路径" });
      return;
    }
    if (!isKnownPath(target)) {
      sendJson(res, 403, { ok: false, error: "只能打开台账里出现过的文件" });
      return;
    }
    // P1-01: a UNC row is a legitimate ledger entry, but existsSync() on it blocks for the SMB
    // timeout. Reject it before touching the filesystem, with the same unified body as /api/file.
    const localProblem = nonLocalPathProblem(target);
    if (localProblem !== "") {
      sendJson(res, 400, { ok: false, error: localProblem, code: "UNVERIFIED_PATH" });
      return;
    }
    const fileExists = existsSync(target);
    if (!fileExists) {
      const parent = dirname(target);
      if ((mode === "reveal" || mode === "choose") && existsSync(parent)) {
        const result = await launch(EXPLORER, [parent]);
        sendJson(res, result.ok ? 200 : 500, result.ok ? { ok: true, data: { mode, path: parent, fallback: true } } : { ok: false, error: "打开所在目录失败：" + result.error });
        return;
      }
      sendJson(res, 404, { ok: false, error: "文件已不存在：" + target });
      return;
    }
    if (mode === "choose") {
      const result = await launch(RUNDLL, ["shell32.dll,OpenAs_RunDLL", target]);
      sendJson(res, result.ok ? 200 : 500, result.ok ? { ok: true, data: { mode, path: target, command: RUNDLL } } : { ok: false, error: "打开「打开方式」失败：" + result.error });
      return;
    }
    if (mode === "reveal") {
      const result = await launch(EXPLORER, ["/select,", target]);
      if (result.ok) {
        const folder = dirname(target);
        const name = folder.split(/[\\/]/).pop() || "";
        setTimeout(function () { activateExplorer(name); }, 700);
        sendJson(res, 200, { ok: true, data: { mode, path: target, command: EXPLORER } });
        return;
      }
      sendJson(res, 500, { ok: false, error: "定位失败：" + result.error });
      return;
    }

    // Only executables this machine already offers for the extension may be launched.
    const candidates = await openWithCandidates(target);
    let chosen = null;
    if (appId === "" || appId === "default") {
      chosen = candidates.find((entry) => entry.isDefault) ?? null;
    } else {
      chosen = candidates.find((entry) => entry.exe.toLowerCase() === appId.toLowerCase()) ?? null;
      if (chosen === null) {
        sendJson(res, 400, { ok: false, error: "这个程序没有为 " + extname(target) + " 注册打开方式" });
        return;
      }
      appId = chosen.exe;
    }
    const command = chosen === null ? EXPLORER : chosen.exe;
    const result = await launch(command, [target]);
    if (result.ok) {
      sendJson(res, 200, { ok: true, data: { mode, path: target, app: appId || "default", label: chosen === null ? "" : chosen.label, command } });
      return;
    }
    sendJson(res, 500, { ok: false, error: "启动失败：" + result.error + "（" + command + "）" });
  }

  /** The "open with" list for one file, default first. */
  async function handleOpenWith(req, res, url) {
    if (runtimeDialect !== "win32") {
      await handlePosixOpenWith(req, res, url);
      return;
    }
    const target = url.searchParams.get("path") ?? "";
    if (target === "" || !isAbsolute(target)) {
      sendJson(res, 400, { ok: false, error: "路径必须是绝对路径" });
      return;
    }
    if (!isKnownPath(target)) {
      sendJson(res, 403, { ok: false, error: "只能查询台账里出现过的文件" });
      return;
    }
    const list = (await openWithCandidates(target)).map((entry) => Object.assign({}, entry, {
      icon: base + "/icon?path=" + encodeURIComponent(entry.exe),
    }));
    // Warm the whole icon set in one PowerShell run so the menu's <img> requests hit
    // memory instead of each spawning PowerShell.
    void resolveIcons(list.map((entry) => entry.exe));
    sendJson(res, 200, { ok: true, data: { ext: extname(target), apps: list, default: list.find((entry) => entry.isDefault) ?? null } });
  }

  /** Client diagnostics are opt-in (config.debug) and the log is capped at 1 MB. */
  const clientLog = () => join(dshHome(), "doc-ledger-client.log");
  const CLIENT_LOG_MAX = 1024 * 1024;
  /**
   * Hard cap on ONE `/api/_clienterror` request body.
   *
   * `CLIENT_LOG_MAX` bounds the file, not the request: the accumulator used to concatenate
   * `req.on("data")` chunks with no limit, so an unbounded POST was an in-memory DoS against the
   * host from any same-origin page. 64 KB is ~16x what the handler writes (it slices to 4 KB) and
   * far below anything that could matter to the process heap.
   */
  const CLIENT_REPORT_MAX_BYTES = 64 * 1024;

  function appendCapped(file, line) {
    try {
      if (existsSync(file) && statSync(file).size > CLIENT_LOG_MAX) {
        try {
          renameSync(file, file + ".1");
        } catch {
          /* rotation is best effort */
        }
      }
      appendFileSync(file, line, "utf8");
    } catch {
      /* logging must never break a request */
    }
  }

  /** Client-side diagnostics sink: the browser half posts its boot trace here. */
  function handleClientReport(res, url, body) {
    if (config.debug === true) {
      appendCapped(clientLog(), JSON.stringify({ at: Date.now(), url: url.search ?? "", body: String(body).slice(0, 4000) }) + "\n");
    }
    sendJson(res, 200, { ok: true });
  }

  /**
   * Serialized bodies, keyed by the payload object they were built from.
   *
   * Why this exists, measured (2026-12-04): the panel's 8 s silent poll is served from
   * `snapshotCache`, and that hit was reported as "13 ms, free" — but producing the response
   * still re-serialized a 1.4 MB payload (`JSON.stringify` + `Buffer.from`: **4.3 ms**) and
   * re-gzipped it (**4.0 ms**) on EVERY hit. So the documented cheap path was ~8 ms of pure CPU
   * per poll, and the bigger the ledger the worse the multiple.
   *
   * A `WeakMap` keyed on the payload object needs no invalidation logic at all: `snapshotCache`
   * returns the SAME object for a hit, so the entry is found; a fresh fold builds a new object, so
   * the entry is built once and the old one is collected with its payload. Encoding is part of the
   * key because a gzip body must never be handed to a client that did not ask for it.
   */
  const bodyCache = new WeakMap();

  /**
   * Serialize (once per payload object + encoding) and write.
   *
   * `cacheKey` participates in the WeakMap only when it is an object, which is how `/api/all`
   * opts in: its payloads are the ones big enough for the encode to matter, and the ones the
   * snapshot cache actually re-serves.
   */
  function sendJson(res, status, payload, extra, cacheKey) {
    const headers = Object.assign(
      { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "vary": "accept-encoding" },
      extra ?? {}
    );
    const wantsGzip = String(res.req?.headers?.["accept-encoding"] ?? "").includes("gzip");
    const cached = typeof cacheKey === "object" && cacheKey !== null ? bodyCache.get(cacheKey) : undefined;
    // A body under 1 KB is cheaper to send than to compress, and it is definitely not worth a
    // cache slot; that threshold is the same one the negotiation branch always used.
    if (cached !== undefined && (cached.plain.length > 1024 || cached.gzip === null)) {
      if (cached.gzip !== null && wantsGzip) {
        res.writeHead(status, Object.assign({}, headers, { "content-encoding": "gzip" }));
        res.end(cached.gzip);
        return;
      }
      res.writeHead(status, Object.assign({}, headers, { "content-length": String(cached.plain.length) }));
      res.end(cached.plain);
      return;
    }
    const plain = Buffer.from(JSON.stringify(payload), "utf8");
    // Gzip is built once and reused: a client that does not ask for it must not pay for it, but
    // the poll that DOES ask would otherwise rebuild the same bytes every 8 s.
    const gzip = plain.length > 1024 ? gzipSync(plain) : null;
    if (typeof cacheKey === "object" && cacheKey !== null) bodyCache.set(cacheKey, { plain, gzip });
    if (gzip !== null && wantsGzip) {
      res.writeHead(status, Object.assign({}, headers, { "content-encoding": "gzip" }));
      res.end(gzip);
      return;
    }
    res.writeHead(status, Object.assign({}, headers, { "content-length": String(plain.length) }));
    res.end(plain);
  }

  /**
   * Snapshot cache: the panel polls, so identical requests within the TTL must be free.
   *
   * Bounded on purpose. The key carries the limit and the session id, so a panel that pages a
   * few times ("load earlier" walks 40 → 80 → 120) leaves one full payload per step, and a user
   * who steps through sessions leaves one per session — all of them held forever, each up to
   * ~900 KB for the all-sessions view. Entries are dropped oldest-first, and anything past its
   * TTL is dropped before that.
   */
  const SNAPSHOT_CACHE_MAX = 8;
  const snapshotCache = new Map();

  /**
   * The DATA-CHANGE half of snapshot cache validity.
   *
   * `ledgerEpoch` moves on every real replay and on ledger-cache restore; `titleVersion` moves on a
   * rename. Without these signals, lifting `SNAPSHOT_TTL_MS` above the 8 s poll period would let a
   * cached payload hide a genuine change for the whole TTL. `handleAll` therefore requires BOTH
   * "still inside the TTL" and "same data version".
   *
   * Disk changes are deliberately NOT a version signal: a Round-2 disk epoch plus full stat re-scan
   * was measured by QA as a net regression (statSync +39 %, silent-poll CPU +9..17 %) and was rolled
   * back per the second-round spec. A disk change instead surfaces at the next fold once
   * `SNAPSHOT_TTL_MS` expires; lower `config.snapshotTtlMs` (or 0) to shorten that window.
   * `rev` / `channelRev` / `generatedAt` / `truncated` / `maxSessions` are NOT recomputed on a hit:
   * the very same payload object is returned, so the client's "same rev -> skip re-render" rule
   * (`114-data.js`) is untouched. `invalidate()` still clears the snapshot for disk/log/titles.
   */
  function snapshotVersion() {
    return ledgerEpoch + ":" + titleVersion;
  }

  /**
   * The panel's row carries only `reads` / `writes`; the engine's per-call timeline (the `uses[]`
   * list) is what item #10 phase 2 surfaces through the file-uses route. The disk projection
   * deliberately drops `uses`, so the route answers from a short-lived replay cache: a fresh
   * process or a cache restored from disk must still be able to produce the timeline, but the
   * drawer does not need a fresh decompress on every call.
   */
  const USES_TTL_MS = 15 * 1000;
  const USES_CACHE_MAX = 4;
  const usesCache = new Map();

  /**
   * Does this ledger still carry per-use records? A ledger just folded by `buildLedger` does; one
   * restored from the disk projection does not (that projection is what keeps the cache small).
   */
  function usesPresent(ledger) {
    const files = ledger?.files;
    return Array.isArray(files) && files.length > 0 && files.every((file) => Array.isArray(file.uses));
  }

  /**
   * The full ledger of one session, including `uses[]`.
   *
   * Reuse the in-memory cache when it still has the records; otherwise replay the log (the cost
   * the drawer accepts once) and remember the result for a few seconds, bounded so a session
   * opened repeatedly cannot grow the map.
   */
  async function sessionLedgerWithUses(query, record) {
    loadLedgerCache();
    const hit = cache.get(record.id);
    if (hit !== undefined && usesPresent(hit.ledger)) {
      hit.at = Date.now();
      return hit.ledger;
    }
    const stamp = sessionLogIndex()?.get(record.id)?.stamp ?? null;
    // The root is part of the key too: a profile switch or a test overriding DSH_HOME must not
    // reuse uses[] folded from another home just because id and size:mtime happened to match.
    const key = record.id + "|" + dshHome() + "|" + (stamp ?? "no-index");
    const entry = usesCache.get(key);
    if (entry !== undefined && Date.now() - entry.at < USES_TTL_MS) return entry.ledger;
    try {
      const ledger = buildLedger(readEvents(await query.readSession(record.id)), { header: record.header, platform: runtimeDialect });
      const now = Date.now();
      usesCache.set(key, { at: now, ledger });
      while (usesCache.size > USES_CACHE_MAX) {
        const oldest = usesCache.keys().next().value;
        if (oldest === undefined) break;
        usesCache.delete(oldest);
      }
      return ledger;
    } catch {
      return null;
    }
  }


  function rememberSnapshot(key, payload) {
    const now = Date.now();
    const version = snapshotVersion();
    snapshotCache.delete(key);
    snapshotCache.set(key, { at: now, version: version, payload: payload });
    for (const [stored, entry] of snapshotCache) {
      if (now - entry.at >= SNAPSHOT_TTL_MS || entry.version !== version) snapshotCache.delete(stored);
    }
    while (snapshotCache.size > SNAPSHOT_CACHE_MAX) {
      const oldest = snapshotCache.keys().next().value;
      if (oldest === undefined) break;
      snapshotCache.delete(oldest);
    }
  }

  async function handleAll(res, url) {
    const session = url.searchParams.get("session");
    const scope = url.searchParams.get("scope") === "current" ? "current" : "all";
    const force = url.searchParams.get("force") === "1";
    const timing = url.searchParams.get("timing") === "1";
    // force=1 already bypasses the snapshot and replay floors; it must also drop the shared
    // stat cache, or the row's "deleted" mark (and the menu's "re-check") would answer from the
    // same stale stat the user just asked to refresh. `invalidate("disk")` clears exists AND
    // snapshot (see CACHE_GRAPH), so the deliberate refresh is never served from either cache.
    if (force || timing) invalidate("disk");
    const limitParam = Number(url.searchParams.get("limit"));
    const limit = limitParam > 0 ? Math.min(300, Math.max(1, Math.floor(limitParam))) : maxSessions;
    const key = scope + "|" + (session ?? "") + "|" + limit;
    try {
      let data = null;
      if (!force && !timing) {
        // TTL + data version: a silent poll inside one 8 s period is free, but any real replay or
        // rename (snapshotVersion changed) forces a fresh fold immediately. Disk changes have NO
        // version signal - they surface at the next fold after `SNAPSHOT_TTL_MS` expires; see the
        // measured freshness trade-off in fix-log-perf-2026-11-30.md.
        const hit = snapshotCache.get(key);
        if (hit !== undefined && hit.version === snapshotVersion() && Date.now() - hit.at < SNAPSHOT_TTL_MS) {
          data = hit.payload;
        }
      }
      if (data === null) {
        // Only a silent poll gets the floor; 刷新 (force=1) and diagnostics (timing=1) replay.
        const floor = force || timing ? 0 : LIVE_REPLAY_FLOOR_MS;
        // A deliberate refresh (force=1 / timing=1) must not be served the session listing it is
        // trying to replace, so it bypasses the shared 5 s cache (see listSessionsShared).
        data = await snapshot(session, { scope, timing, limit, floor, bypassList: force || timing });
        if (!timing) rememberSnapshot(key, data);
      }
      // `data` doubles as the body-cache key: on a snapshot hit it is the same object, which is
      // exactly when re-serializing and re-gzipping 1.4 MB would otherwise happen again.
      sendJson(res, 200, { ok: true, data }, undefined, data);
    } catch (error) {
      sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  }

  function handleFile(res, url) {
    const path = url.searchParams.get("path");
    if (path === null || path === "") {
      sendJson(res, 400, { ok: false, error: "缺少 path 参数" });
      return;
    }
    // The allowlist runs FIRST. Stat-ing whatever the caller named turned this route into an
    // existence oracle: 403 "not in the ledger" / 404 "gone" / 400 "is a directory" let a page
    // probe arbitrary paths on disk without ever getting a byte of content back.
    //
    // It is the PREVIEW allowlist, not the "was mentioned anywhere" one: only dispatch/code rows
    // carry evidence that the file was actually used. `literal`, missing and unknown channels are
    // guesses or incomplete evidence, so they keep /api/open and /api/openwith but cannot be read
    // here. The failing message stays generic so a literal row and an unknown row look alike.
    if (!isPreviewablePath(path)) {
      if (isKnownPath(path)) {
        sendJson(res, 403, { ok: false, error: "该路径缺少可验证的读取证据，不提供预览（可右键用默认程序打开）" });
        return;
      }
      sendJson(res, 403, { ok: false, error: "只能预览台账里出现过的文件" });
      return;
    }
    // Every continuation re-enters this handler, so the allowlist, the non-previewable-row
    // exclusion (isPreviewablePath) and this isLocalPath gate are all re-applied for EVERY offset
    // segment. No segment can bypass the guard by carrying a different `offset` / `limit`.
    const localProblem = nonLocalPathProblem(path, runtimeDialect);
    if (localProblem !== "") {
      sendJson(res, 400, { ok: false, error: localProblem, code: "UNVERIFIED_PATH" });
      return;
    }
    // POSIX checks authorization against the real target, not only the lexical candidate.
    // A listed symlink may resolve to its target; a lexical `..` after a symlink can escape
    // to a different target, which is authorized only when that real target is itself listed.
    // The old Windows route keeps its native historical path handling unchanged.
    let actualPath = path;
    if (runtimeDialect !== "win32") {
      const lexical = canonicalLocalPath(path, runtimeDialect);
      let rawReal;
      try {
        rawReal = realpathSync.native(path);
      } catch {
        sendJson(res, 404, { ok: false, error: "文件已不存在：" + path });
        return;
      }
      let canonicalReal = "";
      try {
        canonicalReal = realpathSync.native(lexical);
      } catch {
        /* Rc may be absent only when the lexical spelling itself does not exist. */
      }
      const realLocal = canonicalLocalPath(rawReal, runtimeDialect);
      const lexicalReal = canonicalLocalPath(canonicalReal, runtimeDialect);
      if (realLocal === "" || (canonicalReal !== "" && lexicalReal === "")) {
        sendJson(res, 400, { ok: false, error: "解析后的路径不是本机绝对路径，不提供预览", code: "UNVERIFIED_PATH" });
        return;
      }
      if (canonicalReal === "" || identityKey(realLocal, runtimeDialect) !== identityKey(lexicalReal, runtimeDialect)) {
        if (!isPreviewablePath(realLocal)) {
          sendJson(res, 403, { ok: false, error: "只能预览台账里出现过的文件" });
          return;
        }
      }
      actualPath = rawReal;
    }
    let stat;
    try {
      stat = statSync(actualPath);
    } catch {
      sendJson(res, 404, { ok: false, error: "文件已不存在：" + path });
      return;
    }
    if (!stat.isFile()) {
      sendJson(res, 400, { ok: false, error: "不是文件：" + path });
      return;
    }
    // Contract v1.1: offset/limit are optional and default to the 0.8.0 behaviour (offset 0,
    // one 200 KB window). Invalid values fall back to those defaults instead of becoming a
    // negative read offset or an unbounded allocation. The real file is read at `offset`.
    const start = previewIntParam(url.searchParams.get("offset"), 0, 0, stat.size);
    const wanted = previewIntParam(url.searchParams.get("limit"), MAX_PREVIEW_BYTES, 1, MAX_PREVIEW_BYTES);
    const cap = Math.min(stat.size - start, wanted);
    const etag = '"' + stat.size + "-" + Math.round(stat.mtimeMs) + "-" + start + "-" + cap + '"';
    if (String(res.req?.headers?.["if-none-match"] ?? "") === etag) {
      res.writeHead(304, { etag, "cache-control": "no-cache" });
      res.end();
      return;
    }
    try {
      const buffer = Buffer.alloc(cap);
      let read = 0;
      if (cap > 0) {
        const fd = openSync(actualPath, "r");
        try {
          // readSync may return fewer bytes than asked; decoding the whole zero-filled buffer
          // would append NULs. The position argument is the REAL offset in the file.
          read = readSync(fd, buffer, 0, cap, start);
        } finally {
          closeSync(fd);
        }
      }
      const bytes = buffer.subarray(0, read < 0 ? 0 : read);
      const nextOffset = start + bytes.length;
      const truncated = nextOffset < stat.size;
      // `nextOffset` is emitted only while more content remains, per frozen contract v1.1.
      const more = truncated ? { nextOffset, truncated } : { truncated };
      const decoded = decodePreview(bytes, { truncated });
      const headers = { etag, "cache-control": "no-cache" };
      if (BINARY_SNIFF.test(decoded.text.slice(0, 2048))) {
        sendJson(res, 200, {
          ok: true,
          data: Object.assign({ text: "(二进制文件，未预览)", bytes: stat.size, binary: true, lines: 0, encoding: null, replacements: 0, mtime: stat.mtimeMs }, more)
        }, headers);
        return;
      }
      sendJson(res, 200, {
        ok: true,
        data: Object.assign({
          text: decoded.text,
          bytes: stat.size,
          shown: bytes.length,
          lines: countLines(decoded.text),
          encoding: decoded.encoding,
          replacements: decoded.replacements,
          mtime: stat.mtimeMs
        }, more)
      }, headers);
    } catch (error) {
      sendJson(res, 500, { ok: false, error: "读取失败：" + (error instanceof Error ? error.message : String(error)) });
    }
  }

  /**
   * `GET /api/file-uses?path=<abs>[&session=<id>]` — the per-call timeline behind one row
   * (item #10 phase 2, and the data chain the merged view needs for attribution).
   *
   * Two shapes, one route, because they answer one question ("what happened to this file, and
   * where"): with `session` the timeline is scoped to that session (the row drawer); without it
   * every *resident* ledger that holds the path is reported as its own group (the merged view).
   *
   * Why this cannot become an existence oracle (the bug `/api/file` was fixed for):
   *   - nothing is stat-ed, and no path outside a ledger is ever touched: **the ledger itself is
   *     the allowlist**, which is why the early `isKnownPath` check is deliberately absent here —
   *     it is built from the resident ledgers, so on a cold process it would reject a path the
   *     named session's own log proves it owns;
   *   - with a session, the id must resolve to a session the plugin has listed AND the path must
   *     be in that session's own ledger. `knownPaths` is the union across all sessions, so it
   *     cannot decide ownership on its own: session=A must not read the history of B's file. Every
   *     rejection in that branch is the same 403, so probing reveals nothing;
   *   - without a session, the candidate set is the resident cache only (no replay of 60 logs for
   *     one drawer) and its answer is a plain 404 "I have no record of this file`.
   *
   * The response carries an ETag over the whole use sequence. `rev` cannot serve here: it
   * deliberately ignores `uses` (see `snapshotRev`), so a replaced heuristic use would not move it.
   */
  const USES_MAX_GROUPS = 8;

  function usesGroupOf(sessionId, file) {
    return {
      sessionId,
      name: file.name ?? "",
      via: file.via ?? null,
      created: file.created ?? null,
      reads: file.reads ?? 0,
      writes: file.writes ?? 0,
      uses: (file.uses ?? []).map((use) => ({
        kind: use.kind ?? null,
        op: use.op ?? null,
        time: use.time ?? null,
        seq: use.seq ?? null,
        turn: use.turn ?? null,
      })),
    };
  }

  /** The ledger of one session with `uses[]` intact, or null when the session cannot be replayed. */
  async function ledgerForSession(query, record) {
    try {
      return await sessionLedgerWithUses(query, record);
    } catch {
      return null;
    }
  }

  /** One identity function for uses lookups: Windows keeps case-folding, Linux is exact,
   *  macOS shares the APFS-equivalent identity used by ledgers and the allowlist. */
  function usesPathKey(path) {
    if (typeof path !== "string" || path === "") return "";
    return runtimeDialect === "win32" ? path.toLowerCase() : localPathKey(path, runtimeDialect);
  }

  /** Session ids whose ledger is already resident (from the poll cache or the drawer's own cache). */
  function residentSessionIds(wanted) {
    const ids = new Set();
    for (const [id, entry] of cache) {
      const files = entry?.ledger?.files;
      if (Array.isArray(files) && files.some((file) => usesPathKey(file?.path) === wanted)) ids.add(id);
    }
    for (const key of usesCache.keys()) {
      const id = key.slice(0, key.indexOf("|"));
      const entry = usesCache.get(key);
      const files = entry?.ledger?.files;
      if (id !== "" && Array.isArray(files) && files.some((file) => usesPathKey(file?.path) === wanted)) ids.add(id);
    }
    return [...ids];
  }

  async function handleFileUses(req, res, url) {
    if (req?.method !== "GET" && req?.method !== "HEAD") {
      sendJson(res, 405, { ok: false, error: "只支持 GET" });
      return;
    }
    const path = url.searchParams.get("path");
    const session = url.searchParams.get("session");
    if (path === null || path === "") {
      sendJson(res, 400, { ok: false, error: "缺少 path 参数" });
      return;
    }
    let query;
    try {
      query = hostSessions(ctx);
    } catch {
      query = null;
    }
    if (query === null || query.available !== true) {
      sendJson(res, 500, { ok: false, error: "sessionQuery 不可用" });
      return;
    }
    let listed;
    try {
      // P2-04: reuse the shared 5 s listing (§4.1). A session-scoped drawer already knows its id
      // and can use the log-index short path; only a missing log falls back to the shared walk.
      // `bypass=false` keeps the usesCache stamp semantics untouched: a fresh ledger still goes
      // through sessionLedgerWithUses() and its own size:mtime key.
      const direct = session !== null && session !== "" ? recordForCurrent(session, sessionLogIndex()) : null;
      listed = direct !== null ? [direct] : await listSessionsShared(query, false);
    } catch {
      sendJson(res, 500, { ok: false, error: "读取会话列表失败" });
      return;
    }
    const records = normalizeRecords(listed, 0);
    const wanted = usesPathKey(path);
    const groups = [];
    let truncated = false;
    if (session !== null && session !== "") {
      const record = records.find((entry) => entry.id === session);
      if (record === undefined) {
        sendJson(res, 403, { ok: false, error: "会话不在台账中" });
        return;
      }
      const ledger = await ledgerForSession(query, record);
      if (ledger === null) {
        sendJson(res, 500, { ok: false, error: "重放会话失败" });
        return;
      }
      const file = (ledger.files ?? []).find((entry) => usesPathKey(entry?.path) === wanted);
      if (file === undefined) {
        // 403, not 404: the caller asked about a path in a session that does not own it.
        sendJson(res, 403, { ok: false, error: "路径不属于该会话" });
        return;
      }
      groups.push(usesGroupOf(ledger.sessionId || session, file));
    } else {
      const candidates = residentSessionIds(wanted).sort();
      if (candidates.length === 0) {
        sendJson(res, 404, { ok: false, error: "台账里没有该文件的操作记录" });
        return;
      }
      truncated = candidates.length > USES_MAX_GROUPS;
      const page = candidates.slice(0, USES_MAX_GROUPS);
      const ledgers = await mapPool(page, 2, async (id) => {
        const record = records.find((entry) => entry.id === id);
        return record === undefined ? null : ledgerForSession(query, record);
      });
      for (let index = 0; index < page.length; index += 1) {
        const ledger = ledgers[index];
        if (ledger === null || ledger === undefined) continue;
        const file = (ledger.files ?? []).find((entry) => usesPathKey(entry?.path) === wanted);
        if (file === undefined) continue;
        groups.push(usesGroupOf(ledger.sessionId || page[index], file));
      }
      if (groups.length === 0) {
        sendJson(res, 404, { ok: false, error: "台账里没有该文件的操作记录" });
        return;
      }
      // Newest activity first: the drawer shows the most recent session at the top.
      // P3-01: spread would pass one argument per use; a >100k-event session throws RangeError
      // and the drawer used to 500. A loop has no argument-count limit.
      const latest = (group) => {
        let newest = 0;
        for (const use of group.uses) {
          const time = use.time ?? 0;
          if (time > newest) newest = time;
        }
        return newest;
      };
      groups.sort((left, right) => latest(right) - latest(left));
    }
    const signature = JSON.stringify(groups.map((group) => [group.sessionId, group.uses.map((use) => [use.op, use.time, use.seq, use.turn])]));
    const etag = '"uses-' + groups.length + "-" + createHash("sha1").update(signature).digest("hex").slice(0, 12) + '"';
    if (String(req?.headers?.["if-none-match"] ?? "") === etag) {
      res.writeHead(304, { etag, "cache-control": "no-cache" });
      res.end();
      return;
    }
    sendJson(res, 200, {
      ok: true,
      data: {
        path,
        scope: session !== null && session !== "" ? "session" : "path",
        groups,
        truncated,
        generatedAt: Date.now(),
      },
    }, { etag, "cache-control": "no-cache" });
  }

  /**
   * The host services this plugin depends on, as probed capabilities (O01's light layer).
   *
   * Each entry has a `probe()` that answers from a real lookup and a `detail` the panel shows when
   * it is missing. The point is not the four entries — it is that the list is the single place a
   * dependency is declared, so `/api/config` cannot quietly stop reporting one that the client
   * still uses, and `docs-consistency-check` can assert every capability the client reads is
   * declared here.
   */
  const HOST_CAPABILITIES = [
    {
      id: "sessionQuery",
      detail: "sessionQuery is unavailable in this profile: the ledger cannot list or replay sessions.",
      probe: () => hostSessions(ctx).available === true,
    },
    {
      id: "webServer",
      detail: "The host has no webServer service: every route this plugin serves is unavailable.",
      probe: () => hostWebServer(ctx).available === true,
    },
    {
      id: "logger",
      // `logger` is NOT a provided service — it is an own property the cordis `Context`
      // constructor assigns (`this.logger = new LoggerService(self)`), so `ctx.get("logger")` is
      // always `undefined` and probing that way reported a healthy host as degraded. The plugin
      // itself already used the correct accessor at the top of `apply` (`ctx.logger?.warn`); only
      // this probe was wrong. Test for the CALLABLE, because a LoggerService is a callable object
      // (`ctx.logger("name")` returns a named Logger) with info / warn / error / debug on its
      // prototype.
      detail: "The host exposes no logger: warnings are dropped instead of being written to the log.",
      probe: () => {
        const logger = ctx.logger;
        if (logger === undefined || logger === null) return false;
        if (typeof logger !== "object" && typeof logger !== "function") return false;
        return typeof logger.warn === "function" || typeof logger.info === "function";
      },
    },
    {
      id: "desktopFiles",
      optional: true,
      detail: "The host exposes no usable desktopFiles service: open-with, program icons and reveal are unavailable.",
      probe: () => desktopFiles.available === true,
    },
  ];

  /**
   * Which of this plugin's host calls answer right now, and what to say when one does not.
   *
   * A pass over lib/host-compat.js: the list of surfaces lives there so this file cannot grow a new
   * host call without it being declared, and the probe never throws — a compatibility check that
   * fails closed would turn "one optional call is missing" into "the plugin is dead".
   */
  const hostCompatibility = () => safeHostCompatibility(ctx);

  /**
   * What this runtime actually is, for the panel's degraded banner (item #14 / O01's light subset).

   *
   * Only facts this process can prove are reported: the plugin version and declared range come
   * from package.json, the platform/Node/Electron flags from process, and capability presence
   * from a real service lookup. The host's own DSH version is deliberately absent because there
   * is no API for it — the panel must not promise a check that cannot be performed.
   */
  async function runtimeConfigPayload(req) {
    // O01: the capabilities the panel depends on, each probed rather than assumed. The list is
    // declared once (`HOST_CAPABILITIES`) so a new dependency cannot be added to the client
    // without appearing here — an unprobed capability is exactly how "the menu is a bit shorter"
    // becomes an unexplained bug report.
    const capabilities = {};
    const degraded = [];
    for (const capability of HOST_CAPABILITIES) {
      let present = false;
      try {
        present = capability.probe() === true;
      } catch {
        present = false;
      }
      capabilities[capability.id] = present;
      if (!present && capability.optional !== true) degraded.push({ code: capability.id, detail: capability.detail });
    }
    // Surface-level compatibility, reported next to the capability list so the panel banner
    // names the exact host call that went missing. The client renders any unknown code by its
    // detail text, so a new surface needs no client change to become visible.
    const host = hostCompatibility();
    for (const problem of host.problems) degraded.push({ code: problem.code, detail: problem.detail });
    if (routeAdaptation !== null) {
      degraded.push({
        code: "host.routeAuth",
        detail: "宿主拒绝了路由的 auth 字段，已退回宿主默认准入策略：" + routeAdaptation
      });
    }
    let desktop;
    if (runtimeDialect === "win32") {
      desktop = {
        backend: "win32",
        available: true,
        actions: { open: true, reveal: true, choose: true, openWith: true },
        icons: { app: "win32", file: "win32" },
      };
    } else if (runtimeDialect === "darwin" || runtimeDialect === "linux") {
      let usable = false;
      if (desktopFiles.available) {
        try {
          usable = (await desktopFiles.canOpen()) === true;
        } catch {
          usable = false;
        }
      }
      if (usable) {
        desktop = {
          backend: "desktopFiles",
          available: true,
          actions: { open: true, reveal: true, choose: false, openWith: true },
          icons: { app: "host", file: "none" },
        };
      } else {
        desktop = {
          backend: "none",
          available: false,
          actions: { open: false, reveal: false, choose: false, openWith: false },
          icons: { app: "none", file: "none" },
        };
        degraded.push(desktopFiles.available
          ? { code: "desktopUnavailable", detail: "The host desktopFiles service cannot open desktop files in this environment: open-with, program icons and reveal are unavailable." }
          : { code: "desktopFiles", detail: "The host exposes no usable desktopFiles service: open-with, program icons and reveal are unavailable." });
      }
    } else {
      desktop = {
        backend: "none",
        available: false,
        actions: { open: false, reveal: false, choose: false, openWith: false },
        icons: { app: "none", file: "none" },
      };
      degraded.push({ code: "platform", detail: "This platform has no desktop backend in this plugin; open-with, program icons and reveal are unavailable." });
    }
    // P2-01: persistence is best effort, but a failed atomic rename must be visible. The batch
    // stays dirty and is retried on the next save; this entry disappears once a write succeeds.
    if (ledgerPersistProblem !== null) {
      degraded.push({
        code: "ledgerPersistence",
        detail: "台账落盘失败，最近一批结果仅保留在内存并将重试：" + ledgerPersistProblem
      });
    }
    // What the guard actually saw. The desktop forwards its requests through the Electron main
    // process, which strips `host`/`origin`/`cookie`/`sec-fetch-site` before re-issuing them over
    // Node fetch — so a healthy desktop looks exactly like a non-browser client, and the only way
    // to tell "forwarded desktop" from "blocked desktop" is to have the host report the headers it
    // received. Read-only; it never feeds a decision.
    const observed = req === undefined ? null : {
      host: String(req?.headers?.host ?? ""),
      hasOrigin: req?.headers?.origin !== undefined,
      origin: req?.headers?.origin ?? null,
      hasReferer: req?.headers?.referer !== undefined,
      referer: req?.headers?.referer ?? null,
      secFetchSite: req?.headers?.["sec-fetch-site"] ?? null,
      hasAuthCookie: /\bdsh-auth-[^=]+=/.test(String(req?.headers?.cookie ?? "")),
    };
    return {
      debug: config.debug === true,
      // All three clamped knobs are reported so a diagnostic run can prove what was actually live
      // instead of guessing: page size (1..300, default 40), replay fan-out (1..16, default 4) and
      // snapshot TTL (0..30 000, default 9 000).
      maxSessions,
      replayConcurrency: REPLAY_CONCURRENCY,
      snapshotTtlMs: SNAPSHOT_TTL_MS,
      observed,
      // The host-side build marker: the client bundle prints its stamp on the toolbar, but the
      // host half had none, so "the fix did nothing" and "the fix is not deployed" looked the
      // same from the outside. A payload field, not a config key.
      plugin: { version: PLUGIN_VERSION, hostBuild: hostBuildMarker() },
      runtime: {
        platform: process.platform,
        dialect: runtimeDialect,
        node: process.versions.node,
        electron: typeof process.versions.electron === "string"
      },
      compatibility: { dsh: PLUGIN_DSH_RANGE, os: PLUGIN_OS },
      // What the host can still do, probed rather than derived from a version number: verdict
      // (ok / degraded / incompatible), every declared surface, and how this host admits a route.
      // A payload field, not a config key — the five tunables and the declared range are untouched.
      host: { verdict: host.verdict, surfaces: host.surfaces, admission: host.admission },
      // The admission policy this plugin declared, and whether the host accepted it verbatim. A
      // retry without `auth` means the host now applies its own default, which is a different
      // policy than the one written here — so it is reported, not assumed.
      routeAuth: ROUTE_AUTH,
      routeAdaptation,
      desktop,
      // Which config contracts this process honours (see CONFIG_CONTRACT). A payload field, not a
      // config key: it answers "will the host's validator accept the Config shape we exported?"
      // without changing the five tunables or the compatibility window.
      configContract: CONFIG_CONTRACT,
      capabilities,
      degraded
    };
  }

  // Clear leftovers from earlier versions once, off the startup path.
  ctx.effect(() => {
    const timer = setTimeout(cleanObsoleteFiles, 0);
    if (typeof timer.unref === "function") timer.unref();
    return () => clearTimeout(timer);
  });

  /** Signatures already written for this process, so a probe loop cannot fill the file. */
  const originSampleSeen = new Set();
  /** The pass sample is written at most once per process (one panel open is enough evidence). */
  let passSampleRecorded = false;
  /** Set when the host refused the route descriptor and the registration retried without `auth`. */
  let routeAdaptation = null;

  // Startup self-report. The upgrade that breaks this plugin must say so in the LOG, not only in a
  // panel the user cannot reach: one line naming the exact host call that is gone. Silence here
  // means every declared surface answered, which is the only claim this plugin makes about a host
  // version it has never seen.
  const startupCompatibility = hostCompatibility();
  if (startupCompatibility.verdict !== "ok") {
    ctx.logger?.warn?.(new Error(compatibilitySummary(startupCompatibility)));
  }

  // A host that validates the route descriptor instead of ignoring unknown keys would throw on
  // `auth`; refusing to start over an optional field is the same failure as a version gate, so
  // the registration retries once without it (lib/host-compat.js) and says so in the log.
  ctx.effect(() => {
    const disposeRoute = registerRouteCompat(ctx, {
    kind: "prefix",
    path: base,
    // DSH 0.3.x authenticates webServer routes and defaults to "required"; 0.2.x ignores the field.
    // Declared explicitly so the policy is the plugin's decision, not a host default that could
    // change under it. "required" is the strict option — see ROUTE_AUTH in lib/request-security.js
    // for why an "anonymous" shortcut would have been a credential bypass, not an adaptation.
    auth: ROUTE_AUTH,
    handler: (req, res) => {
      const url = new URL(req.url ?? base, "http://127.0.0.1");
      const blocked = originProblem(req);
      if (blocked !== "") {
        // The shape a healthy desktop forwards (and any rejected probe) is exactly what gets
        // recorded here (bounded, best effort). The rule does NOT change; the evidence does exist.
        try {
          recordOriginSample(req, blocked, { seen: originSampleSeen });
        } catch {
          /* evidence collection must never break the rejection path */
        }
        sendJson(res, 403, { ok: false, error: "跨站请求被拒绝（" + blocked + "）" });
        return undefined;
      }
      // §5.4 of the desktop design: a rejection-only recorder cannot answer "is the desktop
      // blocked?" (a healthy desktop never triggers it). Record the first PASSING `/api/config`
      // request instead — that is the one route the panel always calls at startup — so the evidence
      // file contains either the rejected shape or the healthy forwarded shape. Gated on debug so a
      // normal install never touches the disk for this.
      if (!passSampleRecorded && config.debug === true && url.pathname === base + "/api/config") {
        passSampleRecorded = true;
        try {
          recordOriginSample(req, "PASS: first /api/config", { seen: originSampleSeen });
        } catch {
          /* evidence collection must never break a request */
        }
      }
      if (url.pathname === base + "/api/all") return handleAll(res, url);
      if (url.pathname === base + "/api/open") return handleOpen(req, res, url);
      if (url.pathname === base + "/api/openwith") return handleOpenWith(req, res, url);
      if (url.pathname === base + "/api/_clienterror") {
        // Diagnostics are a POST sink, and the body is bounded on the way IN.
        //
        // Two defects were measured here: a GET returned 200 although the route is a write-only
        // sink (405 is the honest answer), and the accumulator had no cap at all. A same-origin
        // page could stream gigabytes into `body` and exhaust the host process — CLIENT_LOG_MAX
        // only limits what reaches the DISK, never what is received. The cap is generous for a
        // boot trace (the writer itself truncates at 4 KB) and small enough that a hundred
        // parallel probes cannot matter.
        if (String(req?.method ?? "").toUpperCase() !== "POST") {
          sendJson(res, 405, { ok: false, error: "请用 POST 调用" });
          return undefined;
        }
        let body = "";
        let oversized = false;
        req.on("data", (chunk) => {
          if (oversized) return;
          body += chunk;
          if (body.length > CLIENT_REPORT_MAX_BYTES) {
            oversized = true;
            body = "";
            req.destroy();
          }
        });
        req.on("end", () => {
          if (oversized) return;
          handleClientReport(res, url, body);
        });
        // A destroyed request still emits "aborted"; the response is already gone with the socket.
        req.on("error", () => { oversized = true; });
        return undefined;
      }
      if (url.pathname === base + "/api/file-uses") return handleFileUses(req, res, url);
      if (url.pathname === base + "/api/file") return handleFile(res, url);
      if (url.pathname === base + "/icon") return handleIcon(res, url);
      if (url.pathname === base + "/fileicon") return handleFileIcon(res, url);
      // The client has no other way to learn the plugin config: it is evaluated in the browser
      // against a bundle that cannot see the host's Loader entry. Without this the client's
      // whole diagnostics channel is dead, because report() gates on a flag nobody set.
      if (url.pathname === base + "/api/config") {
        runtimeConfigPayload(req).then((payload) => {
          try {
            if (!res.writableEnded && !res.destroyed) sendJson(res, 200, { ok: true, data: payload });
          } catch {
            /* the client went away while capabilities were probed */
          }
        }, () => {
          try {
            if (!res.writableEnded && !res.destroyed) sendJson(res, 500, { ok: false, error: "宿主能力探测失败" });
          } catch {
            /* the client went away while capabilities were probed */
          }
        });
        return;
      }
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("doc-ledger: not found");
    },
    }, (adaptation) => {
      // The retry without `auth` is a real downgrade (the host then applies its own default), so it
      // must not be silent: it is exactly the kind of "the fix did nothing" report this repo keeps
      // paying for. Recorded once per process and mirrored into /api/config.reportedAt below is not
      // needed — the log line plus the next /api/config read are enough.
      routeAdaptation = adaptation.reason;
      ctx.logger?.warn?.(new Error("dsh-doc-ledger: 宿主拒绝了路由的 auth 字段，已退回不带 auth 的注册：" + adaptation.reason));
    });
    return () => {
      for (const controller of activeDesktopControllers) controller.abort();
      activeDesktopControllers.clear();
      if (typeof disposeRoute === "function") disposeRoute();
    };
  }, "doc-ledger: routes");
}
