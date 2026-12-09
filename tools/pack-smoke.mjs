#!/usr/bin/env node
/**
 * Publishable tarball smoke test.
 *
 * The npm package is a runtime artifact, not the development checkout. Build the real tarball,
 * install it into a disposable consumer, import its entry point and verify the report CLI and
 * runtime files. Development-only checks/harness files must not be present.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const scratch = mkdtempSync(join(tmpdir(), "doc-ledger-pack-smoke-"));
const packDir = join(scratch, "pack");
const consumer = join(scratch, "consumer");
mkdirSync(packDir, { recursive: true });
mkdirSync(consumer, { recursive: true });

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const npmCli = process.env.npm_execpath;
const shell = process.platform === "win32" && !(typeof npmCli === "string" && existsSync(npmCli));

function run(args, cwd) {
  const usingCli = typeof npmCli === "string" && existsSync(npmCli);
  const command = usingCli ? process.execPath : npm;
  const commandArgs = usingCli ? [npmCli, ...args] : args;
  const result = spawnSync(command, commandArgs, { cwd, encoding: "utf8", shell });
  if (result.error !== undefined) throw result.error;
  if (result.status !== 0) {
    throw new Error("npm " + args.join(" ") + " failed\n" + (result.stderr || result.stdout));
  }
  return result.stdout;
}

try {
  const packed = JSON.parse(run(["pack", "--json", "--pack-destination", packDir], root));
  assert.equal(Array.isArray(packed), true, "npm pack --json must return an array");
  assert.equal(packed.length, 1, "pack smoke expects exactly one package manifest");
  const manifest = packed[0];
  const tarball = join(packDir, manifest.filename);
  assert.ok(existsSync(tarball), "tarball was not created");
  assert.ok(manifest.entryCount <= 45, "npm package grew beyond the runtime/report budget: " + manifest.entryCount + " files");
  assert.ok(manifest.unpackedSize <= 2_500_000, "npm package is unexpectedly large: " + manifest.unpackedSize + " bytes");

  writeFileSync(join(consumer, "package.json"), JSON.stringify({ name: "doc-ledger-pack-consumer", private: true }), "utf8");
  run(["install", "--ignore-scripts", "--no-audit", "--no-fund", "--no-package-lock", tarball], consumer);

  const installed = join(consumer, "node_modules", packageJson.name);
  assert.ok(existsSync(join(installed, "index.js")), "installed package is missing index.js");
  assert.ok(existsSync(join(installed, "client.js")), "installed package is missing client.js");
  assert.ok(existsSync(join(installed, "tools", "report.mjs")), "installed package is missing the report CLI");
  assert.equal(existsSync(join(installed, "tools", "route-check.mjs")), false, "development checks must not ship");
  assert.equal(existsSync(join(installed, "tools", "harness")), false, "the UI harness must not ship");
  assert.equal(existsSync(join(installed, "src", "client")), false, "source fragments are intentionally not shipped");

  const repoClient = readFileSync(join(root, "client.js"));
  const packedClient = readFileSync(join(installed, "client.js"));
  assert.equal(packedClient.equals(repoClient), true, "packed client.js differs from the checked-in artifact");

  const module = await import(pathToFileURL(join(installed, "index.js")).href);
  const registrations = [];
  const disposers = [];
  const ctx = {
    effect(fn) {
      const dispose = fn();
      if (typeof dispose === "function") disposers.push(dispose);
    },
    get() { return undefined; },
    webServer: {
      register(spec) {
        registrations.push(spec);
        return () => {};
      }
    },
    logger: { info() {}, warn() {}, error() {}, debug() {} }
  };
  module.apply(ctx, { debug: false });
  for (const dispose of disposers.reverse()) dispose();
  assert.equal(registrations.length, 1, "packed plugin must register exactly one prefix route");
  assert.equal(registrations[0].path, "/doc-ledger");

  console.log("ok - pack smoke");
  console.log("  · " + manifest.entryCount + " files, " + manifest.size + " packed / " + manifest.unpackedSize + " unpacked");
  console.log("  · runtime import and route registration succeeded");
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
