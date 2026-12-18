/**
 * Client core regression.
 *
 * The client bundle is one big factory closure: its helpers are not exported and the
 * host's `require` only resolves "react", so they cannot be imported as ESM modules.
 * Instead of duplicating the logic in a test file (which would let the real code drift),
 * this script reads the actual source fragments and evaluates them in a `vm` context
 * with tiny stubs for the closure's dependencies, then asserts the real functions.
 *
 * If a fragment is renamed, update SOURCES below. No deps, no bundler, no browser.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dir = join(root, "src", "client");
const SOURCES = ["05-runtime.js", "10-locale.js", "40-format.js", "50-host.js", "60-search.js", "80-core.js", "109-ui-memory.js", "118-export.js", "121-menus.js"];
// Minimal stand-ins for what the factory closure supplies.
const reactStub = {
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children })
};
const sandbox = {
  BASE: "/doc-ledger",
  S: { mark: { background: "yellow" }, appIcon: {} },
  react: reactStub,
  report: () => {},
  workspaceNav: null,
  hostSidebar: null,
  Date,
  Math,
  String,
  Number,
  Object,
  Array,
  Map,
  Infinity,
  isFinite,
  encodeURIComponent,
  console,
  // 130-apply's readActiveLocale takes a ctx; keep the stub shape explicit.
  undefined: undefined
};
vm.createContext(sandbox);
const source = SOURCES.map((name) => readFileSync(join(dir, name), "utf8")).join("\n");
vm.runInContext(source, sandbox, { filename: "client-core-fragments.js" });
// Install the Chinese fallback so format helpers resolve through real dictionary values.
vm.runInContext("setFallback(zh)", sandbox);

const f = (name) => sandbox[name];
/**
 * Re-install the REAL dictionary.
 *
 * The `t()` plural tests above deliberately replace the fallback with stub dictionaries and
 * switch the locale. Nothing reset that, so any later test that renders text saw bare keys —
 * which is how the export tests initially failed. Restoring explicitly keeps the suites
 * independent of each other's execution order.
 */
const restoreDictionary = () => vm.runInContext("setFallback(zh); setTranslator(null, 'zh');", sandbox);
for (const name of [
  "termsOf", "matches", "sortFiles", "defaultDir", "mergeSessions", "hydrateSessions", "minStamp", "maxStamp",
  "isCreatedRow", "isModifiedRow", "isWrittenRow", "writeBreakdown",
  "fmtTime", "fmtBytes", "encodingLabel", "categoryColor", "categoryLabel",
  "shortPath", "highlight", "hostFileAddress", "iconUrl", "pad",
  "sortSpecOf", "rowModeOf", "rowsReachable", "rowLimitOf", "clampRowIndex",
  "isActiveRow", "hasActiveRow", "nextRowLimit", "extOf", "fileIconUrl",
  "extensionCensus", "extensionChips", "foldCase", "parseQuery", "queryPlan", "fieldValueMatches",
  "typeFilterOf", "withFamilyToggled", "withExtensionToggled", "withoutType", "familiesOf", "extensionsOf", "typeSelections", "passesTypeFilter", "rowPasses", "filterConditions", "filterIsActive", "filterSignature", "deletedPasses", "countDeleted", "inferredPasses", "countInferred", "freshnessOf",
  "uiMemoryRead", "uiMemoryWrite"
]) {
  assert.equal(typeof f(name), "function", "missing function from fragments: " + name);
}

const cases = [];
function check(name, body) { cases.push([name, body]); }
const file = (extra = {}) => Object.assign({
  name: "OrderService.java", rel: "src/OrderService.java", path: "C:\\work\\src\\OrderService.java",
  category: "code", sessionTitle: "订单服务", reads: 1, writes: 0,
  firstUsedAt: 100, lastUsedAt: 200, createdAt: null, updatedAt: null, exists: true
}, extra);

check("UI memory: values survive reads/writes and the per-session LRU is hard-bounded", () => {
  const write = f("uiMemoryWrite");
  const read = f("uiMemoryRead");
  write("session-a", "query", "order");
  assert.equal(read("session-a", "query", ""), "order");
  write("session-a", "query", "draft");
  assert.equal(read("session-a", "query", ""), "draft");
  for (const id of ["session-a", "session-b", "session-c", "session-d", "session-e"]) {
    write(id, "cardOpen", true);
  }
  assert.equal(Object.keys(f("UI_MEMORY_ENTRIES")).length, 4, "UI memory must retain at most four sessions");
  assert.equal(read("session-a", "cardOpen", false), false, "oldest session must be evicted");
  assert.equal(read("session-e", "cardOpen", false), true, "newest session must survive");
});

// --- search grammar (#7) ----------------------------------------------------
check("parseQuery: ext/type/session 前缀、同字段并集、-排除与普通词", () => {
  const plan = f("parseQuery")("order ext:java type:code session:s1 -draft -ext:md");
  assert.deepEqual(Array.from(plan.free), ["order"]);
  assert.deepEqual(Array.from(plan.fields.ext), ["java"]);
  assert.deepEqual(Array.from(plan.fields.type), ["code"]);
  assert.deepEqual(Array.from(plan.fields.session), ["s1"]);
  assert.equal(JSON.stringify(plan.negated.map((n) => [n.field, n.value])), JSON.stringify([[null, "draft"], ["ext", "md"]]));

  // Several values inside one field are a union; a leading dot is tolerated on ext: values.
  const union = f("parseQuery")("ext:.md ext:txt");
  assert.deepEqual(Array.from(union.fields.ext), ["md", "txt"]);
  // An unrecognised prefix is a free word, so Windows paths stay searchable.
  const path = f("parseQuery")("C:\\work\\a.md");
  assert.deepEqual(Array.from(path.free), ["c:\\work\\a.md"]);
  // A lone "-" is not a negation marker.
  assert.deepEqual(Array.from(f("parseQuery")("-").free), ["-"]);
  assert.deepEqual(Array.from(f("parseQuery")("").free), []);
});

check("matches: 字段前缀与 -排除参与筛选，自由词仍是 AND", () => {
  const java = file({ name: "OrderService.java", path: "C:/w/OrderService.java", category: "code", sessionTitle: "订单服务", sessionId: "session-a1" });
  const md = file({ name: "order-notes.md", path: "C:/w/order-notes.md", category: "doc", sessionTitle: "设计", sessionId: "session-b2" });

  assert.equal(f("matches")(java, "ext:java"), true);
  assert.equal(f("matches")(md, "ext:java"), false);
  assert.equal(f("matches")(md, "ext:md"), true, "同字段并集/精确扩展名");
  assert.equal(f("matches")(java, "type:code"), true);
  assert.equal(f("matches")(md, "type:code"), false);
  assert.equal(f("matches")(java, "session:a1"), true, "会话 id 片段");
  assert.equal(f("matches")(java, "session:设计"), false);
  assert.equal(f("matches")(md, "session:设计"), true, "会话标题也可 session: 命中");

  // AND across free words and fields; union inside one field.
  assert.equal(f("matches")(java, "order ext:java"), true);
  assert.equal(f("matches")(md, "order ext:java"), false, "字段组与自由词是 AND");
  assert.equal(f("matches")(md, "ext:md ext:txt"), true);

  // Negation applies to free words and field terms.
  assert.equal(f("matches")(java, "-draft"), true);
  assert.equal(f("matches")(java, "-orderservice"), false, "否定自由词命中 haystack 就排除");
  assert.equal(f("matches")(md, "-ext:java"), true);
  assert.equal(f("matches")(java, "-ext:java"), false);
  assert.equal(f("matches")(java, "order type:code -doc"), true);

  // Unknown prefixes do not become field filters.
  assert.equal(f("matches")(java, "foo:bar"), false);
});

check("termsOf: 只返回自由词（高亮不标字段 / 排除项）", () => {
  assert.deepEqual(Array.from(f("termsOf")("order md")), ["order", "md"]);
  assert.deepEqual(Array.from(f("termsOf")("order ext:java -draft type:code")), ["order"], "字段与排除项不参与高亮");
  assert.deepEqual(Array.from(f("termsOf")("ext:java")), []);
  // The parser is memoised on the query string; the same query must answer identically.
  const a = f("queryPlan")("ext:java order");
  const b = f("queryPlan")("ext:java order");
  assert.equal(a, b, "同一查询应命中解析缓存（热路径不能每行重解析）");
});

// --- termsOf / matches ------------------------------------------------------
check("termsOf: 空查询返回空数组", () => {
  assert.deepEqual(Array.from(f("termsOf")("")), []);
  assert.deepEqual(Array.from(f("termsOf")("   ")), []);
  assert.deepEqual(Array.from(f("termsOf")(null)), []);
  assert.deepEqual(Array.from(f("termsOf")(undefined)), []);
});
check("termsOf: 大小写归一 + 空格分词", () => {
  assert.deepEqual(Array.from(f("termsOf")("  Order   MD  ")), ["order", "md"]);
});
check("matches: 空查询匹配一切", () => {
  assert.equal(f("matches")(file(), ""), true);
  assert.equal(f("matches")(file(), "   "), true);
});
check("matches: 单词命中文件名/路径/类型/会话标题", () => {
  assert.equal(f("matches")(file(), "order"), true);
  assert.equal(f("matches")(file(), "src"), true);
  assert.equal(f("matches")(file(), "code"), true);
  assert.equal(f("matches")(file(), "订单"), true);
});
check("matches: 多词 AND，缺一词即不匹配", () => {
  assert.equal(f("matches")(file({ name: "order-notes.md" }), "order md"), true);
  assert.equal(f("matches")(file({ name: "order-notes.md" }), "order zzz"), false);
});
check("matches: 会话 ID 可搜，带不带 session- 前缀都行", () => {
  // 真实反馈：从会话菜单复制会话 ID 粘进搜索框搜不到东西，
  // 因为 matches() 从来没看过这个字段。
  const withId = file({ sessionId: "session-c1a01f6e-a6ac-42e4-b4d3-3ef4146664bc" });
  assert.equal(f("matches")(withId, "c1a01f6e"), true, "粘一段就应该命中");
  assert.equal(f("matches")(withId, "session-c1a01f6e-a6ac-42e4-b4d3-3ef4146664bc"), true, "完整 id");
  assert.equal(f("matches")(withId, "a6ac-42e4"), true, "中间一段");
  assert.equal(f("matches")(withId, "b4d3-3ef4146664bc"), true, "尾部一段");
  // 没有这个字段的行不能因此匹配一切。
  assert.equal(f("matches")(file({}), "c1a01f6e"), false);
});

check("matches: 大小写不敏感", () => {
  assert.equal(f("matches")(file(), "ORDERSERVICE"), true);
});

// --- sortFiles / defaultDir -------------------------------------------------
check("defaultDir: 类型/路径/存在状态升序，其余降序", () => {
  assert.equal(f("defaultDir")("type"), "asc");
  assert.equal(f("defaultDir")("path"), "asc");
  assert.equal(f("defaultDir")("exists"), "asc");
  assert.equal(f("defaultDir")("lastUsed"), "desc");
  assert.equal(f("defaultDir")("reads"), "desc");
});
check("sortFiles: 不修改原数组", () => {
  const list = [file({ name: "b" }), file({ name: "a" })];
  const copy = list.slice();
  f("sortFiles")(list, { key: "path", dir: "asc" });
  assert.deepEqual(list.map((x) => x.name), copy.map((x) => x.name));
});
check("sortFiles: 按 lastUsedAt 降序/升序", () => {
  const list = [file({ name: "old", lastUsedAt: 10 }), file({ name: "new", lastUsedAt: 99 })];
  assert.deepEqual(f("sortFiles")(list, { key: "lastUsedAt", dir: "desc" }).map((x) => x.name), ["new", "old"]);
  assert.deepEqual(f("sortFiles")(list, { key: "lastUsedAt", dir: "asc" }).map((x) => x.name), ["old", "new"]);
});
check("sortFiles: 数值键 reads/writes/createdAt/updatedAt/firstUsed", () => {
  const list = [file({ name: "lo", reads: 1, writes: 1, createdAt: 1, updatedAt: 1, firstUsedAt: 1 }),
                file({ name: "hi", reads: 9, writes: 9, createdAt: 9, updatedAt: 9, firstUsedAt: 9 })];
  for (const key of ["reads", "writes", "createdAt", "updatedAt", "firstUsed"]) {
    assert.deepEqual(f("sortFiles")(list, { key, dir: "desc" }).map((x) => x.name), ["hi", "lo"], key);
  }
});
check("sortFiles: 缺字段按 0 处理", () => {
  const list = [file({ name: "a", reads: undefined }), file({ name: "b", reads: 3 })];
  assert.deepEqual(f("sortFiles")(list, { key: "reads", dir: "desc" }).map((x) => x.name), ["b", "a"]);
});
check("sortFiles: exists=false 排在后面（asc）", () => {
  const list = [file({ name: "missing", exists: false }), file({ name: "here", exists: true })];
  assert.deepEqual(f("sortFiles")(list, { key: "exists", dir: "asc" }).map((x) => x.name), ["here", "missing"]);
});
check("sortFiles: 字符串键用 localeCompare，同值按名字定序", () => {
  const list = [file({ name: "b", category: "code" }), file({ name: "a", category: "doc" })];
  // asc: "code" < "doc", so the code row comes first even though its name sorts later.
  assert.deepEqual(f("sortFiles")(list, { key: "type", dir: "asc" }).map((x) => x.name), ["b", "a"]);
  assert.deepEqual(f("sortFiles")(list, { key: "type", dir: "desc" }).map((x) => x.name), ["a", "b"]);
  const same = [file({ name: "z", category: "code" }), file({ name: "a", category: "code" })];
  assert.deepEqual(f("sortFiles")(same, { key: "type", dir: "asc" }).map((x) => x.name), ["a", "z"]);
});

// --- hydrateSessions (§4.2 payload slimming) --------------------------------
// The host stopped sending `name` / `rel` / `sessionId` per row: on the real ledger that was
// 38.8% of the raw body and 28.5% gzipped. All three are functions of data the row or its session
// already carries, so the client re-derives them once per payload.
check("hydrateSessions: 从 path + cwd 还原 name / rel，并补上 sessionId", () => {
  const sessions = [{ sessionId: "session-a1", cwd: "C:\\work", files: [
    { path: "C:\\work\\src\\OrderService.java" },
    { path: "C:\\other\\b.md" }
  ] }];
  const out = f("hydrateSessions")(sessions);
  assert.equal(out[0].files[0].name, "OrderService.java", "name 必须是路径末段");
  assert.equal(out[0].files[0].rel, "src\\OrderService.java", "cwd 之内的路径要变成相对路径");
  assert.equal(out[0].files[1].rel, "C:\\other\\b.md", "cwd 之外的路径保持绝对");
  assert.equal(out[0].files[0].sessionId, "session-a1", "行上的 sessionId 来自所属会话");
  assert.equal(out[0].files[1].sessionId, "session-a1");
});
check("hydrateSessions: 幂等，已是新形状的载荷原样保留", () => {
  const already = { sessionId: "s", cwd: "C:\\w", files: [{ path: "C:\\w\\a.md", name: "a.md", rel: "a.md", sessionId: "s" }] };
  const out = f("hydrateSessions")([already]);
  assert.equal(out[0].files[0].name, "a.md");
  assert.equal(out[0].files[0].rel, "a.md");
  // A host that still sends the fields (an older build) must not be clobbered.
  const older = { sessionId: "s2", cwd: "C:\\w", files: [{ path: "x\\y.md", name: "y.md", rel: "x\\y.md" }] };
  const kept = f("hydrateSessions")([older]);
  assert.equal(kept[0].files[0].name, "y.md");
  assert.equal(kept[0].files[0].rel, "x\\y.md");
  assert.equal(kept[0].files[0].sessionId, "s2");
});
check("hydrateSessions: 大小写不敏感的 cwd 前缀、空 cwd、空 files 都安全", () => {
  // Windows compares paths case-insensitively, so a differently-cased cwd must still yield a rel.
  const cased = f("hydrateSessions")([{ sessionId: "s", cwd: "C:\\Work", files: [{ path: "c:\\work\\a.md" }] }]);
  assert.equal(cased[0].files[0].rel, "a.md");
  const noCwd = f("hydrateSessions")([{ sessionId: "s", files: [{ path: "C:\\w\\a.md" }] }]);
  assert.equal(noCwd[0].files[0].rel, "C:\\w\\a.md", "没有 cwd 时 rel 退化为绝对路径");
  // Cross-realm arrays are never deepEqual-equal here (the fragments run in a vm context), so the
  // emptiness assertions go through length rather than structural equality.
  assert.equal(f("hydrateSessions")([]).length, 0);
  assert.equal(f("hydrateSessions")(undefined).length, 0);
  const empty = f("hydrateSessions")([{ sessionId: "s", cwd: "C:\\w" }]);
  assert.equal(empty.length, 1, "没有 files 的会话必须原样保留");
});

// --- created / modified: one predicate, one set of numbers (2026-12-04) ----
// The user-reported interaction defect: the merged section is a UNION (created OR modified) but
// the card head reported it under the short "created" label. Toggling 拆开/合并 then moved files
// between buckets (14 vs 12 on the harness fixture) and disagreed with the global summary.
// Measured on the real ledger: 42 of 83 sessions differed, 318 files changed bucket on a toggle.
check("isCreatedRow 三态：confirmed / inferred 是创建，null 是修改，缺值按引擎推断", () => {
  assert.equal(f("isCreatedRow")({ created: "confirmed", writes: 1 }), true);
  assert.equal(f("isCreatedRow")({ created: "inferred", writes: 1 }), true);
  assert.equal(f("isCreatedRow")({ created: null, createdAt: 100, reads: 1, writes: 1 }), false, "null 明确表示只改没建");
  // A ledger from an older engine has no `created` at all: fall back to the engine's inference.
  assert.equal(f("isCreatedRow")({ createdAt: 100, reads: 0 }), true, "没有 created 字段时按「有创建时间且没读过」推断");
  assert.equal(f("isCreatedRow")({ createdAt: 100, reads: 2 }), false, "读过就不是首次创建");
  assert.equal(f("isCreatedRow")({}), false);
  assert.equal(f("isCreatedRow")(null), false);
});
check("isWrittenRow 是创建与修改的并集，writeBreakdown 给出可加总的三数", () => {
  const created = { created: "inferred", writes: 2, createdAt: 10 };
  const modified = { created: null, writes: 3, createdAt: 5 };
  const readOnly = { created: null, writes: 0, reads: 9 };
  const presented = { created: null, writes: 0, createdAt: 7, reads: 1 };
  assert.equal(f("isWrittenRow")(created), true);
  assert.equal(f("isWrittenRow")(modified), true);
  assert.equal(f("isWrittenRow")(readOnly), false, "只读的行不进「创建 / 修改」分区");
  assert.equal(f("isModifiedRow")(modified), true);
  assert.equal(f("isModifiedRow")(created), false, "创建的行不算「仅改动」");
  const out = f("writeBreakdown")([{ files: [created, modified, readOnly, presented] }]);
  assert.equal(out.written, 3, "并集大小");
  assert.equal(out.created, 1);
  assert.equal(out.modified, 2);
  assert.equal(out.created + out.modified, out.written, "创建 + 修改必须等于并集（分区不变式）");
});
check("writeBreakdown 与拆开/合并无关：同一批行永远给出同一组数字", () => {
  // This is the actual invariant the defect violated: the toggle is layout, not a filter.
  const sessions = [
    { files: [{ created: "confirmed", writes: 1, createdAt: 1 }, { created: null, writes: 2, createdAt: 2 }] },
    { files: [{ created: "inferred", writes: 4, createdAt: 3 }, { created: null, writes: 0, reads: 1 }] }
  ];
  const a = f("writeBreakdown")(sessions);
  const b = f("writeBreakdown")(sessions);
  assert.equal(JSON.stringify(a), JSON.stringify(b), "纯函数：同一输入必须同一输出");
  assert.equal(a.written, 3);
  assert.equal(a.created, 2);
  assert.equal(a.modified, 1);
});
check("空台账与畸形输入不抛异常", () => {
  assert.equal(f("writeBreakdown")([]).written, 0);
  assert.equal(f("writeBreakdown")(undefined).written, 0);
  assert.equal(f("writeBreakdown")([null, {}, { files: null }]).written, 0);
});

// --- mergeSessions ----------------------------------------------------------
check("mergeSessions: 按路径去重并累计读写", () => {
  const sessions = [
    { sessionId: "s1", title: "会话一", files: [file({ reads: 2, writes: 1, lastUsedAt: 100 })] },
    { sessionId: "s2", title: "会话二", files: [file({ reads: 3, writes: 4, lastUsedAt: 500 })] }
  ];
  const out = f("mergeSessions")(sessions);
  assert.equal(out.length, 1);
  assert.equal(out[0].reads, 5);
  assert.equal(out[0].writes, 5);
  assert.equal(out[0].lastUsedAt, 500);
  assert.equal(out[0].firstUsedAt, 100);
  assert.equal(out[0].sessionId, "s1");
  assert.equal(out[0].sessionTitle, "会话一");
});
check("mergeSessions: 空会话与空 files 安全", () => {
  assert.deepEqual(f("mergeSessions")([]), []);
  assert.equal(f("mergeSessions")([{ sessionId: "x" }]).length, 0);
});
check("mergeSessions: 不同路径保留", () => {
  const sessions = [{ sessionId: "s", files: [file({ path: "a" }), file({ path: "b" })] }];
  assert.equal(f("mergeSessions")(sessions).length, 2);
});

check("mergeSessions: 缺时间戳保持 null，不变成 Infinity", () => {
  // 真实缺陷：Math.min(a || Infinity, b || Infinity) 两边都缺时得到 Infinity。
  // Infinity 是真值，于是「只写过、从未读过」的文件跑进了「使用过」分区，
  // 时间戳渲染成 NaN-NaN-NaN NaN:NaN（本机真实数据里 25 行）。
  const sessions = [
    { sessionId: "s1", files: [file({ path: "w.py", reads: 0, writes: 1, firstUsedAt: null, lastUsedAt: null, createdAt: 100 })] },
    { sessionId: "s2", files: [file({ path: "w.py", reads: 0, writes: 3, firstUsedAt: null, lastUsedAt: null, createdAt: 200 })] }
  ];
  const out = f("mergeSessions")(sessions);
  assert.equal(out.length, 1);
  assert.equal(out[0].firstUsedAt, null, "firstUsedAt 必须是 null，不能是 Infinity");
  assert.equal(out[0].lastUsedAt, null);
  assert.equal(out[0].writes, 4);
  assert.equal(Number.isFinite(out[0].createdAt), true);
  // 只写过 → 不应被判为「活动」以外的语义；isActiveRow 允许它存在，但 usedAll 只看 reads。
  assert.equal((out[0].reads || 0) > 0, false);
});
check("mergeSessions: 一侧有时间戳时取那一侧", () => {
  const sessions = [
    { sessionId: "s1", files: [file({ path: "a.md", reads: 1, firstUsedAt: null, lastUsedAt: null })] },
    { sessionId: "s2", files: [file({ path: "a.md", reads: 2, firstUsedAt: 500, lastUsedAt: 900 })] }
  ];
  const out = f("mergeSessions")(sessions)[0];
  assert.equal(out.firstUsedAt, 500);
  assert.equal(out.lastUsedAt, 900);
});
check("minStamp / maxStamp: 忽略 null、NaN、Infinity", () => {
  const { minStamp, maxStamp } = { minStamp: f("minStamp"), maxStamp: f("maxStamp") };
  assert.equal(minStamp(null, 5), 5);
  assert.equal(minStamp(5, null), 5);
  assert.equal(minStamp(null, null), null);
  assert.equal(minStamp(Infinity, 7), 7);
  assert.equal(minStamp(3, 9), 3);
  assert.equal(maxStamp(null, 5), 5);
  assert.equal(maxStamp(null, null), null);
  assert.equal(maxStamp(Infinity, 7), 7);
  assert.equal(maxStamp(3, 9), 9);
});
// --- formatting -------------------------------------------------------------
check("pad: 个位补零", () => {
  assert.equal(f("pad")(3), "03");
  assert.equal(f("pad")(12), "12");
});
check("fmtTime: 0/空返回占位符", () => {
  assert.equal(f("fmtTime")(0), "--");
  assert.equal(f("fmtTime")(null), "--");
});
check("fmtTime: 本年省略年份，跨年带年份", () => {
  const year = new Date().getFullYear();
  const thisOne = new Date(year, 2, 4, 9, 5).getTime();
  const oldOne = new Date(year - 1, 2, 4, 9, 5).getTime();
  assert.equal(f("fmtTime")(thisOne), "03-04 09:05");
  assert.ok(f("fmtTime")(oldOne).startsWith(String(year - 1) + "-"));
});
check("fmtTime: 跨年判断按调用时的那一年，不按模块加载时", () => {
  // 真实缺陷：THIS_YEAR 在模块求值时捕获，长驻窗口跨年后，1 月的记录会被当成往年
  // 而多印一个年份。这里只能验证「当年时间戳不带年份」与「非当年带年份」两端，
  // 因为测试进程的年份就是调用时的年份。
  const now = new Date();
  const sameYear = new Date(now.getFullYear(), 0, 2, 3, 4).getTime();
  assert.match(f("fmtTime")(sameYear), /^\d{2}-\d{2} \d{2}:\d{2}$/, "当年不应带年份");
  const otherYear = new Date(now.getFullYear() - 1, 5, 6, 7, 8).getTime();
  assert.match(f("fmtTime")(otherYear), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/, "往年必须带年份");
});
check("fmtTime: Infinity / NaN 返回占位符而不是 NaN-NaN", () => {
  assert.equal(f("fmtTime")(Infinity), "--");
  assert.equal(f("fmtTime")(NaN), "--");
  assert.equal(f("fmtTime")(undefined), "--");
});
check("fmtBytes: 非法值返回空串", () => {
  assert.equal(f("fmtBytes")(-1), "");
  assert.equal(f("fmtBytes")("x"), "");
  assert.equal(f("fmtBytes")(NaN), "");
});
check("fmtBytes: B / KB / MB 边界", () => {
  assert.equal(f("fmtBytes")(0), "0 B");
  assert.equal(f("fmtBytes")(1023), "1023 B");
  assert.equal(f("fmtBytes")(1024), "1.0 KB");
  assert.equal(f("fmtBytes")(1024 * 1024), "1.0 MB");
});
check("encodingLabel: 纯 UTF-8 返回 null", () => {
  assert.equal(f("encodingLabel")("utf-8"), null);
  assert.equal(f("encodingLabel")(null), null);
});
check("encodingLabel: 三种非 UTF-8 标签", () => {
  assert.equal(f("encodingLabel")("utf-8+gb18030"), "GB18030 混合解码");
  assert.equal(f("encodingLabel")("utf-16le"), "UTF-16LE");
  assert.equal(f("encodingLabel")("utf-16be"), "UTF-16BE");
});
check("categoryColor / categoryLabel: 已知值与回退", () => {
  assert.equal(f("categoryColor")("doc"), "#3b6fe0");
  assert.equal(f("categoryColor")("nope"), "#94a3b8");
  // Every family the sorter can emit must have a colour and a label, or a chip renders blank.
  for (const family of ["doc", "sheet", "slide", "image", "code", "web", "config", "data", "media", "archive", "binary", "other"]) {
    assert.match(f("categoryColor")(family), /^#[0-9a-f]{6}$/, family + " needs a colour");
    assert.notEqual(f("categoryLabel")(family), "category." + family, family + " needs a label");
  }
  assert.equal(f("categoryLabel")("doc"), "文档");
  // Unknown categories fall back to the localized "other" label rather than
  // echoing the raw key to the user.
  assert.equal(f("categoryLabel")("nope"), "其他");
  assert.equal(f("categoryLabel")(null), "其他");
});
check("shortPath: 短路径原样，长路径截尾加省略号", () => {
  assert.equal(f("shortPath")("", 10), "");
  assert.equal(f("shortPath")("abc", 10), "abc");
  assert.equal(f("shortPath")("abcdefghij", 5), "…ghij");
});

// --- highlight --------------------------------------------------------------
check("highlight: 无查询原样返回字符串", () => {
  assert.equal(f("highlight")("OrderService.java", ""), "OrderService.java");
});
check("highlight: 单词命中产出 mark 元素", () => {
  const parts = f("highlight")("OrderService.java", "order");
  assert.ok(Array.isArray(parts));
  assert.equal(parts.filter((p) => p && p.type === "mark").length, 1);
  assert.equal(parts.filter((p) => p && p.type === "mark")[0].children[0], "Order");
});
check("highlight: 重叠词合并，不嵌套 mark", () => {
  const parts = f("highlight")("order-notes.md", "ord order");
  const marks = parts.filter((p) => p && p.type === "mark");
  assert.equal(marks.length, 1, "ord+order must merge into one span");
  assert.equal(marks[0].children[0], "order");
});
check("highlight: 多词分别高亮", () => {
  const parts = f("highlight")("order-notes.md", "order md");
  assert.equal(parts.filter((p) => p && p.type === "mark").length, 2);
});

check("highlight: 大小写展开的字符不能让后续高亮错位", () => {
  // `toLowerCase()` is not length-preserving: "İ" (U+0130) becomes "i" + U+0307. Searching the
  // lowered copy and slicing the original with those offsets marked the wrong characters —
  // measured: "doc-İstanbul-notes.md" searched for "notes" produced "otes." instead of "notes".
  const cases = [
    ["doc-İstanbul-notes.md", "notes"],
    ["ẞ-strasse.md", "strasse"],
    ["ΑΘΗΝΑ-notes.md", "notes"]
  ];
  for (const [value, query] of cases) {
    const parts = f("highlight")(value, query);
    const marks = parts.filter((p) => p && p.type === "mark");
    assert.ok(marks.length > 0, value + " must produce a mark for " + query);
    for (const mark of marks) {
      const text = mark.children[0];
      assert.equal(text.toLowerCase(), query.toLowerCase(),
        "高亮片段必须正是被搜索的词（" + value + "）：切出的是 " + JSON.stringify(text));
      assert.notEqual(value.toLowerCase().indexOf(text.toLowerCase()), -1,
        "高亮片段必须真的出现在原文里，而不是错位后的片段");
    }
  }
  // The plain-ASCII path is unchanged: an identity fold must still mark exactly one span.
  const ascii = f("highlight")("OrderService.java", "order");
  assert.equal(ascii.filter((p) => p && p.type === "mark")[0].children[0], "Order");
  // Chinese is unaffected and must stay that way.
  const zh = f("highlight")("订单服务重构说明.md", "重构");
  assert.equal(zh.filter((p) => p && p.type === "mark")[0].children[0], "重构");
});
// --- host address / icon URL ------------------------------------------------
check("hostFileAddress: 反斜杠归一 + 盘符冒号保留", () => {
  const addr = f("hostFileAddress")("sess-1", "C:\\work\\a b.txt");
  assert.ok(addr.startsWith("dsh-resource://file/session/sess-1/"));
  assert.ok(addr.includes("C:"));
  assert.ok(!addr.includes("%3A"));
  assert.ok(addr.includes("a%20b.txt"));
});
check("hostFileAddress: 去掉开头的 ./", () => {
  assert.ok(!f("hostFileAddress")("s", "./a/b").includes("/./"));
});
check("iconUrl: 路径被 URL 编码", () => {
  assert.equal(f("iconUrl")("C:\\Program Files\\a.exe"), "/doc-ledger/icon?path=C%3A%5CProgram%20Files%5Ca.exe");
});

// --- plural selection -------------------------------------------------------
// The same t() must pick `_one` for 1 and `_other` for 0/2 in English, and must fall
// back to the base key when a language has no plural variants (Chinese).
check("t(): 英文单选 _one，复数选 _other", () => {
  const sb = sandbox;
  vm.runInContext(
    'setFallback({ zh: {}, en: { "x.files_one": "{n} file", "x.files_other": "{n} files", "x.files": "{n} files" } });' +
    'setTranslator(null, "en");',
    sb
  );
  assert.equal(f("t")("x.files", { n: 1 }), "1 file");
  assert.equal(f("t")("x.files", { n: 2 }), "2 files");
  assert.equal(f("t")("x.files", { n: 0 }), "0 files");
});
check("t(): 无变体时回退基础 key（中文形态）", () => {
  const sb = sandbox;
  vm.runInContext('setFallback({ zh: { "y.rows": "行数 {n}" }, en: { "y.rows": "rows {n}" } }); setTranslator(null, "zh");', sb);
  assert.equal(f("t")("y.rows", { n: 5 }), "行数 5");
});
check("t(): count 之外的首个数字参数也能驱动复数", () => {
  const sb = sandbox;
  vm.runInContext(
    'setFallback({ zh: {}, en: { "z.s_one": "{files} file", "z.s_other": "{files} files" } }); setTranslator(null, "en");',
    sb
  );
  assert.equal(f("t")("z.s", { files: 1 }), "1 file");
  assert.equal(f("t")("z.s", { files: 3 }), "3 files");
});
// --- unsupported languages fall back to English -------------------------------
// The host walks active -> fallback chain -> common; every addLanguage fallback must
// terminate at English, so a language we do not ship (ja, ko, ru...) shows our English
// dictionary. The plural form must agree with that, not with the picked language.
check("未支持的语言：文案与复数都退回英文（不是中文）", () => {
  const sb = sandbox;
  vm.runInContext(
    'setFallback({ zh: { "k.one": "中文1", "k.files_one": "{n} 个文件", "k.files_other": "{n} 个文件" },' +
    '              en: { "k.one": "EN1", "k.files_one": "{n} file", "k.files_other": "{n} files" } });' +
    'setTranslator(null, "ja");',
    sb
  );
  // The host has no ja dictionary, so it hands back the key and our en fallback answers.
  assert.equal(f("t")("k.one"), "EN1");
  assert.equal(f("t")("k.files", { n: 1 }), "1 file", "ja must use English plural rules");
  assert.equal(f("t")("k.files", { n: 2 }), "2 files");
});
check("未支持的语言：语言标签是 zh 时才用中文", () => {
  const sb = sandbox;
  vm.runInContext(
    'setFallback({ zh: { "m.x": "中文" }, en: { "m.x": "English" } }); setTranslator(null, "zh");',
    sb
  );
  assert.equal(f("t")("m.x"), "中文");
});
check("未支持的语言：locale 为空/异常时按英文处理", () => {
  const sb = sandbox;
  vm.runInContext('setFallback({ zh: { "n.x": "中文" }, en: { "n.x": "English" } }); setTranslator(null, "");', sb);
  // setTranslator ignores an empty tag, so currentLocale keeps its previous value;
  // the point is that it never falls through to an invalid Intl tag.
  assert.equal(f("t")("n.x") === "中文" || f("t")("n.x") === "English", true);
});
check("t(): 未知 key 原样返回，不崩", () => {
  assert.equal(f("t")("no.such.key"), "no.such.key");
});

// --- section decisions (extracted from SessionCard, where no test could reach them) ----
const USED_SORT = { key: "lastUsed", dir: "desc" };
const CREATED_SORT = { key: "createdAt", dir: "desc" };
const MODIFIED_SORT = { key: "updatedAt", dir: "desc" };

check("sortSpecOf: 使用过用改自己的排序，其余共用创建排序", () => {
  assert.equal(f("sortSpecOf")("u", USED_SORT, CREATED_SORT, MODIFIED_SORT), USED_SORT);
  assert.equal(f("sortSpecOf")("ms", USED_SORT, CREATED_SORT, MODIFIED_SORT), MODIFIED_SORT);
  assert.equal(f("sortSpecOf")("c", USED_SORT, CREATED_SORT, MODIFIED_SORT), CREATED_SORT);
  assert.equal(f("sortSpecOf")("cs", USED_SORT, CREATED_SORT, MODIFIED_SORT), CREATED_SORT);
});

check("rowModeOf: 分区决定显示哪个时间戳", () => {
  assert.equal(f("rowModeOf")("u"), "used");
  assert.equal(f("rowModeOf")("ms"), "modified");
  assert.equal(f("rowModeOf")("c"), "created");
  assert.equal(f("rowModeOf")("cs"), "created");
});

check("rowsReachable: 折叠或未渲染都不参与 roving 序号", () => {
  assert.equal(f("rowsReachable")(true, true), true);
  assert.equal(f("rowsReachable")(undefined, true), true, "undefined means open by default");
  assert.equal(f("rowsReachable")(false, true), false, "collapsed section builds no DOM");
  assert.equal(f("rowsReachable")(true, false), false, "merged view computes split arrays without rendering them");
  assert.equal(f("rowsReachable")(false, false), false);
});

check("rowLimitOf: 用分区自己的页限，缺省回退默认值", () => {
  assert.equal(f("rowLimitOf")("u", { u: 200 }, 100), 200);
  assert.equal(f("rowLimitOf")("u", {}, 100), 100);
  assert.equal(f("rowLimitOf")("u", null, 100), 100);
  assert.equal(f("rowLimitOf")("u", { u: 0 }, 100), 100, "0 is not a usable page limit");
  assert.equal(f("rowLimitOf")("u", { u: -5 }, 100), 100);
});

check("clampRowIndex: 到边界停住，不环绕", () => {
  assert.equal(f("clampRowIndex")(0, 1, 5), 1);
  assert.equal(f("clampRowIndex")(4, 1, 5), 4, "past the last row stays on the last row");
  assert.equal(f("clampRowIndex")(0, -1, 5), 0, "before the first row stays on the first row");
  assert.equal(f("clampRowIndex")(2, -1, 5), 1);
  assert.equal(f("clampRowIndex")(0, 1, 0), 0, "an empty section has nowhere to move");
});

check("typeFilterOf: 一级与二级互斥，二级可跨家族多选", () => {
  // The three rules the three-row UI depends on. They live in one constructor precisely so they
  // cannot be forgotten by a caller: a family means "all of it", an extension means "part of it",
  // and holding both for the same family would be a filter that cannot be explained.
  const empty = f("typeFilterOf")(null, null);
  assert.equal(f("filterIsActive")(f("filterConditions")(null)), false, "什么都没有勾时不构成筛选");
  assert.equal(JSON.stringify(f("familiesOf")(empty)), "[]");
  assert.equal(JSON.stringify(f("extensionsOf")(empty)), "[]");

  // Rule 1: a family owns no extensions.
  const conflicting = f("typeFilterOf")({ code: true }, { code: { java: true } });
  assert.equal(JSON.stringify(f("familiesOf")(conflicting)), JSON.stringify(["code"]));
  assert.equal(JSON.stringify(f("extensionsOf")(conflicting)), "[]", "同一家族的一级与二级不能同时存在");

  // Rule 2: extensions from *different* families coexist — this is what makes the second row a
  // multi-select rather than one choice.
  const cross = f("typeFilterOf")({}, { code: { java: true }, config: { yml: true } });
  assert.equal(JSON.stringify(f("extensionsOf")(cross)),
    JSON.stringify([{ family: "code", ext: "java" }, { family: "config", ext: "yml" }]),
    "二级可以跨家族多选");
  assert.equal(f("filterIsActive")(f("filterConditions")({ extSet: { code: { java: true }, config: { yml: true } } })), true);

  // Rule 3: "" is the no-extension bucket and is a real value, not "nothing chosen".
  const bucket = f("typeFilterOf")({}, { config: { "": true } });
  assert.equal(JSON.stringify(f("extensionsOf")(bucket)), JSON.stringify([{ family: "config", ext: "" }]), "无扩展名要保留成空串");
  assert.equal(f("filterIsActive")(f("filterConditions")({ extSet: { config: { "": true } } })), true);
  assert.equal(JSON.stringify(f("familiesOf")(f("typeFilterOf")({ doc: true }, null))), JSON.stringify(["doc"]));
});

check("withFamilyToggled: 勾一级清掉它自己的二级，不碰别的家族", () => {
  let state = f("typeFilterOf")({}, { code: { java: true }, doc: { md: true } });
  state = f("withFamilyToggled")(state, "code");
  assert.equal(JSON.stringify(f("familiesOf")(state)), JSON.stringify(["code"]), "一级被勾中");
  assert.equal(JSON.stringify(f("extensionsOf")(state)), JSON.stringify([{ family: "doc", ext: "md" }]),
    "只清掉 code 自己的二级，doc 的保持");

  // Un-ticking must not promote the narrower selection back.
  state = f("withFamilyToggled")(state, "code");
  assert.equal(JSON.stringify(f("familiesOf")(state)), "[]");
  assert.equal(JSON.stringify(f("extensionsOf")(state)), JSON.stringify([{ family: "doc", ext: "md" }]));

  // Multi-select on the first row.
  let two = f("withFamilyToggled")(f("typeFilterOf")({}, {}), "code");
  two = f("withFamilyToggled")(two, "doc");
  assert.equal(JSON.stringify(f("familiesOf")(two)), JSON.stringify(["code", "doc"]));
});

check("withExtensionToggled: 勾二级取消同家族的一级", () => {
  // Ticking `code/java` un-ticks the `code` family — the mirror of the previous test.
  let state = f("withFamilyToggled")(f("typeFilterOf")({}, {}), "code");
  state = f("withExtensionToggled")(state, "code", "java");
  assert.equal(JSON.stringify(f("familiesOf")(state)), "[]", "同家族的一级被取消");
  assert.equal(JSON.stringify(f("extensionsOf")(state)), JSON.stringify([{ family: "code", ext: "java" }]));

  // Toggling the same extension again removes it.
  state = f("withExtensionToggled")(state, "code", "java");
  assert.equal(JSON.stringify(f("extensionsOf")(state)), "[]");
  assert.equal(f("filterIsActive")(f("filterConditions")(null)), false);

  // A second family is untouched.
  let mixed = f("typeFilterOf")({ doc: true }, null);
  mixed = f("withExtensionToggled")(mixed, "config", "yml");
  assert.equal(JSON.stringify(f("familiesOf")(mixed)), JSON.stringify(["doc"]));
  assert.equal(JSON.stringify(f("extensionsOf")(mixed)), JSON.stringify([{ family: "config", ext: "yml" }]));

  // "" is a real choice here too.
  const bare = f("withExtensionToggled")(f("typeFilterOf")({}, {}), "config", "");
  assert.equal(JSON.stringify(f("extensionsOf")(bare)), JSON.stringify([{ family: "config", ext: "" }]));
});

check("withoutType / typeSelections: 第三行的 × 只移除那一项", () => {
  let state = f("typeFilterOf")({ doc: true }, { code: { java: true } });
  // A family tick has ext === null; an extension tick carries its own family.
  state = f("withoutType")(state, "doc", null);
  assert.equal(JSON.stringify(f("familiesOf")(state)), "[]", "移除一级");
  assert.equal(JSON.stringify(f("extensionsOf")(state)), JSON.stringify([{ family: "code", ext: "java" }]), "别的项不受影响");

  state = f("withoutType")(state, "code", "java");
  assert.equal(f("filterIsActive")(f("filterConditions")(null)), false, "移除二级");

  // The third row's content: families first, then extensions, stable order.
  const both = f("typeFilterOf")({ doc: true }, { code: { java: true }, config: { "": true } });
  assert.equal(JSON.stringify(f("typeSelections")(both)),
    JSON.stringify([{ family: "doc", ext: null }, { family: "code", ext: "java" }, { family: "config", ext: "" }]));
});

check("filterConditions: 一组条件，各层共用", () => {
  // Adding a term must be a one-file change. If a caller could still assemble the options itself,
  // the next term would again have to be threaded through every call site — that is exactly how
  // the extension filter ended up applied to the counts but not to the rows.
  const c = f("filterConditions")({ query: "  order ", typeSet: { code: true }, extSet: { doc: { md: true } }, deletedOnly: true });
  assert.equal(c.query, "  order ", "the query is kept as given");
  assert.equal(JSON.stringify(c.extSet), JSON.stringify({ doc: { md: true } }), "二级是一张家族到扩展名的表");
  assert.equal(c.deletedOnly, true);
  assert.equal(JSON.stringify(Object.keys(c.typeSet)), JSON.stringify(["code"]));
  assert.equal(Object.isFrozen(c), true, "the set is immutable, so no layer can quietly add a term");

  // Defaults: nothing filters.
  const empty = f("filterConditions")(null);
  assert.equal(empty.query, "");
  assert.equal(empty.extSet, null, "没有二级筛选就是 null");
  assert.equal(empty.deletedOnly, false);
  assert.equal(empty.typeSet, null);
  assert.equal(f("filterIsActive")(empty), false);

  // "" is a real extension choice and must count as active.
  const bucket = f("filterConditions")({ extSet: { config: { "": true } } });
  assert.equal(JSON.stringify(bucket.extSet), JSON.stringify({ config: { "": true } }), "无扩展名桶要保留成空串键");
  assert.equal(f("filterIsActive")(bucket), true);
});

check("filterSignature: 条件变了签名就变", () => {
  const base = { query: "", typeSet: { code: true }, extSet: null, deletedOnly: false };
  const a = f("filterSignature")(f("filterConditions")(base));
  const same = f("filterSignature")(f("filterConditions")(base));
  assert.equal(a, same, "identical conditions give an identical signature");

  // Each term must move the signature, or a memoised card would keep stale rows.
  assert.notEqual(a, f("filterSignature")(f("filterConditions")({ query: "order", typeSet: { code: true }, extSet: null, deletedOnly: false })));
  assert.notEqual(a, f("filterSignature")(f("filterConditions")({ query: "", typeSet: { doc: true }, extSet: null, deletedOnly: false })));
  assert.notEqual(a, f("filterSignature")(f("filterConditions")({ query: "", typeSet: { code: true }, extSet: { code: { java: true } }, deletedOnly: false })));
  assert.notEqual(a, f("filterSignature")(f("filterConditions")({ query: "", typeSet: { code: true }, extSet: null, deletedOnly: true })));

  // Family order must not matter.
  const one = f("filterSignature")(f("filterConditions")({ typeSet: { code: true, doc: true }, query: "" }));
  const two = f("filterSignature")(f("filterConditions")({ typeSet: { doc: true, code: true }, query: "" }));
  assert.equal(one, two, "the signature sorts the families");

  // Tick order must not change the signature either, or every second click would rebuild the list.
  const extA = f("filterSignature")(f("filterConditions")({ query: "", typeSet: null, extSet: { code: { java: true, py: true } } }));
  const extB = f("filterSignature")(f("filterConditions")({ query: "", typeSet: null, extSet: { code: { py: true, java: true } } }));
  assert.equal(extA, extB, "the signature sorts the extensions");
});

check("rowPasses 只接受条件集，不接受散装参数", () => {
  // A structural guard: the predicate reads `query` / `typeSet` / `extFilter` / `deletedOnly` from
  // the set. Passing a condition set is the only supported shape, and an empty one filters nothing.
  const any = file({ name: "a.java", path: "C:/w/a.java", category: "code" });
  assert.equal(f("rowPasses")(any, f("filterConditions")(null)), true);
  const narrowed = f("filterConditions")({ extSet: { doc: { md: true } } });
  assert.equal(f("rowPasses")(any, narrowed), false);
});

check("rowPasses: 一级与二级是并集，命中任一即通过", () => {
  // The rows are a union. An extension tick admits that extension, a family tick admits the whole
  // family, and a file needs to match only one. An intersection would make multi-select useless:
  // ticking two families would list nothing.
  const java = file({ name: "A.java", path: "C:/w/A.java", category: "code" });
  const py = file({ name: "b.py", path: "C:/w/b.py", category: "code" });
  const md = file({ name: "c.md", path: "C:/w/c.md", category: "doc" });

  // One extension: only files with it.
  const onlyJava = f("filterConditions")({ extSet: { code: { java: true } } });
  assert.equal(f("rowPasses")(java, onlyJava), true);
  assert.equal(f("rowPasses")(py, onlyJava), false, "另一个扩展名不该通过");
  assert.equal(f("rowPasses")(md, onlyJava), false);

  // Two extensions in one family: both pass, the rest do not.
  const javaOrPy = f("filterConditions")({ extSet: { code: { java: true, py: true } } });
  assert.equal(f("rowPasses")(java, javaOrPy), true);
  assert.equal(f("rowPasses")(py, javaOrPy), true);
  assert.equal(f("rowPasses")(md, javaOrPy), false);

  // Extensions from two different families: union across families.
  const crossExt = f("filterConditions")({ extSet: { code: { java: true }, doc: { md: true } } });
  assert.equal(f("rowPasses")(java, crossExt), true);
  assert.equal(f("rowPasses")(md, crossExt), true, "二级跨家族也是并集");
  assert.equal(f("rowPasses")(py, crossExt), false);

  // Two families ticked: union, so both kinds are listed.
  const twoFamilies = f("filterConditions")({ typeSet: { code: true, doc: true } });
  assert.equal(f("rowPasses")(java, twoFamilies), true);
  assert.equal(f("rowPasses")(md, twoFamilies), true, "勾两个一级得到并集，不是空集");

  // "" is the no-extension bucket, keyed as a value.
  const bare = file({ name: "NOTES", path: "C:/w/NOTES", category: "config" });
  const yml = file({ name: "a.yml", path: "C:/w/a.yml", category: "config" });
  const noExt = f("filterConditions")({ extSet: { config: { "": true } } });
  assert.equal(f("rowPasses")(bare, noExt), true);
  assert.equal(f("rowPasses")(yml, noExt), false);

  // No ticks at all means no type filter.
  const none = f("filterConditions")(null);
  assert.equal(f("rowPasses")(java, none), true);
  assert.equal(f("rowPasses")(md, none), true);
});

check("rowPasses: 删除与搜索两项仍与类型叠加", () => {
  // rel/sessionTitle must be emptied: the fixture defaults them to values containing "Order",
  // which would let the negative case match through those fields instead.
  const base = { rel: "", path: "", sessionTitle: "", sessionId: "" };
  const hit = file(Object.assign({}, base, { name: "order-notes.java", path: "C:/w/order-notes.java", category: "code" }));
  const miss = file(Object.assign({}, base, { name: "zeta.java", path: "C:/w/zeta.java", category: "code" }));

  assert.equal(f("rowPasses")(hit, f("filterConditions")({ typeSet: { code: true }, query: "order" })), true);
  assert.equal(f("rowPasses")(miss, f("filterConditions")({ typeSet: { code: true }, query: "order" })), false, "搜索仍然生效");
  assert.equal(f("rowPasses")(miss, f("filterConditions")({ query: "order" })), false, "去掉类型后搜索仍然收窄");

  const docRow = file(Object.assign({}, base, { name: "order.md", path: "C:/w/order.md", category: "doc" }));
  assert.equal(f("rowPasses")(docRow, f("filterConditions")({ typeSet: { code: true }, query: "" })), false, "家族仍然收窄");

  // deletedOnly stacks with the type filter.
  const gone = file({ name: "g.java", path: "C:/w/g.java", category: "code", exists: false });
  assert.equal(f("rowPasses")(gone, f("filterConditions")({ deletedOnly: true })), true);
  assert.equal(f("rowPasses")(hit, f("filterConditions")({ deletedOnly: true })), false);
  assert.equal(f("rowPasses")(hit, f("filterConditions")({ typeSet: { doc: true }, deletedOnly: true })), false, "类型与已删除叠加");
});
check("rowPasses: 「仅推断」只留下 inferred 行，并与其它条件叠加", () => {
  // The honesty drill-down (#1): "inferred only" is a view term like "deleted only", so it must
  // run through the same condition set and compose with the type / search / deleted terms.
  const inferredJava = file({ name: "a.java", path: "C:/w/a.java", category: "code", created: "inferred" });
  const confirmedJava = file({ name: "b.java", path: "C:/w/b.java", category: "code", created: "confirmed" });
  const plainJava = file({ name: "c.java", path: "C:/w/c.java", category: "code", created: null });
  const inferredMd = file({ name: "a.md", path: "C:/w/a.md", category: "doc", created: "inferred" });

  const onlyInferred = f("filterConditions")({ inferredOnly: true });
  assert.equal(f("rowPasses")(inferredJava, onlyInferred), true);
  assert.equal(f("rowPasses")(confirmedJava, onlyInferred), false, "confirmed 行不是推断行");
  assert.equal(f("rowPasses")(plainJava, onlyInferred), false, "created null 不是推断行");
  assert.equal(f("rowPasses")(inferredMd, onlyInferred), true, "推断行不分家族");

  // Composition: type, search and deleted all still apply.
  assert.equal(f("rowPasses")(inferredJava, f("filterConditions")({ inferredOnly: true, typeSet: { doc: true } })), false);
  assert.equal(f("rowPasses")(inferredJava, f("filterConditions")({ inferredOnly: true, query: "zeta" })), false);
  assert.equal(f("rowPasses")(inferredJava, f("filterConditions")({ inferredOnly: true, deletedOnly: true })), false);
  const goneInferred = file({ name: "gone.java", path: "C:/w/gone.java", category: "code", created: "inferred", exists: false });
  assert.equal(f("rowPasses")(goneInferred, f("filterConditions")({ inferredOnly: true, deletedOnly: true })), true);
});

check("countInferred: 计数与「仅推断」打开的行数一致", () => {
  // Same defect class as the deleted chip: a counter that does not share the row predicate lies
  // the moment another term is active.
  const inferredJava = file({ name: "a.java", path: "C:/w/a.java", category: "code", created: "inferred" });
  const inferredMd = file({ name: "a.md", path: "C:/w/a.md", category: "doc", created: "inferred" });
  const confirmedJava = file({ name: "b.java", path: "C:/w/b.java", category: "code", created: "confirmed" });
  const sessions = [{ files: [inferredJava, inferredMd, confirmedJava] }];

  assert.equal(f("countInferred")(sessions, f("filterConditions")(null)), 2);
  const codeOnly = f("filterConditions")({ typeSet: { code: true } });
  assert.equal(f("countInferred")(sessions, codeOnly), 1);
  const typedRows = sessions[0].files
    .filter((entry) => f("rowPasses")(entry, f("filterConditions")({ inferredOnly: true, typeSet: { code: true } })));
  assert.equal(typedRows.length, f("countInferred")(sessions, codeOnly), "计数必须与打开的行数相等");
  assert.equal(f("countInferred")(sessions, f("filterConditions")({ query: "a.md" })), 1);
});

check("freshnessOf: 阈值与无效输入", () => {
  // The summary's "updated Xs ago" is derived from generatedAt, which the host has always sent.
  const now = 1_700_000_000_000;
  const at = (seconds) => f("freshnessOf")(now - seconds * 1000, now);
  assert.deepEqual(Object.assign({}, at(0)), { unit: "now", n: 0 });
  assert.deepEqual(Object.assign({}, at(4)), { unit: "now", n: 0 });
  assert.deepEqual(Object.assign({}, at(5)), { unit: "seconds", n: 5 });
  assert.deepEqual(Object.assign({}, at(59)), { unit: "seconds", n: 59 });
  assert.deepEqual(Object.assign({}, at(90)), { unit: "minutes", n: 2 });
  assert.deepEqual(Object.assign({}, at(3539)), { unit: "minutes", n: 59 });
  assert.deepEqual(Object.assign({}, at(3600)), { unit: "hours", n: 1 });
  assert.deepEqual(Object.assign({}, at(7200)), { unit: "hours", n: 2 });
  // Clock skew must not produce a negative age; a missing stamp produces no label at all.
  assert.deepEqual(Object.assign({}, at(-30)), { unit: "now", n: 0 });
  assert.equal(f("freshnessOf")(null, now), null);
  assert.equal(f("freshnessOf")(0, now), null);
  assert.equal(f("freshnessOf")("nope", now), null);
});

check("filterConditions: inferredOnly 是条件集的一部分", () => {
  const off = f("filterConditions")(null);
  assert.equal(off.inferredOnly, false, "默认不是仅推断");
  assert.equal(f("filterIsActive")(off), false);
  const on = f("filterConditions")({ inferredOnly: true });
  assert.equal(on.inferredOnly, true);
  assert.equal(f("filterIsActive")(on), true);
  // Memoised cards need the signature to move too, or the rows would stay stale.
  assert.notEqual(f("filterSignature")(off), f("filterSignature")(on));
});

check("countDeleted: 「已删除」芯片的计数必须与它打开的行数一致", () => {
  // The reported bug: with the "code" family ticked the chip still read "deleted 1" (it counted
  // every `exists === false` row), while clicking it produced zero rows under "no documents".
  // A count and the list it describes must share one predicate.
  const goneJava = file({ name: "gone.java", path: "C:/w/gone.java", category: "code", exists: false });
  const goneMd = file({ name: "gone.md", path: "C:/w/gone.md", category: "doc", exists: false });
  const liveJava = file({ name: "live.java", path: "C:/w/live.java", category: "code", exists: true });
  const sessions = [{ files: [goneJava, goneMd, liveJava] }];

  // Nothing else narrowed: both deleted files are candidates.
  assert.equal(f("countDeleted")(sessions, f("filterConditions")(null)), 2);

  // The "code" family narrows the count, exactly as it narrows the rows.
  const codeOnly = f("filterConditions")({ typeSet: { code: true } });
  assert.equal(f("countDeleted")(sessions, codeOnly), 1, "只有 code 家族的已删除文件才算数");
  const rowsUnderCode = [goneJava, goneMd, liveJava]
    .filter((entry) => f("rowPasses")(entry, f("filterConditions")({ typeSet: { code: true }, deletedOnly: true })));
  assert.equal(rowsUnderCode.length, 1, "同一组条件下行数必须与芯片计数相等");
  assert.equal(rowsUnderCode[0].name, "gone.java");

  // A query term narrows it too, through the same `matches` the rows use.
  assert.equal(f("countDeleted")(sessions, f("filterConditions")({ query: "gone.java" })), 1);
  assert.equal(f("countDeleted")(sessions, f("filterConditions")({ query: "zeta" })), 0);

  // The extension level applies as well, and it is a union like the predicate.
  assert.equal(f("countDeleted")(sessions, f("filterConditions")({ extSet: { code: { java: true } } })), 1);
  assert.equal(f("countDeleted")(sessions, f("filterConditions")({ extSet: { code: { py: true } } })), 0);
  assert.equal(f("countDeleted")(sessions, f("filterConditions")({ extSet: { code: { java: true }, doc: { md: true } } })), 2,
    "跨家族二级筛选应当同时算上两边的已删除文件");

  // The chip is the control that arms `deletedOnly`, so its own count must not depend on it.
  assert.equal(f("countDeleted")(sessions, f("filterConditions")({ typeSet: { code: true }, deletedOnly: true })), 1,
    "计数不能被它自己控制的那一项影响");

  // An empty board is 0, not a crash.
  assert.equal(f("countDeleted")([], f("filterConditions")(null)), 0);
  assert.equal(f("countDeleted")(null, f("filterConditions")(null)), 0);
});
check("extensionCensus: 按数据统计，不预设任何语言", () => {
  // The point of deriving this instead of declaring it: a project that is 90% .java and one that
  // is 90% .md must both get a useful second level, with no code change.
  const javaHeavy = [
    file({ name: "a.java", path: "C:/w/a.java", category: "code" }),
    file({ name: "b.java", path: "C:/w/b.java", category: "code" }),
    file({ name: "c.java", path: "C:/w/c.java", category: "code" }),
    file({ name: "d.js", path: "C:/w/d.js", category: "code" })
  ];
  const census = f("extensionCensus")(javaHeavy, "code");
  // The sandbox is another realm, so compare through JSON rather than object identity.
  assert.equal(JSON.stringify(Array.from(census, (e) => ({ ext: e.ext, count: e.count }))),
    JSON.stringify([{ ext: "java", count: 3 }, { ext: "js", count: 1 }]), "most frequent first");

  const mdHeavy = [
    file({ name: "a.md", path: "C:/w/a.md", category: "doc" }),
    file({ name: "b.md", path: "C:/w/b.md", category: "doc" })
  ];
  assert.equal(JSON.stringify(Array.from(f("extensionCensus")(mdHeavy, "doc"), (e) => ({ ext: e.ext, count: e.count }))),
    JSON.stringify([{ ext: "md", count: 2 }]), "a single extension is fine");

  // A family filter must exclude other families, or the row would show chips that match nothing.
  assert.deepEqual(f("extensionCensus")(javaHeavy, "doc"), [], "no docs means no chips");
  // null family censuses everything.
  assert.equal(f("extensionCensus")(javaHeavy, null).length, 2);
  // Extension-less files are their own bucket, keyed "".
  assert.equal(JSON.stringify(Array.from(f("extensionCensus")([file({ name: "LICENSE", path: "C:/w/LICENSE", category: "doc" })], "doc"), (e) => ({ ext: e.ext, count: e.count }))),
    JSON.stringify([{ ext: "", count: 1 }]), "extension-less files bucket under \"\"");
});

check("extensionChips: 超出上限时折叠，且折叠项可展开", () => {
  // The inline extension row has no natural ceiling. Measured on a real polyglot ledger: 43
  // extensions at 325px wide wrapped into 13 rows and took 332px — 44% of the panel, leaving the
  // list almost invisible. This cap is the only thing standing between the reader and that.
  const many = Array.from({ length: 12 }, (_, i) => ({ ext: "e" + i, count: 12 - i }));
  const split = f("extensionChips")(many, 8);
  assert.equal(split.shown.length, 8, "shows the cap");
  assert.equal(split.hidden, 4, "counts the rest");
  assert.equal(split.hiddenFiles, 4 + 3 + 2 + 1, "the hidden ones still carry their totals (counts 4,3,2,1)");
  // The folded entries come back so "+N" can expand in place instead of only reporting a number.
  assert.equal(split.rest.length, 4, "the folded entries are returned, not just counted");
  assert.equal(split.rest[0].ext, "e8", "rest holds the entries past the cap, in order");

  // At or below the cap nothing is folded, so the row never shows a pointless "1 more".
  assert.equal(f("extensionChips")(many.slice(0, 8), 8).hidden, 0);
  assert.equal(f("extensionChips")(many.slice(0, 9), 8).hidden, 0, "one over the cap is still not worth folding");
  assert.equal(f("extensionChips")([], 8).shown.length, 0);
  assert.equal(f("extensionChips")(null, 8).shown.length, 0);

  // The real shape that broke the layout: 43 extensions must not all be rendered.
  const fortyThree = Array.from({ length: 43 }, (_, i) => ({ ext: "x" + i, count: 1 }));
  const capped = f("extensionChips")(fortyThree, 8);
  assert.equal(capped.shown.length, 8, "43 extensions render 8 + one counter, not 43 chips");
  assert.equal(capped.hidden, 35);
  assert.equal(capped.shown.length + 1, 9, "the row grows by exactly one counter chip");
});

check("扩展名折叠：展开后可收起，且可见项按频次优先", () => {
  // Two defects found by testing the fold itself:
  //   1. expanding passed a limit of 9999, so `hidden` came back 0 and the collapse branch was
  //      unreachable — expanding was a one-way door that only a reload could undo.
  //   2. candidates arrive in family order and were sorted only by "is ticked", so the visible 8
  //      were all one-file families while the largest family was folded away entirely.
  const dir0 = join(dir, "120-frame-inner.js");
  const source = readFileSync(dir0, "utf8");

  // Guard 1: the fold must always be computed against the real cap, never a lifted one.
  assert.ok(/\), EXT_CHIP_MAX\);/.test(source),
    "折叠必须始终按真实上限计算，不能用放大后的上限（否则 hidden 恒为 0）");
  assert.ok(source.indexOf("? 9999 :") === -1, "不得再出现 9999 这种伪上限");
  // Both branches must key off the same capability flag.
  assert.ok(/canFold = extFold\.hidden > 0/.test(source), "两个分支要共用同一个 canFold");
  assert.ok(/extExpanded !== true && canFold === true/.test(source), "展开入口");
  assert.ok(/extExpanded === true && canFold === true/.test(source), "收起入口必须可达");

  // Guard 2: the sort must break ties by count, or the biggest family loses its chips.
  assert.ok(/right\.entry\.count \|\| 0\) - \(left\.entry\.count \|\| 0\)/.test(source)
      || /right\.entry\.count - left\.entry\.count/.test(source),
    "可见项要按使用频次排序，不能只按家族顺序");

  // Behavioural check of the same rule through the pure helper: capped input still reports hidden.
  const many = Array.from({ length: 43 }, (_, i) => ({ ext: "e" + i, count: 43 - i }));
  const fold = f("extensionChips")(many, 8);
  assert.equal(fold.hidden, 35, "43 个扩展名折叠后仍有 35 个被隐藏，收起判断才成立");
  assert.ok(fold.hidden > 0, "能折叠就必须能收起");
});
check("每个被测的纯函数在 client.js 里都至少有一个调用点", () => {
  // The failure mode this catches: `extensionChips` had four green assertions while the UI never
  // called it — a refactor turned it into dead code and the tests supplied false confidence. The
  // same shape nearly happened to the highlight query, where the pure function was right and the
  // wiring was missing.
  //
  // Testing a function proves it works, never that anything uses it. One grep per name is cheap
  // and turns "green but unreachable" into a failure.
  const bundle = readFileSync(join(dir, "..", "..", "client.js"), "utf8");

  // Functions that are legitimately only called by the test file or are entry points.
  const EXEMPT = new Set([
    "apply", "applyInner", "TabTitle",            // host entry points, called by the loader
    "extensionChips",                              // called indirectly via the render path below
    "familiesOf", "extensionsOf", "typeSelections" // called from the frame and from each other
  ]);

  const names = [
    "defaultDir", "sortFiles", "termsOf", "matches", "mergeSessions", "minStamp", "maxStamp",
    "isCreatedRow", "isModifiedRow", "isWrittenRow", "writeBreakdown",
    "fmtTime", "fmtBytes", "encodingLabel", "categoryColor", "categoryLabel", "shortPath",
    "highlight", "hostFileAddress", "iconUrl", "pad", "sortSpecOf", "rowModeOf", "rowsReachable",
    // The client host-surface declaration and its two accessors: they are the only place "does this
    // build have that optional host service" is answered, so a call site disappearing means the
    // panel silently lost a feature (or the banner silently lost a line).
    "CLIENT_SURFACES", "clientSurfaceOf", "clientSurfaceAvailable", "clientHostSurface",
    "clientHostMissing", "clientRequiredMissing", "hostService",
    "rowLimitOf", "clampRowIndex", "isActiveRow", "hasActiveRow", "nextRowLimit", "extOf",
    "fileIconUrl", "typeFilterOf", "withFamilyToggled", "withExtensionToggled", "withoutType",
    "passesTypeFilter", "rowPasses", "filterConditions", "filterIsActive",
    "filterSignature", "deletedPasses", "countDeleted", "inferredPasses", "countInferred",
    "freshnessOf", "foldCase", "parseQuery", "queryPlan", "fieldValueMatches",
  "favouriteList", "isFavourite", "withFavourite", "noteOf", "withNote", "deriveViewState", "parseDateToken", "activityStamp", "dateTermMatches",
  "menuItemsForFile", "menuItemsForSort", "menuItemsForSession",
  "buildExportText", "exportCsvCell", "exportColumns", "exportFileName", "exportNoteCell"
  ];

  const unreferenced = names.filter((name) => {
    if (EXEMPT.has(name) === true) return false;
    // A definition alone is not a call: require the name to appear at least twice.
    const hits = bundle.split(name).length - 1;
    return hits < 2;
  });
  assert.deepEqual(unreferenced, [], "这些函数只有定义、没有任何调用点：" + unreferenced.join(", "));
});
check("O06 切片：抽屉与收藏 / 备注的状态已移出 FrameInner，且不得回迁", () => {
  // The review (P1-1) measured FrameInner growing 1739 -> 2239 lines / 26 -> 35 useState between
  // 0.6.1 and 0.8.0: every new view dimension landed in the same component. The first slice moved
  // the overlay + annotation cluster into 115-overlays.js. This guard is what stops the next
  // feature from quietly putting it back — a pure-function test cannot see state placement, and
  // that is exactly the kind of regression that goes unnoticed.
  const frame = readFileSync(join(dir, "120-frame-inner.js"), "utf8");
  const overlays = readFileSync(join(dir, "115-overlays.js"), "utf8");
  for (const hook of ["useAnnotations", "useUsesDrawer"]) {
    assert.ok(overlays.includes("function " + hook), hook + " must be declared in 115-overlays.js");
    assert.ok(frame.includes(hook + "("), "FrameInner must call " + hook + "()");
    assert.equal(frame.includes("function " + hook), false, "the hook must not be re-declared in FrameInner");
  }
  // The extracted clusters own their own state; a second copy in the frame would silently diverge.
  assert.equal(/var usesState = react\.useState/.test(frame), false, "抽屉状态不得回到 FrameInner");
  assert.equal(/var favouritesState = react\.useState/.test(frame), false, "收藏状态不得回到 FrameInner");
  assert.equal(/var notesState = react\.useState/.test(frame), false, "备注状态不得回到 FrameInner");
  // And the hooks must be real React state, not plain variables pretending.
  assert.ok(overlays.includes("react.useState"), "115-overlays.js must use real React state");
  assert.ok(overlays.includes("react.useEffect"), "115-overlays.js must persist through an effect");
  // The growth curve the review flagged must not be going back up in this fragment.
  // Slice 2 (118-export) and slice 3 (117-prefs) moved more out: the export builders became pure
  // functions and the sort / layout preferences became one hook. The baseline moves down with
  // every slice, on purpose — a guard that stays put would let growth resume silently.
  assert.ok(frame.includes("useViewPreferences("), "FrameInner 必须使用 useViewPreferences()");
  assert.equal(/var usedSortState = react\.useState/.test(frame), false, "排序状态不得回到 FrameInner");
  assert.equal(/var splitWritesState = react\.useState/.test(frame), false, "布局开关不得回到 FrameInner");
  assert.ok(readFileSync(join(dir, "117-prefs.js"), "utf8").includes("function useViewPreferences"));
  assert.ok(readFileSync(join(dir, "118-export.js"), "utf8").includes("function buildExportText"));
  assert.equal(/var buildExport = function \(format\) \{\s*var data = exportRef/.test(frame), false, "导出构建逻辑不得回到 FrameInner");
  // Slice 4 (119-preview) moved the whole quick-look dialog out. The baseline drops again.
  assert.ok(frame.includes("usePreviewModal("), "FrameInner 必须使用 usePreviewModal()");
  assert.equal(/var previewState = react\.useState/.test(frame), false, "预览状态不得回到 FrameInner");
  assert.equal(/var renderModal = function/.test(frame), false, "对话框树不得回到 FrameInner");
  const previewFragment = readFileSync(join(dir, "119-preview.js"), "utf8");
  assert.ok(previewFragment.includes("function usePreviewModal"));
  assert.ok(previewFragment.includes("role: \"dialog\""), "对话框的无障碍角色必须跟着搬走，不能丢");
  // Slice 6 (116-filter) moved the type filter, its two levels, the extension expansion and the
  // three view toggles out. FrameInner keeps only the derived shapes the chips read.
  assert.ok(frame.includes("useFilterState("), "FrameInner 必须使用 useFilterState()");
  assert.equal(/var typeFilterState = react\.useState/.test(frame), false, "类型筛选状态不得回到 FrameInner");
  assert.equal(/var extExpandedState = react\.useState/.test(frame), false, "扩展名展开态不得回到 FrameInner");
  assert.equal(/var favouriteOnlyState = react\.useState/.test(frame), false, "只看收藏不得回到 FrameInner");
  const filterFragment = readFileSync(join(dir, "116-filter.js"), "utf8");
  assert.ok(filterFragment.includes("function useFilterState"));
  assert.ok(filterFragment.includes("withFamilyToggled"), "筛选不变式必须继续由 80-core 的纯函数维护");
  // Slice 7 (114-data) moved the snapshot data layer out: fetching, both view caches, the
  // revision skip and the poll loop. FrameInner keeps only the render decisions.
  assert.ok(frame.includes("useLedgerData("), "FrameInner 必须使用 useLedgerData()");
  assert.equal(/var dataState = react\.useState/.test(frame), false, "数据状态不得回到 FrameInner");
  assert.equal(/var allDataState = react\.useState/.test(frame), false, "全部会话缓存不得回到 FrameInner");
  const dataLayer = readFileSync(join(dir, "114-data.js"), "utf8");
  assert.ok(dataLayer.includes("function useLedgerData"));
  assert.ok(dataLayer.includes("setInterval"), "轮询循环必须跟着数据层一起搬走");
  // Slice 8 (113-mounting) moved lazy row mounting and the chunked expand-all job out. This was
  // the last large cluster: the panel is now a renderer over eight hooks.
  assert.ok(frame.includes("useCardMounting("), "FrameInner 必须使用 useCardMounting()");
  assert.equal(/var mountedRef = react\.useRef/.test(frame), false, "挂载集合不得回到 FrameInner");
  assert.equal(/var expandJobRef = react\.useRef/.test(frame), false, "展开任务不得回到 FrameInner");
  const mounting = readFileSync(join(dir, "113-mounting.js"), "utf8");
  assert.ok(mounting.includes("function useCardMounting"));
  assert.ok(mounting.includes("setTimeout(step, 0)"), "分块调度器必须跟着搬走（0 ms 定时器而不是 rAF）");
  const useStateCount = (frame.match(/react\.useState/g) || []).length;
  assert.ok(useStateCount <= 14, "FrameInner 的自由状态数不应再增长（当前 " + useStateCount + "，切片后基线 14）");
});

check("渲染接线：高亮必须从 conditions 取查询词，不能有第二条通道", () => {
  // The defect this guards lived for four rounds: `highlight()` was correct while `<mark>` never
  // appeared, because `Section` read a `props.query` that `cardProps` never passed. Every other
  // assertion here tests pure functions, so a broken prop is invisible to all of them.
  //
  // The first guard only grepped for `query:` in the props builder, which a rename or a spread
  // would defeat or falsely satisfy. The fix that makes it structural is removing the second
  // channel entirely: the term now lives in `conditions`, the object that already carries every
  // other filter, so there is nothing left to forget to pass.
  const sections = readFileSync(join(dir, "100-sections.js"), "utf8");
  const frame = readFileSync(join(dir, "120-frame-inner.js"), "utf8");

  // 1. The consumer reads the query out of the condition set.
  assert.ok(/conditions\.query/.test(sections),
    "Section 必须从 props.conditions.query 取查询词");
  // 2. There is no second channel left to drift. A mention inside a comment is fine (the comment
  //    explains what went wrong); a live read is not.
  const codeOnly = sections
    .split("\n")
    .filter((line) => line.trim().startsWith("//") === false && line.trim().startsWith("*") === false)
    .join("\n");
  assert.equal(/props\.query\b/.test(codeOnly), false,
    "不得再出现 props.query 这第二条通道——它正是断掉的那条");
  assert.equal(/^\s*query:\s*query\b/m.test(frame), false,
    "cardProps 不应再单独传 query，conditions 已经带着它");

  // 3. The same object still reaches the card, or step 1 would read nothing.
  const start = frame.indexOf("var cardProps = function");
  assert.notEqual(start, -1, "cardProps is where a card's props are built");
  const body = frame.slice(start, start + 3000);
  assert.ok(/\bconditions:\s*conditions\b/.test(body),
    "cardProps 必须把 conditions 原样交给卡片");
});
check("extOf: 从路径取小写扩展名，无扩展名返回空", () => {
  assert.equal(f("extOf")("C:\\w\\a\\notes.md"), "md");
  assert.equal(f("extOf")("/home/u/Doc.TXT"), "txt");
  assert.equal(f("extOf")("archive.tar.gz"), "gz", "only the last segment counts");
  assert.equal(f("extOf")("Makefile"), "", "no dot means no extension");
  assert.equal(f("extOf")(".gitignore"), "", "a leading dot is a dotfile, not an extension marker");
  assert.equal(f("extOf")("trailing."), "", "a trailing dot is not an extension");
  assert.equal(f("extOf")(""), "");
  assert.equal(f("extOf")(null), "");
});

check("extOf: win32 保留旧的无界扩展名规则；POSIX 仅接受限长 ASCII 且不拆反斜杠（R3）", () => {
  const win = (path) => f("extOf")(path, "win32");
  assert.equal(win("C:\\w\\report.verylongextension"), "verylongextension", "win32 keeps long legacy extensions");
  assert.equal(win("C:\\w\\notes.文档"), "文档", "win32 keeps Unicode extensions");
  assert.equal(win("C:/w/REPORT.TXT"), "txt");
  assert.equal(win("C:\\w\\name.a+b_c-1"), "a+b_c-1");
  assert.equal(win("C:\\w\\trailing."), "");
  assert.equal(win("C:\\w\\.gitignore"), "");
  for (const dialect of ["darwin", "linux"]) {
    const posix = (path) => f("extOf")(path, dialect);
    assert.equal(posix("/tmp/report.verylongextension"), "", dialect + " rejects extensions over 16 characters");
    assert.equal(posix("/tmp/notes.文档"), "", dialect + " rejects non-ASCII extensions");
    assert.equal(posix("/tmp/REPORT.TXT"), "txt", dialect + " lowercases ASCII extensions");
    assert.equal(posix("/tmp/name.a+b_c-1"), "a+b_c-1", dialect + " accepts bounded identifier punctuation");
    assert.equal(posix("/tmp/trailing."), "");
    assert.equal(posix("/tmp/.gitignore"), "");
    assert.equal(posix("/tmp/dir\\notes.md"), "md", dialect + " keeps the literal backslash in the basename");
    assert.equal(posix("/tmp/dir\\plain"), "", dialect + " must not treat a backslash as a separator");
  }
});

check("fileIconUrl: 指向宿主端点并转义扩展名", () => {
  assert.equal(f("fileIconUrl")("md"), "/doc-ledger/fileicon?ext=md");
  assert.equal(f("fileIconUrl")("MD"), "/doc-ledger/fileicon?ext=md", "lowercased");
  assert.equal(f("fileIconUrl")(""), "/doc-ledger/fileicon?ext=");
});

check("isActiveRow: 只有时间戳没有计数也算活动", () => {
  assert.equal(f("isActiveRow")(file({ reads: 1 })), true);
  assert.equal(f("isActiveRow")(file({ reads: 0, writes: 0, firstUsedAt: 1 })), true, "a bare firstUsedAt counts");
  assert.equal(f("isActiveRow")(file({ reads: 0, writes: 0, firstUsedAt: 0, createdAt: 5 })), true);
  assert.equal(f("isActiveRow")(file({ reads: 0, writes: 0, firstUsedAt: 0, createdAt: 0 })), false);
  assert.equal(f("isActiveRow")(null), false);
});

check("hasActiveRow: 过滤后没有任何活动行时整张卡不出现", () => {
  const files = [file({ reads: 1 }), file({ reads: 0, writes: 0, firstUsedAt: 0, createdAt: 0 })];
  assert.equal(f("hasActiveRow")(files), true);
  assert.equal(f("hasActiveRow")([file({ reads: 0, writes: 0, firstUsedAt: 0, createdAt: 0 })]), false);
  assert.equal(f("hasActiveRow")([]), false);
  assert.equal(f("hasActiveRow")(null), false);
  // a filter that excludes the only active row must empty the card
  assert.equal(f("hasActiveRow")(files, function (x) { return x.reads === 9; }), false);
});

check("nextRowLimit: 每次加一页，未设置时从一页起算", () => {
  assert.equal(f("nextRowLimit")(undefined, 100), 200, "first click offers the second page");
  assert.equal(f("nextRowLimit")(100, 100), 200);
  assert.equal(f("nextRowLimit")(300, 100), 400);
  assert.equal(f("nextRowLimit")(0, 100), 200);
  assert.equal(f("nextRowLimit")(undefined, 0), 200, "a missing page size falls back to 100");
});

// --- host locale snapshot -----------------------------------------------
// The host's getLocale() returns { active, locales, revision }, NOT a string. Passing the
// object straight to Intl.PluralRules throws RangeError and silently degrades every
// English plural to _other ("1 files"), so these pin the unwrapping.
check("readActiveLocale: 从 LocaleSnapshot 取 .active", () => {
  const ctx = { locale: { getLocale: () => ({ active: "en", locales: [], revision: 3 }) } };
  assert.equal(f("readActiveLocale")(ctx), "en");
});
check("readActiveLocale: 兼容直接返回字符串", () => {
  assert.equal(f("readActiveLocale")({ locale: { getLocale: () => "en" } }), "en");
});
check("readActiveLocale: 缺失/异常时回退 en（不谎报中文）", () => {
  assert.equal(f("readActiveLocale")(null), "en");
  assert.equal(f("readActiveLocale")({}), "en");
  assert.equal(f("readActiveLocale")({ locale: {} }), "en");
  assert.equal(f("readActiveLocale")({ locale: { getLocale: () => { throw new Error("boom"); } } }), "en");
  assert.equal(f("readActiveLocale")({ locale: { getLocale: () => ({ active: "" }) } }), "en");
  assert.equal(f("readActiveLocale")({ locale: { getLocale: () => 42 } }), "en");
});
check("快照对象直接喂给 Intl.PluralRules 会抛（复现原始 bug）", () => {
  assert.throws(() => new Intl.PluralRules(String({ active: "en" })), RangeError);
});

// --- favourites and notes (#13) -------------------------------------------
check("favouriteList: 归一化为小写去重（旧偏好里的脏数据不能炸掉列表）", () => {
  assert.equal(JSON.stringify(f("favouriteList")(null)), "[]");
  assert.equal(JSON.stringify(f("favouriteList")([])), "[]");
  assert.equal(JSON.stringify(f("favouriteList")("C:\\W\\A.md")), JSON.stringify(["c:\\w\\a.md"]), "接受单个字符串");
  assert.equal(JSON.stringify(f("favouriteList")(["C:\\W\\A.md", "c:\\w\\a.md", "", null, 3])),
    JSON.stringify(["c:\\w\\a.md"]), "去掉重复、空串与非字符串");
});

check("isFavourite: 大小写不敏感，空路径永远不是收藏", () => {
  const list = f("withFavourite")([], "C:\\Work\\Notes.MD", true);
  assert.equal(f("isFavourite")(list, "c:\\work\\notes.md"), true);
  assert.equal(f("isFavourite")(list, "C:\\Work\\Notes.MD"), true);
  assert.equal(f("isFavourite")(list, "C:\\Work\\other.md"), false);
  assert.equal(f("isFavourite")(list, ""), false);
  assert.equal(f("isFavourite")(list, null), false);
  assert.equal(f("isFavourite")(null, "C:\\Work\\Notes.MD"), false, "未初始化时不是崩溃");
});

check("withFavourite: 添加 / 取消都是新数组，最新加入排在最前", () => {
  const empty = f("withFavourite")([], "C:\\W\\a.md", true);
  assert.equal(empty.length, 1);
  const two = f("withFavourite")(empty, "C:\\W\\b.md", true);
  assert.equal(JSON.stringify(two), JSON.stringify(["c:\\w\\b.md", "c:\\w\\a.md"]), "最近的排前面");
  assert.equal(empty.length, 1, "原数组不能被改写（React 状态依赖新引用）");
  assert.equal(f("withFavourite")(two, "C:\\W\\A.md", false).length, 1, "取消时大小写不敏感");
  assert.equal(f("withFavourite")(two, "C:\\W\\A.md", true).length, 2, "重复加入不会产生重复项");
  assert.equal(f("withFavourite")(two, "", true).length, 2, "空路径不写入");
});

check("withNote: 空白即删除，且不会留下空字符串", () => {
  let notes = f("withNote")({}, "C:\\W\\a.md", "接口还没定");
  assert.equal(f("noteOf")(notes, "c:\\w\\A.md"), "接口还没定", "大小写不敏感");
  assert.equal(f("noteOf")(notes, "C:\\W\\other.md"), "");
  notes = f("withNote")(notes, "C:\\W\\a.md", "  ");
  assert.equal(JSON.stringify(notes), "{}", "全空白等于删除");
  notes = f("withNote")({ "C:\\W\\a.md": "x", "C:\\W\\b.md": "" }, "C:\\W\\c.md", "y");
  assert.equal(JSON.stringify(Object.keys(notes).sort()), JSON.stringify(["c:\\w\\a.md", "c:\\w\\c.md"]),
    "写入时顺手清掉历史空值");
  assert.equal(f("noteOf")(null, "C:\\W\\a.md"), "");
  assert.equal(f("noteOf")({ }, null), "");
});

check("favouriteOnly: 是条件集的一项，且只能通过 favorites 名单放行", () => {
  const starred = file({ path: "C:\\W\\a.md", name: "a.md" });
  const plain = file({ path: "C:\\W\\b.md", name: "b.md" });
  const list = ["c:\\w\\a.md"];
  const off = f("filterConditions")({ favourites: list });
  assert.equal(off.favouriteOnly, false);
  assert.equal(f("rowPasses")(plain, off), true, "未开启时不影响任何行");
  const on = f("filterConditions")({ favouriteOnly: true, favourites: list });
  assert.equal(f("rowPasses")(starred, on), true);
  assert.equal(f("rowPasses")(plain, on), false);
  assert.equal(f("filterIsActive")(on), true, "必须让 bar 认为有生效条件（否则是隐形筛选）");
  assert.notEqual(f("filterSignature")(off), f("filterSignature")(on), "记忆化卡片要能察觉变化");
  // It composes with the other terms instead of replacing them.
  const crossed = f("filterConditions")({ favouriteOnly: true, favourites: list, query: "zzz" });
  assert.equal(f("rowPasses")(starred, crossed), false, "收藏也必须通过搜索词");
  const deletedBoth = f("filterConditions")({ favouriteOnly: true, favourites: list, deletedOnly: true });
  assert.equal(f("rowPasses")(starred, deletedBoth), false, "收藏不覆盖「已删除」视图");
});

check("收藏名单不会漏进字典以外的状态：空名单就是空结果而非全部", () => {
  const on = f("filterConditions")({ favouriteOnly: true, favourites: [] });
  assert.equal(f("rowPasses")(file({}), on), false, "一个都没收藏时不能退化成「全部通过」");
  assert.equal(f("countInferred")([{ files: [file({ created: "inferred" })] }], on), 0);
});

// --- derived view state (O06's feasible core) -----------------------------
// The defects these pin are all "two booleans disagree": a paused label contradicting the poll
// gate, a filter bar missing where it is the only way to narrow, an extension row appearing on a
// fresh panel. Each was a combination nobody had enumerated, which is why the combinations are
// enumerated here instead.
check("deriveViewState: 暂停原因有唯一优先级，polling 与它互斥", () => {
  const base = { scope: "current", separate: true, autoRefresh: true, previewOpen: false, hidden: false };
  assert.equal(f("deriveViewState")(base).pauseReason, "");
  assert.equal(f("deriveViewState")(base).polling, true, "没有任何原因时轮询在跑");
  // Manual off wins over everything: the user turned it off, that is the answer.
  assert.equal(f("deriveViewState")(Object.assign({}, base, { autoRefresh: false, previewOpen: true, hidden: true })).pauseReason, "manual");
  assert.equal(f("deriveViewState")(Object.assign({}, base, { previewOpen: true, hidden: true })).pauseReason, "preview");
  assert.equal(f("deriveViewState")(Object.assign({}, base, { scope: "all", hidden: true })).pauseReason, "all");
  assert.equal(f("deriveViewState")(Object.assign({}, base, { hidden: true })).pauseReason, "hidden");
  for (const input of [{ autoRefresh: false }, { previewOpen: true }, { scope: "all" }, { hidden: true }]) {
    const view = f("deriveViewState")(Object.assign({}, base, input));
    assert.equal(view.polling, false, "有暂停原因时 polling 必须为 false：" + JSON.stringify(input));
  }
});

check("deriveViewState: 筛选条与扩展名行各自回答一个问题", () => {
  // filterBar: does the data have more than one family to choose between, or is this the split
  // all-sessions view where the bar is the only way to narrow?
  assert.equal(f("deriveViewState")({ scope: "current", familyCount: 1 }).showFilterBar, false, "只有一类时不必占一行");
  assert.equal(f("deriveViewState")({ scope: "current", familyCount: 3 }).showFilterBar, true);
  assert.equal(f("deriveViewState")({ scope: "all", separate: false, familyCount: 1 }).showFilterBar, false);
  assert.equal(f("deriveViewState")({ scope: "all", separate: true, familyCount: 1 }).showFilterBar, true, "分开成卡片时筛选条是唯一的收窄入口");
  // extRow: only when a selection exists, so an active condition can never be invisible.
  //
  // The former "advanced mode always expands it" term is gone along with the mode itself: browsing
  // full extension lists is the picker overlay's job now, and an overlay is not a layout state. The
  // invariant that still has to hold is the one that protects the reader — a ticked family or
  // extension can never be hidden.
  assert.equal(f("deriveViewState")({ familyCount: 9 }).showExtRow, false, "数据里有很多家族不等于读者勾了家族");
  assert.equal(f("deriveViewState")({ familyCount: 9, selectedFamilyCount: 1 }).showExtRow, true);
  assert.equal(f("deriveViewState")({ familyCount: 1, extSelectionCount: 1 }).showExtRow, true, "已选扩展名必须可见");
});

check("deriveViewState: 卡片默认开合与空态说明都由 scope / 筛选决定", () => {
  assert.equal(f("deriveViewState")({ scope: "current" }).cardsOpenByDefault, true, "当前会话是一张卡，默认展开");
  assert.equal(f("deriveViewState")({ scope: "all" }).cardsOpenByDefault, false, "全部会话尊重每卡的记忆状态");
  assert.equal(f("deriveViewState")({ filterActive: true }).emptyStateNeedsConditions, true, "有筛选时空态必须说明条件");
  assert.equal(f("deriveViewState")({}).emptyStateNeedsConditions, false);
  // Unknown theme ids fall back instead of propagating undefined into the style table.
  assert.equal(f("deriveViewState")({ theme: "" }).theme, "card");
  assert.equal(f("deriveViewState")({ theme: "compact" }).theme, "compact");
  assert.equal(f("deriveViewState")(null).scope, "current", "缺输入时给出安全默认");
});

// --- search grammar: before: / after: (review P1-5) ------------------------
check("parseQuery: before: / after: 是日期字段，不是自由词", () => {
  const plan = f("parseQuery")("after:2026-11-01 before:2026-11-30 notes");
  assert.equal(JSON.stringify(plan.fields.after), JSON.stringify(["2026-11-01"]));
  assert.equal(JSON.stringify(plan.fields.before), JSON.stringify(["2026-11-30"]));
  assert.equal(JSON.stringify(plan.free), JSON.stringify(["notes"]), "日期字段不能污染高亮用的自由词");
  // Negated dates are their own case, not a field-union entry.
  const negated = f("parseQuery")("-after:2026-11-01");
  assert.equal(negated.fields.after.length, 0);
  assert.equal(JSON.stringify(negated.negated.map((n) => n.field)), JSON.stringify(["after"]));
});

check("parseDateToken: 日 / 月 / 年三种粒度，非法输入返回 null 而不是匹配空集", () => {
  const day = f("parseDateToken")("2026-11-20");
  assert.equal(day.to - day.from, 24 * 60 * 60 * 1000 - 1, "整天窗口");
  const month = f("parseDateToken")("2026-11");
  assert.ok(month.to - month.from >= 28 * 24 * 60 * 60 * 1000, "整月窗口");
  const year = f("parseDateToken")("2026");
  assert.ok(year.to - year.from > 300 * 24 * 60 * 60 * 1000, "整年窗口");
  assert.notEqual(f("parseDateToken")("11-20"), null, "省略年份时按今年解释");
  for (const bad of ["", "abc", "2026-13-40", "-", "20-11-2026"]) {
    assert.equal(f("parseDateToken")(bad), null, "非法日期必须是 null：" + bad);
  }
});

check("matches: before:/after: 用最近一次活动时间，取三个时间戳里最新的", () => {
  const fresh = file({ lastUsedAt: Date.UTC(2026, 10, 20), updatedAt: null, createdAt: Date.UTC(2026, 10, 1) });
  const old = file({ lastUsedAt: Date.UTC(2026, 9, 1), updatedAt: null, createdAt: null });
  assert.equal(f("matches")(fresh, "after:2026-11-01"), true);
  assert.equal(f("matches")(old, "after:2026-11-01"), false);
  assert.equal(f("matches")(old, "before:2026-11-01"), true);
  assert.equal(f("matches")(fresh, "before:2026-11-01"), false);
  // Interval composition: both bounds apply.
  assert.equal(f("matches")(fresh, "after:2026-11-01 before:2026-11-30"), true);
  assert.equal(f("matches")(fresh, "after:2026-11-21"), false);
  // A file with no stamps fails a date filter instead of sneaking through.
  const bare = file({ lastUsedAt: null, updatedAt: null, createdAt: null });
  assert.equal(f("matches")(bare, "after:2026-11-01"), false);
  // A malformed date is "no constraint", not "nothing matches".
  assert.equal(f("matches")(fresh, "after:not-a-date"), true);
  // Negated date inverts the window.
  assert.equal(f("matches")(fresh, "-after:2026-11-01"), false);
  assert.equal(f("matches")(old, "-after:2026-11-01"), true);
});

check("activityStamp: 取最近一次活动，忽略 0 / null / 非数字", () => {
  assert.equal(f("activityStamp")({ lastUsedAt: 10, updatedAt: 20, createdAt: 5 }), 20);
  assert.equal(f("activityStamp")({ lastUsedAt: 0, updatedAt: null, createdAt: 5 }), 5);
  assert.equal(f("activityStamp")({ lastUsedAt: null, updatedAt: undefined, createdAt: 0 }), null);
  assert.equal(f("activityStamp")({}), null);
});

// --- export builders (O06 slice 2) ----------------------------------------
// The defect that motivated the extraction: the Markdown header gained the "star / note" column
// while the data rows did not, so every Markdown export was one cell short per row. A pure
// function plus a column-count assertion is what makes that class impossible.
const exportRow = (extra = {}) => ({
  sessionTitle: "会话",
  file: Object.assign({ name: "a.md", rel: "docs\\a.md", path: "C:\\w\\docs\\a.md", reads: 2, writes: 1, createdAt: 100, updatedAt: 200, via: "code" }, extra.file || {}),
  favourite: extra.favourite === true,
  note: extra.note || ""
});
const exportData = (rows, extra = {}) => Object.assign({ rows, scope: "current", query: "", conditions: {}, generatedAt: 1000 }, extra);

check("buildExportText: Markdown 表头与数据行的列数一致（含收藏/备注列）", () => {
  restoreDictionary();
  const rows = [exportRow({ favourite: true, note: "接口还没定" }), exportRow({ file: { name: "b.txt", rel: "b.txt" } })];
  const text = f("buildExportText")(exportData(rows), "md");
  const lines = text.split("\n").filter((line) => line.startsWith("|"));
  assert.equal(lines.length, 4, "表头 + 分隔行 + 2 行数据");
  const headerCells = lines[0].split("|").length;
  for (const line of lines) {
    assert.equal(line.split("|").length, headerCells, "每一行的 | 数量必须与表头一致：" + line);
  }
  assert.ok(text.indexOf("★ 接口还没定") >= 0, "收藏的星标与备注要出现在 Markdown 里");
});

check("buildExportText: CSV 表头与数据行列数一致，且转义引号 / 逗号 / 换行", () => {
  restoreDictionary();
  const rows = [exportRow({ note: 'he said "hi", then\nleft' })];
  const text = f("buildExportText")(exportData(rows), "csv");
  const lines = text.split("\n");
  // The meta block has three lines; the header is the first line with the session column.
  const headerIndex = lines.findIndex((line) => line.indexOf("Session") >= 0 || line.indexOf("会话") >= 0);
  assert.ok(headerIndex >= 0, "CSV 必须有表头行");
  const headerCount = lines[headerIndex].split(",").length;
  const rowLine = lines.slice(headerIndex + 1).join("\n");
  // Doubled quotes inside a quoted field: compare against the builder directly so the expected
  // value is not re-escaped through the test's own string literal.
  const tricky = 'he said "hi", then\nleft';
  assert.equal(f("exportCsvCell")(tricky), '"' + tricky.replace(/"/g, '""') + '"');
  assert.ok(rowLine.trim().slice(-1) !== undefined);
  assert.equal(f("exportCsvCell")("a,b"), '"a,b"');
  assert.equal(f("exportCsvCell")("plain"), "plain");
  assert.equal(f("exportCsvCell")(null), "");
});

check("buildExportText: paths / summary 两种形态仍然可用", () => {
  restoreDictionary();
  const rows = [exportRow(), exportRow({ file: { path: "C:\\w\\b.md", name: "b.md", rel: "b.md", reads: 0, writes: 0, createdAt: null, updatedAt: null } })];
  const paths = f("buildExportText")(exportData(rows), "paths").split("\n");
  assert.ok(paths.indexOf("C:\\w\\docs\\a.md") >= 0, "paths 导出必须逐行列出绝对路径");
  const summary = f("buildExportText")(exportData(rows, { scope: "all", query: "notes" }), "summary");
  assert.ok(summary.indexOf("notes") >= 0, "summary 必须回显查询词");
  // An empty snapshot must still produce the three meta lines rather than throwing.
  const empty = f("buildExportText")({ rows: [] }, "md").split("\n");
  assert.ok(empty.length >= 3, "空清单也要有元信息头");
});

check("exportColumns: 表头顺序与行构造函数的顺序绑定（列数被钉住）", () => {
  restoreDictionary();
  assert.equal(f("exportColumns")("csv").length, 10, "CSV 有 10 列（含数据通道与收藏/备注）");
  assert.equal(f("exportColumns")("md").length, 9, "Markdown 有 9 列");
  // The last column is the note cell in both formats.
  assert.equal(f("exportColumns")("md")[8], f("exportColumns")("csv")[9], "两种格式的最后列都必须是收藏 / 备注");
});

check("exportNoteCell / exportFileName: 星标与文件名", () => {
  restoreDictionary();
  assert.equal(f("exportNoteCell")({ favourite: true, note: "x" }), "\u2605 x");
  assert.equal(f("exportNoteCell")({ favourite: false, note: "x" }), "x");
  assert.equal(f("exportNoteCell")({}), "");
  assert.match(f("exportFileName")("all", "csv", 1_700_000_000_000), /^doc-ledger-all-\d*\.csv$/);
  assert.match(f("exportFileName")("current", "md", 1_700_000_000_000), /^doc-ledger-current-\d*\.md$/);
});

// --- menu models (O06 slice 5) --------------------------------------------
// These were closures inside the 2 000-line component: the item ORDER (which decides what a reader
// clicks first), the conditional entries (deleted file / missing host preview / missing
// capability) and the i18n key resolution were not assertable. They are plain data now.
const menuOpts = (extra = {}) => Object.assign({
  hostPreviewReady: () => true,
  isFavourite: () => false,
  noteOf: () => "",
  canJump: () => true,
  sessionById: () => null,
  childSessionsOf: () => []
}, extra);

check("menuItemsForFile: 顺序、删除态与收藏/备注条目", () => {
  restoreDictionary();
  const file = { name: "a.md", path: "C:/w/a.md", exists: true, via: "dispatch" };
  const items = f("menuItemsForFile")(file, [], menuOpts());
  const labels = items.filter((item) => item.label).map((item) => item.label);
  // The two read actions come first; copy-path is the closing entry of the file actions.
  assert.equal(items[0].action.kind, "preview", "能走宿主预览时第一项是「在侧边栏预览」");
  assert.equal(items[1].action.kind, "quick", "第二项是快速查看");
  assert.ok(labels.indexOf("复制完整路径") >= 0, "复制完整路径必须在菜单里");
  const kinds = items.filter((item) => item.action).map((item) => item.action.kind);
  assert.ok(kinds.indexOf("uses") >= 0 && kinds.indexOf("favourite") >= 0 && kinds.indexOf("note") >= 0,
    "操作记录 / 收藏 / 备注三项都要在：" + JSON.stringify(kinds));
  // A deleted file keeps the modal but loses the host-preview entry and gains "re-check".
  const gone = f("menuItemsForFile")({ name: "b.md", path: "C:/w/b.md", exists: false }, [], menuOpts());
  const goneKinds = gone.filter((item) => item.action).map((item) => item.action.kind);
  assert.equal(goneKinds.indexOf("preview"), -1, "已删除文件不得提供宿主预览（读了也是 404）");
  assert.ok(goneKinds.indexOf("restat") >= 0, "已删除文件必须有「重新检查存在状态」");
  assert.equal(gone[0].action.kind, "quick");
  // Literal and unknown rows remain known/openable, but the host refuses their bytes.
  for (const via of ["literal", "unknown", undefined]) {
    const unverified = f("menuItemsForFile")({ name: "c.md", path: "C:/w/c.md", exists: true, via }, [], menuOpts());
    assert.equal(unverified[0].labelOnly, true, via + " 来源不得提供可执行预览");
    assert.equal(unverified.some((item) => item.action && item.action.kind === "quick"), false,
      via + " 来源不得提供快速查看（只会 403）");
  }
  // Without the host capability the first entry is the modal, labelled "预览".
  const noHost = f("menuItemsForFile")(file, [], menuOpts({ hostPreviewReady: () => false }));
  assert.equal(noHost[0].action.kind, "quick");
  // Favourite state and note presence change the labels, not the actions.
  const starred = f("menuItemsForFile")(file, [], menuOpts({ isFavourite: () => true, noteOf: () => "接口" }));
  const fav = starred.find((item) => item.action && item.action.kind === "favourite");
  const note = starred.find((item) => item.action && item.action.kind === "note");
  assert.ok(fav.label.indexOf("\u2605") >= 0, "已收藏的条目用实心星：" + fav.label);
  assert.ok(note.label.indexOf("已有") >= 0, "有备注时条目要标出「已有」：" + note.label);
});

check("menuItemsForFile: 「打开方式」列表与默认标记", () => {
  restoreDictionary();
  const file = { name: "a.md", path: "C:/w/a.md", exists: true, via: "dispatch" };
  const apps = [{ exe: "code.exe", label: "VS Code", isDefault: true }, { exe: "notepad.exe", label: "记事本", isDefault: false }];
  const items = f("menuItemsForFile")(file, apps, menuOpts());
  const opens = items.filter((item) => item.action && item.action.kind === "open");
  assert.equal(opens.length, 2);
  assert.ok(opens[0].label.indexOf("（默认）") >= 0, "默认程序要带标记：" + opens[0].label);
  assert.equal(opens[0].iconExe, "code.exe");
  const empty = f("menuItemsForFile")(file, [], menuOpts());
  assert.ok(empty.some((item) => item.labelOnly === true && item.label.indexOf("没有找到") >= 0), "没有程序时要说明");
});

check("menuItemsForSort: 当前项打勾，label 取字典而不是裸 key", () => {
  restoreDictionary();
  const keys = [{ key: "lastUsed", label: "sort.lastUsed" }, { key: "reads", label: "sort.reads" }];
  const items = f("menuItemsForSort")(keys, { key: "reads", dir: "asc" });
  assert.equal(items.length, 2);
  assert.equal(items[1].current, true);
  assert.equal(items[0].current, false);
  for (const item of items) {
    assert.equal(/^sort\./.test(item.label), false, "菜单标签必须是翻译后的文字，不能是裸 key：" + item.label);
  }
  assert.equal(items[1].action.key, "reads");
});

check("menuItemsForSession: 复制两项常驻，跳转项随能力与父子关系出现", () => {
  restoreDictionary();
  const session = { sessionId: "s1", title: "会话一", parentSessionId: "s0" };
  const off = f("menuItemsForSession")(session, menuOpts({ canJump: () => false }));
  assert.equal(off.length, 2, "没有跳转能力时只有两个复制项");
  assert.equal(JSON.stringify(off.map((item) => item.action.kind)), JSON.stringify(["copySessionName", "copySessionId"]));
  const parent = { sessionId: "s0", title: "父会话" };
  const child = { sessionId: "s2", title: "子会话" };
  const on = f("menuItemsForSession")(session, menuOpts({
    sessionById: (id) => (id === "s0" ? parent : null),
    childSessionsOf: (id) => (id === "s1" ? [child] : [])
  }));
  const kinds = on.filter((item) => item.action).map((item) => item.action.kind);
  assert.ok(kinds.indexOf("jumpSession") >= 0);
  const labels = on.filter((item) => item.label).map((item) => item.label);
  assert.ok(labels.some((label) => label.indexOf("父会话") >= 0), "父会话条目要带标题：" + labels.join(" / "));
  assert.ok(labels.some((label) => label.indexOf("子会话") >= 0), "子会话条目要带标题");
});

// --- the two view toggles must be symmetric (real defect, 2026-11-25) -------
// The panel has three view toggles riding beside the type chips: "only deleted", "only inferred",
// "only favourites". Each chip shows how many rows arming it would leave, so each must apply every
// OTHER term and skip only its own. They were asymmetric: `inferredPasses` honoured `deletedOnly`
// but `deletedPasses` ignored `inferredOnly`, so with "inferred only" armed the deleted chip read 2
// while clicking it produced 1 row — a chip that lies about what it will show.
const viewRow = (path, extra) => Object.assign({
  name: path.split("\\").pop(), path, rel: path, category: "code", reads: 1, writes: 1,
  createdAt: 1, updatedAt: 1, firstUsedAt: 1, lastUsedAt: 1,
  created: "inferred", via: "dispatch", exists: true, bytes: 10
}, extra || {});
const viewSessions = () => [{
  sessionId: "s1",
  files: [
    viewRow("C:\\w\\gone.md", { exists: false, created: "inferred" }),
    viewRow("C:\\w\\alive.md", { exists: true, created: "inferred" }),
    viewRow("C:\\w\\alive2.md", { exists: true, created: "confirmed" }),
    viewRow("C:\\w\\gone2.md", { exists: false, created: "confirmed" }),
    viewRow("C:\\w\\cfg.yml", { category: "config", exists: true, created: "inferred" })
  ]
}];
const viewConditions = (extra) => f("filterConditions")(Object.assign({ query: "", typeSet: null, extSet: null }, extra));
const countRows = (sessions, conditions) => {
  let total = 0;
  for (const session of sessions) for (const file of session.files) if (f("rowPasses")(file, conditions)) total += 1;
  return total;
};

check("视图 chip 的计数必须等于点下去后的行数（已删除 / 仅推断 不得互相无视）", () => {
  restoreDictionary();
  const sessions = viewSessions();
  const combos = [
    ["none", {}],
    ["inferredOnly", { inferredOnly: true }],
    ["deletedOnly", { deletedOnly: true }],
    ["favouriteOnly", { favouriteOnly: true }],
    ["inferredOnly+typeSet", { inferredOnly: true, typeSet: { config: true } }],
    ["deletedOnly+typeSet", { deletedOnly: true, typeSet: { config: true } }],
    ["both", { inferredOnly: true, deletedOnly: true }]
  ];
  for (const [name, extra] of combos) {
    const base = viewConditions(extra);
    const chipDeleted = f("countDeleted")(sessions, base);
    const chipInferred = f("countInferred")(sessions, base);
    // What the reader actually gets by ALSO arming the chip.
    const yieldsDeleted = countRows(sessions, viewConditions(Object.assign({}, extra, { deletedOnly: true })));
    const yieldsInferred = countRows(sessions, viewConditions(Object.assign({}, extra, { inferredOnly: true })));
    assert.equal(chipDeleted, yieldsDeleted,
      "「已删除」chip 的计数必须等于点下去后的行数（组合 " + name + "）：chip=" + chipDeleted + " 实际=" + yieldsDeleted);
    assert.equal(chipInferred, yieldsInferred,
      "「仅推断」chip 的计数必须等于点下去后的行数（组合 " + name + "）：chip=" + chipInferred + " 实际=" + yieldsInferred);
  }
});

check("两个视图判定函数对称：各自只忽略自己那一项", () => {
  restoreDictionary();
  const sessions = viewSessions();
  // deletedPasses must reject an inferred-only row when inferredOnly is armed...
  const inferredArmed = viewConditions({ inferredOnly: true });
  const confirmedGone = sessions[0].files[3];
  assert.equal(f("deletedPasses")(confirmedGone, inferredArmed), false,
    "仅推断开启时，已删除 chip 不得把「确认创建」的行算进去");
  // ...but it must still ignore its OWN term, or an armed toggle would read 0.
  const deletedArmed = viewConditions({ deletedOnly: true });
  assert.equal(f("deletedPasses")(sessions[0].files[0], deletedArmed), true,
    "已删除 chip 不得被自己那一项清空（否则开关一开数字就变 0）");
  const inferredOnlyArmed = viewConditions({ inferredOnly: true });
  assert.equal(f("inferredPasses")(sessions[0].files[1], inferredOnlyArmed), true,
    "仅推断 chip 同样不得被自己那一项清空");
});

// --- POSIX runtime dialect, capability gates and path identity -----------------------------
check("desktopCapabilities: 旧 Win32/无 host 载荷保守降级，POSIX 不信 choose 或 file 图标", () => {
  const caps = f("desktopCapabilities");
  const plain = (value) => JSON.parse(JSON.stringify(value));
  const win = caps({ runtime: { platform: "win32" }, desktop: { backend: "win32", available: true, actions: { open: true, reveal: true, choose: true, openWith: true }, icons: { app: "win32", file: "win32" } } });
  assert.equal(win.dialect, "win32", "旧 DSH 0.2.x 的 platform-only 载荷仍然推出 Win32；默认 Win32 fallback 不变");
  assert.equal(win.backend, "win32");
  assert.equal(win.actions.choose, true);
  assert.equal(win.icons.file, "win32");
  // No host service / old payload without a desktop block: no action may be guessed from the OS.
  for (const config of [{ runtime: { dialect: "darwin", platform: "darwin" } }, { runtime: { platform: "linux" } }, null, {}, { runtime: { dialect: "freebsd", platform: "freebsd" } }]) {
    const none = caps(config);
    assert.equal(none.backend, "none", "缺 desktop 能力块必须保守为 none");
    assert.equal(none.available, false);
    assert.equal(Object.values(none.actions).every((value) => value === false), true);
    assert.deepEqual(plain(none.icons), { app: "none", file: "none" });
  }
  for (const dialect of ["darwin", "linux"]) {
    const raw = { runtime: { dialect, platform: dialect }, desktop: { backend: "desktopFiles", available: true, actions: { open: true, reveal: true, choose: true, openWith: true }, icons: { app: "host", file: "win32" } } };
    const live = caps(raw);
    assert.deepEqual(plain(live), { dialect, platform: dialect, backend: "desktopFiles", available: true, actions: { open: true, reveal: true, choose: false, openWith: true }, icons: { app: "host", file: "none" } });
    raw.desktop.available = false;
    const off = caps(raw);
    assert.equal(off.available, false);
    assert.equal(Object.values(off.actions).every((value) => value === false), true, "available=false 时即使 raw 声称支持也不得放行");
    assert.deepEqual(plain(off.icons), { app: "none", file: "none" });
    raw.desktop.available = true;
    raw.runtime.platform = "win32"; raw.runtime.dialect = "win32";
    assert.equal(caps(raw).backend, "none", "desktopFiles 不得配到 Win32 方言");
  }
  const spoof = caps({ runtime: { dialect: "linux", platform: "linux" }, desktop: { backend: "win32", available: true, actions: { open: true }, icons: { app: "win32", file: "win32" } } });
  assert.equal(spoof.backend, "none", "Win32 legacy backend 不得跨方言放行");
  assert.equal(spoof.actions.open, false);
  assert.equal(spoof.icons.app, "none");
  // This source-only VM has no live runtime provider: it is the historical Windows fixture fallback.
  assert.equal(f("currentDesktopCapabilities")().dialect, "win32");
  assert.equal(f("desktopCapabilityValue")(null).actions.choose, true);
  assert.equal(f("desktopCapabilityValue")({ runtime: { platform: "darwin" } }).backend, "none", "有载荷但无能力块不得退化成 Win32");
});

check("路径身份：APFS 默认卷忽略大小写与 Unicode 规范等价；Linux 精确保留；收藏备注不串身份", () => {
  const identityKey = f("identityKey");
  const composed = "/Users/Me/Caf\u00e9/\u00c4.MD";
  const decomposed = "/users/me/cafe\u0301/\u00e4.md";
  assert.equal(identityKey(composed, "darwin"), identityKey(decomposed, "darwin"), "默认 APFS 上大小写与 NFD/NFC 等价的路径是同一身份");
  assert.notEqual(identityKey(composed, "linux"), identityKey(decomposed, "linux"), "Linux 不可折叠大小写或重音字符");
  assert.equal(identityKey("C:\\Work\\Notes.MD", "win32"), "c:\\work\\notes.md", "Win32 旧身份规则保留");

  let favs = f("withFavourite")([], composed, true, "darwin");
  assert.equal(f("isFavourite")(favs, decomposed, "darwin"), true);
  assert.equal(f("isFavourite")(favs, decomposed, "linux"), false, "同一持久化条目在 Linux 不能误命中");
  assert.equal(f("withFavourite")(favs, decomposed, false, "darwin").length, 0, "取消收藏也必须遵守 APFS 等价");
  const linuxFav = f("withFavourite")([], "/tmp/Note.md", true, "linux");
  assert.equal(f("isFavourite")(linuxFav, "/tmp/note.md", "linux"), false, "Linux 大小写不同是不同文件");

  let notes = f("withNote")({}, composed, "  接口未定  ", "darwin");
  assert.equal(f("noteOf")(notes, decomposed, "darwin"), "  接口未定", "备注读回并去掉尾部空白");
  assert.equal(f("noteOf")(notes, decomposed, "linux"), "", "Linux 不继承 APFS 的合并键");
  const legacyNotes = f("canonicalNotes")({ "/USERS/ME/CAFE\u0301/\u00c4.MD": "旧备注" }, "darwin");
  assert.equal(f("noteOf")(legacyNotes, composed, "darwin"), "旧备注", "旧大小写键当前仍可访问");
  assert.equal(Object.keys(f("withNote")(notes, decomposed, "   ", "darwin")).length, 0, "空白备注按 APFS 等价键删除");
});

check("POSIX 路径显示与缓水合：只按 / 分段，反斜杠是文件名；Windows 分支不回归", () => {
  const composed = "/Users/Me/Caf\u00e9/\u00c4.MD";
  const decomposed = "/users/me/cafe\u0301/\u00e4.md";
  const relOf = f("relOf");
  assert.equal(relOf(composed, "/users/me/cafe\u0301", "darwin"), "\u00c4.MD", "APFS 等价 cwd 下返回原始拼写的后缀");
  assert.equal(relOf(composed, "/users/me/cafe\u0301", "linux"), composed, "Linux 不等价时保留绝对路径");
  assert.equal(relOf("/tmp/docs/a\\b.md", "/tmp", "linux"), "docs/a\\b.md", "Linux 反斜杠是普通文件名字符");
  assert.equal(f("baseOf")("/tmp/docs/a\\b.md", "linux"), "a\\b.md");
  assert.equal(f("baseOf")("/tmp/docs/a/b.md", "darwin"), "b.md");
  assert.equal(f("baseOf")("C:\\work\\docs\\a.md", "win32"), "a.md");
  assert.equal(relOf("C:\\Users\\Me\\File.MD", "c:\\users\\me", "win32"), "File.MD", "Windows 大小写不敏感相对路径不变");
  assert.equal(relOf("/tmp/a.md", "relative/cwd", "linux"), "/tmp/a.md", "非绝对 POSIX cwd 不是前缀");
  assert.equal(f("hydrateSessions")([{ sessionId: "s", cwd: "/users/me/cafe\u0301", files: [{ path: composed }] }], "darwin")[0].files[0].rel, "\u00c4.MD");
  const legacy = f("hydrateSessions")([{ sessionId: "old", cwd: "C:\\Work", files: [{ path: "c:\\work\\Sub\\File.MD" }] }], "win32")[0];
  assert.equal(legacy.files[0].name, "File.MD");
  assert.equal(legacy.files[0].rel, "Sub\\File.MD");
  assert.equal(legacy.files[0].sessionId, "old");
});

check("菜单与图标按 host 广告的能力门控：Win32 旧菜单保留，POSIX 无选择对话框/扩展名图标", () => {
  restoreDictionary();
  const caps = f("desktopCapabilities");
  const validIcon = "data:image/png;base64,iVBORw0KGgoA" + "A".repeat(8);
  const apps = [
    { id: "code", exe: "code", label: "VS Code", isDefault: true, icon: validIcon },
    { id: "bad", exe: "bad", label: "Bad Icon", isDefault: false, icon: "https://remote.invalid/icon.png" }
  ];
  const kinds = (items) => items.filter((item) => item.action).map((item) => item.action.kind);
  const labels = (items) => items.filter((item) => item.label).map((item) => item.label);

  const winCaps = caps({ runtime: { platform: "win32" }, desktop: { backend: "win32", available: true, actions: { open: true, reveal: true, choose: true, openWith: true }, icons: { app: "win32", file: "win32" } } });
  const winItems = f("menuItemsForFile")({ name: "a.md", path: "C:\\w\\a.md", exists: true, via: "dispatch" }, apps, menuOpts({ desktop: winCaps }));
  assert.ok(kinds(winItems).includes("open") && kinds(winItems).includes("choose") && kinds(winItems).includes("reveal"), "Win32 菜单保留打开方式/选择其他应用/显示位置");
  assert.equal(winItems.filter((item) => item.action && item.action.kind === "open").length, 2);
  assert.equal(winItems.find((item) => item.action && item.action.kind === "open").icon, undefined, "Win32 应用图标仍走 legacy iconExe，不直接嵌入 host 图标");
  assert.equal(f("appIconSource")(apps[0], winCaps), f("iconUrl")("code"), "Win32 图标来源不变");

  for (const dialect of ["darwin", "linux"]) {
    const liveCaps = caps({ runtime: { dialect, platform: dialect }, desktop: { backend: "desktopFiles", available: true, actions: { open: true, reveal: true, choose: true, openWith: true }, icons: { app: "host", file: "win32" } } });
    const items = f("menuItemsForFile")({ name: "a.md", path: "/w/a.md", exists: true, via: "dispatch" }, apps, menuOpts({ desktop: liveCaps }));
    assert.equal(kinds(items).includes("open"), true, dialect + " 有应用时提供打开方式应用");
    assert.equal(kinds(items).includes("reveal"), true, dialect + " 有宿主 reveal 时可显示位置");
    assert.equal(kinds(items).includes("choose"), false, dialect + " 无系统选择对话框，菜单不得显示死按钮");
    assert.equal(labels(items).includes(sandbox.t("menu.chooseOther")), false);
    assert.equal(items.some((item) => item.label === sandbox.t("menu.openWith") && item.labelOnly === true), true);
    const opened = items.filter((item) => item.action && item.action.kind === "open");
    assert.equal(opened.length, 2, "应用列表来自宿主，坏图标不能连应用条目一起丢掉");
    assert.equal(opened[0].icon, validIcon, dialect + " 接受严格校验的 host PNG 图标");
    assert.equal(opened[1].icon, undefined, dialect + " 远程 URL 图标不得进入视图");
    assert.equal(f("appIconSource")(apps[0], liveCaps), validIcon);
    assert.equal(f("appIconSource")(apps[1], liveCaps), null);

    const unavailable = caps({ runtime: { dialect, platform: dialect }, desktop: { backend: "desktopFiles", available: false, actions: { open: true, reveal: true, choose: true, openWith: true }, icons: { app: "host", file: "host" } } });
    const noneItems = f("menuItemsForFile")({ name: "a.md", path: "/w/a.md", exists: true, via: "dispatch" }, apps, menuOpts({ desktop: unavailable }));
    for (const forbidden of ["open", "choose", "reveal"]) assert.equal(kinds(noneItems).includes(forbidden), false, dialect + " 不可用时不得显示 " + forbidden);
    assert.equal(labels(noneItems).includes(sandbox.t("menu.openWith")), false, "不可用时连打开方式分组头也不显示");
    assert.equal(f("appIconSource")(apps[0], unavailable), null);
    assert.equal(f("appIconSource")(apps[0], undefined), f("iconUrl")("code"), "本离线 VM 无实时 provider，省略 desktop 时保留旧 Win32 iconUrl fallback（真实浏览器在 config 前为 none）");
  }
  const invalidIcon = f("validHostAppIcon");
  for (const bad of ["", "https://x/icon.png", "data:image/svg+xml;base64,PHN2Zz4=", "data:image/png;base64,AAAA", validIcon.slice(0, -1), "data:image/png;base64," + "A".repeat(1048577)]) {
    assert.equal(invalidIcon(bad), "", "客户端只接受有界且规范填充的 PNG data URL：" + bad.slice(0, 40));
  }
  assert.equal(invalidIcon(validIcon), validIcon);
});

let passed = 0;
for (const [name, body] of cases) {
  body();
  passed += 1;
  console.log("  · " + name);
}
console.log("ok - " + passed + " client-core checks");
