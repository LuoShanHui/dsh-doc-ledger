#!/usr/bin/env node
/**
 * roadmap-check.mjs — 路线图层的 fail-closed 体检门禁。
 *
 * 为什么需要它（实测依据）：
 *   · 本仓的 17 支门禁（366 条断言）全部覆盖**代码**，**没有一支覆盖「结论层」**。
 *   · docs/ 下 28 个 md、18 份 release notes 各自陈述数字；历史已出现过
 *     「同一个事实多份拷贝 / 口径漂移」导致的返工（见 team/LEARNINGS.md）。
 *   · 本脚本给「方向层」加三道闸：方向数下限、每条方向有**可达**证据锚点、
 *     文档里引用的数字与实测一致；外加「任务集不是空表」这一道。
 *
 * 定位与边界（务必一起读）：
 *   · 本脚本**只读**仓库与 run 目录，**不写任何文件**，**不发起网络请求**，**零依赖**。
 *   · 锚点匹配用「子串命中」而不是 AST —— 沿用本仓 scan-single-source.mjs 的既有取舍：
 *     中文无词边界，宁可多算不可零命中。代价是**可能假绿**，所以脚本打印命中行号供人工复核。
 *   · 「可达」的定义：本仓允许在正文里用**裸文件名**（如 `index.js`）指代仓库内唯一文件；
 *     此时按「仓库内唯一同名文件」解析；若同名文件多处，则要求写全相对路径。
 *     这条比「必须写全路径」宽松，但比「不检查」严格 —— 编造的路径仍然会被判不可达。
 *
 * 用法：
 *   node tools/roadmap-check.mjs                 # 自动定位仓库根与 run 目录
 *   node tools/roadmap-check.mjs --root <dir> --run-dir <dir>
 *
 * 退出码：0 = 全过；1 = 有断言失败；2 = 用法/输入错。
 */

import { readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { join, dirname, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(join(HERE, ".."));
const RUN_REL = "team/分析一些现在的项目还有哪些方向可-072223";
const ROADMAP_REL = "docs/roadmap.md";

function parseArgs(argv) {
  const out = { root: REPO_ROOT, runDir: join(REPO_ROOT, RUN_REL), runDirExplicit: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--root") out.root = resolve(String(argv[++i] ?? ""));
    else if (a === "--run-dir") { out.runDir = resolve(String(argv[++i] ?? "")); out.runDirExplicit = true; }
    else if (a === "--help" || a === "-h") out.help = true;
    else if (a.startsWith("--")) throw new Error("unknown option: " + a);
  }
  return out;
}

const ARGS = parseArgs(process.argv.slice(2));
if (ARGS.help) {
  console.log("usage: node tools/roadmap-check.mjs [--root <dir>] [--run-dir <dir>]");
  process.exit(0);
}
if (!existsSync(ARGS.root)) { console.error("root not found: " + ARGS.root); process.exit(2); }
// The run directory lives under the gitignored `team/`, so a CI checkout has none. The default
// lookup is therefore optional: the two run-dir checks report "skipped (no run dir)" instead of
// failing the whole suite. An EXPLICIT --run-dir that is not there is still a usage error — a
// typo must not pass silently.
if (ARGS.runDirExplicit && !existsSync(ARGS.runDir)) { console.error("run dir not found: " + ARGS.runDir); process.exit(2); }

/** Read a file as UTF-8 from the repo root; missing ⇒ null. */
function readText(rel) {
  const fp = join(ARGS.root, rel);
  if (!existsSync(fp) || !statSync(fp).isFile()) return null;
  try { return readFileSync(fp, "utf8"); } catch { return null; }
}

/** Count LF-delimited lines the way node reads them (never Windows Get-Content). */
function countLines(text) { return text.split("\n").length; }

/** Every file under the repo root, relative and POSIX-separated. */
function allRepoFiles() {
  const out = [];
  const skip = new Set(["node_modules", ".git", "tools/harness/vendor"]);
  const walk = (dir, rel) => {
    let entries;
    try { entries = readdirSync(join(ARGS.root, dir), { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const r = rel ? rel + "/" + e.name : e.name;
      if (skip.has(r)) continue;
      if (e.isDirectory()) walk(dir + "/" + e.name, r);
      else out.push(r);
    }
  };
  walk("", "");
  return out;
}
const REPO_FILES = allRepoFiles();

/**
 * Resolve a file reference written in the roadmap to a repo-relative path.
 * - a path with a slash is taken as repo-relative (and must exist);
 * - a bare filename resolves only if it is unique in the repo.
 * Returns null when it cannot be resolved.
 */
function resolveRef(ref) {
  const clean = String(ref).replace(/\\/g, "/").replace(/^\.\//, "");
  if (clean.includes("/")) {
    return existsSync(join(ARGS.root, clean)) ? clean : null;
  }
  // A root-level file wins over a same-named file deeper in the tree: the roadmap
  // writes "package.json" / "README.md" meaning the repo root copy.
  if (REPO_FILES.includes(clean)) return clean;
  const hits = REPO_FILES.filter((f) => basename(f) === clean);
  return hits.length === 1 ? hits[0] : null;
}

/** The distinct file references a block of roadmap prose makes. */
function refsIn(block) {
  const out = new Set();
  for (const m of block.matchAll(/`([A-Za-z0-9_][A-Za-z0-9_.\/-]*\.(?:js|mjs|json|md|yml|yaml))`/g)) {
    out.add(m[1]);
  }
  return [...out];
}

/**
 * Whether a number in the roadmap is a HISTORICAL figure rather than a current-state claim.
 *
 * The roadmap records what a number WAS before a change ("压缩前 497,957") and what it IS now.
 * A current-state rule must only judge the latter — otherwise a document that honestly records
 * the history could never satisfy its own gate.
 *
 * The qualifier can sit before or after the number, so both sides are inspected.
 */
const HISTORICAL_MARKERS = /压缩前|压缩后|之前|原先|旧值|旧体积|历史|从\s*\d/;
function isHistoricalClaim(text, index) {
  const before = text.slice(Math.max(0, index - 60), index);
  const after = text.slice(index, index + 60);
  return HISTORICAL_MARKERS.test(before) || HISTORICAL_MARKERS.test(after);
}

const cases = [];
function check(name, body) { cases.push([name, body]); }

const ROADMAP = readText(ROADMAP_REL);
const RESEARCH = readText(RUN_REL + "/RESEARCH.md");
const TASKS_RAW = readText(RUN_REL + "/TASKS.json");

check("ROADMAP.md 存在且非空", () => {
  assert(ROADMAP !== null, "找不到 " + ROADMAP_REL + "（先产出路线图）");
  assert(ROADMAP.trim().length > 400, "ROADMAP.md 内容过短，疑似空交付");
  return ROADMAP.length;
});

check("事实层存在且先于方向层（run 目录在时强制；CI 无 run 目录则跳过）", () => {
  // The run directory is gitignored, so a CI checkout has no RESEARCH.md. The roadmap
  // itself is tracked (docs/roadmap.md); the fact layer is a per-run artifact. When the
  // run dir IS present (a local run), the dependency is enforced.
  if (RESEARCH === null) {
    if (existsSync(ARGS.runDir)) {
      throw new Error("run 目录存在但 " + RUN_REL + "/RESEARCH.md 缺失 —— 事实层必须先于方向层存在");
    }
    return "skipped (no run dir)";
  }
  assert(RESEARCH.length > 1500, "RESEARCH.md 内容过短，疑似空交付");
  return RESEARCH.length;
});

check("ROADMAP.md 至少 8 条编号方向（D1..Dn）", () => {
  const ids = [...new Set([...ROADMAP.matchAll(/^### (D\d+)\b/gm)].map((m) => m[1]))];
  assert(ids.length >= 8, "方向数不足：" + ids.length + "（要求 ≥ 8）");
  return ids.length;
});

check("每条方向的「问题」陈述都带证据等级标签（[实测] / [静态] / [未验证]）", () => {
  // The label must sit on the PROBLEM STATEMENT — that is the claim the direction rests on.
  // Requiring it "somewhere in the block" was too weak: removing one label out of several
  // still passed, so a direction could silently lose its grading.
  const blocks = ROADMAP.split(/^### (?=D\d+\b)/m).slice(1);
  const missing = [];
  for (const block of blocks) {
    const id = (block.match(/^(D\d+)/) || [])[1];
    const problem = block.split(/\n/).find((l) => l.includes("**问题**"));
    if (problem === undefined) { missing.push(id + "（没有「问题」陈述）"); continue; }
    if (!/[\[［](实测|静态|未验证)[\]］]/.test(problem)) missing.push(id);
  }
  assert(missing.length === 0, "以下方向的「问题」陈述缺证据等级标签：" + missing.join(", "));
  return blocks.length;
});

check("每条方向都有可回指的证据锚点（至少一个文件引用）", () => {
  const blocks = ROADMAP.split(/^### (?=D\d+\b)/m).slice(1);
  const missing = [];
  for (const block of blocks) {
    const id = (block.match(/^(D\d+)/) || [])[1];
    if (refsIn(block).length === 0) missing.push(id);
  }
  assert(missing.length === 0, "以下方向没有可回指的证据锚点：" + missing.join(", "));
  return blocks.length;
});

check("证据锚点在仓库里可达（裸文件名须唯一）", () => {
  const blocks = ROADMAP.split(/^### (?=D\d+\b)/m).slice(1);
  const unreachable = [];
  for (const block of blocks) {
    const id = (block.match(/^(D\d+)/) || [])[1];
    for (const ref of refsIn(block)) {
      if (resolveRef(ref) === null) unreachable.push(id + " → " + ref);
    }
  }
  assert(unreachable.length === 0, "以下锚点在仓库里不可达（不存在或同名多处）：" + unreachable.join("; "));
  return blocks.length;
});

check("ROADMAP.md 三档齐备（快赢 / 主线 / 战略）", () => {
  const headings = [...ROADMAP.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1]);
  const tiers = ["快赢", "主线", "战略"];
  const missing = tiers.filter((t) => !headings.some((h) => h.includes(t)));
  assert(missing.length === 0, "ROADMAP.md 缺少档位章节标题：" + missing.join(", ") + "；现有标题：" + headings.join(" / "));
  return tiers.length;
});

check("ROADMAP.md 有「明确不做的事」段（禁止静默丢弃）", () => {
  // Match the SECTION, not any occurrence of the word — the word appears in prose too,
  // so a prose-only mention would let a deleted section pass.
  // Match the SECTION HEADING, not any occurrence of the word: prose mentions (a direction
  // that says "本节不做 X") would otherwise satisfy this rule while the section is gone.
  const sections = [...ROADMAP.matchAll(/^##\s+(.+)$/gm)];
  const idx = sections.findIndex((m) => /(明确不做|不做的事)/.test(m[1]));
  assert(idx >= 0, "ROADMAP.md 缺少「明确不做的事」章节标题；现有标题：" + sections.map((m) => m[1]).join(" / "));
  const start = sections[idx].index;
  const end = idx + 1 < sections.length ? sections[idx + 1].index : ROADMAP.length;
  const body = ROADMAP.slice(start, end);
  assert(body.includes("|"), "「不做的事」章节必须是一张表格（每行：不做的事 | 原因）");
  const rows = body.split("\n").filter((l) => /^\|/.test(l) && !/^\|[\s\-:|]+\|$/.test(l));
  assert(rows.length >= 3, "「不做的事」章节的表格行不足（至少 1 条不做项 + 表头 + 分隔行）");
  return rows.length - 1;
});

check("ROADMAP.md 引用的源码当前行数与实测一致（LF 口径；历史值不参与判定）", () => {
  const measured = {
    "index.js": countLines(readText("index.js") ?? ""),
    "src/client/120-frame-inner.js": countLines(readText("src/client/120-frame-inner.js") ?? ""),
    "client.js": countLines(readText("client.js") ?? ""),
  };
  // Sentence-level again: a sentence may carry both "压缩前 … 9,141 行" and the current count,
  // and only the current one is a claim about the present.
  const claims = [];
  for (const sentence of ROADMAP.split(/[。\n]/)) {
    // Find EVERY (file, number) pair in the sentence and judge each pair on its own: a
    // sentence can mention two files ("拆到 lib/exists-cache.js ⇒ index.js 降到 2,986 行"),
    // and each number belongs to the file it follows.
    const pairs = [...sentence.matchAll(/`([A-Za-z0-9_][A-Za-z0-9_.\/-]*\.(?:js|mjs))`([^\n]{0,40}?)(\d[\d,]*)\s*行/g)];
    for (const m of pairs) {
      const ref = resolveRef(m[1]);
      if (ref === null) continue;
      // Attribution: the number belongs to THIS file only when nothing else intervenes.
      // If another file is named between the reference and the number, or the gap mentions a
      // FUNCTION ("apply() 2,515 行"), the number is about that other thing, not this file.
      if (/`[A-Za-z0-9_][A-Za-z0-9_.\/-]*\.(?:js|mjs)`/.test(m[2])) continue;
      if (/\b(?:apply|function|方法|函数)\b/.test(m[2])) continue;
      // A target threshold ("≤ 1200 行") is not a current-state claim.
      if (/[<\u2264\u2265\u2266\u2267]/.test(sentence)) continue;
      // Neither is a historical figure.
      if (/压缩前|压缩后|之前|原先|旧值|历史/.test(sentence) && !/现在是|当前|压到|降到|变为/.test(sentence)) continue;
      claims.push({ ref, n: Number(m[3].replace(/,/g, "")), sentence: sentence.trim().slice(0, 80) });
    }
  }
  assert(claims.length > 0, "ROADMAP.md 没有可核对的源码行数引用");
  const wrong = claims.filter((c) => c.n !== countLines(readText(c.ref) ?? ""));
  assert(wrong.length === 0,
    "ROADMAP.md 的行数与实测不符：" + wrong.map((c) => c.ref + "=" + c.n + "（" + c.sentence + "）").join(", "));
  return claims.length;
});

check("ROADMAP.md 引用的 i18n key 数与实测一致", () => {
  const locale = readText("src/client/10-locale.js");
  assert(locale !== null, "找不到 src/client/10-locale.js");
  const zhBlock = locale.slice(locale.indexOf("var zh = {"), locale.indexOf("var en = {"));
  const keyCount = [...zhBlock.matchAll(/^\s+"[^"]+":/gm)].length;
  const claims = [...ROADMAP.matchAll(/(\d+)\s*keys\b/g)].map((m) => Number(m[1]));
  assert(claims.length > 0, "ROADMAP.md 没有引用 i18n key 数");
  const wrong = claims.filter((n) => n !== keyCount);
  assert(wrong.length === 0, "ROADMAP.md 写的 i18n key 数 " + wrong.join(",") + " 与实测 " + keyCount + " 不符");
  return keyCount;
});

check("ROADMAP.md 引用的 client.js 当前体积与实测一致（历史值不参与判定）", () => {
  const size = statSync(join(ARGS.root, "client.js")).size;
  // Judge per SENTENCE, not per number: a sentence may carry both the old and the new size
  // ("由 497,957 字节压到 281,134 字节"). The sentence's CURRENT claim is the size it ends on.
  // A sentence that only mentions the old size (marked "压缩前") is history and is skipped.
  const sentences = ROADMAP.split(/[。\n]/);
  const current = [];
  for (const sentence of sentences) {
    if (!sentence.includes("client.js")) continue;
    const sizes = [...sentence.matchAll(/(\d[\d,]{3,})\s*(?:字节|B\b)/g)];
    if (sizes.length === 0) continue;
    // The current size is the LAST size the sentence lands on.
    const value = Number(sizes[sizes.length - 1][1].replace(/,/g, ""));
    // If the sentence is explicitly about the old size, skip it.
    if (/压缩前|压缩后|之前|原先|旧值|旧体积|历史/.test(sentence) && !/压到|降到|变为|现在是|当前/.test(sentence)) continue;
    current.push({ value, sentence: sentence.trim().slice(0, 90) });
  }
  assert(current.length > 0, "ROADMAP.md 没有可核对的 client.js 体积引用");
  const wrong = current.filter((c) => c.value !== size);
  assert(wrong.length === 0,
    "ROADMAP.md 写的 client.js 当前体积与实测 " + size + " 不符：" + wrong.map((c) => c.value + "（" + c.sentence + "）").join("; "));
  return size;
});

check("TASKS.json 的 tasks 非空且无未终态残留（run 目录在时强制）", () => {
  if (TASKS_RAW === null) {
    if (existsSync(ARGS.runDir)) throw new Error("run 目录存在但 " + RUN_REL + "/TASKS.json 缺失");
    return "skipped (no run dir)";
  }
  const tasks = JSON.parse(TASKS_RAW).tasks;
  assert(Array.isArray(tasks) && tasks.length > 0, "TASKS.json 的 tasks 为空 —— 收尾时不得留空");
  const stuck = tasks.filter((t) => ["claimed", "in_progress", "rework", "failed", "cancelled"].includes(t.status));
  assert(stuck.length === 0, "以下任务留在非终态（交付前必须结算）：" + stuck.map((t) => t.id + ":" + t.status).join(", "));
  const missing = tasks.filter((t) => !t.id || !t.owner || !t.title || !Array.isArray(t.acceptance) || t.acceptance.length === 0);
  assert(missing.length === 0, "以下任务字段不全：" + missing.map((t) => t.id || "?").join(", "));
  return tasks.length;
});

check("TASKS.json 的 dependsOn 指向存在的任务 id", () => {
  if (TASKS_RAW === null) return "skipped (no run dir)";
  const tasks = JSON.parse(TASKS_RAW).tasks;
  const ids = new Set(tasks.map((t) => t.id));
  const dangling = [];
  for (const t of tasks) for (const dep of t.dependsOn || []) if (!ids.has(dep)) dangling.push(t.id + " → " + dep);
  assert(dangling.length === 0, "依赖指向不存在的任务：" + dangling.join(", "));
  return tasks.length;
});

check("TASKS.json 每条任务的 acceptance 都可机判（含阈值/命令/匹配式）", () => {
  if (TASKS_RAW === null) return "skipped (no run dir)";
  const tasks = JSON.parse(TASKS_RAW).tasks;
  const soft = [];
  for (const t of tasks) {
    const machine = t.acceptance.some((a) =>
      /node |npm |git |\bexit\b|退出码|\d\s*(?:字节|行|条|个|项|keys)|>=|<=|≤|≥|==/.test(String(a)));
    if (!machine) soft.push(t.id);
  }
  assert(soft.length === 0, "以下任务的验收没有可机判的阈值/命令：" + soft.join(", "));
  return tasks.length;
});

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

let failures = 0;
for (const [name, body] of cases) {
  try {
    const detail = body();
    console.log("  ok  " + name + (detail === undefined ? "" : " (" + detail + ")"));
  } catch (error) {
    failures += 1;
    console.log("  FAIL " + name + " — " + (error && error.message ? error.message : String(error)));
  }
}

if (failures > 0) {
  console.log("FAILED " + failures + " of " + cases.length + " roadmap checks");
  process.exit(1);
}
console.log("ok - " + cases.length + " roadmap checks");
