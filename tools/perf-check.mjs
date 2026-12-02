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
import { CACHE_GRAPH, cachesInvalidatedBy, replayConcurrencyFromConfig, snapshotTtlMsFromConfig } from "../index.js";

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
check("A3 统一 20 s stat TTL + 批量 LRU，抖动与 v2 复杂机制已回退", () => {
  const source = read("index.js");
  assert.match(source, /const EXISTS_TTL_MS = 20 \* 1000;/, "stat 判定必须共享一个 20 s TTL");
  for (const dead of [
    /const EXISTS_TTL_JITTER_MS/,
    /export function existsTtlFor/,
    /function refreshExpiredExists\(/,
    /refreshExpiredExists\(Date\.now\(\)\)/,
    /let existsEpoch/,
    /existsEpoch \+= 1/
  ]) {
    assert.equal(dead.test(source), false, "抖动 / 第二轮机制已回退，不得残留：" + dead);
  }
  // Deliberately NO "2 051 spread" assertion: the mechanism it pinned no longer exists.
  const at = source.indexOf("function statOf(");
  assert.ok(at > 0, "index.js 必须保留 statOf");
  // Inspect CODE ONLY: a raw substring test also matches prose in comments. Both "no
  // whole-table wipe" guards below use the same helper, so the two stay consistent.
  const statOf = codeOnly(source.slice(at, source.indexOf("async function replay(", at)));
  assert.match(statOf, /now - hit\.at < EXISTS_TTL_MS/, "命中必须比较共享 TTL，不得有逐条目 deadline");
  assert.equal(/hit\.ttl|ttl: ttl|existsTtlFor/.test(statOf), false, "statOf 不得残留逐路径 TTL 字段");
  assert.ok(statOf.indexOf("isLocalPath(path)") > 0, "statOf 必须先判 isLocalPath 再 statSync");
  assert.ok(statOf.indexOf("exists: null") > 0, "网络路径必须返回 exists: null（不得谎报已删除）");
  assert.equal(/existsCache\.clear\(\)/.test(statOf), false, "自动容量淘汰不得整表 clear");
  // Batch LRU eviction is a guard INDEPENDENT of the rolled-back jitter: it must stay covered.
  const rememberAt = source.indexOf("function rememberExists(");
  assert.ok(rememberAt > 0, "容量满时必须走 LRU 批量淘汰（rememberExists 必须存在）");
  // rememberExists deliberately DOCUMENTS the forbidden call ("never `existsCache.clear()`")
  // in a comment, so its slice must be inspected as CODE ONLY too — same helper as statOf.
  const rememberBody = source.slice(rememberAt, source.indexOf("function statOf(", rememberAt));
  const rememberCode = codeOnly(rememberBody);
  assert.match(rememberCode, /while \(existsCache\.size > target\)/,
    "必须按 Map 顺序批量淘汰最旧一批，而不是一次清一个或整表清空");
  assert.equal(/existsCache\.clear\(\)/.test(rememberCode), false,
    "容量淘汰路径里不得出现 existsCache.clear()（那正是 stat 惊群）");
  // The deliberate force=1 clear lives in invalidate(), which must still wipe both caches.
  assert.equal(/if \(name === "exists"\) \{ existsCache\.clear\(\)/.test(source), true,
    "force/timing 的 invalidate('disk') 仍需显式清 existsCache");
  assert.equal(/if \(name === "snapshot"\) \{ snapshotCache\.clear\(\)/.test(source), true,
    "invalidate 仍需清 snapshotCache");
});

// --- A2: snapshot TTL knob + TTL & data version, rev / channelRev untouched -------------------
check("A2 快照 TTL 旋钮（缺省 9 000、0..30 000）+ 数据版本，rev / channelRev 契约不变", () => {
  const source = read("index.js");
  // The knob: default still 9 000; invalid AND out-of-range values fall back rather than clamp
  // into a surprising "cache disabled" or "stale for 30 s" state.
  assert.match(source, /const SNAPSHOT_TTL_DEFAULT_MS = 9000;/, "缺省必须是 9 000");
  assert.match(source, /const SNAPSHOT_TTL_MAX_MS = 30 \* 1000;/, "上界必须是 30 000");
  for (const bad of [undefined, null, "", "abc", NaN, Infinity, true, false, {}, [], 2.5, -1, 30001]) {
    assert.equal(snapshotTtlMsFromConfig(bad), 9000, "非法 / 越界值必须回落 9 000：" + String(bad));
  }
  for (const good of [0, 1, 1000, 8000, 9000, 16000, 30000]) {
    assert.equal(snapshotTtlMsFromConfig(good), good, "合法值必须生效：" + good);
    assert.equal(snapshotTtlMsFromConfig(String(good)), good, "字符串形式必须生效：" + good);
  }
  assert.match(source, /const SNAPSHOT_TTL_MS = snapshotTtlMsFromConfig\(config\.snapshotTtlMs\);/,
    "生效 TTL 必须来自 config（默认不得擅自改变）");
  assert.match(source, /snapshotTtlMs: SNAPSHOT_TTL_MS,/, "/api/config 必须回报生效 TTL");

  // A longer TTL is only safe because the payload is also tied to a data version.
  assert.match(source, /function snapshotVersion\(\)/, "必须存在数据版本函数");
  assert.match(source, /return ledgerEpoch \+ ":" \+ titleVersion;/,
    "版本必须由 ledgerEpoch（重放）与 titleVersion（改名）组成");
  assert.equal(/return ledgerEpoch \+ ":" \+ titleVersion \+ ":"/.test(source), false,
    "不得再叠加磁盘版本信号（第二轮实测为净回退，已按规格撤掉）");
  assert.match(source, /hit\.version === snapshotVersion\(\) && Date\.now\(\) - hit\.at < SNAPSHOT_TTL_MS/,
    "静默轮询命中必须同时满足版本一致与 TTL 未过期");
  assert.match(source, /entry\.version !== version/, "旧版本的缓存条目必须被清除");
  assert.match(source, /if \(changed === true\) titleVersion \+= 1;/, "标题真的变化才推进版本");
  assert.match(source, /data = hit\.payload;/, "命中时直接返回缓存 payload，不重算 rev");
  // invalidate() and CACHE_GRAPH must still clear the snapshot for every reason it depends on.
  assert.ok(CACHE_GRAPH.snapshot.derivedFrom.includes("exists"), "快照仍依赖 exists");
  for (const reason of ["disk", "engine", "log", "titles"]) {
    assert.ok(cachesInvalidatedBy(reason).includes("snapshot"), reason + " 必须清快照");
  }
  // rev / channelRev semantics and the client's revision-skip rule are untouched.
  assert.match(source, /rev: snapshotRev\(sessions\)/, "payload 仍带 rev");
  assert.match(source, /channelRev: channelRev\(sessions\)/, "payload 仍带 channelRev");
  const revBody = source.slice(source.indexOf("function snapshotRev(sessions)"),
    source.indexOf("function channelRev(sessions)"));
  assert.equal(/via/.test(revBody), false, "snapshotRev 不得哈希 via");
  const data = read("src/client/114-data.js");
  assert.match(data, /payload\.rev === revRef\.current\[target\]/, "客户端 rev 跳过逻辑不得被绕过");
  assert.match(data, /setInterval\(function \(\) \{[\s\S]*?\}, 8000\)/, "静默轮询周期仍是 8 s");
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

for (const [name, body] of cases) {
  body();
  console.log("  · " + name);
}
console.log("ok - " + cases.length + " perf checks");
