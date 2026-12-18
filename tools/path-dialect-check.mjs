/**
 * Cross-platform contract checks that run on any host via explicit dialect / fake services.
 * Real POSIX filesystem, desktop host and Finder absence are exercised only by native CI runners.
 */
import assert from "node:assert/strict";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { createExistsCache } from "../lib/exists-cache.js";
import { dshHome } from "../lib/dsh-home.js";
import { adaptHostApplications, DesktopFilesError, hostDesktopFiles, MAX_HOST_APP_ICON_CHARS, sanitizeHostAppIcon, isDesktopCancellation } from "../lib/desktop-files.js";
import { baseName, canonicalLocalPath, dialectOf, extOf, fromFileUri, identityKey, localPathKey, relativeTo, resolvePath, SUPPORTED_DIALECTS } from "../lib/path-dialect.js";
import { isLocalPath, ledgerExtensions, nonLocalPathProblem } from "../lib/path-policy.js";
import { hostBuildMarker } from "../lib/runtime-config.js";
import { ledgerPathGate } from "../index.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const HOST_IS_WINDOWS = process.platform === "win32";
const cases = [];
function check(name, body) { cases.push([name, body]); }

check("supported dialects match package os / dsh.bundle.platforms and unknown platforms fail fast", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.deepEqual(Array.from(SUPPORTED_DIALECTS), ["win32", "darwin", "linux"]);
  assert.deepEqual(pkg.os, ["win32", "darwin", "linux"]);
  assert.deepEqual(pkg.dsh?.bundle?.platforms, ["win32", "darwin", "linux"]);
  for (const value of SUPPORTED_DIALECTS) assert.equal(dialectOf(value), value);
  for (const value of ["freebsd", "openbsd", "sunos", "aix", "", null, 42, {}, "WIN32"]) {
    assert.throws(() => dialectOf(value), (error) => error instanceof TypeError && /unsupported path platform dialect/.test(error.message), "must reject " + String(value));
  }
});

check("win32 keeps drive/UNC canonical rules and legacy file URI behavior", () => {
  assert.equal(canonicalLocalPath("c:/Users/Me/../Me/a.md", "win32"), "C:\\Users\\Me\\a.md");
  assert.equal(canonicalLocalPath("file:///C:/Temp/My%20Doc.md", "win32"), "C:\\Temp\\My Doc.md");
  assert.equal(fromFileUri("file:///C:/Temp/a.md", "win32"), "C:/Temp/a.md");
  assert.equal(resolvePath("notes\\a.md", "D:\\Work", "win32"), "D:\\Work\\notes\\a.md");
  assert.equal(canonicalLocalPath("\\\\server\\share\\doc.md", "win32"), "");
  assert.equal(isLocalPath("C:\\a\\b.md", "win32"), true);
  assert.equal(isLocalPath("\\\\server\\share\\a.md", "win32"), false);
  assert.match(nonLocalPathProblem("\\\\server\\share\\a.md", "win32"), /UNC/);
  assert.equal(identityKey("C:\\Users\\Me\\Note.MD", "win32"), identityKey("c:\\users\\me\\note.md", "win32"));
  assert.equal(baseName("C:\\Work\\my.backup.md", "win32"), "my.backup.md");
  assert.equal(extOf("C:\\Work\\REPORT.MD", "win32"), "md");
  // Win32 keeps the historical unrestricted extension rules (R3): lowercase only, any length
  // or non-ASCII characters, both separators, and empty for a trailing dot or bare dotfile.
  assert.equal(extOf("C:\\Work\\report.verylongextension", "win32"), "verylongextension", "win32 extensions have no POSIX 16-character bound");
  assert.equal(extOf("C:\\Work\\notes.文档", "win32"), "文档", "win32 keeps its legacy Unicode extension behavior");
  assert.equal(extOf("C:/Work/REPORT.MD", "win32"), "md", "win32 accepts forward separators too");
  assert.equal(extOf("C:\\Work\\name.a+b_c-1", "win32"), "a+b_c-1");
  assert.equal(extOf("C:\\Work\\trailing.", "win32"), "");
  assert.equal(extOf("C:\\Work\\.gitignore", "win32"), "");
});

check("POSIX file:// URIs reject remote authorities, encoded separators and malformed input", () => {
  for (const platform of ["darwin", "linux"]) {
    assert.equal(canonicalLocalPath("file:///tmp/My%20Doc.md", platform), "/tmp/My Doc.md");
    assert.equal(fromFileUri("file://LOCALHOST/tmp/a.md", platform), "/tmp/a.md");
    for (const bad of [
      "file://server/share/a.md", "file://evil/tmp/a.md", "file:///tmp/a%2Fb.md", "file:///tmp/a%2fb.md",
      "file:///tmp/a%00b.md", "file:///tmp/a.md?download=1", "file:///tmp/a.md#part", "file:///tmp/%ZZ.md",
      "file:///tmp/a\0b.md", "file://localhost", "file://"
    ]) {
      assert.equal(fromFileUri(bad, platform), "", platform + " must reject " + JSON.stringify(bad));
      assert.equal(canonicalLocalPath(bad, platform), "", platform + " canonical must reject " + JSON.stringify(bad));
    }
  }
});

check("POSIX separators are slash-only; backslashes stay literal filename characters", () => {
  for (const platform of ["darwin", "linux"]) {
    assert.equal(baseName("/tmp/a\\b.md", platform), "a\\b.md");
    assert.equal(extOf("/tmp/a\\b.md", platform), "md");
    assert.equal(extOf("/tmp/dir\\plain", platform), "");
    // POSIX extensions are bounded ASCII identifiers, lowercased; a backslash stays in the
    // basename rather than acting as a separator (R3 regression guard).
    assert.equal(extOf("/tmp/report.verylongextension", platform), "", "17-character extension is outside the POSIX preview alphabet");
    assert.equal(extOf("/tmp/notes.文档", platform), "", "non-ASCII extensions have no POSIX preview type");
    assert.equal(extOf("/tmp/REPORT.TXT", platform), "txt", "POSIX extensions are lowercased");
    assert.equal(extOf("/tmp/trailing.", platform), "", "a trailing dot yields no extension");
    assert.equal(extOf("/tmp/.gitignore", platform), "", "a dotfile is not an extension");
    assert.equal(extOf("/tmp/name.a+b_c-1", platform), "a+b_c-1", "bounded ASCII punctuation is accepted");
    assert.equal(extOf("/tmp/bad.a b", platform), "", "spaces are not preview extensions");
    assert.equal(baseName("/tmp/dir\\a.b", platform), "dir\\a.b", "POSIX never splits a basename on backslash");
    assert.equal(baseName("/tmp/a\\b.md", platform).split("/").length, 1);
    assert.equal(resolvePath("sub/../file.md", "/work/project", platform), "/work/project/file.md");
    assert.equal(canonicalLocalPath("relative/file.md", platform), "");
    assert.equal(canonicalLocalPath("C:\\Temp\\a.md", platform), "");
    assert.equal(canonicalLocalPath("/tmp/a\0b", platform), "");
    assert.equal(isLocalPath("relative.md", platform), false);
    assert.match(nonLocalPathProblem("relative.md", platform), /非本机绝对路径/);
  }
  assert.equal(baseName("C:\\Temp\\a\\b.md", "win32"), "b.md");
  assert.equal(extOf("/tmp/dir\\plain", "win32"), "");
});

check("APFS identity folds case and NFD/NFC equivalents, Linux identity does not", () => {
  const composed = "/Users/Me/Caf\u00e9/R\u00e9sum\u00e9.md";
  const decomposed = "/users/me/cafe\u0301/re\u0301sume\u0301.md";
  const canon = canonicalLocalPath(composed, "darwin");
  assert.equal(localPathKey(composed, "darwin"), localPathKey(decomposed, "darwin"));
  assert.equal(identityKey(canon, "darwin"), identityKey(canonicalLocalPath(decomposed, "darwin"), "darwin"));
  assert.notEqual(localPathKey(composed, "linux"), localPathKey(decomposed, "linux"));
  assert.notEqual(identityKey("/tmp/Caf\u00e9.md", "linux"), identityKey("/tmp/caf\u00e9.md", "linux"));
  assert.notEqual(identityKey("/tmp/Caf\u00e9.md", "linux"), identityKey("/tmp/cafe\u0301.md", "linux"));
  // Displayed relative suffix keeps its original spelling while matching identity component-wise.
  assert.equal(relativeTo("/Users/Me/Caf\u00e9/R\u00e9sum\u00e9.md", "/users/me/cafe\u0301", "darwin"), "R\u00e9sum\u00e9.md");
  assert.equal(relativeTo("/Users/Me/Caf\u00e9/R\u00e9sum\u00e9.md", "/users/me/caf\u00e9", "linux"), "/Users/Me/Caf\u00e9/R\u00e9sum\u00e9.md");
});

check("allowlist gate preserves dispatch/code preview evidence and platform identities", () => {
  const ledgers = [{ files: [
    { path: "/Users/Me/Caf\u00e9/Plan.md", via: "dispatch" },
    { path: "/users/me/cafe\u0301/notes.txt", via: "literal" },
    { path: "/users/me/cafe\u0301/Notes.TXT", via: "literal" },
    { path: "/users/me/cafe\u0301/code.js", via: "code" },
    { path: "/users/me/cafe\u0301/unknown.md" }
  ] }];
  const mac = ledgerPathGate(ledgers, "darwin");
  assert.equal(mac.known.size, 4, "case/Unicode aliases collapse to four distinct APFS files");
  assert.ok(mac.known.has(localPathKey("/users/me/cafe\u0301/plan.md", "darwin")));
  assert.equal(mac.previewable.size, 2, "only dispatch/code evidence is previewable; literal/unknown are not");
  assert.ok(!mac.previewable.has(localPathKey("/users/me/cafe\u0301/notes.txt", "darwin")));
  const linux = ledgerPathGate(ledgers, "linux");
  assert.equal(linux.known.size, 5, "Linux keeps the case-distinct Notes.TXT alias as a separate known path");
  assert.equal(linux.previewable.size, 2);
  const win = ledgerPathGate([{ files: [{ path: "C:\\Docs\\A.MD", via: "dispatch" }] }], "win32");
  assert.ok(win.known.has("c:\\docs\\a.md"));
  const exts = ledgerExtensions(new Set(["/a/Report.MD", "/a/Book.tar.gz", "/a/Literal\\name.txt", "/a/.hidden"]), "linux");
  assert.ok(exts.has("md") && exts.has("gz") && exts.has("txt"));
  assert.equal(ledgerExtensions(new Map([["C:\\A\\one.csv", 1]]), "win32").has("csv"), true);
});

check("exists cache isolates dialects, honors TTL and evicts one batch without wiping", () => {
  const value = (tag) => ({ at: 100, exists: true, bytes: tag });
  const mac = createExistsCache({ platform: "darwin", ttlMs: 100 });
  const linux = createExistsCache({ platform: "linux", ttlMs: 100 });
  const win = createExistsCache({ platform: "win32", ttlMs: 100 });
  const samePath = "/tmp/Shared.md";
  mac.remember(samePath, value(1));
  linux.remember(samePath, value(2));
  assert.equal(mac.statOf("/tmp/shared.md", 150).bytes, 1, "APFS case alias hits the darwin entry");
  assert.notEqual(mac.statOf("/tmp/shared.md", 250).bytes, 1, "expired darwin entry is no longer reused");
  assert.equal(linux.statOf(samePath, 150).bytes, 2, "same spelling in linux cache is a distinct entry");
  assert.notEqual(win.statOf("C:\\Temp\\Shared.md", 150).bytes, 1, "unrelated dialect cannot hit another dialect slot");
  mac.remember("nonlocal.md", { at: 1000, exists: true, bytes: 7 });
  assert.equal(mac.statOf("nonlocal.md", 1099).bytes, 7, "TTL boundary inside window reuses remembered verdict");
  const cold = mac.statOf("nonlocal.md", 1100);
  assert.equal(cold.exists, null, "TTL boundary expires to unknown for a relative/nonlocal POSIX input");
  const evicted = [];
  const lru = createExistsCache({ platform: "win32", maxEntries: 10, onEvict: (key) => evicted.push(key) });
  for (let i = 0; i < 11; i += 1) lru.remember("C:\\p" + i, { at: 1, exists: false, bytes: null });
  assert.equal(lru.size(), 9, "11 entries over max 10 evict one 10% batch down to 9");
  assert.deepEqual(evicted, ["win32|c:\\p0", "win32|c:\\p1"]);
  evicted.length = 0;
  lru.remember("C:\\p2", { at: 2, exists: false, bytes: null });
  lru.remember("C:\\p11", { at: 2, exists: false, bytes: null });
  lru.remember("C:\\p12", { at: 2, exists: false, bytes: null });
  assert.ok(lru.size() >= 9 && lru.size() <= 10, "batch eviction keeps at least 90% of the table");
  assert.ok(!evicted.includes("win32|c:\\p2"), "re-remembering refreshes LRU position");
});

check("native exists cache stats only a real local file and never treats a nonlocal path as deleted", () => {
  const dir = mkdtempSync(join(tmpdir(), "doc-ledger-native-exists-"));
  try {
    const present = join(dir, "present.md");
    writeFileSync(present, "abc");
    const cache = createExistsCache({ ttlMs: 60000 });
    const hit = cache.statOf(present);
    assert.equal(hit.exists, true);
    assert.equal(hit.bytes, 3);
    assert.equal(cache.statOf(join(dir, "missing.md")).exists, false);
    assert.equal(cache.statOf(HOST_IS_WINDOWS ? "\\\\server\\share\\x.md" : "relative/nonlocal.md").exists, null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

check("dshHome honors isolated DSH_HOME and ignores invalid overrides", () => {
  const dir = mkdtempSync(join(tmpdir(), "doc-ledger-home-"));
  const custom = join(dir, "custom-home");
  try {
    assert.equal(dshHome({ DSH_HOME: custom }), resolve(custom));
    assert.notEqual(dshHome({ DSH_HOME: custom }), join(homedir(), ".dsh"));
    assert.equal(dshHome({ DSH_HOME: "" }), join(homedir(), ".dsh"));
    assert.equal(dshHome({ DSH_HOME: "bad\0home" }), join(homedir(), ".dsh"));
    assert.equal(dshHome({}), join(homedir(), ".dsh"));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

check("host desktopFiles adapter requires all methods, captures bindings and maps cancellation", async () => {
  const missing = hostDesktopFiles({});
  assert.equal(missing.servicePresent, false);
  assert.equal(missing.available, false);
  assert.equal(await missing.canOpen(), false);
  await assert.rejects(() => missing.open({}), (e) => e instanceof DesktopFilesError && e.code === "unavailable");
  const partial = hostDesktopFiles({ desktopFiles: { canOpen() { return true; }, open() { return {}; } } });
  assert.equal(partial.available, false, "applications() is mandatory");
  let opened = null;
  let available = true;
  const calls = [];
  const service = {
    canOpen() { calls.push("canOpen"); return available; },
    applications(input, signal) { calls.push(["applications", input.path, signal?.aborted]); return [{ id: "/usr/bin/text", name: "Text" }]; },
    open(input, signal) { opened = input; calls.push(["open", input, signal?.aborted]); return { opened: true }; }
  };
  const host = hostDesktopFiles({ get(name) { return name === "desktopFiles" ? service : undefined; } });
  assert.equal(host.servicePresent, true);
  assert.equal(host.available, true);
  assert.equal(await host.canOpen(), true);
  await host.applications({ path: "/tmp/a.md" });
  await host.open({ path: "/tmp/a.md", application: "/usr/bin/text" });
  assert.deepEqual(opened, { path: "/tmp/a.md", application: "/usr/bin/text" });
  assert.equal(calls.length, 3);
  available = false;
  assert.equal(await host.canOpen(), false);
  const broken = hostDesktopFiles({ desktopFiles: { canOpen() { throw new Error("boom"); }, applications() {}, open() {} } });
  assert.equal(await broken.canOpen(), false, "canOpen failures degrade to false");
  const aborted = new AbortController(); aborted.abort();
  await assert.rejects(() => host.open({ path: "/tmp/a.md" }, aborted.signal), (e) => e instanceof DesktopFilesError && e.code === "cancelled");
  assert.equal(isDesktopCancellation(new Error("x"), aborted.signal), true);
  assert.equal(isDesktopCancellation(Object.assign(new Error("cancel"), { name: "AbortError" })), true);
  assert.equal(isDesktopCancellation({ cause: { code: "gateway/cancelled" } }), true);
  assert.equal(isDesktopCancellation(new Error("real failure")), false);
});

check("host application icons accept only bounded canonical PNG data URLs", () => {
  const chunk = (type, data) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, "latin1");
    return Buffer.concat([head, data, Buffer.alloc(4)]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 6;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", Buffer.from([0x78, 0x01])), chunk("IEND", Buffer.alloc(0))
  ]);
  const good = "data:image/png;base64," + png.toString("base64");
  assert.equal(sanitizeHostAppIcon(good), good);
  const apps = adaptHostApplications([
    { id: "a", name: "Good", default: true, icon: good, exe: "/evil", label: "ignored" },
    { id: "a", name: "Duplicate", icon: "https://remote.example/icon.png" },
    { id: "b", name: "Svg", icon: "data:image/svg+xml;base64,PHN2Zz4=" }
  ]);
  assert.deepEqual(apps.map((a) => [a.id, a.exe, a.label, a.isDefault, typeof a.icon]), [
    ["a", "a", "Good", true, "string"], ["a", "a", "Duplicate", false, "undefined"], ["b", "b", "Svg", false, "undefined"]
  ]);
  assert.equal(apps[0].icon, good);
  assert.ok(sanitizeHostAppIcon(good).length <= MAX_HOST_APP_ICON_CHARS);
  for (const bad of ["", "https://x/i.png", "data:image/jpeg;base64,AAAA", "data:image/png;base64,AAAA", "data:image/png;base64,***", "data:image/png;base64," + good.slice(22) + "="]) {
    assert.equal(sanitizeHostAppIcon(bad), "", "must reject icon " + bad.slice(0, 48));
  }
  const oversized = "data:image/png;base64," + "A".repeat(MAX_HOST_APP_ICON_CHARS);
  assert.equal(sanitizeHostAppIcon(oversized), "", "over 1 MiB is rejected");
  const noData = Buffer.concat([png.subarray(0, 33), chunk("IEND", Buffer.alloc(0))]);
  assert.equal(sanitizeHostAppIcon("data:image/png;base64," + noData.toString("base64")), "", "IHDR + IEND without IDAT is invalid");
  for (const badList of [null, {}, "", [null], [{ id: "", name: "x" }], [{ id: "a" }]]) {
    assert.throws(() => adaptHostApplications(badList), (e) => e instanceof DesktopFilesError && e.code === "invalid-applications");
  }
});

check("hostBuild covers path-dialect.js and changes when its bytes change in a mirrored tree", () => {
  const source = readFileSync(join(ROOT, "lib/runtime-config.js"), "utf8");
  const listMatch = /const HOST_BUILD_SOURCES = Object\.freeze\(\[([\s\S]*?)\]\);/.exec(source);
  assert.ok(listMatch !== null, "HOST_BUILD_SOURCES list must exist");
  const listed = [...listMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  for (const required of ["index.js", "lib/runtime-config.js", "lib/exists-cache.js", "lib/ledger.js", "lib/path-dialect.js", "lib/path-policy.js", "lib/dsh-home.js", "lib/origin-sample.js", "lib/preview-text.js", "lib/request-security.js", "lib/session-log.js", "lib/host-compat.js", "lib/desktop-files.js"]) {
    assert.ok(listed.includes(required), "host build list must include " + required);
  }
  const hash = createHash("sha1");
  for (const rel of listed) {
    const bytes = readFileSync(join(ROOT, rel));
    hash.update(rel).update(String(bytes.length)).update(bytes);
  }
  const expected = "host-" + hash.digest("hex").slice(0, 8);
  assert.equal(hostBuildMarker(), expected, "hostBuildMarker must hash every declared source including path-dialect.js");
  const dir = mkdtempSync(join(tmpdir(), "doc-ledger-hostbuild-"));
  try {
    cpSync(join(ROOT, "package.json"), join(dir, "package.json"));
    for (const rel of listed) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      cpSync(join(ROOT, rel), join(dir, rel));
    }
    const entry = pathToFileURL(join(dir, "lib/runtime-config.js")).href;
    const script = "import(" + JSON.stringify(entry) + ").then((m) => process.stdout.write(m.hostBuildMarker()))";
    const run = () => {
      const child = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8" });
      assert.equal(child.status, 0, child.stderr);
      const marker = child.stdout.trim();
      assert.match(marker, /^host-[0-9a-f]{8}$/);
      return marker;
    };
    const before = run();
    appendFileSync(join(dir, "lib/path-dialect.js"), "\n// build-marker sensitivity probe\n");
    const after = run();
    assert.notEqual(after, before, "changing path-dialect.js must change hostBuild");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

let passed = 0;
try {
  for (const [name, body] of cases) {
    await body();
    passed += 1;
    process.stdout.write("  \u00b7 " + name + "\n");
  }
  process.stdout.write("ok - " + passed + " path dialect/platform contract checks\n");
} catch (error) {
  process.stderr.write(String(error?.stack ?? error) + "\n");
  process.exitCode = 1;
}
