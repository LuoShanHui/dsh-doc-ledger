#!/usr/bin/env node
/**
 * tools/perf-baseline/perf-baseline.mjs — dsh-doc-ledger v0.8.0 性能基线（QA 独立验证脚本）
 *
 * 目的：在「不启动 DSH」的前提下，对 /api/all 做可重复的性能测量，并对比性能优化
 * 改动前 / 改动后。测量口径与局限见 notesFor()（会随结果一起打印）。
 *
 * 做法（沿用 tools/route-check.mjs:44-74 的 fake cordis ctx 机制）：
 *   1. 把待测量的 index.js 源码复制到一个临时「影子目录」，连同它需要的
 *      lib/ledger.js、lib/preview-text.js、package.json —— 这样 import 时的相对
 *      路径与 import.meta.url 都能正常解析，且完全不碰工作区源码。
 *   2. 在 import 之前把 USERPROFILE / HOME 指向影子目录内的假 home，隔离
 *      ~/.dsh/doc-ledger-*.json 缓存，绝不读写用户真实的台账缓存。
 *   3. 用 fake ctx（get / webServer.register / effect / logger）apply()，
 *      mock sessionQuery.listSessions() / readSession() / readTitleSnapshots()，
 *      生成 N 个会话 × M 个文件行的合成台账（默认 40 × 70 = 2 800 行，
 *      取自 2 051 个唯一路径的池，贴近本机 2 908 行 / 2 051 唯一路径的规模）。
 *   4. 直接调用注册进来的 route.handler(req, res)（不经过真实 HTTP / socket），
 *      mock res 收集响应 Buffer。
 *   5. 用「虚拟时钟」推进 Date.now() 来模拟 8 s 轮询间隔，用 performance.now()
 *      测量真实 CPU 耗时；monkeypatch node:fs 的 statSync 计数（配合
 *      syncBuiltinESMExports 让 ESM 具名导入也走 patched 版本）。
 *
 * 用法：
 *   node tools/perf-baseline/perf-baseline.mjs
 *       # 同时测 before（tools/perf-baseline/before-index.js = git HEAD 版）与
 *       # after（工作区 index.js），打印对照表并写 baseline-before/after.json
 *   node tools/perf-baseline/perf-baseline.mjs --before <file> --after <file>
 *   node tools/perf-baseline/perf-baseline.mjs --label before --target <file>   # 只测一份并存 JSON
 *   node tools/perf-baseline/perf-baseline.mjs --compare                        # 读已存 JSON 出对照表
 *   --sessions N --files M --unique-paths U --polls K --poll-ms MS --scope all|current|both
 *
 * 本脚本只读源码、只写 tools/perf-baseline/ 下的结果与源码快照，不修改任何产品文件。
 */
import fs from "node:fs";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import { syncBuiltinESMExports } from "node:module";

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const BASE = join(ROOT, "tools", "perf-baseline");
const BEFORE_DEFAULT = join(BASE, "before-index.js");
const AFTER_DEFAULT = join(ROOT, "index.js");
const BEFORE_JSON = join(BASE, "baseline-before.json");
const AFTER_JSON = join(BASE, "baseline-after.json");
/** 真实 home 在任何 env 覆盖之前取一次，供「纯计算基准」读取真实台账缓存。 */
const REAL_HOME = homedir();

function notesFor(o) {
  return [
  "口径 1（主）：合成台账 " + o.sessions + " 会话 × " + o.files + " 文件行 = " + (o.sessions * o.files)
    + " 行，取自 " + o.uniquePaths + " 个唯一路径池；默认贴近本机 2 908 行 / 2 051 唯一路径。",
  "口径 2：虚拟时钟每轮 +" + o.pollMs + " ms 模拟客户端静默轮询；耗时用 performance.now() 量真实 CPU 时间，不 sleep。",
  "cold = 一次 scope 全量 + force=1（绕过 snapshot 缓存、清 stat 缓存、floor=0），代表一次完整折叠。",
  "statSync 次数 = monkeypatch node:fs 后所有调用的增量；本合成环境里只有 foldSessions→statOf 会调用它。",
  "payload 字节数 = sendJson 写出的 JSON Buffer 长度（mock req 不带 accept-encoding，故不 gzip）。",
  "缓存命中判定 = 相邻两次响应体 sha1 相同（命中时服务端返回的是同一个 payload 对象）。",
  "局限 A：合成路径在磁盘上不存在，statSync 都是快速 ENOENT；本机真实路径会命中文件系统缓存，单次 syscall 成本不同，但『调用次数 / 惊群分布』与真实一致。",
  "局限 B：影子 home 没有 ~/.dsh/sessions，sessionLogIndex() 返回 null，replay 走 TTL 而非 stamp 精确失效；因此测的是『重复折叠 + stat』，不是日志解码（真实环境 LIVE_REPLAY_FLOOR_MS 已消除后者）。",
  "局限 C：客户端 8 s 静默轮询实际只请求 scope=current（114-data.js:106-112），scope=all 是用户切视图/刷新时才有；故 all 是压力上界口径，current 才是真实轮询口径，两者都测。",
  "局限 D：单次耗时含 Node 事件循环噪声（saveLedgerCacheSoon / saveTitleCacheSoon 的 timer）；两份版本对称，累计值可比。",
  "局限 E：这是纯 Node 侧 CPU / syscall 基准，不测浏览器渲染、网络传输或 DSH 宿主 readSession 解码。",
  ];
}

// ---------------------------------------------------------------------------
// statSync 计数：必须在任何影子 index.js 被 import 之前安装
// ---------------------------------------------------------------------------
const realStatSync = fs.statSync;
let statCalls = 0;
fs.statSync = function countedStatSync(...args) {
  statCalls += 1;
  return realStatSync.apply(this, args);
};
syncBuiltinESMExports();

// ---------------------------------------------------------------------------
// 虚拟时钟：只改 Date.now()，不动 performance.now() / setTimeout
// ---------------------------------------------------------------------------
const realDateNow = Date.now;
let virtualNow = 1_700_000_000_000;
Date.now = () => virtualNow;

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------
const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback;
};
const flag = (name) => argv.includes(name);
const opts = {
  sessions: Number(arg("--sessions", 40)),
  files: Number(arg("--files", 70)),
  uniquePaths: Number(arg("--unique-paths", 2051)),
  polls: Number(arg("--polls", 10)),
  pollMs: Number(arg("--poll-ms", 8000)),
  scope: arg("--scope", "both"),
  before: arg("--before", BEFORE_DEFAULT),
  after: arg("--after", AFTER_DEFAULT),
  compare: flag("--compare"),
  label: arg("--label", null),
  target: arg("--target", null),
  noReal: flag("--no-real"),
};
if (!Number.isFinite(opts.sessions) || !Number.isFinite(opts.files) || opts.sessions < 1 || opts.files < 1) {
  throw new Error("--sessions / --files 必须是正整数");
}
if (!["all", "current", "both"].includes(opts.scope)) throw new Error("--scope 只能是 all|current|both");

// ---------------------------------------------------------------------------
// 合成数据：N 个会话，每个 M 条 tool/call 事件，路径取自 U 个唯一路径池
// ---------------------------------------------------------------------------
function makeQuery(o) {
  const U = Math.max(1, Math.min(o.uniquePaths, o.sessions * o.files));
  const paths = [];
  for (let p = 0; p < U; p += 1) {
    paths.push("C:\\perf-ledger\\project" + (p % 17) + "\\dir" + (p % 41) + "\\file-" + p + ".md");
  }
  const sessions = [];
  const baseTime = 1_699_000_000_000;
  for (let i = 0; i < o.sessions; i += 1) {
    const id = "perf-session-" + String(i).padStart(3, "0");
    const header = { id, createdAt: baseTime + i * 60_000, cwd: "C:\\perf-ledger", agentPreset: "PTC" };
    const events = [];
    for (let j = 0; j < o.files; j += 1) {
      // 步长 M 与 U 互质时，N*M 次取模会覆盖整个池；跨会话共享路径 → 唯一路径数 ≈ U
      const path = paths[(i * o.files + j) % U];
      events.push({
        type: "tool/call",
        data: { name: "read", arguments: { file_path: path }, callId: id + "-c" + j, turn: 1 },
        time: baseTime + i * 600_000 + j * 1_000,
        seq: j + 1,
      });
    }
    sessions.push({ id, header, events });
  }
  const byId = new Map(sessions.map((s) => [s.id, s]));
  return {
    firstId: sessions[0].id,
    async listSessions() {
      return sessions.map((s) => ({ header: s.header, live: false, persisted: true }));
    },
    async readSession(id) {
      const s = byId.get(String(id));
      return s === undefined ? [] : s.events;
    },
    async readTitleSnapshots(ids) {
      return ids.map((id) => ({ value: { title: "性能基线会话 " + id } }));
    },
  };
}

// ---------------------------------------------------------------------------
// 挂载一份 index.js：影 子目录 + 隔离 home + fake cordis ctx
// ---------------------------------------------------------------------------
function mount(mod, o, tag) {
  const registrations = [];
  const cleanups = [];
  const query = makeQuery(o);
  const ctx = {
    effect: (fn) => {
      const dispose = fn();
      if (typeof dispose === "function") cleanups.push(dispose);
      return dispose;
    },
    get: (key) => {
      if (key === "webServer") return ctx.webServer;
      if (key === "sessionQuery") return query;
      return undefined;
    },
    webServer: {
      register: (spec) => {
        registrations.push(spec);
        return () => {};
      },
    },
    logger: { info() {}, warn() {}, error() {}, debug() {} },
  };
  mod.apply(ctx, { debug: false, maxSessions: 40 });
  const route = registrations[0];
  if (route === undefined || route.kind !== "prefix" || route.path !== "/doc-ledger") {
    throw new Error(tag + ": apply() 没有注册预期的 prefix 路由");
  }
  return { route, query, cleanups };
}

/** 调一次 route.handler，返回状态 / 响应体 / 字节数 / 指纹。 */
async function call(route, path) {
  const chunks = [];
  let status = 0;
  const res = {
    req: { headers: {} },
    writeHead(s) { status = s; },
    end(body) {
      if (body !== undefined) chunks.push(Buffer.isBuffer(body) ? body : Buffer.from(String(body)));
    },
  };
  const req = { url: "/doc-ledger" + path, headers: { host: "127.0.0.1:60580" }, method: "GET" };
  const maybePromise = route.handler(req, res);
  if (maybePromise !== undefined && maybePromise !== null && typeof maybePromise.then === "function") {
    await maybePromise;
  }
  const body = Buffer.concat(chunks);
  return {
    status,
    body,
    bytes: body.length,
    sha1: createHash("sha1").update(body).digest("hex").slice(0, 12),
  };
}

function parseOrThrow(response, tag) {
  if (response.status !== 200) throw new Error(tag + ": HTTP " + response.status + " " + response.body.toString("utf8").slice(0, 200));
  const json = JSON.parse(response.body.toString("utf8"));
  if (json.ok !== true) throw new Error(tag + ": ok !== true " + JSON.stringify(json).slice(0, 200));
  return json.data;
}

/** 一组场景（cold + K 次静默轮询）的测量。 */
async function measureScenario(mod, o, scope, tag) {
  const { route, query, cleanups } = mount(mod, o, tag);
  // 让 apply() 里 setTimeout(cleanObsoleteFiles, 0) 先跑完，不落进 cold 的计时窗口
  await new Promise((resolve) => setTimeout(resolve, 20));

  virtualNow = 1_700_000_000_000;
  const sessionParam = scope === "current" ? "&session=" + encodeURIComponent(query.firstId) : "";
  const silentPath = "/api/all?scope=" + scope + sessionParam;
  const coldPath = silentPath + "&force=1";

  statCalls = 0;
  const coldStart = performance.now();
  const coldResponse = await call(route, coldPath);
  const coldMs = performance.now() - coldStart;
  const coldStats = statCalls;
  const coldData = parseOrThrow(coldResponse, tag + " cold");
  const sessions = Array.isArray(coldData.sessions) ? coldData.sessions : [];
  const rowCount = sessions.reduce((n, s) => n + (Array.isArray(s.files) ? s.files.length : 0), 0);
  const uniquePaths = new Set(sessions.flatMap((s) => (s.files ?? []).map((f) => f.path))).size;
  const fields = ["rev", "channelRev", "generatedAt", "truncated", "maxSessions"];
  const missing = fields.filter((k) => coldData[k] === undefined);
  if (missing.length > 0) throw new Error(tag + " cold: payload 缺字段 " + missing.join(","));

  const polls = [];
  let previousSha1 = null;
  for (let k = 0; k < o.polls; k += 1) {
    virtualNow += o.pollMs;
    statCalls = 0;
    const t0 = performance.now();
    const response = await call(route, silentPath);
    const ms = performance.now() - t0;
    const data = parseOrThrow(response, tag + " poll#" + (k + 1));
    const semanticChanged = data.rev !== coldData.rev || data.channelRev !== coldData.channelRev
      || data.truncated !== coldData.truncated || data.maxSessions !== coldData.maxSessions;
    polls.push({
      index: k + 1,
      virtualAtMs: virtualNow - 1_700_000_000_000,
      ms: Number(ms.toFixed(3)),
      statSync: statCalls,
      bytes: response.bytes,
      sha1: response.sha1,
      snapshotCacheHit: previousSha1 !== null && response.sha1 === previousSha1,
      generatedAt: data.generatedAt,
      semanticChangedVsCold: semanticChanged,
    });
    previousSha1 = response.sha1;
  }
  for (const dispose of cleanups) {
    try { dispose(); } catch { /* 清理不得掩盖测量失败 */ }
  }
  const totalMs = polls.reduce((n, p) => n + p.ms, 0);
  const totalStats = polls.reduce((n, p) => n + p.statSync, 0);
  return {
    scope,
    cold: { ms: Number(coldMs.toFixed(3)), statSync: coldStats, bytes: coldResponse.bytes, sha1: coldResponse.sha1 },
    shapes: {
      sessions: sessions.length,
      rows: rowCount,
      uniquePaths,
      payloadBytes: coldResponse.bytes,
      rev: coldData.rev,
      channelRev: coldData.channelRev,
      truncated: coldData.truncated,
      maxSessions: coldData.maxSessions,
    },
    polls,
    summary: {
      polls: polls.length,
      totalMs: Number(totalMs.toFixed(3)),
      avgMs: Number((totalMs / polls.length).toFixed(3)),
      maxMs: Math.max(...polls.map((p) => p.ms)),
      totalStatSync: totalStats,
      maxStatSync: Math.max(...polls.map((p) => p.statSync)),
      bursts: polls.filter((p) => p.statSync > 0).length,
      snapshotHits: polls.filter((p) => p.snapshotCacheHit).length,
      semanticDrift: polls.filter((p) => p.semanticChangedVsCold).length,
    },
  };
}

/** 测一份源码（可含多个 scope）。 */
async function measureVariant(label, sourcePath, o) {
  if (!fs.existsSync(sourcePath)) throw new Error("找不到源码文件: " + sourcePath);
  const source = fs.readFileSync(sourcePath);
  const sha256 = createHash("sha256").update(source).digest("hex");

  const shadow = fs.mkdtempSync(join(tmpdir(), "doc-ledger-perf-"));
  const fakeHome = join(shadow, "home");
  fs.mkdirSync(join(shadow, "lib"), { recursive: true });
  fs.mkdirSync(join(fakeHome, ".dsh"), { recursive: true });
  fs.writeFileSync(join(shadow, "index.js"), source);
  fs.copyFileSync(join(ROOT, "lib", "ledger.js"), join(shadow, "lib", "ledger.js"));
  fs.copyFileSync(join(ROOT, "lib", "preview-text.js"), join(shadow, "lib", "preview-text.js"));
  fs.copyFileSync(join(ROOT, "package.json"), join(shadow, "package.json"));

  const saved = { USERPROFILE: process.env.USERPROFILE, HOME: process.env.HOME };
  process.env.USERPROFILE = fakeHome;
  process.env.HOME = fakeHome;
  try {
    // 模块顶层会读 homedir() 固化 TITLE_FILE / LEDGER_FILE，故必须在 import 前覆盖 env。
    const url = pathToFileURL(join(shadow, "index.js")).href + "?perf=" + label + "-" + sha256.slice(0, 8);
    const mod = await import(url);
    if (typeof mod.apply !== "function") throw new Error(label + ": 影子 index.js 没有导出 apply()");
    const scopes = o.scope === "both" ? ["all", "current"] : [o.scope];
    const scenarios = {};
    for (const scope of scopes) {
      scenarios[scope] = await measureScenario(mod, o, scope, label + "/" + scope);
    }
    return {
      label,
      sourcePath,
      sha256,
      sourceBytes: source.length,
      measuredAt: new Date(realDateNow()).toISOString(),
      params: {
        sessions: o.sessions, filesPerSession: o.files, uniquePaths: o.uniquePaths,
        polls: o.polls, pollMs: o.pollMs, scope: o.scope,
      },
      scenarios,
      notes: notesFor(o),
    };
  } finally {
    for (const key of ["USERPROFILE", "HOME"]) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    fs.rmSync(shadow, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// 补充基准：不经过任何 index.js 的「重复 slimFile 变换」纯 CPU 下界
// ---------------------------------------------------------------------------
function realLedgerBenchmark(o) {
  const file = join(REAL_HOME, ".dsh", "doc-ledger-ledgers.json.gz");
  if (!fs.existsSync(file)) return { available: false, reason: "找不到 " + file };
  let parsed;
  try {
    parsed = JSON.parse(gunzipSync(fs.readFileSync(file)).toString("utf8"));
  } catch (error) {
    return { available: false, reason: "解包失败: " + String(error && error.message || error) };
  }
  const rows = [];
  const paths = new Set();
  for (const entry of Object.values(parsed.entries ?? {})) {
    for (const f of entry?.ledger?.files ?? []) {
      rows.push({ path: f.path, name: f.name, rel: f.rel, category: f.category, reads: f.reads, writes: f.writes, via: f.via });
      if (typeof f.path === "string") paths.add(f.path);
    }
  }
  if (rows.length === 0) return { available: false, reason: "缓存里没有 files 行" };
  // 一轮 = 对全部行做一次 slimFile 式投影 + 一次 rev 式哈希输入拼接
  function once() {
    let acc = 0;
    for (const f of rows) {
      const slim = {
        name: f.name, path: f.path, rel: f.rel, category: f.category,
        reads: f.reads, writes: f.writes, createdAt: null, updatedAt: null,
        firstUsedAt: null, lastUsedAt: null, created: null, via: f.via,
        sessionId: "", exists: false, bytes: null,
      };
      acc += String(slim.path).length + String(slim.via ?? "").length + (slim.exists === false ? 1 : 0);
    }
    return acc;
  }
  once(); // 预热
  const start = performance.now();
  for (let k = 0; k < o.polls; k += 1) once();
  const total = performance.now() - start;
  return {
    available: true,
    file,
    sessions: Object.keys(parsed.entries ?? {}).length,
    rows: rows.length,
    uniquePaths: paths.size,
    rounds: o.polls,
    totalMs: Number(total.toFixed(3)),
    perRoundMs: Number((total / o.polls).toFixed(3)),
    limitation: "只做 slimFile 式对象构造 + 字符串拼接，不含 statSync、不含 HTTP 序列化、不含 rev 的 sha1；是重复折叠 CPU 成本的下界，与 index.js 改动无关。",
  };
}

// ---------------------------------------------------------------------------
// 输出
// ---------------------------------------------------------------------------
function pad(s, n) { return String(s).padEnd(n, " "); }
function padL(s, n) { return String(s).padStart(n, " "); }
function num(v) { return typeof v === "number" ? (Number.isInteger(v) ? String(v) : v.toFixed(3)) : String(v); }
function pct(before, after) {
  if (!Number.isFinite(before) || before === 0) return "n/a";
  const d = ((after - before) / before) * 100;
  return (d >= 0 ? "+" : "") + d.toFixed(1) + "%";
}

function printComparison(before, after) {
  console.log("\n================================================================================");
  console.log(" dsh-doc-ledger v0.8.0 性能基线：改动前 vs 改动后");
  console.log("================================================================================");
  console.log(" before : " + before.sourcePath + "  sha256=" + before.sha256.slice(0, 16));
  console.log(" after  : " + after.sourcePath + "  sha256=" + after.sha256.slice(0, 16));
  console.log(" 规模   : " + before.params.sessions + " 会话 × " + before.params.filesPerSession
    + " 行；轮询 " + before.params.polls + " 次 × " + before.params.pollMs + " ms（虚拟时钟）");

  const scopes = Object.keys(before.scenarios).filter((s) => after.scenarios[s] !== undefined);
  for (const scope of scopes) {
    const b = before.scenarios[scope];
    const a = after.scenarios[scope];
    console.log("\n--- scope=" + scope + " -----------------------------------------------------------");
    console.log(" 形状: " + b.shapes.sessions + " 会话 / " + b.shapes.rows + " 行 / "
      + b.shapes.uniquePaths + " 唯一路径 / payload " + b.shapes.payloadBytes + " B"
      + "   （after: " + a.shapes.rows + " 行 / " + a.shapes.payloadBytes + " B）");
    console.log("");
    console.log(pad("指标", 34) + padL("before", 14) + padL("after", 14) + padL("变化", 12));
    console.log("-".repeat(74));
    const rows = [
      ["cold 全量折叠耗时 (ms)", b.cold.ms, a.cold.ms],
      ["cold statSync 次数", b.cold.statSync, a.cold.statSync],
      [b.summary.polls + " 次静默轮询累计 (ms)", b.summary.totalMs, a.summary.totalMs],
      ["静默轮询平均 (ms)", b.summary.avgMs, a.summary.avgMs],
      ["静默轮询最慢单次 (ms)", b.summary.maxMs, a.summary.maxMs],
      ["静默轮询 statSync 总数", b.summary.totalStatSync, a.summary.totalStatSync],
      ["statSync 峰值 / 单次", b.summary.maxStatSync, a.summary.maxStatSync],
      ["发生 stat 风暴的轮询数", b.summary.bursts, a.summary.bursts],
      ["snapshot 缓存命中次数", b.summary.snapshotHits, a.summary.snapshotHits],
    ];
    for (const [name, bv, av] of rows) {
      console.log(pad(name, 34) + padL(num(bv), 14) + padL(num(av), 14) + padL(pct(bv, av), 12));
    }
    console.log("");
    console.log(pad("轮询#", 7) + padL("before ms", 12) + padL("before stat", 14)
      + padL("after ms", 12) + padL("after stat", 14) + padL("after hit", 12));
    console.log("-".repeat(74));
    for (let i = 0; i < Math.max(b.polls.length, a.polls.length); i += 1) {
      const bp = b.polls[i];
      const ap = a.polls[i];
      console.log(pad("#" + (i + 1), 7)
        + padL(bp ? num(bp.ms) : "-", 12) + padL(bp ? String(bp.statSync) : "-", 14)
        + padL(ap ? num(ap.ms) : "-", 12) + padL(ap ? String(ap.statSync) : "-", 14)
        + padL(ap ? (ap.snapshotCacheHit ? "HIT" : "miss") : "-", 12));
    }
  }
  console.log("\n--- 语义无损 ----------------------------------------------------------------");
  for (const scope of scopes) {
    const b = before.scenarios[scope];
    const a = after.scenarios[scope];
    console.log(" scope=" + scope + " : before rev=" + b.shapes.rev + " channelRev=" + b.shapes.channelRev
      + " truncated=" + b.shapes.truncated + " maxSessions=" + b.shapes.maxSessions);
    console.log("                 after  rev=" + a.shapes.rev + " channelRev=" + a.shapes.channelRev
      + " truncated=" + a.shapes.truncated + " maxSessions=" + a.shapes.maxSessions);
    console.log("                 静默轮询中语义漂移次数 before=" + b.summary.semanticDrift
      + " / after=" + a.summary.semanticDrift + "（应为 0）");
  }
  console.log("\n--- 测量口径与局限 ----------------------------------------------------------");
  for (const note of notesFor(opts)) console.log(" · " + note);
  const real = !opts.noReal ? realLedgerBenchmark(opts) : null;
  if (real !== null) {
    console.log("\n--- 补充：真实台账缓存的纯 CPU 下界 ------------------------------------------");
    if (real.available === true) {
      console.log(" " + real.sessions + " 会话 / " + real.rows + " 行 / " + real.uniquePaths + " 唯一路径；"
        + real.rounds + " 轮 slimFile 式变换共 " + real.totalMs + " ms（单轮 " + real.perRoundMs + " ms）");
      console.log(" " + real.limitation);
    } else {
      console.log(" 跳过：" + real.reason);
    }
  }
  console.log("================================================================================\n");
}

function printSingle(result) {
  console.log("\n[" + result.label + "] " + result.sourcePath + " sha256=" + result.sha256.slice(0, 16));
  for (const [scope, s] of Object.entries(result.scenarios)) {
    console.log(" scope=" + scope + " cold=" + s.cold.ms + "ms/" + s.cold.statSync + "stat, "
      + s.summary.polls + " polls=" + s.summary.totalMs + "ms, statSync=" + s.summary.totalStatSync
      + ", hits=" + s.summary.snapshotHits + ", bytes=" + s.shapes.payloadBytes);
  }
}

function loadJson(file) {
  if (!fs.existsSync(file)) throw new Error("找不到基线 JSON: " + file + "（先跑一次完整测量）");
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------
fs.mkdirSync(BASE, { recursive: true });
if (opts.compare) {
  printComparison(loadJson(BEFORE_JSON), loadJson(AFTER_JSON));
} else if (opts.label !== null) {
  if (!["before", "after"].includes(opts.label)) throw new Error("--label 只能是 before|after");
  const src = opts.target ?? (opts.label === "before" ? opts.before : opts.after);
  const result = await measureVariant(opts.label, src, opts);
  fs.writeFileSync(opts.label === "before" ? BEFORE_JSON : AFTER_JSON, JSON.stringify(result, null, 2) + "\n", "utf8");
  printSingle(result);
} else {
  const before = await measureVariant("before", opts.before, opts);
  const after = await measureVariant("after", opts.after, opts);
  fs.writeFileSync(BEFORE_JSON, JSON.stringify(before, null, 2) + "\n", "utf8");
  fs.writeFileSync(AFTER_JSON, JSON.stringify(after, null, 2) + "\n", "utf8");
  printComparison(before, after);
}
