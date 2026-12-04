#!/usr/bin/env node
/**
 * The single verification gate (`npm run verify`).
 *
 * WHY IT MUST BE SERIAL — and why this file exists instead of a `&&` chain in package.json:
 *
 *   `npm run check:ui` drives a real browser against `tools/harness/server.mjs` bound to
 *   127.0.0.1:8897 (`DOC_LEDGER_UI_PORT`, see headless-check.mjs:27). `npm run acceptance:auto`
 *   internally `spawnSync`s its OWN `headless-check.mjs`, which used to bind the SAME 8897. Running
 *   those two gates in parallel (a CI matrix, two terminal tabs, an editor task runner) makes one
 *   of them fail with EADDRINUSE — a false red that looks like a UI regression.
 *
 *   Two independent defences are applied here:
 *     1. the steps are executed ONE AFTER ANOTHER, stopping at the first failure;
 *     2. each step that can open the UI port is given its OWN port through the environment:
 *        check:ui -> 8897, acceptance:auto -> 8898. `acceptance-auto.mjs` defaults its inner
 *        headless run to 8898 as well, so even an accidental parallel invocation cannot collide.
 *
 * The port is passed as an environment variable (never a shell-specific `VAR=x cmd` prefix), so
 * this works from cmd.exe, PowerShell and a POSIX shell alike. No npm dependencies.
 */
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

/**
 * Ordered on purpose: build artifacts and docs are checked after the suites that consume them.
 *
 * `npm run check` is step 0 — the 29-file `node --check` sweep. It existed as a script but was
 * NOT part of this gate, so a syntax error that the test suites do not import could reach a tag
 * with every gate green (measured by the 2026-12-04 QA report, §P2-4.3). It is nearly free
 * (each file is parsed, not executed) and it fails fast, which is what a first step should do.
 */
const steps = [
  { label: "npm run check", command: "npm run check", port: null },
  { label: "npm test", command: "npm test", port: null },
  { label: "npm run check:client", command: "npm run check:client", port: null },
  { label: "npm run check:ui", command: "npm run check:ui", port: 8897 },
  { label: "npm run acceptance:auto", command: "npm run acceptance:auto", port: 8898 },
  { label: "npm run check:docs", command: "npm run check:docs", port: null }
];

let failed = null;
for (const step of steps) {
  const suffix = step.port === null ? "" : " (DOC_LEDGER_UI_PORT=" + step.port + ")";
  console.log("\n=== " + step.label + suffix + " ===");
  const env = Object.assign({}, process.env);
  if (step.port !== null) env.DOC_LEDGER_UI_PORT = String(step.port);
  const result = spawnSync(step.command, [], {
    cwd: root,
    env: env,
    shell: true,
    stdio: "inherit"
  });
  if (result.error !== undefined) {
    failed = step.label + ": " + result.error.message;
    break;
  }
  if (result.status !== 0) {
    failed = step.label + " (exit " + result.status + ")";
    break;
  }
}

if (failed !== null) {
  console.error("\nverify FAILED at " + failed + " — later gates were NOT run (serial gate).");
  process.exit(1);
}
console.log("\nverify: all " + steps.length + " gates passed (serial; UI ports 8897 / 8898 isolated).");
process.exit(0);
