/**
 * Cache-decision regression.
 *
 * `replay()` reads a session log and folds it into a ledger; the decision "may I reuse the
 * cached ledger instead" is what keeps an 8 s poll from costing a full replay. It has three
 * independent reasons (exact stamp, TTL fallback, live replay floor) and the floor is the one
 * that is easy to break without noticing, so it is pinned here instead of being measured by
 * hand on a live host.
 */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createExistsCache } from "../lib/exists-cache.js";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { CACHE_GRAPH, ENGINE_FINGERPRINT, ENGINE_RULES, ENGINE_SOURCE_HASH, LEDGER_ENGINE, cacheGraphProblems, cachesInvalidatedBy, cleanObsoleteFiles, isLocalPath, ledgerReusable, normalizeRecords } from "../index.js";
import { categoryOf } from "../lib/ledger.js";

const NOW = 1_000_000;
// `isLocalPath()` is Windows semantics on purpose (drive-letter absolute path): the plugin is
// `os: ["win32"]` and a UNC share must never be stat'ed synchronously. On a POSIX runner the
// temp dir is /tmp/..., which is correctly "not a local Windows path" — so the positive stat
// assertions only hold on Windows. The Linux CI legs still assert the guard itself (unknown
// instead of a stat), the same convention tools/route-check.mjs uses for previewable fixtures.
const HOST_IS_WINDOWS = process.platform === "win32";
const hit = (extra = {}) => Object.assign({ at: NOW - 2000, live: true, ttl: 5000, stamp: "10:20" }, extra);

const cases = [];
function check(name, body) {
  cases.push([name, body]);
}

check("没有缓存条目时一定重放", () => {
  assert.equal(ledgerReusable(undefined, { live: true, stamp: "10:20", floor: 15000, now: NOW }), false);
});

check("无 stamp 时按 TTL 复用", () => {
  assert.equal(ledgerReusable(hit(), { live: true, stamp: null, floor: 0, now: NOW }), true);
  assert.equal(ledgerReusable(hit({ at: NOW - 9000 }), { live: true, stamp: null, floor: 0, now: NOW }), false);
});

check("TTL 复用要求 live 状态一致", () => {
  assert.equal(ledgerReusable(hit({ live: false }), { live: true, stamp: null, floor: 0, now: NOW }), false);
});

check("live 会话在重放下限内复用（即使 stamp 已变）", () => {
  assert.equal(ledgerReusable(hit(), { live: true, stamp: "10:99", floor: 15000, now: NOW }), true);
});

check("超过重放下限后重新重放", () => {
  assert.equal(ledgerReusable(hit({ at: NOW - 16000 }), { live: true, stamp: "10:99", floor: 15000, now: NOW }), false);
});

check("重放下限对非 live 会话无效", () => {
  assert.equal(ledgerReusable(hit({ live: false }), { live: false, stamp: "10:99", floor: 15000, now: NOW }), false);
});

check("floor=0 时下限不生效（force / timing 路径）", () => {
  assert.equal(ledgerReusable(hit(), { live: true, stamp: "10:99", floor: 0, now: NOW }), false);
});

check("磁盘恢复的条目 at=0 不会被误判为新鲜", () => {
  assert.equal(ledgerReusable(hit({ at: 0 }), { live: true, stamp: "10:99", floor: 15000, now: NOW }), false);
});

// --- cache invalidation on rule changes ------------------------------------
// A cached ledger carries the fingerprint of the rules that produced it. The 12-family
// classifier once shipped without any bump, so every cached table kept its old labels: 113 of
// 1760 live rows showed the wrong filter chip (".sql" under data, ".gitignore" under other).
check("引擎指纹随分类规则变化（写死的规则表仍与 lib/ledger.js 一致）", () => {
  // The fingerprint input is a literal copy of lib/ledger.js's tables; if someone edits the
  // classifier without updating this list, the two disagree and this fails.
  assert.match(ENGINE_FINGERPRINT, /^[0-9a-f]{12}$/);
  const EXPECTED = {
    "a.sql": "code", "a.md": "doc", "a.xlsx": "sheet", "a.exe": "binary",
    "a.diff": "data", "a.zst": "archive", ".gitignore": "config", "LICENSE": "doc",
    "Dockerfile": "config", "CMakeLists.txt": "config", "a.tar.gz": "archive",
    "noext": "other", "a.unknown": "other"
  };
  for (const [name, want] of Object.entries(EXPECTED)) {
    assert.equal(categoryOf(name), want, name + " 的分类必须与 ENGINE_RULES 里写的一致");
  }
});

check("指纹覆盖扫描规则，而不只是分类表", () => {
  // The gap this closes, measured: fixing the concatenation-blind `scanLiterals` in
  // lib/ledger.js left every cached ledger valid, so the 16 phantom rows it had produced
  // stayed on screen until `LEDGER_ENGINE` was bumped by hand. A rule edit that does not move
  // the fingerprint is exactly the "someone forgot to bump" incident again.
  // 规则源跨两个文件：ledger.js（分类/扫描表）与 path-dialect.js（跨平台路径规则）。
  // 两文件按固定顺序逐文件写入 相对路径 + 字节长度 + 内容，再取 sha1 前 12 位。
  // 这里独立按同样格式重算，任一文件内容或顺序变化都必须改变 ENGINE_SOURCE_HASH。
  const hash = createHash("sha1");
  for (const rel of ["./lib/ledger.js", "./lib/path-dialect.js"]) {
    const bytes = readFileSync(fileURLToPath(new URL("../" + rel, import.meta.url)));
    hash.update(rel).update(String(bytes.length)).update(bytes);
  }
  assert.equal(
    ENGINE_SOURCE_HASH,
    hash.digest("hex").slice(0, 12),
    "ENGINE_SOURCE_HASH 必须覆盖 lib/ledger.js 与 lib/path-dialect.js 两个规则源"
  );
  // The digest is composed in, not merely exported: a classifier edit that changed
  // ENGINE_RULES alone would still produce a different fingerprint than the source does.
  const recomposed = createHash("sha1")
    .update(String(LEDGER_ENGINE) + "\n" + ENGINE_RULES.join("\n") + "\n" + ENGINE_SOURCE_HASH)
    .digest("hex")
    .slice(0, 12);
  assert.equal(ENGINE_FINGERPRINT, recomposed, "指纹必须由引擎号 + 规则表 + 源码哈希共同决定");
});

// --- cache invalidation graph (O05) ---------------------------------------
// The review counted six caches cleared by hand at five sites, with two releases paying for a
// forgotten one. These assertions pin the graph invariant rather than a list of TTLs: a cache
// must be invalidated by every reason that invalidates anything it is derived from.
check("缓存失效图自洽：依赖闭包完整、无未知依赖", () => {
  assert.deepEqual(cacheGraphProblems(), [], "缓存失效图不自洽：" + cacheGraphProblems().join("; "));
  for (const name of Object.keys(CACHE_GRAPH)) {
    const entry = CACHE_GRAPH[name];
    assert.ok(typeof entry.medium === "string" && entry.medium !== "", name + " 必须声明落盘介质");
    assert.ok(Array.isArray(entry.derivedFrom), name + " 必须声明 derivedFrom");
    assert.ok(Array.isArray(entry.clearedBy), name + " 必须声明 clearedBy");
  }
});

check("缓存失效图：快照必须被它依赖的每一个原因清掉（0.5 / 0.6 两次事故的根因）", () => {
  // The specific failure mode: snapshot is built from ledgers + stats + titles, so a disk or
  // title change must drop it. It used to be cleared only by TTL, which is why "re-check
  // existence" showed the same stale exists value it had just asked to refresh.
  const snapshot = CACHE_GRAPH.snapshot;
  assert.ok(snapshot.derivedFrom.includes("exists"), "快照依赖 stat");
  assert.ok(snapshot.clearedBy.includes("disk"), "磁盘变化必须清快照");
  assert.ok(snapshot.clearedBy.includes("engine"), "引擎变化必须清快照");
  assert.ok(snapshot.clearedBy.includes("log"), "日志变化必须清快照");
  assert.ok(snapshot.clearedBy.includes("titles"), "标题变化必须清快照");
  // And the reverse direction is checked through the helper the code actually calls.
  assert.deepEqual(cachesInvalidatedBy("disk").sort(), ["exists", "snapshot"].sort());
  assert.ok(cachesInvalidatedBy("engine").includes("ledger"));
  assert.ok(cachesInvalidatedBy("engine").includes("snapshot"));
  assert.ok(cachesInvalidatedBy("engine").includes("uses"), "引擎变化必须清抽屉缓存");
  assert.deepEqual(cachesInvalidatedBy("unknown-reason"), [], "未知原因不误伤任何缓存");
});

check("缓存失效图：注册表缓存不随任何原因清空（一次枚举十几个 reg.exe）", () => {
  assert.deepEqual(CACHE_GRAPH.registry.clearedBy, [], "注册表在进程生命周期内不该被重读");
  assert.equal(CACHE_GRAPH.icons.clearedBy.includes("registry"), true, "关联程序变了要重抽图标");
});

// --- snapshot rev vs channel rev (P1-4 / P1-C of the 0.8.0 review) ---------
// An earlier 0.8.0 build folded the data channel into `rev`, which meant a single row becoming
// exact re-rendered the whole table — silently rewriting the performance argument the
// optimization review had accepted (0 DOM mutations across a 17 s poll). The two fingerprints are
// separate now, and the separation is what these assertions pin.
check("快照 rev 不含数据通道，通道有自己的指纹（保住轮询 0 重渲染的契约）", () => {
  const source = readFileSync(fileURLToPath(new URL("../index.js", import.meta.url)), "utf8");
  const revStart = source.indexOf("function snapshotRev(sessions)");
  const chanStart = source.indexOf("function channelRev(sessions)");
  assert.ok(revStart > 0, "snapshotRev must exist");
  assert.ok(chanStart > revStart, "channelRev must be declared next to snapshotRev");
  const revBody = source.slice(revStart, chanStart);
  assert.equal(/via/.test(revBody), false, "snapshotRev 不得再哈希 via（那会让通道变化触发整表重渲染）");
  const chanBody = source.slice(chanStart, chanStart + 900);
  assert.match(chanBody, /file\.via/, "channelRev 必须按行收集 via");
  assert.match(chanBody, /file\.path/, "channelRev 必须带路径，客户端才能只补受影响的行");
  // Both must reach the payload, or the client cannot tell the two apart.
  assert.match(source, /rev: snapshotRev\(sessions\)/, "payload 必须带 rev");
  assert.match(source, /channelRev: channelRev\(sessions\)/, "payload 必须带 channelRev");
});

check("客户端按 channelRev 只补通道变化，不改 rev", () => {
  // The data layer moved to `114-data.js` (O06 slice 7). Follow the code instead of grepping a
  // fixed file: the assertion is about the SHAPE of the skip rule, not about which file holds it —
  // and a checker that pins a path would silently pass once the code moved (or fail uselessly).
  const read = (rel) => readFileSync(fileURLToPath(new URL("../src/client/" + rel, import.meta.url)), "utf8");
  const dataLayer = read("114-data.js");
  assert.match(dataLayer, /channelRevRef/, "客户端必须有独立的 channelRev ref");
  assert.match(dataLayer, /channelUnchanged/, "静默轮询要比较 channelRev");
  // The critical shape: rev unchanged must NOT return before the channel check, or the badge
  // would freeze forever.
  const marker = "if (unchanged === true && settings.silent === true)";
  const at = dataLayer.indexOf(marker);
  assert.ok(at > 0, "静默轮询的跳过分支必须存在");
  const block = dataLayer.slice(at, at + 1600);
  assert.ok(block.indexOf("channelUnchanged") > 0, "rev 未变时仍要检查 channelRev，否则通道标记永远不更新");
  assert.equal(/revRef\.current\[target\] = payload\.channelRev/.test(dataLayer), false, "通道指纹不能写进 revRef");
  // ...and the frame must not have grown a second copy of the rule.
  const frame = read("120-frame-inner.js");
  assert.equal(/channelRevRef/.test(frame), false, "第二部分缓存逻辑不得回到 FrameInner");
});

check("网络路径不做同步 stat（一个死 UNC 路径曾把宿主事件循环冻 20 秒）", async () => {
  // Measured 2026-11-25 on the real machine: a row whose path was a "literal" guess at a network
  // share made statSync block for 20 049 ms — the full SMB timeout. Node is single-threaded, so the
  // panel's own HTTP server stalled with it (the "load all sessions" view looked hung; even
  // /api/config took >2 s mid-replay). Only drive-letter paths may be stat'ed.
  for (const local of ["C:\\a\\b.md", "E:\\x\\y.java", "D:/a/b.md", "c:\\lower\\case.txt"]) {
    assert.equal(isLocalPath(local), true, "must be treated as local: " + local);
  }
  for (const remote of ["\\\\server\\share\\x.md", "relative.md", "", "https://x/y.md", "//server/share/x.md"]) {
    assert.equal(isLocalPath(remote), false, "must NOT be stat'ed: " + remote);
  }
  // The guard is pointless if statOf ignores it.
  //
  // This used to be asserted by MATCHING THE SOURCE TEXT of index.js ("function statOf(",
  // "isLocalPath(path)", "exists: null"). String-matching a source file is a weak test: it
  // breaks when the code moves (which is exactly what happened when the cluster moved to
  // lib/exists-cache.js), and it passes even when the code does the wrong thing. So the rule
  // is now asserted as BEHAVIOUR: stat a real local file, stat a path that does not exist,
  // and stat a UNC path — the third must come back "unknown" WITHOUT touching the disk.
  const cache = createExistsCache({ ttlMs: 50 });
  const temp = mkdtempSync(join(tmpdir(), "doc-ledger-exists-"));
  try {
    const present = join(temp, "here.md");
    writeFileSync(present, "hello");
    const hit = cache.statOf(present);
    if (HOST_IS_WINDOWS) {
      assert.equal(isLocalPath(present), true, "Windows 上临时目录必须是本地路径");
      assert.equal(hit.exists, true, "存在的本地文件必须 exists=true");
      assert.equal(hit.bytes, 5, "存在的本地文件必须报出字节数");

      const missing = cache.statOf(join(temp, "gone.md"));
      assert.equal(missing.exists, false, "不存在的本地文件必须 exists=false");
      assert.equal(missing.bytes, null, "不存在的本地文件没有字节数");
    } else {
      assert.equal(isLocalPath(present), false, "POSIX 的 /tmp 路径不是 Windows 本地路径（isLocalPath 按平台语义）");
      assert.equal(hit.exists, null, "非本地路径的存在性必须是 unknown(null)");
      assert.equal(hit.bytes, null, "非本地路径没有字节数");
      assert.equal(cache.statOf(join(temp, "gone.md")).exists, null, "非本地路径一律 unknown(null)");
    }

    // The UNC guard: a remote path must never be stat_ed (it would block for the SMB timeout).
    const remote = cache.statOf("\\\\server\\share\\x.md");
    assert.equal(remote.exists, null, "网络路径的存在性必须是 unknown(null)，不能谎报为已删除");
    assert.equal(remote.bytes, null, "网络路径没有字节数");

    // TTL: a fresh verdict is reused, an expired one is not.
    const before = cache.statOf(present);
    const again = cache.statOf(present);
    assert.equal(before, again, "TTL 内必须复用同一个判定对象");
    await new Promise((resolve) => setTimeout(resolve, 80));
    const later = cache.statOf(present);
    assert.notEqual(later, before, "TTL 过期后必须重新判定");
    assert.equal(later.exists, hit.exists, "重新判定后结论不变");
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

check("存在性缓存的批量 LRU 淘汰：只淘汰一批，绝不清空整表", () => {
  const evicted = [];
  const cache = createExistsCache({ maxEntries: 10, onEvict: (path) => evicted.push(path) });
  for (let i = 0; i < 12; i += 1) cache.remember("C:\\p" + i, { at: Date.now(), exists: true, bytes: 1 });
  assert.ok(evicted.length > 0, "超过上限必须淘汰");
  // Batch eviction removes ONE tenth of the table, so the survivors must still be there.
  // A full wipe would leave 0 entries — that is the burst this rule exists to prevent (a
  // wiped table makes the next snapshot re-stat every path at once).
  assert.ok(cache.size() >= 9, "淘汰后必须仍保留大部分条目（批量淘汰只淘汰约一成），实际 " + cache.size());
  assert.ok(cache.size() <= 10, "淘汰后仍不得超过上限，实际 " + cache.size());
  assert.ok(evicted.length <= 3, "淘汰量必须是一小批（最多约一成），实际淘汰 " + evicted.length + " 条");
});

// --- obsolete-file cleanup -------------------------------------------------
// The snapshot cache was replaced by per-session ledgers; leaving the old file in ~/.dsh
// forever is pure garbage, so startup removes it. Tested against a temp dir.
check("启动清理删掉废弃的 snapshot 缓存，保留仍在用的文件", () => {
  const dir = mkdtempSync(join(tmpdir(), "doc-ledger-clean-"));
  try {
    writeFileSync(join(dir, "doc-ledger-snapshot.json.gz"), "old");
    writeFileSync(join(dir, "doc-ledger-titles.json"), "keep me");
    writeFileSync(join(dir, "doc-ledger-ledgers.json.gz"), "keep me too");
    const gone = cleanObsoleteFiles(dir);
    assert.deepEqual(gone, ["doc-ledger-snapshot.json.gz"]);
    assert.equal(existsSync(join(dir, "doc-ledger-snapshot.json.gz")), false, "the dead file is gone");
    assert.equal(existsSync(join(dir, "doc-ledger-titles.json")), true, "a live cache is untouched");
    assert.equal(existsSync(join(dir, "doc-ledger-ledgers.json.gz")), true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

check("没有废弃文件时清理是无操作，不抛", () => {
  const dir = mkdtempSync(join(tmpdir(), "doc-ledger-clean2-"));
  try {
    assert.deepEqual(cleanObsoleteFiles(dir), []);
    // A missing directory must also be harmless.
    assert.deepEqual(cleanObsoleteFiles(join(dir, "nope")), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

check("开一个不在首页切片里的会话能找到", () => {
  // 真实缺陷：会话在 listSessions() 里排第 35 位，默认 limit 是 40，但它前面有 6 个
  // 空会话被丢弃，于是它被挤出了切片——单独打开时面板报「本会话还没有文档记录」，
  // 而同一个会话在「全部会话」里列出 15 个文件。
  //
  // 修法：scope=current 先从**全量**列表里挑出目标会话，再对结果分页；
  // 分页只对「全部会话」有意义。
  const listed = Array.from({ length: 63 }, (_, i) => ({ header: { id: "session-" + i, createdAt: 1000 - i } }));
  const target = "session-34";
  // normalizeRecords(listed, 0) must keep everything, so the pick can see record 35.
  const all = normalizeRecords(listed, 0);
  assert.equal(all.length, 63, "a non-positive limit means every record");
  const picked = all.filter((r) => r.id === target);
  assert.equal(picked.length, 1, "the requested session must survive the pick");
  // And the page slice still works for the all-sessions view.
  assert.equal(normalizeRecords(listed, 40).length, 40, "a positive limit still pages");
});

for (const [name, body] of cases) {
  body();
  console.log("  · " + name);
}
console.log("ok - " + cases.length + " cache checks");
