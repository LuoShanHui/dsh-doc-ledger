#!/usr/bin/env node
/**
 * Standalone report generator: reads persisted session logs, folds each one with
 * the same ledger engine the plugin uses, and writes one static HTML page.
 *
 * Usage:
 *   node tools/report.mjs [--out report.html] [--limit 20] [--root <dsh home>] [--platform win32|darwin|linux]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildLedger } from "../lib/ledger.js";
import { renderHtml } from "../lib/ui.js";
import { SUPPORTED_DIALECTS } from "../lib/path-dialect.js";
// R4: reuse the shared DSH_HOME resolver. An empty/unusable override falls back to HOME/.dsh;
// an explicit --root still wins because arg() only substitutes this default when the flag is absent.
import { dshHome } from "../lib/dsh-home.js";
// O11: the on-disk host format is bound in exactly one place (`lib/session-log.js`), shared with the
// plugin's parity assertion, instead of being re-implemented here next to the plugin's own reader.
import { cachedMeta, decodeLog, listLogs, titleFromEvents } from "../lib/session-log.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
function arg(name, fallback) {
  const index = args.indexOf("--" + name);
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback;
}

const root = arg("root", dshHome());
const limit = Number(arg("limit", "20"));
const out = resolve(arg("out", join(HERE, "..", "report.html")));
const only = arg("session", "");

export { decodeLog, listLogs };

/** Resolve the report's path dialect. Omitted means the running host, never a hard-coded win32. */
export function reportPlatform(platform) {
  const selected = platform === undefined ? process.platform : platform;
  if (typeof selected !== "string" || !SUPPORTED_DIALECTS.includes(selected)) {
    throw new TypeError("unsupported report platform: " + String(selected) + "; allowed: " + SUPPORTED_DIALECTS.join(", "));
  }
  return selected;
}

/** Read `--platform` without letting a missing/invalid value fall through to the host default. */
function cliPlatform(argv) {
  let selected = process.platform;
  for (let index = 0; index < argv.length; index++) {
    const token = argv[index];
    if (token === "--platform") {
      if (argv[index + 1] === undefined) {
        throw new TypeError("--platform requires a value; allowed: " + SUPPORTED_DIALECTS.join(", "));
      }
      selected = reportPlatform(argv[index + 1]);
      index += 1;
    } else if (token.startsWith("--platform=")) {
      selected = reportPlatform(token.slice("--platform=".length));
    }
  }
  return selected;
}

/** Build the report payload and write it. Exported so the plugin and tests can reuse it. */
/**
 * The operations-detail export (first half of #10, zero engine change).
 *
 * The plugin's slim response deliberately drops `uses[]`, but this generator folds the logs
 * itself, so the per-call timeline is already in hand. `--uses <file>` writes it as JSON that can
 * be diffed or archived; the same data feeds the report rows' operation lists.
 */
export function usesPayload(data) {
  return {
    generatedAt: data.generatedAt,
    // Keep the exported operations detail bound to the same dialect as the rendered archive.
    platform: reportPlatform(data.platform),
    coverage: "inferred from tool calls; shell redirection / archives / pathless writes may be missing",
    sessions: data.sessions.map((session) => ({
      sessionId: session.sessionId,
      title: session.title,
      files: session.files.map((file) => ({ path: file.path, rel: file.rel, uses: file.uses ?? [] }))
    }))
  };
}

export function buildReport(options = {}) {
  // Validate before reading logs or writing either output: a bad dialect can never leave a partial report.
  const platform = reportPlatform(options.platform);
  const reportRoot = options.root ?? root;
  const reportLimit = options.limit ?? limit;
  const reportOnly = options.session ?? only;
  const allLogs = listLogs(reportRoot);
  const logs = reportOnly === "" ? allLogs.slice(0, reportLimit) : allLogs.filter((log) => log.id.includes(reportOnly));
  const sessions = [];
  for (const log of logs) {
    const events = decodeLog(log.file);
    if (events.length === 0) continue;
    const meta = cachedMeta(reportRoot, log.id);
    const headerEvent = events.find((event) => event.type === "session") ?? null;
    // A live session's log may have no `session` event yet (the plugin documents this: the header is
    // then seeded from `listSessions()`). The report has no host API, so it seeds the same shape from
    // the projection cache — without this, `cwd` came back empty and every relative path was wrong
    // for exactly the sessions that were still running (O11's "the two chains may diverge").
    const header = headerEvent ?? {
      data: { id: log.id, cwd: meta?.cwd ?? "", createdAt: meta?.createdAt ?? log.mtime, agentPreset: null }
    };
    const ledger = buildLedger(events, { header, platform });
    if (ledger.counts.files === 0) continue;
    sessions.push({
      sessionId: ledger.sessionId || log.id,
      title: meta?.title ?? titleFromEvents(events) ?? log.id,
      createdAt: meta?.createdAt ?? headerEvent?.createdAt ?? header.data?.createdAt ?? log.mtime,
      cwd: ledger.cwd || meta?.cwd || "",
      agentPreset: ledger.agentPreset,
      counts: ledger.counts,
      files: ledger.files,
    });
  }
  sessions.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const report = {
    limit: reportLimit,
    scannedSessions: allLogs.length,
    keptSessions: sessions.length,
    platform,
    source: "local session logs",
    scope: reportOnly === "" ? "latest-" + reportLimit : "session:" + reportOnly
  };
  // `platform` is the single dialect source consumed by lib/ui.js and usesPayload(data).
  const data = { generatedAt: Date.now(), platform, currentSessionId: sessions[0]?.sessionId ?? null, sessions, report };
  const target = options.out ?? out;
  writeFileSync(target, renderHtml(data, "static"), "utf8");
  const usesTarget = options.usesOut ?? arg("uses", "");
  if (usesTarget !== "") writeFileSync(resolve(usesTarget), JSON.stringify(usesPayload(data), null, 2) + "\n", "utf8");
  return { out: target, data, scanned: logs.length, usesOut: usesTarget === "" ? null : resolve(usesTarget) };
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  let platform = null;
  try {
    platform = cliPlatform(args);
  } catch (error) {
    console.error("report: " + (error instanceof Error ? error.message : String(error)));
    process.exitCode = 1;
  }
  // Do not call buildReport or touch --out/--uses when the CLI dialect is invalid.
  if (platform !== null) {
    const result = buildReport({ platform });
    const { data } = result;
    console.log("wrote " + result.out);
    if (result.usesOut !== null) console.log("wrote operations detail " + result.usesOut);
    console.log("scanned " + result.scanned + " sessions, kept " + data.sessions.length + ", files " + data.sessions.reduce((sum, s) => sum + s.files.length, 0));
    for (const session of data.sessions.slice(0, 10)) {
      console.log("  - " + String(session.title || "").slice(0, 42) + " | files " + session.files.length + " | used " + session.counts.used + " | created " + session.counts.created);
    }
  }
}
