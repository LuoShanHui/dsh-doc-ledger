/**
 * Static report smoke test: the one code path CI never ran.
 *
 * `tools/report.mjs` decodes persisted logs with `zlib.zstdDecompressSync`, which only exists
 * from Node 22.15 — while `engines` claimed >=18 and CI ran the suite on 18/20/22 without ever
 * invoking the report. So the generator could have been broken on every supported version and
 * nothing would have failed. This runs it against a synthetic DSH home.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { zstdCompressSync } from "node:zlib";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const work = mkdtempSync(join(tmpdir(), "doc-ledger-report-"));

const cases = [];
function check(name, body) { cases.push([name, body]); }

check("report 生成器能把一份日志折成 HTML 报告", async () => {
  const home = join(work, "home");
  const sessionDir = join(home, "sessions", "--C-work--", "session-abc");
  mkdirSync(sessionDir, { recursive: true });
  const events = [
    { type: "session", seq: 1, time: 1, data: { id: "session-abc", cwd: "C:\\work", createdAt: 1 } },
    { type: "tool/call", seq: 2, time: 1000, data: { name: "read", callId: "c1", arguments: JSON.stringify({ file_path: "C:\\work\\a.md" }) } },
    { type: "tool/call", seq: 3, time: 2000, data: { name: "write", callId: "c2", arguments: JSON.stringify({ file_path: "C:\\work\\b.md" }) } }
  ];
  // The runtime appends one zstd frame per batch; one frame with every line is equivalent.
  const lines = Buffer.from(events.map((event) => JSON.stringify(event)).join("\n") + "\n", "utf8");
  writeFileSync(join(sessionDir, "session.v4.jsonl.zstd"), zstdCompressSync(lines));
  const out = join(work, "report.html");
  const { buildReport } = await import(pathToFileURL(join(root, "tools", "report.mjs")).href);
  const result = buildReport({ root: home, out, limit: 5, platform: "win32" });
  assert.ok(existsSync(out), "报告文件必须写出来");
  const html = readFileSync(out, "utf8");
  assert.match(html, /<!doctype html>/i);
  assert.equal(result.data.sessions.length, 1);
  assert.equal(result.data.sessions[0].files.length, 2);
  // #3 / #16: the frozen report must say what it covers, when it was made and where it came from.
  assert.equal(result.data.report.limit, 5);
  assert.equal(result.data.report.scannedSessions, 1);
  assert.equal(result.data.report.keptSessions, 1);
  assert.match(html, /离线归档快照/, "静态报告必须标明自己是离线快照");
  assert.match(html, /分享前请检查/, "必须提示报告含真实绝对路径");
  assert.match(html, /离线快照 · /, "页头 meta 必须说明范围 / 时间 / 数据源");
  // #10's first half: the report folds the logs itself, so uses[] is already in hand and must be
  // rendered as an operation timeline. The plugin response drops it; this page must not.
  const withUses = result.data.sessions[0].files.filter((file) => Array.isArray(file.uses) && file.uses.length > 0);
  assert.equal(withUses.length, 2, "两份文件都应带 uses[]");
  assert.match(html, /次操作/, "报告行必须能展开逐次操作");
});

check("report --uses 导出逐次操作明细（零引擎改动）", async () => {
  const home = join(work, "home-uses");
  const sessionDir = join(home, "sessions", "--C-work--", "session-uses");
  mkdirSync(sessionDir, { recursive: true });
  const events = [
    { type: "session", seq: 1, time: 10, data: { id: "session-uses", cwd: "C:\\work", createdAt: 10 } },
    { type: "tool/call", seq: 2, time: 1000, data: { name: "read", callId: "c1", arguments: JSON.stringify({ file_path: "C:\\work\\a.md" }) } },
    { type: "tool/call", seq: 3, time: 2000, data: { name: "write", callId: "c2", arguments: JSON.stringify({ file_path: "C:\\work\\a.md" }) } }
  ];
  const lines = Buffer.from(events.map((event) => JSON.stringify(event)).join("\n") + "\n", "utf8");
  writeFileSync(join(sessionDir, "session.v4.jsonl.zstd"), zstdCompressSync(lines));
  const usesOut = join(work, "uses.json");
  const { buildReport } = await import(pathToFileURL(join(root, "tools", "report.mjs")).href);
  const result = buildReport({ root: home, out: join(work, "uses-report.html"), limit: 5, usesOut, platform: "win32" });
  assert.ok(existsSync(usesOut), "--uses 必须写出操作明细文件");
  const payload = JSON.parse(readFileSync(usesOut, "utf8"));
  assert.ok(typeof payload.generatedAt === "number");
  assert.match(payload.coverage, /inferred from tool calls/);
  assert.equal(payload.sessions.length, 1);
  const entry = payload.sessions[0].files.find((file) => file.path.endsWith("a.md"));
  assert.ok(entry !== undefined, "明细里必须包含 a.md");
  assert.ok(entry.uses.length >= 2, "a.md 有读 + 写两次操作");
  assert.deepEqual(entry.uses.map((use) => use.op), ["read", "write"]);
  assert.equal(result.usesOut, usesOut);
});

check("O11 对拍：静态报告与插件引擎对同一份日志给出同样的行", async () => {
  // The two chains used to bind the host format independently (report.mjs had its own decoder and
  // its own header handling). They now share lib/session-log.js and both seed a header, so the
  // same log must produce the same files, categories, counts and `created` verdicts. This is the
  // assertion the review asked for ("文件集合 + created 判定一致").
  const home = join(work, "home-parity");
  const sessionDir = join(home, "sessions", "--C-work--", "session-parity");
  mkdirSync(sessionDir, { recursive: true });
  const events = [
    { type: "session", seq: 1, time: 1, data: { id: "session-parity", cwd: "C:\\work", createdAt: 1, agentPreset: "PTC" } },
    { type: "tool/call", seq: 2, time: 1000, data: { name: "read", callId: "c1", arguments: JSON.stringify({ file_path: "notes.md" }) } },
    { type: "tool/call", seq: 3, time: 2000, data: { name: "write", callId: "c2", arguments: JSON.stringify({ file_path: "out\\new.md" }) } },
    { type: "tool/call", seq: 4, time: 3000, data: { name: "edit", callId: "c3", arguments: JSON.stringify({ file_path: "notes.md" }) } }
  ];
  writeFileSync(join(sessionDir, "session.v4.jsonl.zstd"), zstdCompressSync(Buffer.from(events.map((e) => JSON.stringify(e)).join("\n") + "\n", "utf8")));
  const { buildReport } = await import(pathToFileURL(join(root, "tools", "report.mjs")).href);
  const { decodeLog } = await import(pathToFileURL(join(root, "lib", "session-log.js")).href);
  const { buildLedger } = await import(pathToFileURL(join(root, "lib", "ledger.js")).href);
  const result = buildReport({ root: home, out: join(work, "parity.html"), limit: 5, platform: "win32" });
  assert.equal(result.data.sessions.length, 1);

  // The plugin's half: exactly what index.js does — read the log, seed the header from the record.
  const decoded = decodeLog(join(sessionDir, "session.v4.jsonl.zstd"));
  const pluginLedger = buildLedger(decoded, { header: { data: { id: "session-parity", cwd: "C:\\work", createdAt: 1, agentPreset: "PTC" } }, platform: "win32" });
  const reportSession = result.data.sessions[0];
  const reportRows = reportSession.files.map((file) => [file.path, file.category, file.reads, file.writes, file.created]);
  const pluginRows = pluginLedger.files.map((file) => [file.path, file.category, file.reads, file.writes, file.created]);
  assert.equal(JSON.stringify(reportRows), JSON.stringify(pluginRows), "两条链路必须给出同样的行");
  assert.equal(JSON.stringify(reportSession.counts), JSON.stringify(pluginLedger.counts), "计数必须一致");
  // Relative paths are resolved against the seeded cwd on both sides, not against the process cwd.
  assert.ok(reportRows.every((row) => row[0].startsWith("C:\\work\\")), "相对路径必须按会话 cwd 解析：" + JSON.stringify(reportRows));
});

check("O11：日志里没有 session 事件时，报告用 projcache 播种 header 而不是丢掉 cwd", async () => {
  const home = join(work, "home-noheader");
  const sessionDir = join(home, "sessions", "--C-work--", "session-noheader");
  mkdirSync(sessionDir, { recursive: true });
  const cacheDir = join(home, "storages", "session_projcache", "sessions");
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(join(cacheDir, "session-noheader.json"), JSON.stringify({
    record: { rows: { title: { val: "无头会话" } }, identity: { createdAt: 7, cwd: "C:\\work" } }
  }), "utf8");
  const events = [
    { type: "tool/call", seq: 1, time: 1000, data: { name: "read", callId: "c1", arguments: JSON.stringify({ file_path: "a.md" }) } }
  ];
  writeFileSync(join(sessionDir, "session.v4.jsonl.zstd"), zstdCompressSync(Buffer.from(events.map((e) => JSON.stringify(e)).join("\n") + "\n", "utf8")));
  const { buildReport } = await import(pathToFileURL(join(root, "tools", "report.mjs")).href);
  const result = buildReport({ root: home, out: join(work, "noheader.html"), limit: 5, platform: "win32" });
  const session = result.data.sessions[0];
  assert.equal(session.cwd, "C:\\work", "cwd 必须来自 projcache");
  assert.equal(session.title, "无头会话");
  assert.equal(session.files[0].path, "C:\\work\\a.md", "相对路径按播种的 cwd 解析");
});

check("增量回放：只解压 append 的 zstd frame，并从已提交的 offset 继续", async () => {
  const file = join(work, "append-only.zstd");
  const one = Buffer.from(
    JSON.stringify({ type: "session", seq: 1, time: 1, data: { id: "append", cwd: "C:\\work" } }) + "\n" +
    JSON.stringify({ type: "tool/call", seq: 2, time: 2, data: { name: "read", callId: "a", arguments: JSON.stringify({ file_path: "a.md" }) } }) + "\n",
    "utf8"
  );
  const two = Buffer.from(
    JSON.stringify({ type: "tool/call", seq: 3, time: 3, data: { name: "write", callId: "b", arguments: JSON.stringify({ file_path: "b.md" }) } }) + "\n",
    "utf8"
  );
  writeFileSync(file, zstdCompressSync(one));
  const { decodeLogSince } = await import(pathToFileURL(join(root, "lib", "session-log.js")).href);
  const first = decodeLogSince(file, 0);
  assert.equal(first.events.length, 2, "第一次应读到完整首帧");
  assert.equal(first.reset, false);
  writeFileSync(file, Buffer.concat([zstdCompressSync(one), zstdCompressSync(two)]));
  const second = decodeLogSince(file, first.nextOffset);
  assert.deepEqual(second.events.map((event) => event.seq), [3], "尾部只能解出新追加的事件");
  assert.ok(second.nextOffset > first.nextOffset, "offset 必须向前推进");
  assert.equal(second.reset, false, "完整尾帧不应触发全量回退");
});

check("CI 矩阵不得低于 engines 声明的下限", () => {
  // The matrix used to run 18/20/22 while `engines` said >=22.15, so two of the three legs
  // failed for a reason that had nothing to do with the change under test. Pin the two together.
  const ci = readFileSync(join(root, ".github", "workflows", "ci.yml"), "utf8");
  const matrix = ci.match(/node:\s*\[([^\]]+)\]/);
  assert.ok(matrix !== null, "ci.yml must declare a node matrix");
  const versions = matrix[1].split(",").map((s) => Number(s.replace(/["'\s]/g, "").split(".")[0]));
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const min = Number(String(manifest.engines?.node ?? "").replace(/^>=/, "").split(".")[0]);
  for (const v of versions) {
    assert.ok(Number.isFinite(v), "matrix entry must parse");
    assert.ok(v >= min, "matrix node " + v + " is below engines floor " + min);
  }
});

check("engines 声明的 Node 版本真的带 zstd 解压", async () => {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const min = String(pkg.engines?.node ?? "").replace(/^>=/, "").split(".").map(Number);
  const [major, minor] = min;
  const zlib = await import("node:zlib");
  const hasZstd = typeof zlib.zstdDecompressSync === "function";
  if (hasZstd) {
    assert.ok(major > 22 || (major === 22 && minor >= 15), "engines 不能低于真正提供 zstd 的版本");
  }
});

check("报告 --platform 注入三种方言，数据、HTML、uses 同步且非法值在任何写入前 fail-fast", async () => {
  const { buildReport, reportPlatform } = await import(pathToFileURL(join(root, "tools", "report.mjs")).href);
  assert.equal(reportPlatform(), process.platform);
  assert.equal(reportPlatform("linux"), "linux");
  for (const platform of ["win32", "darwin", "linux"]) {
    const home = join(work, "home-platform-" + platform);
    const sessionDir = join(home, "sessions", "--work--", "session-platform-" + platform);
    mkdirSync(sessionDir, { recursive: true });
    const cwd = platform === "win32" ? "C:\\work" : "/work";
    const filePath = platform === "win32" ? "C:\\work\\docs\\a.md" : "/work/docs/a.md";
    const events = [
      { type: "session", seq: 1, time: 1, data: { id: "session-platform-" + platform, cwd, createdAt: 1 } },
      { type: "tool/call", seq: 2, time: 1000, data: { name: "read", callId: "c1", arguments: JSON.stringify({ file_path: filePath }) } },
      { type: "tool/call", seq: 3, time: 2000, data: { name: "write", callId: "c2", arguments: JSON.stringify({ file_path: filePath }) } }
    ];
    writeFileSync(join(sessionDir, "session.v4.jsonl.zstd"), zstdCompressSync(Buffer.from(events.map((event) => JSON.stringify(event)).join("\n") + "\n", "utf8")));
    const out = join(work, "platform-" + platform + ".html");
    const usesOut = join(work, "platform-" + platform + "-uses.json");
    const result = buildReport({ root: home, out, usesOut, limit: 5, platform });
    assert.equal(result.data.platform, platform);
    assert.equal(result.data.report.platform, platform);
    const session = result.data.sessions[0];
    assert.equal(session.files.length, 1);
    assert.equal(session.files[0].rel, platform === "win32" ? "docs\\a.md" : "docs/a.md");
    assert.equal(session.files[0].uses.length, 2, "uses[] must come from the same dialect fold");
    const html = readFileSync(out, "utf8");
    assert.ok(html.includes('window.__LEDGER_PLATFORM__ = "' + platform + '";'), "HTML must carry the injected dialect");
    assert.ok(html.indexOf('"platform":"' + platform + '"') >= 0, "embedded payload must carry the injected dialect");
    const payload = JSON.parse(readFileSync(usesOut, "utf8"));
    assert.equal(payload.platform, platform, "uses export must carry the same dialect");
    assert.equal(payload.sessions[0].files[0].path, filePath);
    assert.equal(payload.sessions[0].files[0].rel, session.files[0].rel);
    assert.equal(payload.sessions[0].files[0].uses.length, 2);
  }
  const base = await import(pathToFileURL(join(root, "tools", "report.mjs")).href);
  const home = join(work, "home-platform-win32");
  for (const bad of ["freebsd", "", null, 42, "WIN32"]) {
    const out = join(work, "bad-platform-" + String(bad) + ".html");
    const usesOut = join(work, "bad-platform-" + String(bad) + ".json");
    assert.throws(() => base.buildReport({ root: home, out, usesOut, platform: bad }), (error) => error instanceof TypeError && /unsupported report platform/.test(error.message) && /allowed: win32, darwin, linux/.test(error.message));
    assert.equal(existsSync(out), false, "invalid dialect must not write HTML");
    assert.equal(existsSync(usesOut), false, "invalid dialect must not write uses");
  }
  for (const cliArgs of [["--platform", "freebsd"], ["--platform="], ["--platform"]]) {
    const out = join(work, "bad-cli-" + cliArgs.join("-").replace(/[^a-z0-9-]/gi, "_") + ".html");
    const usesOut = join(work, "bad-cli-" + cliArgs.join("-").replace(/[^a-z0-9-]/gi, "_") + ".json");
    const child = spawnSync(process.execPath, [join(root, "tools", "report.mjs"), "--root", home, "--out", out, "--uses", usesOut, ...cliArgs], { encoding: "utf8" });
    assert.notEqual(child.status, 0, "CLI invalid dialect must exit non-zero: " + cliArgs.join(" "));
    assert.match(child.stderr, /allowed: win32, darwin, linux/);
    assert.equal(existsSync(out), false, "CLI invalid dialect must not create HTML: " + cliArgs.join(" "));
    assert.equal(existsSync(usesOut), false, "CLI invalid dialect must not create uses: " + cliArgs.join(" "));
  }
});

check("静态报告按 POSIX/Windows 方言显示路径，离线冻结页不调用原生或插件端点", async () => {
  const { buildReport } = await import(pathToFileURL(join(root, "tools", "report.mjs")).href);
  const vm = await import("node:vm");
  for (const platform of ["darwin", "linux"]) {
    const home = join(work, "home-static-" + platform);
    const sessionDir = join(home, "sessions", "--work--", "session-static-" + platform);
    mkdirSync(sessionDir, { recursive: true });
    const literal = "/work/docs/a\\b.md";
    const events = [
      { type: "session", seq: 1, time: 1, data: { id: "session-static-" + platform, cwd: "/work", createdAt: 1 } },
      { type: "tool/call", seq: 2, time: 1000, data: { name: "read", callId: "c1", arguments: JSON.stringify({ file_path: literal }) } },
      { type: "tool/call", seq: 3, time: 2000, data: { name: "write", callId: "c2", arguments: JSON.stringify({ file_path: literal }) } }
    ];
    writeFileSync(join(sessionDir, "session.v4.jsonl.zstd"), zstdCompressSync(Buffer.from(events.map((event) => JSON.stringify(event)).join("\n") + "\n", "utf8")));
    const out = join(work, "static-" + platform + ".html");
    const result = buildReport({ root: home, out, platform });
    assert.equal(result.data.sessions[0].files[0].rel, "docs/a\\b.md", "POSIX treats backslash as a literal filename character");
    const html = readFileSync(out, "utf8");
    for (const forbidden of ["/api/open", "/api/openwith", "/api/file-uses", "/api/fileicon", "/fileicon", "/icon?"]) {
      assert.equal(html.includes(forbidden), false, "static report must not carry native action/client endpoint " + forbidden);
    }
    const scripts = [...html.matchAll(/<script>\n([\s\S]*?)\n<\/script>/g)].map((match) => match[1]);
    assert.equal(scripts.length, 2, "report HTML embeds config + frozen app only");
    const elements = new Map();
    const element = () => ({ innerHTML: "", textContent: "", value: "", style: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, addEventListener() {}, focus() {}, closest() { return null; } });
    for (const id of ["meta", "content", "chips", "search", "sort-used", "sort-created", "group-toggle", "group-by-session", "refresh", "modal", "modal-close", "modal-path", "modal-body", "modal-foot", "toast"]) elements.set(id, element());
    let fetchCalls = 0;
    const sandbox = {
      window: { location: { search: "" } },
      document: { readyState: "complete", hidden: false, getElementById: (id) => elements.get(id) || null, querySelectorAll: () => [], addEventListener() {}, querySelector: () => null },
      fetch: () => { fetchCalls += 1; throw new Error("static report must not fetch"); },
      setInterval: () => { throw new Error("static report must not poll"); }, clearInterval() {}, setTimeout: () => 0, clearTimeout() {}, URLSearchParams, Date, Math, Object, Array, String, Number, Boolean, JSON
    };
    sandbox.window.window = sandbox.window;
    vm.createContext(sandbox);
    vm.runInContext(scripts[0], sandbox);
    assert.equal(sandbox.window.__LEDGER_MODE__, "static");
    assert.equal(sandbox.window.__LEDGER_PLATFORM__, platform);
    vm.runInContext(scripts[1], sandbox);
    assert.equal(fetchCalls, 0, "booting and rendering the frozen report must make zero network calls");
    const content = elements.get("content").innerHTML;
    assert.match(content, /<div class="name">a\\b\.md <span class="dir">docs<\/span><\/div>/, "POSIX display splits only on forward slash; literal backslash stays in the name");
    assert.equal(/data-action|menu\.openWith|openWith|data-role="open|data-role="reveal/.test(content), false, "frozen static report has no native open/reveal/open-with controls");
  }
  const winHome = join(work, "home-static-win32");
  const winDir = join(winHome, "sessions", "--work--", "session-static-win32");
  mkdirSync(winDir, { recursive: true });
  writeFileSync(join(winDir, "session.v4.jsonl.zstd"), zstdCompressSync(Buffer.from([
    JSON.stringify({ type: "session", seq: 1, time: 1, data: { id: "session-static-win32", cwd: "C:\\work", createdAt: 1 } }),
    JSON.stringify({ type: "tool/call", seq: 2, time: 1000, data: { name: "read", callId: "c1", arguments: JSON.stringify({ file_path: "C:\\work\\docs\\a.md" }) } })
  ].join("\n") + "\n", "utf8")));
  const win = buildReport({ root: winHome, out: join(work, "static-win32.html"), platform: "win32" });
  assert.equal(win.data.sessions[0].files[0].rel, "docs\\a.md", "Windows default behavior remains unchanged");
});

check("CLI DSH_HOME='' 回落隔离的 HOME/.dsh，与未设置一致；显式 --root 仍优先（R4）", () => {
  const seedRoot = (homeDir, id, pathText) => {
    const sessionDir = join(homeDir, ".dsh", "sessions", "--root-probe--", id);
    mkdirSync(sessionDir, { recursive: true });
    const events = [
      { type: "session", seq: 1, time: 1, data: { id, cwd: "C:\\root-probe", createdAt: 1 } },
      { type: "tool/call", seq: 2, time: 1000, data: { name: "read", callId: "c1", arguments: JSON.stringify({ file_path: pathText }) } }
    ];
    writeFileSync(join(sessionDir, "session.v4.jsonl.zstd"), zstdCompressSync(Buffer.from(events.map((event) => JSON.stringify(event)).join("\n") + "\n", "utf8")));
    return pathText;
  };
  const fallbackHome = join(work, "r4-fallback-home");
  const explicitHome = join(work, "r4-explicit-home");
  const fallbackMarker = "C:\\r4-fallback-root-marker.md";
  const explicitMarker = "C:\\r4-explicit-root-marker.md";
  seedRoot(fallbackHome, "r4-fallback-session", fallbackMarker);
  seedRoot(explicitHome, "r4-explicit-session", explicitMarker);
  const emptyEnv = (home) => ({ ...process.env, HOME: home, USERPROFILE: home, DSH_HOME: "" });
  const runWithEnv = (tag, env, extraArgs) => {
    const out = join(work, "r4-" + tag + ".html");
    const usesOut = join(work, "r4-" + tag + ".json");
    const child = spawnSync(process.execPath, [join(root, "tools", "report.mjs"), "--out", out, "--uses", usesOut, "--platform", "win32", ...extraArgs], { encoding: "utf8", env });
    assert.equal(child.status, 0, tag + ": " + child.stderr);
    assert.equal(existsSync(out), true, tag + " must write HTML from the selected root");
    return readFileSync(usesOut, "utf8");
  };
  const unsetEnv = { ...process.env, HOME: fallbackHome, USERPROFILE: fallbackHome };
  delete unsetEnv.DSH_HOME;
  const unsetPayload = runWithEnv("dsh-home-unset", unsetEnv, []);
  const emptyPayload = runWithEnv("dsh-home-empty", emptyEnv(fallbackHome), []);
  assert.ok(unsetPayload.includes("r4-fallback-root-marker"), "unset DSH_HOME must read HOME/.dsh: " + unsetPayload);
  const withoutClock = (text) => { const parsed = JSON.parse(text); delete parsed.generatedAt; return parsed; };
  assert.deepEqual(withoutClock(emptyPayload), withoutClock(unsetPayload), "DSH_HOME='' must behave exactly like unset DSH_HOME, not resolve against the process cwd");
  const explicitPayload = runWithEnv("root-overrides-empty-home", emptyEnv(fallbackHome), ["--root", join(explicitHome, ".dsh")]);
  assert.ok(explicitPayload.includes("r4-explicit-root-marker"), "explicit --root must still take precedence over HOME/.dsh: " + explicitPayload);
  assert.equal(explicitPayload.includes("r4-fallback-root-marker"), false, "explicit --root must not also read the fallback HOME/.dsh");
});

try {
  for (const [name, body] of cases) {
    await body();
    console.log("  · " + name);
  }
  console.log("ok - " + cases.length + " report checks");
} finally {
  rmSync(work, { recursive: true, force: true });
}
