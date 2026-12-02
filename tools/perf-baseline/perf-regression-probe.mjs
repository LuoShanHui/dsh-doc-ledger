#!/usr/bin/env node
/**
 * tools/perf-baseline/perf-regression-probe.mjs — QA 针对性怀疑点探针（独立性验证，不修改任何产品文件）
 *
 * 第三轮（落盘源码 6ff78c7e…）：逐路径抖动 TTL 与 v2 独立刷新机制全部回退，
 * 统一 20 s stat TTL，新增 config.snapshotTtlMs 旋钮。本探针同步到真实落盘机制：
 *  T1 机制回退（反向断言：无死代码形参 / 无独立刷新）+ 统一 TTL + 旋钮边界 + 旋钮真实行为
 *  T2 磁盘删除陈旧窗口：before / after 默认 / after snapshotTtlMs=0 / after 30000 四方对照
 *  T3 force=1 / timing=1 逃生口
 *  T4 P3 旋钮 + /api/config 真源一致 + snapshotTtlMs 回报
 *  T5 非本地 UNC 路径 exists:null 且不 statSync
 *  T6 语义字段 / generatedAt 冻结（测 ① payload age，非 ② Freshness 活时钟上限）
 *  T7 验收条件（对照报告第 7 节「转 YES 最小条件」）
 *
 * 同样使用 tools/route-check.mjs 的 fake cordis ctx；before 源码取
 * tools/perf-baseline/before-index.js（git HEAD 快照），after 取工作区 index.js。
 *
 * 用法：node tools/perf-baseline/perf-regression-probe.mjs [--before <file>] [--after <file>]
 */
import fs from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { syncBuiltinESMExports } from "node:module";

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const BEFORE = join(ROOT, "tools", "perf-baseline", "before-index.js");
const AFTER = join(ROOT, "index.js");
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d; };
const BEFORE_SRC = arg("--before", BEFORE);
const AFTER_SRC = arg("--after", AFTER);

const sha12 = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, 12);
const AFTER_BUF = fs.readFileSync(AFTER_SRC);
const BEFORE_BUF = fs.readFileSync(BEFORE_SRC);
const AFTER_SOURCE = AFTER_BUF.toString("utf8");
const BEFORE_SOURCE = BEFORE_BUF.toString("utf8");

let virtualNow = 1_700_000_000_000;
Date.now = () => virtualNow;
const T0 = virtualNow;

// statSync 计数（只用于 T5：确认非本地路径没有被 stat）
const realStatSync = fs.statSync;
let statCalls = 0;
const statPaths = [];
fs.statSync = function counted(...args) {
  statCalls += 1;
  statPaths.push(String(args[0] ?? ""));
  return realStatSync.apply(this, args);
};
syncBuiltinESMExports();

console.log("=== 源码指纹（本轮探针的测量对象） ===");
console.log("  before " + BEFORE_SRC + " sha256=" + sha12(BEFORE_BUF) + "… / " + BEFORE_BUF.length + " B");
console.log("  after  " + AFTER_SRC + " sha256=" + sha12(AFTER_BUF) + "… / " + AFTER_BUF.length + " B");

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log((ok ? "  PASS  " : "  FAIL  ") + name + (detail === "" ? "" : "\n         " + detail));
}

// ---------------------------------------------------------------------------
// 影子挂载
// ---------------------------------------------------------------------------
function makeQuery(opts) {
  const events = [];
  let seq = 0;
  for (const path of opts.paths) {
    seq += 1;
    events.push({
      type: "tool/call",
      data: { name: "read", arguments: { file_path: path }, callId: "c" + seq, turn: 1 },
      time: 1_699_000_000_000 + seq * 1000,
      seq,
    });
  }
  return {
    firstId: "probe-session",
    async listSessions() {
      return [{ header: { id: "probe-session", createdAt: 1_699_000_000_000, cwd: "C:\\probe", agentPreset: "PTC" }, live: false, persisted: true }];
    },
    async readSession() { return events; },
    async readTitleSnapshots(ids) { return ids.map(() => ({ value: { title: opts.title ?? "探针会话" } })); },
  };
}

async function mountFromFile(sourcePath, query, config, tag) {
  const source = fs.readFileSync(sourcePath);
  const sha = createHash("sha256").update(source).digest("hex").slice(0, 12);
  const shadow = fs.mkdtempSync(join(tmpdir(), "doc-ledger-probe-"));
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
  const registrations = [];
  try {
    const mod = await import(pathToFileURL(join(shadow, "index.js")).href + "?probe=" + tag + "-" + sha);
    const ctx = {
      effect: (fn) => fn(),
      get: (key) => key === "webServer" ? ctx.webServer : key === "sessionQuery" ? query : undefined,
      webServer: { register: (spec) => { registrations.push(spec); return () => {}; } },
      logger: { info() {}, warn() {}, error() {}, debug() {} },
    };
    mod.apply(ctx, Object.assign({ debug: false, maxSessions: 40 }, config ?? {}));
    const route = registrations[0];
    if (route === undefined) throw new Error(tag + ": 没有注册路由");
    return { mod, route, shadow, saved };
  } catch (error) {
    if (saved.USERPROFILE === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = saved.USERPROFILE;
    if (saved.HOME === undefined) delete process.env.HOME; else process.env.HOME = saved.HOME;
    fs.rmSync(shadow, { recursive: true, force: true });
    throw error;
  }
}

function unmount(m) {
  if (m.saved.USERPROFILE === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = m.saved.USERPROFILE;
  if (m.saved.HOME === undefined) delete process.env.HOME; else process.env.HOME = m.saved.HOME;
  fs.rmSync(m.shadow, { recursive: true, force: true });
}

async function call(route, path) {
  const chunks = [];
  let status = 0;
  const res = {
    req: { headers: {} },
    writeHead(s) { status = s; },
    end(b) { if (b !== undefined) chunks.push(Buffer.isBuffer(b) ? b : Buffer.from(String(b))); },
  };
  const req = { url: "/doc-ledger" + path, headers: { host: "127.0.0.1:60580" }, method: "GET" };
  const p = route.handler(req, res);
  if (p && typeof p.then === "function") await p;
  const body = Buffer.concat(chunks);
  return {
    status,
    json: JSON.parse(body.toString("utf8")),
    sha1: createHash("sha1").update(body).digest("hex").slice(0, 12),
  };
}

function rowExists(data, path) {
  for (const s of data.sessions ?? []) {
    for (const f of s.files ?? []) if (f.path === path) return f.exists;
  }
  return "ROW-NOT-FOUND";
}

const SILENT = "/api/all?scope=current&session=probe-session";

/** 行为验证：默认配置应出现 snapshot 命中；snapshotTtlMs=0 应归零。非恒真。 */
async function hitCount(sourcePath, config, tag) {
  const work = fs.mkdtempSync(join(tmpdir(), "doc-ledger-hits-"));
  const realFile = join(work, "hit-document.md").replace(/\//g, "\\");
  fs.writeFileSync(realFile, "probe\n", "utf8");
  const query = makeQuery({ paths: [realFile] });
  const m = await mountFromFile(sourcePath, query, config, "hits-" + tag);
  try {
    await new Promise((r) => setTimeout(r, 20));
    virtualNow = T0;
    let previous = (await call(m.route, SILENT + "&force=1")).sha1;
    let hits = 0;
    for (let k = 0; k < 10; k += 1) {
      virtualNow += 8000;
      const r = await call(m.route, SILENT);
      if (r.sha1 === previous) hits += 1;
      previous = r.sha1;
    }
    return hits;
  } finally {
    unmount(m);
    fs.rmSync(work, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// T1：真实机制 = 统一 20 s stat TTL + 抖动/v2 独立刷新全回退 + snapshotTtlMs 旋钮
// ---------------------------------------------------------------------------
console.log("\n=== T1 机制回退 / 统一 20 s stat TTL / snapshotTtlMs 旋钮 ===");
{
  const mod = await import(pathToFileURL(AFTER_SRC).href + "?pure-functions");
  const knob = mod.snapshotTtlMsFromConfig;
  record("after 导出 snapshotTtlMsFromConfig", typeof knob === "function", "");

  record("统一 20 s stat TTL 常量存在", /const EXISTS_TTL_MS = 20 \* 1000;/.test(AFTER_SOURCE),
    "EXISTS_TTL_MS = 20 * 1000");
  record("反向断言：EXISTS_TTL_JITTER_MS 已删除（无抖动常量）",
    !/const\s+EXISTS_TTL_JITTER_MS/.test(AFTER_SOURCE),
    "源码中不得残留逐路径抖动半宽常量");
  record("反向断言：existsTtlFor 已删除（无逐路径 TTL，也不存在 salt 死形参）",
    !/function\s+existsTtlFor\s*\(/.test(AFTER_SOURCE) && !/existsTtlFor\s*\(/.test(AFTER_SOURCE),
    "函数定义与所有调用点都不存在；不是「留个不用的形参」");
  record("反向断言：refreshExpiredExists 已删除（无独立刷新机制）",
    !/refreshExpiredExists/.test(AFTER_SOURCE), "源码中不得出现该函数名");
  record("反向断言：existsEpoch 已删除（磁盘变化不再推进版本）",
    !/existsEpoch/.test(AFTER_SOURCE), "snapshotVersion 不再含第三段");
  record("snapshotVersion() 回到两段（ledgerEpoch + titleVersion）",
    /return ledgerEpoch \+ ":" \+ titleVersion;/.test(AFTER_SOURCE)
    && !/return ledgerEpoch \+ ":" \+ titleVersion \+ ":"/.test(AFTER_SOURCE), "");

  const at = AFTER_SOURCE.indexOf("function statOf(path)");
  const statOf = at > 0 ? AFTER_SOURCE.slice(at, at + 1000) : "";
  record("statOf 命中比较共享 EXISTS_TTL_MS（不是逐条目 deadline）",
    /now - hit\.at < EXISTS_TTL_MS/.test(statOf), "");
  record("statOf 无逐条目 ttl 字段 / 无 existsTtlFor / 无 salt",
    !/hit\.ttl|ttl:\s*ttl|existsTtlFor|salt/.test(statOf), "");
  record("statOf 仍先判 isLocalPath 再 statSync",
    statOf.indexOf("isLocalPath(path)") > 0 && statOf.indexOf("isLocalPath(path)") < statOf.indexOf("statSync(path)"),
    "cache-check.mjs:192-196 的网络路径防线");
  record("非本地路径仍返回 exists: null（不谎报已删除）", /exists:\s*null/.test(statOf), "");
  record("statOf 不整表 clear，容量满时走批量 LRU",
    !statOf.includes("existsCache.clear()") && /function rememberExists\(/.test(AFTER_SOURCE), "");
  record("invalidate('exists'/'snapshot') 仍按依赖图清缓存",
    /if \(name === "exists"\) \{ existsCache\.clear\(\)/.test(AFTER_SOURCE)
    && /if \(name === "snapshot"\) \{ snapshotCache\.clear\(\)/.test(AFTER_SOURCE),
    "force=1 / timing=1 的 invalidate('disk') 逃生口");
  record("生效 SNAPSHOT_TTL_MS 来自 config 旋钮",
    /const SNAPSHOT_TTL_MS = snapshotTtlMsFromConfig\(config\.snapshotTtlMs\);/.test(AFTER_SOURCE), "");
  record("/api/config 回报生效 snapshotTtlMs",
    /snapshotTtlMs:\s*SNAPSHOT_TTL_MS,/.test(AFTER_SOURCE), "");
  record("handleAll 命中判定仍是 version + TTL 双条件",
    /hit\.version === snapshotVersion\(\) && Date\.now\(\) - hit\.at < SNAPSHOT_TTL_MS/.test(AFTER_SOURCE), "");

  if (typeof knob === "function") {
    const cases = [
      [undefined, 9000], [null, 9000], ["", 9000], [true, 9000], [false, 9000],
      [{}, 9000], [[], 9000], ["abc", 9000], [NaN, 9000], [Infinity, 9000],
      [-1, 9000], [-0.5, 9000], [30001, 9000], [2.5, 9000], ["8.5", 9000],
      [0, 0], [1, 1], [8000, 8000], [9000, 9000], [30000, 30000], ["8000", 8000], ["0", 0],
    ];
    const bad = cases.filter(([v, want]) => knob(v) !== want);
    record("snapshotTtlMsFromConfig 边界：非法/越界安全回落 9000，0..30000 生效（含数值字符串）",
      bad.length === 0,
      bad.length === 0 ? "共 " + cases.length + " 个边界用例全部通过" : JSON.stringify(bad));
    record("0 是合法值（可完全关闭快照复用，最大磁盘新鲜度）", knob(0) === 0, "knob(0)=" + knob(0));
    record("越界 30001 回落 9000 而不是钳到 30000（当前实现语义）", knob(30001) === 9000,
      "knob(30001)=" + knob(30001) + "（与 clamp 实现不同，按落盘代码断言）");
  }

  const hitsDefault = await hitCount(AFTER_SRC, {}, "default");
  const hitsZero = await hitCount(AFTER_SRC, { snapshotTtlMs: 0 }, "zero");
  const hitsMax = await hitCount(AFTER_SRC, { snapshotTtlMs: 30000 }, "max");
  record("行为：默认配置下静默轮询出现 snapshot 命中（缓存真实生效）", hitsDefault > 0,
    "10 轮命中 " + hitsDefault + " 次（before 应为 0）");
  record("行为：snapshotTtlMs=0 时命中归零（旋钮真实生效，非恒真断言）", hitsZero === 0,
    "10 轮命中 " + hitsZero + " 次");
  record("行为：snapshotTtlMs=30000 时命中增多（旋钮确实改变行为）", hitsMax > hitsDefault,
    "default=" + hitsDefault + " / 30000=" + hitsMax);
}

// ---------------------------------------------------------------------------
// T2/T3/T5/T6：磁盘删除后的陈旧窗口（四方对照）+ 逃生口 + 非本地路径 + 语义
// ---------------------------------------------------------------------------
console.log("\n=== T2 磁盘删除陈旧窗口（before / 默认 / 旋钮=0 / 旋钮=30000） ===");
const windows = {};

async function staleWindow(label, sourcePath, config) {
  const work = fs.mkdtempSync(join(tmpdir(), "doc-ledger-probe-files-"));
  const realFile = join(work, "probe-document.md").replace(/\//g, "\\");
  const uncPath = "\\\\dead-share\\docs\\never-stat-this.md";
  fs.writeFileSync(realFile, "probe\n", "utf8");
  const query = makeQuery({ paths: [realFile, uncPath] });
  const m = await mountFromFile(sourcePath, query, config, "stale-" + label);
  try {
    await new Promise((r) => setTimeout(r, 20));
    virtualNow = T0;
    statCalls = 0;
    statPaths.length = 0;
    const cold = await call(m.route, SILENT + "&force=1");
    const coldData = cold.json.data;
    const coldExists = rowExists(coldData, realFile);
    const uncExists = rowExists(coldData, uncPath);
    record(label + " cold 行存在且 exists=true", coldExists === true, "exists=" + coldExists);
    record(label + " 非本地 UNC 路径 exists=null 且不 statSync", uncExists === null
      && !statPaths.some((p) => p.startsWith("\\\\")),
      "exists=" + uncExists + "；cold 期间 statSync 参数含 UNC=" + statPaths.some((p) => p.startsWith("\\\\")));

    virtualNow += 8000;
    const p1 = await call(m.route, SILENT);
    // 用户在两次静默轮询之间删掉了这个文件
    fs.rmSync(realFile, { force: true });
    const deletedAtMs = virtualNow - T0;
    const trace = [];
    let firstFalseAt = null;
    let previousSha1 = p1.sha1;
    for (let k = 2; k <= 14; k += 1) {
      virtualNow += 8000;
      const r = await call(m.route, SILENT);
      const exists = rowExists(r.json.data, realFile);
      const hit = r.sha1 === previousSha1;
      previousSha1 = r.sha1;
      trace.push({ k, atMs: virtualNow - T0, exists, hit, generatedAt: r.json.data.generatedAt });
      if (exists === false && firstFalseAt === null) firstFalseAt = virtualNow - T0;
    }
    const staleMs = firstFalseAt === null ? null : firstFalseAt - deletedAtMs;
    const frozen = trace.filter((x) => x.hit).length;
    // ① payload `generatedAt` age：命中轮响应体里的时间戳相对该轮轮询时刻之差。
    // 注意这不是 ② Freshness 活时钟显示上限（= 折叠间隔，默认 ~16 s），两者定义见报告 §9.4.1。
    const maxPayloadAgeMs = Math.max(0, ...trace.map((x) => (T0 + x.atMs) - x.generatedAt));

    // T3：force=1 / timing=1 必须立刻反映磁盘变化
    virtualNow += 8000;
    statCalls = 0;
    const forced = await call(m.route, SILENT + "&force=1");
    const forcedExists = rowExists(forced.json.data, realFile);
    record(label + " force=1 立即反映已删除文件", forcedExists === false,
      "exists=" + forcedExists + ", statSync=" + statCalls);
    virtualNow += 8000;
    const timed = await call(m.route, SILENT + "&timing=1");
    const timedExists = rowExists(timed.json.data, realFile);
    const hasTimings = timed.json.data.timings !== undefined;
    record(label + " timing=1 绕过缓存并返回 timings", timedExists === false && hasTimings,
      "exists=" + timedExists + ", timings=" + hasTimings);

    // T6：语义字段
    const immutableFields = ["rev", "channelRev", "truncated", "maxSessions"];
    const payloadHasFields = immutableFields.every((f) => coldData[f] !== undefined);
    record(label + " payload 含 rev/channelRev/generatedAt/truncated/maxSessions",
      payloadHasFields && coldData.generatedAt !== undefined,
      "rev=" + coldData.rev + " channelRev=" + coldData.channelRev + " generatedAt=" + coldData.generatedAt);

    console.log("         " + label + " 删除 t=" + deletedAtMs / 1000 + "s，首次 exists:false 在 "
      + (firstFalseAt === null ? ">112s（14 轮内未出现）" : firstFalseAt / 1000 + "s")
      + " → 陈旧窗口 " + (staleMs === null ? ">104s" : staleMs / 1000 + "s")
      + "；snapshot 命中 " + frozen + " 轮；① payload age 最大 " + (maxPayloadAgeMs / 1000) + "s");
    console.log("         " + label + " 逐轮: " + trace.map((x) => "#" + x.k + "(" + x.atMs / 1000 + "s)=" + x.exists + (x.hit ? "HIT" : "")).join(" "));

    return { deletedAtMs, firstFalseAt, staleMs, frozen, maxPayloadAgeMs, trace, coldExists, p1Exists: rowExists(p1.json.data, realFile) };
  } finally {
    unmount(m);
    fs.rmSync(work, { recursive: true, force: true });
  }
}

windows.before = await staleWindow("before", BEFORE_SRC, {});
windows["after-default"] = await staleWindow("after 默认", AFTER_SRC, {});
windows["after-ttl0"] = await staleWindow("after ttl=0", AFTER_SRC, { snapshotTtlMs: 0 });
windows["after-ttl1000"] = await staleWindow("after ttl=1000", AFTER_SRC, { snapshotTtlMs: 1000 });
windows["after-ttl8000"] = await staleWindow("after ttl=8000", AFTER_SRC, { snapshotTtlMs: 8000 });
windows["after-ttl16000"] = await staleWindow("after ttl=16000", AFTER_SRC, { snapshotTtlMs: 16000 });
windows["after-ttl30000"] = await staleWindow("after ttl=30000", AFTER_SRC, { snapshotTtlMs: 30000 });

{
  const b = windows.before.staleMs;
  const d = windows["after-default"].staleMs;
  const z = windows["after-ttl0"].staleMs;
  const mx = windows["after-ttl30000"].staleMs;
  console.log("\n         【陈旧窗口四方对照】 before=" + (b / 1000) + "s / after 默认=" + (d === null ? ">104" : d / 1000) + "s"
    + " / after ttl=0=" + (z === null ? ">104" : z / 1000) + "s"
    + " / after ttl=30000=" + (mx === null ? ">104" : mx / 1000) + "s"
    + " ｜ 历史 Round 2（existsEpoch）=8s（非本轮重测，来自报告第 3 节）");
  console.log("         【旋钮全档位】 " + ["after-ttl0", "after-ttl1000", "after-ttl8000", "after-default", "after-ttl16000", "after-ttl30000"]
    .map((k) => k.replace("after-", "") + "=" + (windows[k].staleMs / 1000) + "s/命中" + windows[k].frozen).join(" "));
  // 相位悬崖：snapshot TTL < 8000（轮询间隔）→ 每轮都折叠 → 窗口 16 s；>= 8000 → 隔次折叠 → 24 s。
  const shortTtl = ["after-ttl0", "after-ttl1000", "after-ttl8000"].map((k) => windows[k]);
  record("旋钮存在相位悬崖：TTL < 8 s 轮询间隔时每轮折叠，窗口恒为 16 s 且无缓存命中",
    shortTtl.every((w) => w.staleMs === 16000 && w.frozen === 0),
    shortTtl.map((w, i) => ["0", "1000", "8000"][i] + "ms→" + w.staleMs / 1000 + "s/命中" + w.frozen).join(" "));
  record("默认 9000 与 16000/30000 均落在隔次折叠档，窗口同为 24 s（调大旋钮不能缩短窗口）",
    d === 24000 && windows["after-ttl16000"].staleMs === 24000 && mx === 24000,
    "9000=" + d / 1000 + "s / 16000=" + windows["after-ttl16000"].staleMs / 1000 + "s / 30000=" + mx / 1000 + "s");
  record("README.md:222「默认最多一个 stat TTL + 一个 snapshot TTL，约 24 s」属实",
    d !== null && d >= 20000 && d <= 28000,
    "默认实测 " + (d === null ? ">104" : d / 1000) + "s（20 s stat TTL + 9 s snapshot TTL 与 8 s 轮询相位叠加）");
  record("旋钮有效：snapshotTtlMs=0 缩短默认陈旧窗口",
    z !== null && d !== null && z < d,
    "默认 " + (d === null ? ">104" : d / 1000) + "s → ttl=0 " + (z === null ? ">104" : z / 1000) + "s");
  record("旋钮=0 的窗口回到可接受值（不比 before 的 16 s 更长）",
    z !== null && b !== null && z <= b,
    "before=" + b / 1000 + "s / ttl=0=" + z / 1000 + "s");
  record("【验收】默认配置下磁盘删除陈旧窗口不回退到 16 s 以上",
    d !== null && b !== null && d <= b,
    "before=" + b / 1000 + "s / 默认=" + (d === null ? ">104" : d / 1000) + "s；此条 FAIL 代表回归，不是探针 bug");
  // 注意：源码用的是 // 行注释，折行后会出现「Disk changes have NO // version signal」，
  // 正则必须容忍 // 与 * 之类注释符号，否则会误报（这是探针自身的 bug，不是产品 bug）。
  const collapsed = AFTER_SOURCE.replace(/\s+/g, " ");
  const admitsNoVersionSignal = /Disk changes have NO[\s/*]*version signal/.test(collapsed)
    && /surface at the next fold after/.test(collapsed);
  record("撤掉 existsEpoch 后磁盘 stat 翻转不再推进 snapshotVersion（窗口变长的根因）",
    !/existsEpoch/.test(AFTER_SOURCE) && admitsNoVersionSignal,
    admitsNoVersionSignal
      ? "源码注释承认「磁盘变化没有版本信号，只能在 TTL 过期后下次折叠才可见」"
      : "未在源码注释中找到该承认语句（请核对注释措辞是否已改）");
}

// ---------------------------------------------------------------------------
// T4：P3 旋钮 + snapshotTtlMs 旋钮 + /api/config 真源一致
// ---------------------------------------------------------------------------
console.log("\n=== T4 P3 / snapshotTtlMs 旋钮 / /api/config ===");
{
  const mod = await import(pathToFileURL(AFTER_SRC).href + "?knob");
  const clamp = mod.replayConcurrencyFromConfig;
  record("after 导出 replayConcurrencyFromConfig", typeof clamp === "function", "");
  if (typeof clamp === "function") {
    const cases = [
      [undefined, 4], [null, 4], ["", 4], [0, 4], [-1, 4], [17, 4], [2.5, 4],
      ["abc", 4], [Infinity, 4], [NaN, 4], [true, 4], [{}, 4], [[], 4], [1, 1], [16, 16], ["8", 8], [8, 8],
    ];
    const bad = cases.filter(([v, want]) => clamp(v) !== want);
    record("非法 / 越界 config 安全回落到 4，合法值 1..16 生效", bad.length === 0,
      bad.length === 0 ? "共 " + cases.length + " 个边界用例全部通过" : JSON.stringify(bad));
  }
  const pkg = JSON.parse(fs.readFileSync(join(ROOT, "package.json"), "utf8"));
  const cases = [
    ["默认", {}, 4, 9000],
    ["合法 replayConcurrency=8", { replayConcurrency: 8 }, 8, 9000],
    ["非法 replayConcurrency=abc", { replayConcurrency: "abc" }, 4, 9000],
    ["snapshotTtlMs=0", { snapshotTtlMs: 0 }, 4, 0],
    ["snapshotTtlMs=16000", { snapshotTtlMs: 16000 }, 4, 16000],
    ["snapshotTtlMs=30000", { snapshotTtlMs: 30000 }, 4, 30000],
    ["snapshotTtlMs=-1（回落）", { snapshotTtlMs: -1 }, 4, 9000],
    ["snapshotTtlMs=abc（回落）", { snapshotTtlMs: "abc" }, 4, 9000],
  ];
  for (const [name, config, wantConcurrency, wantTtl] of cases) {
    const query = makeQuery({ paths: [] });
    const m = await mountFromFile(AFTER_SRC, query, config, "knob-" + name);
    try {
      const r = await call(m.route, "/api/config");
      const d = r.json.data;
      record(name + " → /api/config.replayConcurrency=" + wantConcurrency + " / snapshotTtlMs=" + wantTtl,
        d.replayConcurrency === wantConcurrency && d.snapshotTtlMs === wantTtl,
        "实际 replayConcurrency=" + d.replayConcurrency + " snapshotTtlMs=" + d.snapshotTtlMs);
      record(name + " → /api/config 版本/OS/兼容区间与 package.json 真源一致",
        d.plugin.version === pkg.version && JSON.stringify(d.compatibility.os) === JSON.stringify(pkg.os)
        && d.compatibility.dsh === pkg.dsh.compatibility.dsh,
        "version=" + d.plugin.version + " os=" + JSON.stringify(d.compatibility.os) + " dsh=" + d.compatibility.dsh);
    } finally { unmount(m); }
  }
  record("before 版本不含 replayConcurrencyFromConfig / snapshotTtlMsFromConfig（确认均为本轮新增）",
    BEFORE_SOURCE.indexOf("replayConcurrencyFromConfig") < 0
    && BEFORE_SOURCE.indexOf("snapshotTtlMsFromConfig") < 0, "");
  record("before 的 SNAPSHOT_TTL_MS 是 3000 常量（确认旋钮是新机制）",
    /const SNAPSHOT_TTL_MS = 3000;/.test(BEFORE_SOURCE), "");
}

// ---------------------------------------------------------------------------
// T6 补充：generatedAt 冻结与 Freshness 滞后
// ---------------------------------------------------------------------------
console.log("\n=== T6 generatedAt 冻结（① payload age；② UI 活时钟口径见报告 §9.4.1） ===");
{
  const d = windows["after-default"];
  const z = windows["after-ttl0"];
  record("after 默认的 snapshot 命中会让 generatedAt 冻结（Freshness 显示更久的『N 秒前』）",
    d.frozen > 0,
    "默认命中 " + d.frozen + " 轮，① payload age 最大 " + (d.maxPayloadAgeMs / 1000) + "s；属 UI 语义变化，非数据错误");
  record("snapshotTtlMs=0 可消除 generatedAt 冻结（旋钮对新鲜度的第二重收益）",
    z.frozen === 0, "ttl=0 命中 " + z.frozen + " 轮，① payload age 最大 " + (z.maxPayloadAgeMs / 1000) + "s");
}

// ---------------------------------------------------------------------------
// T7 验收条件（对照报告第 7 节「转 YES 最小条件」）
// ---------------------------------------------------------------------------
console.log("\n=== T7 验收条件（转 YES 最小条件逐条） ===");
{
  const beforeJson = join(ROOT, "tools", "perf-baseline", "baseline-before.json");
  const afterJson = join(ROOT, "tools", "perf-baseline", "baseline-after.json");
  if (fs.existsSync(beforeJson) && fs.existsSync(afterJson)) {
    const b = JSON.parse(fs.readFileSync(beforeJson, "utf8"));
    const a = JSON.parse(fs.readFileSync(afterJson, "utf8"));
    const fresh = a.sha256 === createHash("sha256").update(AFTER_BUF).digest("hex")
      && b.sha256 === createHash("sha256").update(BEFORE_BUF).digest("hex");
    record("基线 JSON 的源码 sha256 与当前探针测量对象一致（否则数字失效）", fresh,
      "before=" + b.sha256.slice(0, 12) + " / after=" + a.sha256.slice(0, 12));
    if (fresh) {
      for (const scope of ["all", "current"]) {
        const bs = b.scenarios[scope].summary, as = a.scenarios[scope].summary;
        record("【验收 C1】" + scope + " 静默轮询累计 CPU 低于 before", as.totalMs < bs.totalMs,
          "before=" + bs.totalMs + "ms / after=" + as.totalMs + "ms（" + ((as.totalMs / bs.totalMs - 1) * 100).toFixed(1) + "%）");
        record("【验收 C2】" + scope + " statSync 单次峰值低于 before", as.maxStatSync < bs.maxStatSync,
          "before=" + bs.maxStatSync + " / after=" + as.maxStatSync
          + "；此条 FAIL 代表优化目标（消除惊群尖峰）未达成");
        record("【验收 C4】" + scope + " 语义零漂移（rev/channelRev/truncated/maxSessions/payload bytes）",
          as.semanticDrift === 0 && a.scenarios[scope].shapes.payloadBytes === b.scenarios[scope].shapes.payloadBytes,
          "drift=" + as.semanticDrift + " / bytes " + b.scenarios[scope].shapes.payloadBytes + "→" + a.scenarios[scope].shapes.payloadBytes);
      }
      record("【验收 C1 补充】statSync 总量低于 before",
        a.scenarios.all.summary.totalStatSync < b.scenarios.all.summary.totalStatSync,
        "before=" + b.scenarios.all.summary.totalStatSync + " / after=" + a.scenarios.all.summary.totalStatSync);
    }
  } else {
    record("基线 JSON 存在（先跑 perf-baseline.mjs）", false, "缺少 baseline-before.json / baseline-after.json");
  }
}

// ---------------------------------------------------------------------------
console.log("\n=== 汇总 ===");
const failed = results.filter((r) => r.ok === false);
console.log(" 共 " + results.length + " 项断言，PASS " + (results.length - failed.length) + " / FAIL " + failed.length);
for (const r of failed) console.log("  FAIL: " + r.name + " — " + r.detail);
console.log(" 说明：带【验收】前缀的 FAIL 代表「优化目标/回归验收未达标」，不是探针 bug；");
console.log("       本探针刻意包含反向断言与行为断言，禁止把断言恒真化。\n");
