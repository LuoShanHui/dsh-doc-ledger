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
  const result = buildReport({ root: home, out, limit: 5 });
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
  const result = buildReport({ root: home, out: join(work, "uses-report.html"), limit: 5, usesOut });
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

try {
  for (const [name, body] of cases) {
    await body();
    console.log("  · " + name);
  }
  console.log("ok - " + cases.length + " report checks");
} finally {
  rmSync(work, { recursive: true, force: true });
}
