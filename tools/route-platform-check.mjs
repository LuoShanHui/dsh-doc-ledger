/**
 * Cross-platform route contract with an injected dialect and fake host.
 *
 * Windows can exercise the POSIX gate/refusal branches without pretending its real filesystem is
 * macOS: process.platform is temporarily redefined before apply(), and every assertion below checks
 * the public HTTP response, never a private helper. Success paths that call the real FS are guarded
 * to native POSIX hosts and run in the macOS/Linux CI legs. No desktop application is launched.
 */
import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import fs, { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gzipSync, zstdCompressSync } from "node:zlib";
import { apply, LEDGER_VERSION, ENGINE_FINGERPRINT, LEDGER_IDENTITY_VERSION } from "../index.js";

const HOST_PLATFORM = process.platform;
const cases = [];
function check(name, fn) { cases.push([name, fn]); }
// Node's JS realpathSync normalizes `..` lexically before walking symlinks; the contract's Rraw/Rc
// must match the kernel's symlink-then-`..` resolution, so expected real paths use the native API.
const nativeRealpathSync = (value) => realpathSync.native(value);

function seedCache(file, platform, paths) {
  const row = (path) => ({ name: path.split("/").pop(), rel: path.split("/").pop(), category: "doc", reads: 1, writes: 0, via: "dispatch", createdAt: null, updatedAt: null, firstUsedAt: 1000, lastUsedAt: 1001, created: null, path });
  const ledger = { sessionId: "route-platform-fixture", createdAt: 1000, cwd: "/", agentPreset: null,
    counts: { files: paths.length, used: paths.length, created: 0, confirmed: 0, modified: 0, reads: paths.length, writes: 0 },
    files: paths.map(row) };
  const cache = { version: LEDGER_VERSION, engine: ENGINE_FINGERPRINT, dialect: platform, identityVersion: LEDGER_IDENTITY_VERSION, savedAt: Date.now(),
    entries: { "route-platform-fixture": { stamp: "0:0", engine: ENGINE_FINGERPRINT, fingerprint: "fixture", ledger } } };
  writeFileSync(file, gzipSync(Buffer.from(JSON.stringify(cache), "utf8")));
}

async function withRoute(platform, options, body) {
  const scratch = mkdtempSync(join(tmpdir(), "doc-ledger-platform-"));
  const home = join(scratch, "home");
  const cacheFile = join(scratch, "ledger.json.gz");
  const savedEnv = {};
  for (const key of ["DSH_HOME", "DOC_LEDGER_CACHE_FILE", "DOC_LEDGER_SAMPLE_DIR"]) savedEnv[key] = process.env[key];
  const descriptor = Object.getOwnPropertyDescriptor(process, "platform");
  let server = null;
  let cleanup = null;
  let disposePromise = null;
  let disposed = false;
  const dispose = () => {
    if (disposePromise !== null) return disposePromise;
    disposed = true;
    try { if (typeof cleanup === "function") cleanup(); }
    finally { cleanup = null; }
    disposePromise = server === null ? Promise.resolve() : new Promise((resolve) => server.close(() => resolve()));
    return disposePromise;
  };
  let completed = false;
  try {
    process.env.DSH_HOME = home;
    process.env.DOC_LEDGER_CACHE_FILE = cacheFile;
    process.env.DOC_LEDGER_SAMPLE_DIR = join(scratch, "samples");
    mkdirSync(home, { recursive: true });
    const prepared = await options.prepare?.({ scratch, home });
    if (Array.isArray(prepared?.knownPaths)) seedCache(cacheFile, platform, prepared.knownPaths);
    Object.defineProperty(process, "platform", { ...descriptor, value: platform, configurable: true });
    const registrations = [];
    const services = {};
    if (options.desktop !== undefined) services.desktopFiles = options.desktop;
    if (options.query !== undefined) services.sessionQuery = options.query;
    const ctx = {
      effect: (fn) => {
        const effectDispose = fn();
        if (typeof effectDispose === "function") cleanup = effectDispose;
        return typeof effectDispose === "function" ? effectDispose : () => {};
      },
      get: (key) => services[key],
      webServer: { register: (spec) => { registrations.push(spec); return () => {}; } },
      logger: { info() {}, warn() {}, error() {} }
    };
    apply(ctx, { debug: false });
    assert.equal(registrations.length, 1);
    server = createServer((req, res) => registrations[0].handler(req, res));
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = server.address().port;
    const base = "http://127.0.0.1:" + port + "/doc-ledger";
    const call = async (path, init = {}) => {
      const response = await fetch(base + path, init);
      const text = await response.text();
      let json = null;
      try { json = JSON.parse(text); } catch { json = null; }
      return { status: response.status, json, text, headers: response.headers };
    };
    const raw = (path, headers) => new Promise((resolve, reject) => {
      const req = request({ host: "127.0.0.1", port, method: "GET", path: "/doc-ledger" + path, headers }, (res) => {
        let text = ""; res.setEncoding("utf8"); res.on("data", (chunk) => { text += chunk; });
        res.on("end", () => { let json = null; try { json = JSON.parse(text); } catch { json = null; } resolve({ status: res.statusCode, json, text }); });
      });
      req.on("error", reject); req.end();
    });
    const result = await body({ scratch, home, call, raw, port, prepared, dispose });
    completed = true;
    return result;
  } finally {
    if (!completed) {
      const stopping = dispose();
      server?.closeAllConnections?.();
      await stopping;
    } else {
      await dispose();
    }
    Object.defineProperty(process, "platform", descriptor);
    for (const [key, value] of Object.entries(savedEnv)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
    rmSync(scratch, { recursive: true, force: true });
  }
}

const fakeDesktop = (overrides = {}) => ({
  canOpen: () => true,
  applications: async () => [{ id: "org.example.Editor.desktop", name: "Example Editor", default: true }],
  open: async () => ({ opened: true }),
  ...overrides
});

const waitFor = async (predicate, message, timeoutMs = 1500) => {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error("timed out waiting for " + message);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
};

// Host-call sequencing tests need a verified POSIX target but no POSIX kernel. Only the two fs
// queries used by verifyPosixDesktopTarget are answered for these explicitly listed virtual paths;
// every other path still goes to the real filesystem, and the wrappers are restored afterwards.
async function withVirtualPaths(paths, body) {
  const originalRealpath = fs.realpathSync;
  const originalRealpathNative = fs.realpathSync.native;
  const originalStat = fs.statSync;
  const virtual = new Set(paths);
  const virtualRealpath = function (value, ...rest) {
    if (typeof value === "string" && virtual.has(value)) return value;
    return originalRealpath.call(this, value, ...rest);
  };
  virtualRealpath.native = function (value, ...rest) {
    if (typeof value === "string" && virtual.has(value)) return value;
    return originalRealpathNative.call(this, value, ...rest);
  };
  fs.realpathSync = virtualRealpath;
  fs.statSync = function (value, ...rest) {
    if (typeof value === "string" && virtual.has(value)) return { isFile: () => true, isDirectory: () => false };
    return originalStat.call(this, value, ...rest);
  };
  syncBuiltinESMExports();
  try { return await body(); }
  finally {
    fs.realpathSync = originalRealpath;
    fs.realpathSync.native = originalRealpathNative;
    fs.statSync = originalStat;
    syncBuiltinESMExports();
  }
}

for (const platform of ["darwin", "linux"]) {
  check("/api/config " + platform + ": host desktopFiles capability and complete actions; choose/icons stay gated", async () => {
    await withRoute(platform, { desktop: fakeDesktop() }, async ({ call }) => {
      const { status, json } = await call("/api/config");
      assert.equal(status, 200);
      assert.equal(json.ok, true);
      const data = json.data;
      assert.equal(data.runtime.dialect, platform);
      assert.equal(data.capabilities.desktopFiles, true);
      assert.deepEqual(data.desktop, {
        backend: "desktopFiles", available: true,
        actions: { open: true, reveal: true, openWith: true, choose: false },
        icons: { app: "host", file: "none" }
      });
    });
  });
  check("/api/config " + platform + ": missing host desktopFiles degrades to no desktop actions", async () => {
    await withRoute(platform, {}, async ({ call }) => {
      const { status, json } = await call("/api/config");
      assert.equal(status, 200);
      assert.equal(json.data.capabilities.desktopFiles, false);
      assert.deepEqual(json.data.desktop, {
        backend: "none", available: false,
        actions: { open: false, reveal: false, openWith: false, choose: false },
        icons: { app: "none", file: "none" }
      });
      assert.ok(JSON.stringify(json.data.degraded).includes("desktop"), "degraded reason must name the unavailable desktop capability");
    });
  });
  check(platform + ": /icon and /fileicon answer 204 no-store even for a foreign executable/malformed request", async () => {
    await withRoute(platform, { desktop: fakeDesktop() }, async ({ call }) => {
      for (const path of ["/icon?path=" + encodeURIComponent("C:\\Windows\\System32\\cmd.exe"), "/fileicon?ext=.png&name=a.png"]) {
        const result = await call(path);
        assert.equal(result.status, 204);
        assert.equal(result.text, "");
        assert.equal(result.headers.get("cache-control"), "no-store");
      }
    });
  });
}

check("injected Linux rejects unknown/relative modes and paths before calling the host desktop service", async () => {
  let calls = 0;
  const touch = () => { calls += 1; };
  const desktop = fakeDesktop({ canOpen: () => { touch(); return true; }, applications: async () => { touch(); return []; }, open: async () => { touch(); return { opened: true }; } });
  await withRoute("linux", { desktop }, async ({ call }) => {
    let result = await call("/api/open?mode=explode&path=" + encodeURIComponent("/not-in-ledger"), { method: "POST" });
    assert.equal(result.status, 400); assert.equal(result.json.code, "INVALID_MODE");
    result = await call("/api/open?path=" + encodeURIComponent("relative/file.txt"), { method: "POST" });
    assert.equal(result.status, 400); assert.equal(result.json.code, "INVALID_PATH");
    result = await call("/api/open?path=" + encodeURIComponent("/definitely-not-in-ledger.txt"), { method: "POST" });
    assert.equal(result.status, 403); assert.equal(result.json.code, "PATH_NOT_IN_LEDGER");
    result = await call("/api/openwith?path=" + encodeURIComponent("/definitely-not-in-ledger.txt"));
    assert.equal(result.status, 403); assert.equal(result.json.code, "PATH_NOT_IN_LEDGER");
    assert.equal(calls, 0, "refusals must never reach a host open/applications/canOpen method");
  });
});

check("injected Linux: foreign Host/Origin is 403 while loopback Host and matching loopback Origin are 200", async () => {
  await withRoute("linux", { desktop: fakeDesktop() }, async ({ raw, port }) => {
    let result = await raw("/api/config", { host: "attacker.test" });
    assert.equal(result.status, 403);
    result = await raw("/api/config", { host: "127.0.0.1:" + port, origin: "http://attacker.test" });
    assert.equal(result.status, 403);
    result = await raw("/api/config", { host: "127.0.0.1:" + port, origin: "http://127.0.0.1:" + port });
    assert.equal(result.status, 200); assert.equal(result.json.ok, true);
  });
});

check("cold-cache scope=current reads the session header directly from the zstd log, without listing or host replay", async () => {
  let listed = 0; let replayed = 0;
  let logFile = "";
  await withRoute("linux", {
    prepare: ({ home }) => {
      const dir = join(home, "sessions", "proj", "cold-id");
      mkdirSync(dir, { recursive: true });
      logFile = join(dir, "session.v4.jsonl.zstd");
      const events = [
        { type: "session", seq: 1, time: 1, data: { id: "cold-id", cwd: "/cold/workspace", createdAt: 4242, agentPreset: "planner" } },
        { type: "tool/call", seq: 2, time: 5000, data: { name: "read", callId: "c1", arguments: JSON.stringify({ file_path: "/cold/workspace/note.md" }) } }
      ];
      writeFileSync(logFile, zstdCompressSync(Buffer.from(events.map((event) => JSON.stringify(event)).join("\n") + "\n", "utf8")));
      assert.ok(logFile.length > 0);
      return {};
    },
    query: {
      listSessions: async () => { listed += 1; throw new Error("cold current path must not list sessions"); },
      readSession: async () => { replayed += 1; throw new Error("cold log replay must not call host readSession"); },
      readTitleSnapshots: async () => new Map()
    }
  }, async ({ call }) => {
    const result = await call("/api/all?scope=current&session=cold-id&force=1");
    assert.equal(result.status, 200, result.text);
    assert.equal(result.json.ok, true);
    assert.equal(result.json.data.sessions.length, 1);
    const session = result.json.data.sessions[0];
    assert.equal(session.sessionId, "cold-id");
    assert.equal(session.createdAt, 4242);
    assert.equal(session.cwd, "/cold/workspace");
    assert.equal(session.agentPreset, "planner");
    assert.equal(typeof session.title, "string");
    assert.deepEqual(session.files.map((file) => file.path), ["/cold/workspace/note.md"]);
    assert.deepEqual(result.json.data.warnings, []);
    assert.equal(listed, 0); assert.equal(replayed, 0);
  });
});

// Declared on every host so the documented assertion total is identical on Windows and POSIX.
// On Windows the body is skipped (reported as skipped, never counted as a passing assertion);
// the native macOS/Linux CI legs execute it against their real filesystem.
check("native POSIX: host desktopFiles open/reveal/openwith, symlink target allowlist, canOpen=false, cancellation, unavailable 503", async () => {
  if (HOST_PLATFORM !== "win32") {
    let canOpen = true;
    const calls = [];
    const desktop = fakeDesktop({
      canOpen: () => canOpen,
      open: async (args) => {
        calls.push(args);
        if (String(args.path).endsWith("cancel-me.txt")) { const error = new Error("cancelled"); error.name = "AbortError"; throw error; }
        return { opened: true };
      },
      applications: async (args) => { calls.push({ applications: args.path }); return [{ id: "org.example.Editor.desktop", name: "Example Editor", default: true }]; }
    });
    let fixture;
    await withRoute(HOST_PLATFORM, { desktop, prepare: ({ scratch }) => {
      // Resolve the scratch root first: macOS /var is itself a symlink to /private/var. Building
      // every fixture under its real location keeps the expected realpath independent of the alias.
      const base = nativeRealpathSync(scratch);
      const file = join(base, "listed.txt");
      const cancelFile = join(base, "cancel-me.txt");
      const dir = join(base, "listed-dir");
      const outsider = join(base, "outsider.txt");
      const linkInside = join(base, "link-inside");
      const linkOutside = join(base, "link-outside");
      mkdirSync(dir); writeFileSync(file, "listed\n"); writeFileSync(cancelFile, "cancel\n"); writeFileSync(outsider, "outside\n");
      symlinkSync(file, linkInside); symlinkSync(outsider, linkOutside);
      const unlistedLinkToListed = join(base, "unlisted-link-to-listed.txt");
      symlinkSync(file, unlistedLinkToListed);

      // R2: the kernel follows "alias" before "..", while lexical normalization removes the
      // parent on the alias's containing directory. The listed decoy is not the real target.
      const links = join(base, "links");
      const target = join(base, "target");
      const targetDir = join(target, "dir");
      mkdirSync(links); mkdirSync(targetDir, { recursive: true });
      const alias = join(links, "alias");
      symlinkSync(targetDir, alias, "dir");
      const rawEscape = alias + "/../escape.txt";
      const decoyEscape = join(links, "escape.txt");
      const secretEscape = join(target, "escape.txt");
      writeFileSync(decoyEscape, "decoy only\n");
      writeFileSync(secretEscape, "SECRET_NOT_IN_LEDGER\n");
      // Lexically this names a missing listed decoy; the kernel's real target is listed and has
      // content, so /api/file must authorize the secondary real target and return its text.
      const rawSecondary = alias + "/../secondary.txt";
      const listedMissingSecondary = join(links, "secondary.txt");
      const targetSecondary = join(target, "secondary.txt");
      writeFileSync(targetSecondary, "secondary listed content\n");
      fixture = { file, cancelFile, dir, outsider, linkInside, linkOutside, unlistedLinkToListed,
        rawEscape, decoyEscape, secretEscape, rawSecondary, listedMissingSecondary, targetSecondary };
      return { knownPaths: [file, cancelFile, dir, linkInside, linkOutside, decoyEscape, listedMissingSecondary, targetSecondary] };
    } }, async ({ call }) => {
      const encode = encodeURIComponent;
      let result = await call("/api/openwith?path=" + encode(fixture.file));
      assert.equal(result.status, 200, result.text);
      assert.equal(result.json.data.ext, ".txt");
      assert.equal(result.json.data.default.id, "org.example.Editor.desktop");
      assert.equal(result.json.data.default.label, "Example Editor");
      assert.ok(calls.some((entry) => entry.applications === nativeRealpathSync(fixture.file)));

      result = await call("/api/open?path=" + encode(fixture.file), { method: "POST" });
      assert.equal(result.status, 200, result.text);
      assert.equal(result.json.data.mode, "open"); assert.equal(result.json.data.backend, "desktopFiles"); assert.equal(result.json.data.command, null);
      assert.equal(calls.at(-1).path, nativeRealpathSync(fixture.file));
      result = await call("/api/open?mode=reveal&path=" + encode(fixture.dir), { method: "POST" });
      assert.equal(result.status, 200, result.text); assert.equal(result.json.data.mode, "reveal");
      assert.deepEqual(calls.at(-1), { path: nativeRealpathSync(fixture.dir), action: "reveal" });

      const beforeChoose = calls.length;
      result = await call("/api/open?mode=choose&path=" + encode(fixture.file), { method: "POST" });
      assert.equal(result.status, 501); assert.equal(result.json.code, "UNSUPPORTED_CAPABILITY");
      assert.equal(calls.length, beforeChoose, "choose is rejected without calling the host");
      result = await call("/api/open?mode=reveal&path=" + encode(fixture.file) + "&app=x", { method: "POST" });
      assert.equal(result.status, 200); assert.deepEqual(calls.at(-1), { path: nativeRealpathSync(fixture.file), action: "reveal" });

      result = await call("/api/open?path=" + encode(fixture.linkInside), { method: "POST" });
      assert.equal(result.status, 200, result.text); assert.equal(calls.at(-1).path, nativeRealpathSync(fixture.file));

      // R1: the allowlist entry is the listed symlink itself. Its real target need not be listed;
      // the host receives the verified realpath, never the symlink spelling.
      result = await call("/api/open?path=" + encode(fixture.linkOutside), { method: "POST" });
      assert.equal(result.status, 200, result.text);
      assert.equal(result.json.data.path, nativeRealpathSync(fixture.outsider));
      assert.deepEqual(calls.at(-1), { path: nativeRealpathSync(fixture.outsider) });

      const beforeEscape = calls.length;
      // R2: listed lexical decoy, but symlink + ".." resolves to an unlisted secret. Both routes
      // must reject without calling the host or leaking the target's content.
      const rawReal = nativeRealpathSync(fixture.rawEscape);
      const decoyReal = nativeRealpathSync(fixture.decoyEscape);
      assert.notEqual(rawReal, decoyReal, "fixture must resolve the symlink before applying ..");
      assert.equal(rawReal, nativeRealpathSync(fixture.secretEscape));
      result = await call("/api/open?path=" + encode(fixture.rawEscape), { method: "POST" });
      assert.equal(result.status, 403, JSON.stringify({ status: result.status, json: result.json, rawReal, decoyReal }));
      assert.equal(result.json.code, "PATH_NOT_IN_LEDGER");
      assert.equal(result.text.includes("SECRET_NOT_IN_LEDGER"), false);
      result = await call("/api/openwith?path=" + encode(fixture.rawEscape));
      assert.equal(result.status, 403); assert.equal(result.json.code, "PATH_NOT_IN_LEDGER");
      assert.equal(result.text.includes("SECRET_NOT_IN_LEDGER"), false);
      result = await call("/api/file?path=" + encode(fixture.rawEscape));
      assert.equal(result.status, 403); assert.equal(result.text.includes("SECRET_NOT_IN_LEDGER"), false);
      assert.equal(JSON.parse(result.text).ok, false);
      assert.equal(calls.length, beforeEscape, "R2 refusals must not reach host desktop methods");

      // An unlisted symlink cannot borrow the allowlist entry of its listed target.
      result = await call("/api/open?path=" + encode(fixture.unlistedLinkToListed), { method: "POST" });
      assert.equal(result.status, 403); assert.equal(result.json.code, "PATH_NOT_IN_LEDGER");
      result = await call("/api/file?path=" + encode(fixture.unlistedLinkToListed));
      assert.equal(result.status, 403);
      assert.equal(JSON.parse(result.text).ok, false);
      assert.equal(result.text.includes("listed"), false, "an unlisted symlink must not leak its listed target's content in any encoding");
      assert.equal(calls.length, beforeEscape, "an unlisted symlink must never reach the host");

      // Legitimate secondary real targets and direct/listed-symlink files still preview.
      for (const [label, target, expected] of [
        ["direct listed file", fixture.file, "listed\n"],
        ["listed symlink to listed file", fixture.linkInside, "listed\n"],
        ["R2 listed real target behind an absent lexical spelling", fixture.rawSecondary, "secondary listed content\n"],
        ["direct listed target", fixture.targetSecondary, "secondary listed content\n"]
      ]) {
        result = await call("/api/file?path=" + encode(target));
        assert.equal(result.status, 200, label + ": " + result.text);
        assert.ok(result.json.data.text.includes(expected.trim()), label + " must preview the authorized real file");
      }
      assert.equal(calls.length, beforeEscape, "/api/file must not invoke host desktop methods");

      const beforeUnavailable = calls.length;
      canOpen = false;
      result = await call("/api/open?path=" + encode(fixture.file), { method: "POST" });
      assert.equal(result.status, 503); assert.equal(result.json.code, "DESKTOP_UNAVAILABLE"); assert.equal(calls.length, beforeUnavailable);
      canOpen = true;
      result = await call("/api/open?path=" + encode(fixture.cancelFile), { method: "POST" });
      assert.equal(result.status, 499); assert.equal(result.json.code, "DESKTOP_CANCELLED");
    });
    assert.ok(fixture !== undefined);
    await withRoute(HOST_PLATFORM, { prepare: ({ scratch }) => {
      const file = join(scratch, "known.txt"); writeFileSync(file, "known\n");
      return { knownPaths: [file], file };
    } }, async ({ call, prepared }) => {
      const result = await call("/api/open?path=" + encodeURIComponent(prepared.file), { method: "POST" });
      assert.equal(result.status, 503); assert.equal(result.json.code, "DESKTOP_UNAVAILABLE");
    });
  }
});

check("deferred host desktopFiles: pending success waits for host; route disposal and client close abort the signal and suppress late success", async () => {
  const virtualFile = "/virtual/ledger/note.md";
  const openPath = "/api/open?path=" + encodeURIComponent(virtualFile);
  await withVirtualPaths([virtualFile], async () => {
    // 1. No response until the host promise resolves; then the real HTTP response is 200.
    let enteredFirst;
    const firstEntered = new Promise((resolve) => { enteredFirst = resolve; });
    let releaseFirst;
    let firstCall;
    const firstDesktop = fakeDesktop({
      open: (params, signal) => {
        firstCall = { params, signal };
        enteredFirst();
        return new Promise((resolve) => { releaseFirst = resolve; });
      }
    });
    await withRoute("linux", { desktop: firstDesktop, prepare: () => ({ knownPaths: [virtualFile] }) }, async ({ call }) => {
      let settled = false;
      const pending = call(openPath, { method: "POST" }).then((response) => { settled = true; return response; });
      await firstEntered;
      assert.equal(firstCall.params.path, virtualFile);
      assert.equal(firstCall.params.action, undefined);
      assert.equal(firstCall.params.application, undefined);
      assert.equal(typeof firstCall.signal?.aborted, "boolean");
      assert.equal(firstCall.signal.aborted, false);
      await new Promise((resolve) => setTimeout(resolve, 35));
      assert.equal(settled, false, "HTTP must remain pending while the host desktop open is unresolved");
      releaseFirst({ opened: true });
      const result = await pending;
      assert.equal(result.status, 200, result.text);
      assert.equal(result.json.data.mode, "open");
      assert.equal(result.json.data.path, virtualFile);
      assert.equal(result.json.data.backend, "desktopFiles");
    });

    // 2. Plugin/route teardown aborts the pending host call. Its late success is ignored and the
    // still-connected HTTP client receives the cancellation refusal (499), never a late 200.
    let enteredSecond;
    const secondEntered = new Promise((resolve) => { enteredSecond = resolve; });
    let releaseSecond;
    let secondCall;
    const secondDesktop = fakeDesktop({
      open: (params, signal) => {
        secondCall = { params, signal };
        enteredSecond();
        return new Promise((resolve) => { releaseSecond = resolve; });
      }
    });
    await withRoute("linux", { desktop: secondDesktop, prepare: () => ({ knownPaths: [virtualFile] }) }, async ({ call, dispose }) => {
      let settled = false;
      const pending = call(openPath, { method: "POST" }).then((response) => { settled = true; return response; });
      await secondEntered;
      assert.equal(secondCall.params.path, virtualFile);
      assert.equal(secondCall.signal.aborted, false);
      const firstDispose = dispose();
      const secondDispose = dispose();
      assert.equal(firstDispose, secondDispose, "route disposal must be idempotent");
      assert.equal(secondCall.signal.aborted, true, "route teardown must abort the host AbortSignal");
      assert.equal(settled, false, "cancellation must not be reported before the host promise settles");
      releaseSecond({ opened: true });
      const result = await pending;
      assert.equal(result.status, 499, result.text);
      assert.equal(result.json.code, "DESKTOP_CANCELLED");
      assert.equal(result.json.ok, false);
      await firstDispose;
      assert.equal(dispose(), firstDispose, "disposal stays idempotent after the server has closed");
    });

    // 3. A client socket close aborts the host call. A late opened:true cannot write a response
    // or take down the route; a subsequent independent request still succeeds.
    let enteredThird;
    const thirdEntered = new Promise((resolve) => { enteredThird = resolve; });
    let releaseThird;
    let thirdCall;
    const thirdDesktop = fakeDesktop({
      open: (params, signal) => {
        thirdCall = { params, signal };
        enteredThird();
        return new Promise((resolve) => { releaseThird = resolve; });
      }
    });
    await withRoute("linux", { desktop: thirdDesktop, prepare: () => ({ knownPaths: [virtualFile] }) }, async ({ call, port }) => {
      let responseCallbacks = 0;
      const client = request({
        host: "127.0.0.1", port, method: "POST", path: "/doc-ledger" + openPath,
        headers: { host: "127.0.0.1:" + port }
      }, () => { responseCallbacks += 1; });
      client.on("error", () => { /* the deliberately destroyed socket may reject */ });
      client.end();
      await thirdEntered;
      assert.equal(thirdCall.params.path, virtualFile);
      assert.equal(thirdCall.signal.aborted, false);
      client.destroy();
      await waitFor(() => thirdCall.signal.aborted === true, "client close to abort the host AbortSignal");
      releaseThird({ opened: true });
      await new Promise((resolve) => setTimeout(resolve, 75));
      assert.equal(responseCallbacks, 0, "late host success must not produce a response on the closed connection");
      assert.equal(thirdCall.signal.aborted, true);
      const health = await call("/api/config");
      assert.equal(health.status, 200, health.text);
      assert.equal(health.json.ok, true);
    });
  });
});

let passed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    if (HOST_PLATFORM === "win32" && name.startsWith("native POSIX:")) {
      process.stdout.write("  skip - " + name + " (requires a real macOS/Linux host)\n");
      continue;
    }
    passed += 1;
    process.stdout.write("  · " + name + "\n");
  }
  catch (error) { process.stderr.write("not ok - " + name + "\n" + (error?.stack ?? String(error)) + "\n"); process.exitCode = 1; }
}
const skipped = cases.length - passed;
if (process.exitCode !== 1) process.stdout.write("ok - " + cases.length + " route platform checks" + (skipped > 0 ? " (" + passed + " executed, " + skipped + " skipped on this host)" : "") + "\n");
