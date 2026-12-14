/**
 * Runtime-performance invariants (2026-11-30 optimisation pass, second round).
 *
 * The final shape of this pass is deliberately smaller than the first draft:
 *   - A2: the snapshot cache is valid for `SNAPSHOT_TTL_MS` (a config knob) AND a data version.
 *   - A3: the per-path jittered stat TTL measured zero (in fact negative) benefit and was ROLLED
 *     BACK. What remains is the shared 20 s stat TTL plus batch LRU eviction.
 *   - A4: derived statistics stay memoised with the right dependency array.
 *   - P3: both runtime knobs keep their defaults and are reported by /api/config.
 *
 * These are structural properties of the source, not things a pure-function test of
 * `countDeleted` can see. Note that the old "2 051 paths must spread across >1 000 deadlines"
 * assertion was DELETED along with the jitter, not weakened into a tautology.
 *
 * No dependencies, no server, no browser.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createExistsCache, EXISTS_TTL_MS } from "../lib/exists-cache.js";
import { CACHE_GRAPH, cachesInvalidatedBy, maxSessionsFromConfig, replayConcurrencyFromConfig, sessionListReusable, snapshotTtlMsFromConfig } from "../index.js";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (rel) => readFileSync(join(root, rel), "utf8");

/**
 * Strip JS comments so structural regexes only ever test executable code, never prose.
 * Removes block comments and whole-line `//` comments; inline code and string literals are
 * left untouched, so a real `existsCache.clear();` statement always survives the strip.
 * The two runtime slices inspected below contain only whole-line comments (the forbidden
 * call at index.js:814 is documented in one of them), which is exactly what this handles.
 */
function codeOnly(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

const cases = [];
function check(name, body) {
  cases.push([name, body]);
}

// --- A3: uniform stat TTL + bounded batch LRU; jitter and Round-2 machinery gone ---------------
//
// The stat-verdict cluster moved from index.js into lib/exists-cache.js. This check used to
// assert the rules by MATCHING index.js source text ("const EXISTS_TTL_MS = 20 * 1000;",
// "function statOf(", "isLocalPath(path)"). Source matching is a weak instrument: it breaks
// whenever the code moves — which is exactly what happened — and it passes even when the code
// behaves wrongly. So the rules are now asserted where they can be asserted properly: as
// BEHAVIOUR against the module, plus a source check only for the "dead machinery must not
// come back" part (which is genuinely about the absence of text).
check("A3 统一 20 s stat TTL + 批量 LRU，抖动与 v2 复杂机制已回退", () => {
  // --- the dead machinery must stay gone (an absence check: source matching is right here) ---
  const source = read("index.js");
  const moduleSource = read("lib/exists-cache.js");
  for (const dead of [
    /const EXISTS_TTL_JITTER_MS/,
    /export function existsTtlFor/,
    /function refreshExpiredExists\(/,
    /refreshExpiredExists\(Date\.now\(\)\)/,
    /let existsEpoch/,
    /existsEpoch \+= 1/
  ]) {
    assert.equal(dead.test(source), false, "抖动 / 第二轮机制已回退，不得残留：" + dead);
    assert.equal(dead.test(moduleSource), false, "抖动 / 第二轮机制已回退，不得残留在 lib/exists-cache.js：" + dead);
  }

  // --- the live rules, asserted as behaviour ---
  const cache = createExistsCache();

  // One shared TTL: the module's constant is the single source, and index.js must not carry a
  // second copy of it (two copies is the "同一事实多份拷贝" failure this repo keeps hitting).
  assert.equal(EXISTS_TTL_MS, 20 * 1000, "stat 判定必须共享一个 20 s TTL");
  assert.equal(/const EXISTS_TTL_MS\s*=/.test(source), false,
    "index.js 不得再声明第二份 EXISTS_TTL_MS（真源在 lib/exists-cache.js）");
  assert.equal(/const EXISTS_CACHE_MAX\s*=/.test(source), false,
    "index.js 不得再声明第二份 EXISTS_CACHE_MAX（真源在 lib/exists-cache.js）");

  // The TTL comparison is a single shared deadline, not a per-entry one.
  assert.match(moduleSource, /now - hit\.at < ttlMs/, "命中必须比较共享 TTL，不得有逐条目 deadline");
  assert.equal(/hit\.ttl|ttl: ttl|existsTtlFor/.test(moduleSource), false, "不得残留逐路径 TTL 字段");

  // The UNC guard: a remote path must come back "unknown", and must never be stat_ed.
  const remote = cache.statOf("\\\\server\\share\\x.md");
  assert.equal(remote.exists, null, "网络路径必须返回 exists: null（不得谎报已删除）");

  // Batch LRU eviction: one batch, never a whole-table wipe.
  const evicted = [];
  const small = createExistsCache({ maxEntries: 10, onEvict: (path) => evicted.push(path) });
  for (let i = 0; i < 12; i += 1) small.remember("C:\\p" + i, { at: Date.now(), exists: true, bytes: 1 });
  assert.ok(evicted.length > 0, "容量满时必须走 LRU 批量淘汰");
  assert.ok(small.size() >= 9, "批量淘汰只淘汰约一成，不得整表清空（实际剩 " + small.size() + " 条）");
  // Scope the "no whole-table wipe" rule to the EVICTION path only: the module also exposes a
  // public clear() (used by invalidate("disk")), and that is legitimate.
  const rememberStart = moduleSource.indexOf("function remember(");
  const rememberCode = codeOnly(moduleSource.slice(rememberStart, moduleSource.indexOf("function statOf(", rememberStart)));
  assert.match(rememberCode, /while \(cache\.size > target\)/,
    "必须按 Map 顺序批量淘汰最旧一批，而不是一次清一个或整表清空");
  assert.equal(/cache\.clear\(\)/.test(rememberCode), false, "自动容量淘汰不得整表 clear");
});

// --- A4: derived statistics are memoised with the right dependencies -------------------------
check("A4 派生统计 memo 依赖不回退（sessions / filterSig / favourites 必在）", () => {
  const frame = read("src/client/120-frame-inner.js");
  const start = frame.indexOf("var stats = react.useMemo(");
  assert.ok(start > 0, "byCategory / visible / countDeleted / countInferred / favouriteCount 必须收进 useMemo");
  const end = frame.indexOf("var summary = stats.summary;", start);
  assert.ok(end > start, "memo 的结果必须交给后续渲染使用");
  const block = frame.slice(start, end);
  for (const marker of [
    "byCategory[key] = (byCategory[key] || 0) + 1",
    "countDeleted(sessions, conditions)",
    "countInferred(sessions, conditions)",
    "favouriteCount += 1",
    "visible.deleted = countDeleted"
  ]) {
    assert.ok(block.includes(marker), "统计必须留在 memo 内：" + marker);
  }
  // Dependency array: sessions (stable via the view memo), filterSig, conditions and every
  // value favouriteBase reads. `favourites` matters because filterSignature does NOT hash it.
  const deps = block.match(/\}, \[([^\]]+)\]\);\s*$/m);
  assert.ok(deps !== null, "必须显式声明依赖数组");
  for (const name of ["sessions", "filterSig", "conditions", "favourites", "query", "typeSet", "extSet", "deletedOnly", "inferredOnly"]) {
    assert.ok(new RegExp("\\b" + name + "\\b").test(deps[1]), "依赖数组缺少 " + name);
  }
  assert.equal(/\bpassesFilters\b/.test(deps[1]), false,
    "passesFilters 是每次渲染新建的闭包，列入依赖会让 memo 永不命中");
  // The view memo is what makes `sessions` referentially stable in the first place.
  assert.match(frame, /var view = react\.useMemo\(/, "sessions 必须先经 view memo 稳定化");
  // Chip and rows must keep using the same predicate; favouriteBase excludes its OWN term.
  const favouriteLine = block.match(/var favouriteBase = filterConditions\(\{[^\n]+\}\);/);
  assert.ok(favouriteLine !== null, "favouriteBase 必须保持一行（结构守卫）");
  assert.equal(/favouriteOnly/.test(favouriteLine[0]), false, "favouriteBase 必须排除自身 term");
  assert.match(favouriteLine[0], /favourites: favourites/, "favouriteBase 必须带上收藏集合");
  assert.equal(/^\s*query:\s*query\b/m.test(frame), false, "不得出现裸 query: query 行（client-core-check 结构守卫）");
  assert.match(frame, /conditions:\s*conditions\b/, "cardProps 仍把同一份 conditions 交给卡片");
});

// --- P3: both knobs keep their defaults, are clamped and reported ---------------------------
check("P3 并发旋钮默认 4、钳制 1..16，且 /api/config 回报两个生效值", () => {
  assert.equal(replayConcurrencyFromConfig(undefined), 4, "缺省仍是 4");
  assert.equal(replayConcurrencyFromConfig(null), 4);
  assert.equal(replayConcurrencyFromConfig(""), 4);
  assert.equal(replayConcurrencyFromConfig("abc"), 4, "非法值回落 4");
  assert.equal(replayConcurrencyFromConfig(0), 4, "下界之外回落 4");
  assert.equal(replayConcurrencyFromConfig(17), 4, "上界之外回落 4");
  assert.equal(replayConcurrencyFromConfig(2.5), 4, "非整数回落 4");
  assert.equal(replayConcurrencyFromConfig(true), 4, "布尔回落 4");
  for (let value = 1; value <= 16; value += 1) {
    assert.equal(replayConcurrencyFromConfig(value), value, "合法整数 " + value + " 必须生效");
    assert.equal(replayConcurrencyFromConfig(String(value)), value, "字符串 " + value + " 必须生效");
  }
  const source = read("index.js");
  assert.match(source, /const REPLAY_CONCURRENCY = replayConcurrencyFromConfig\(config\.replayConcurrency\);/,
    "并发必须来自 config，默认不得擅自调大");
  assert.match(source, /mapPool\(wanted, REPLAY_CONCURRENCY,/, "mapPool 仍使用生效值");
  assert.match(source, /replayConcurrency: REPLAY_CONCURRENCY,/, "/api/config 必须回报生效并发值");
  assert.match(source, /const HOST_CAPABILITIES = \[/, "能力探测表结构保持不变");
});

// --- P3b: maxSessions is clamped like the other two knobs -------------------
check("P3b 页大小旋钮钳制 1..300、缺省 40，0 / -5 / NaN / 10000 不得静默清空或绕过上限", () => {
  // The 2026-12-04 QA report measured this knob as the odd one out: the other two are pure
  // clamped functions pinned here, while `maxSessions` was a bare `Number(config.maxSessions ?? 40)`
  // — so 0 looked like an empty ledger, -5 gave 88 of 93 sessions (`slice(0, -5)`), NaN silently
  // emptied the panel and 10000 "showed everything" by bypassing the 300 cap.
  assert.equal(maxSessionsFromConfig(undefined), 40, "缺省仍是 40");
  assert.equal(maxSessionsFromConfig(null), 40);
  assert.equal(maxSessionsFromConfig(""), 40);
  assert.equal(maxSessionsFromConfig("abc"), 40, "非法字符串回落 40");
  for (const bad of [0, -5, -1, 301, 10000, NaN, Infinity, 2.5, true, false, {}, []]) {
    assert.equal(maxSessionsFromConfig(bad), 40, "非法 / 越界值必须回落 40：" + String(bad));
  }
  for (const good of [1, 5, 40, 93, 300]) {
    assert.equal(maxSessionsFromConfig(good), good, "合法值必须生效：" + good);
    assert.equal(maxSessionsFromConfig(String(good)), good, "字符串形式必须生效：" + good);
  }
  const source = read("index.js");
  assert.match(source, /const maxSessions = maxSessionsFromConfig\(config\.maxSessions\);/,
    "生效页大小必须来自钳制函数，不能是裸 Number(...)");
  assert.match(source, /maxSessions: limit,/, "payload 仍回报生效页大小");
  assert.match(source, /maxSessions,$/m, "/api/config 必须回报生效页大小");
  // Inspect CODE ONLY: the doc comment above the clamp deliberately quotes the old bare call.
  assert.equal(/Number\(config\.maxSessions/.test(codeOnly(source)), false, "不得退回裸 Number(config.maxSessions)");
});

// --- §4.1: the session listing is shared, and scope=current does not read it -----------------
check("§4.1 会话列表复用窗口 + scope=current 短路（listSessions 曾是单会话请求的 98%）", () => {
  // QA measured /api/all?scope=current at 346 ms of which listSessions() was 339 ms — for a
  // request that only asks about ONE session. Two separate reductions, both pinned here:
  //   1. the listing is shared for SESSION_LIST_TTL_MS across requests (a panel polls every 8 s);
  //   2. scope=current with a known id synthesizes its record from the log index and never walks
  //      the session directory at all (the behavioural half lives in route-check, where a fake
  //      host can count the calls).
  const NOW = 1_700_000_000_000;
  assert.equal(sessionListReusable({ at: NOW, listed: [] }, NOW), true, "刚写入的列表必须可复用");
  assert.equal(sessionListReusable({ at: NOW - 4999, listed: [{ id: "a" }] }, NOW), true, "窗口内可复用");
  assert.equal(sessionListReusable({ at: NOW - 5000, listed: [] }, NOW), false, "窗口边界必须过期（5 s）");
  assert.equal(sessionListReusable({ at: NOW - 60000, listed: [] }, NOW), false, "远超窗口必须过期");
  assert.equal(sessionListReusable(undefined, NOW), false, "没有缓存条目不得命中");
  assert.equal(sessionListReusable(null, NOW), false);
  assert.equal(sessionListReusable({ at: NOW }, NOW), false, "条目里没有 listed 数组不得命中");
  assert.equal(sessionListReusable({ at: NOW, listed: null }, NOW), false);
  assert.equal(sessionListReusable({ at: NaN, listed: [] }, NOW), false, "坏时间戳不得命中");
  assert.equal(sessionListReusable({ at: NOW, listed: [] }, NaN), false, "坏时钟不得命中");
  // A clock that went backwards must read as "unknown", not as "infinitely fresh".
  assert.equal(sessionListReusable({ at: NOW + 10000, listed: [] }, NOW), false, "未来时间戳不得命中");
  // Explicit ttl overrides stay bounded by the default when invalid.
  assert.equal(sessionListReusable({ at: NOW - 100, listed: [] }, NOW, 1000), true);
  assert.equal(sessionListReusable({ at: NOW - 2000, listed: [] }, NOW, 1000), false);
  assert.equal(sessionListReusable({ at: NOW - 100, listed: [] }, NOW, 0), true, "非法 ttl 回落默认窗口");

  const source = read("index.js");
  assert.match(source, /const SESSION_LIST_TTL_MS = \d+;/, "必须声明复用窗口常量");
  assert.match(source, /async function listSessionsShared\(query, bypass\)/, "必须存在共享的列表访问器");
  assert.match(source, /function recordForCurrent\(preferredId, logs\)/, "必须存在 scope=current 的短路构造器");
  assert.match(source, /scope === "current" && preferred\) \{\s*\n\s*const record = recordForCurrent/,
    "scope=current 必须在调用 listSessions 之前尝试短路");
  // The short path must never be able to invent a session: without a log and without a cache it
  // returns null so the caller falls back to the listing.
  const at = source.indexOf("function recordForCurrent(");
  assert.ok(at > 0, "recordForCurrent 必须存在");
  const body = codeOnly(source.slice(at, source.indexOf("async function snapshot(", at)));
  assert.match(body, /if \(!hasLog && cached === undefined\) return null;/, "未知 id 必须回落到列表");
  assert.match(body, /logs === null \|\| logs === undefined/, "日志索引不可用时必须回落到列表");
  // The listing cache is a declared cache with a real invalidation reason, not a bare variable.
  assert.ok(CACHE_GRAPH.sessions !== undefined, "列表缓存必须进 CACHE_GRAPH");
  assert.ok(CACHE_GRAPH.sessions.clearedBy.includes("log"), "日志变化必须清列表缓存");
  assert.ok(cachesInvalidatedBy("log").includes("sessions"), "invalidate(\"log\") 必须清 sessions");
});

// --- §4.3: the response body is encoded once per payload --------------------------------
check("§4.3 响应体只编码一次（快照命中不再重复 stringify + gzip）", () => {
  // The 8 s silent poll is served from snapshotCache, and the hit was documented as "free" — but
  // producing the response still re-serialized ~1.4 MB (4.3 ms) and re-gzipped it (4.0 ms) on every
  // hit. The body is now memoised in a WeakMap keyed on the payload object, so a hit finds it and a
  // fresh fold (new object) misses cleanly. Encoding is part of the key: a gzip body must never go
  // to a client that did not ask for it.
  const source = read("index.js");
  assert.match(source, /const bodyCache = new WeakMap\(\);/, "必须用 WeakMap 缓存序列化结果");
  const at = source.indexOf("function sendJson(");
  assert.ok(at > 0, "sendJson 必须存在");
  const body = codeOnly(source.slice(at, source.indexOf("const SNAPSHOT_CACHE_MAX", at)));
  assert.match(body, /bodyCache\.get\(cacheKey\)/, "命中必须先查缓存");
  assert.match(body, /bodyCache\.set\(cacheKey, \{ plain, gzip \}\)/, "未命中才编码并写回缓存");
  assert.match(body, /cached\.plain/, "命中必须复用已序列化的明文");
  assert.match(body, /cached\.gzip/, "命中必须复用已压缩的 gzip");
  // The gzip body may only be used when the client asked for it.
  assert.match(body, /wantsGzip/, "必须按 accept-encoding 选择编码");
  assert.match(body, /accept-encoding/, "必须读取 accept-encoding");
  // /api/all opts in by passing its payload as the key.
  assert.match(source, /sendJson\(res, 200, \{ ok: true, data \}, undefined, data\);/, "/api/all 必须把 payload 作为缓存键");
});

// --- §4.2: the row payload carries only what the client cannot derive ----------------------
check("§4.2 行载荷不再下发 name / rel / sessionId（客户端可派生），category 必须保留", () => {
  // Measured on the real ledger (83 sessions / 3 167 rows / 1 559 457 B): dropping the three
  // derivable fields took 38.8% off the raw body and 28.5% off the gzipped one.
  const source = read("index.js");
  const at = source.indexOf("function slimFile(");
  assert.ok(at > 0, "slimFile 必须存在");
  const body = codeOnly(source.slice(at, source.indexOf("export function ledgerReusable", at)));
  for (const gone of ["name:", "rel:", "sessionId:"]) {
    assert.equal(new RegExp("^\\s*" + gone).test(body), false, "slimFile 不得再下发 " + gone.replace(":", ""));
  }
  // category comes from a ~200-entry classifier table; a client-side copy would be a second source
  // of truth for exactly what the type chip filters.
  assert.match(body, /^\s*category: file\.category,/m, "category 必须保留在载荷里");
  // The rows must still be trimmed of `uses` (the 30% that nothing renders).
  assert.equal(/uses:/.test(body), false, "slimFile 不得下发 uses");
  // The client has to re-derive the three fields, or rows would render blank.
  const core = read("src/client/80-core.js");
  assert.match(core, /function hydrateSessions\(sessions\)/, "客户端必须存在 hydrateSessions");
  for (const field of ["row.name", "row.rel", "row.sessionId"]) {
    assert.ok(core.includes(field), "hydrateSessions 必须补齐 " + field);
  }
  // And the view memo must run it, or the hydration would exist but never happen.
  const frame = read("src/client/120-frame-inner.js");
  assert.match(frame, /hydrateSessions\(Array\.isArray\(sourcePayload\.sessions\)/, "view memo 必须调用 hydrateSessions");
});

check("切 tab 数据快照固定为 current + all 两份，不克隆大 payload", () => {
  const source = read("src/client/114-data.js");
  assert.match(source, /var LEDGER_VIEW_MEMORY = \{ current: null, all: null \}/,
    "客户端数据快照必须是固定两份，不能按会话无限增长");
  assert.match(source, /payload: payload/, "快照必须保存响应对象引用");
  assert.equal(/structuredClone\s*\(|JSON\.parse\s*\(\s*JSON\.stringify/.test(source), false,
    "切换 tab 的热路径不得复制整份 ledger payload");
});

for (const [name, body] of cases) {
  body();
  console.log("  · " + name);
}
console.log("ok - " + cases.length + " perf checks");
