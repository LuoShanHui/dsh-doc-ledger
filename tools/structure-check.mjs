#!/usr/bin/env node
/**
 * Structural budgets for the two files that repeatedly regrew after a refactor.
 *
 * Line counts in historical review prose had drifted from 1470 to well over 2000. The exact
 * number is not a useful product claim, but an unguarded file size is a useful warning. This
 * script derives the numbers from disk and fails only when a file exceeds its reviewed ceiling.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const budgets = {
  "index.js": { lines: 3100, apply: 2600 },
  "src/client/120-frame-inner.js": { lines: 2550, useState: 16 },
  "src/client/80-core.js": { lines: 1250 },
  "lib/ledger.js": { lines: 950 }
};

const metrics = {};
const failures = [];
for (const [file, budget] of Object.entries(budgets)) {
  const source = readFileSync(join(root, file), "utf8");
  const lines = source.split(/\r?\n/).length;
  const useState = (source.match(/\buseState\s*\(/g) || []).length;
  let apply = null;
  if (file === "index.js") {
    const at = source.indexOf("export function apply(");
    apply = at < 0 ? null : source.slice(at).split(/\r?\n/).length;
  }
  metrics[file] = { lines, useState, apply };
  if (lines > budget.lines) failures.push(file + " lines " + lines + " > " + budget.lines);
  if (budget.useState !== undefined && useState > budget.useState) {
    failures.push(file + " useState " + useState + " > " + budget.useState);
  }
  if (budget.apply !== undefined && (apply === null || apply > budget.apply)) {
    failures.push(file + " apply() " + apply + " > " + budget.apply);
  }
}

if (process.argv.includes("--json")) console.log(JSON.stringify(metrics, null, 2));
else {
  for (const [file, value] of Object.entries(metrics)) {
    const extra = value.apply === null ? "" : ", apply()=" + value.apply;
    console.log("  · " + file + ": lines=" + value.lines + extra + (value.useState ? ", useState=" + value.useState : ""));
  }
}
assert.deepEqual(failures, [], failures.join("; "));
if (!process.argv.includes("--json")) console.log("ok - " + Object.keys(budgets).length + " structural budgets");
