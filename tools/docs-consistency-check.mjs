/**
 * Documentation ↔ code consistency check (O10).
 *
 * `readme-check` only proves the two README editions agree with EACH OTHER; it never reads the
 * code or the config. That is why a "documentation-only" release (0.6.1) could ship a SECURITY.md
 * that still described the pre-rebinding defence model, and a README claiming three CI Node legs
 * while ci.yml had two. This script derives every fact from a SINGLE SOURCE and asserts that the
 * documents, the marketplace material and the source comments agree with it:
 *
 *   - assertion totals: by actually running each tool and reading its `ok - N` line;
 *   - i18n key count: from the real zh dictionary;
 *   - CI matrix: from .github/workflows/ci.yml;
 *   - defence list: from SECURITY.md's own numbered claims + route-check's real output;
 *   - version / os / engines / files: from package.json;
 *   - theme count / ids: from src/client/70-styles.js.
 *
 * If a number is edited in only one place, `npm test` fails here. No dependencies.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (rel) => readFileSync(join(root, rel), "utf8");
const pkg = JSON.parse(read("package.json"));
const zhReadme = read("README.zh.md");
const enReadme = read("README.md");
const security = read("SECURITY.md");
const i18nDoc = read("docs/i18n.md");
const market = read("docs/market-submission.md");
const registry = JSON.parse(read("docs/plugin-registry-entry.json"));

const cases = [];
function check(name, body) { cases.push([name, body]); }

const VERSION = pkg.version;

// --- suite totals, derived by running every check script ---------------------
const TEST_SCRIPT = pkg.scripts.test;
const toolPaths = [...TEST_SCRIPT.matchAll(/node (tools\/[\w.-]+\.mjs)/g)].map((m) => m[1]);
assert.ok(toolPaths.length >= 12, "npm test should name every check script");

/** Run one check script and return the number of assertions it reports (i18n counts as 1 suite). */
function suiteCount(rel) {
  const args = rel.endsWith("release-gate.mjs") ? ["--self-test"] : [];
  if (rel === "tools/i18n-check.mjs") {
    const run = spawnSync(process.execPath, [join(root, rel), ...args], { cwd: root, encoding: "utf8" });
    assert.equal(run.status, 0, rel + " failed while deriving the suite total: " + (run.stderr || "").slice(0, 400));
    assert.match(run.stdout, /^ok - \d+ i18n keys/m, rel + " must print its key count");
    return 1;
  }
  const run = spawnSync(process.execPath, [join(root, rel), ...args], { cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  assert.equal(run.status, 0, rel + " failed while deriving the suite total: " + (run.stderr || "").slice(0, 400));
  const match = String(run.stdout).match(/^ok - (\d+) /m);
  assert.ok(match !== null, rel + " must end with an 'ok - N ...' summary line");
  return Number(match[1]);
}

const counts = toolPaths.filter((rel) => !rel.endsWith("docs-consistency-check.mjs")).map(suiteCount);
const routeCount = counts[toolPaths.indexOf("tools/route-check.mjs")];

check("npm test 的总数与两版 README 的逐支拆分数一致（数字由实际运行派生）", () => {
  // This suite is the last entry in `npm test` and by now every case is declared, so its own reported
  // count is `cases.length` — using it keeps the README total honest instead of hard-coding one.
  const breakdown = counts.concat([cases.length]);
  const suiteN = breakdown.reduce((a, b) => a + b, 0);
  const enTotal = (enReadme.match(/\*\*(\d+) checks\*\*/) || [])[1];
  const zhTotal = (zhReadme.match(/\*\*(\d+) 项\*\*/) || [])[1];
  assert.equal(enTotal, String(suiteN), "README.md 的总数应为 " + suiteN);
  assert.equal(zhTotal, String(suiteN), "README.zh.md 的总数应为 " + suiteN);
  for (const [name, text, intro] of [
    ["README.md", enReadme, /(\d+) \+[^\n]*?= \*\*\d+ checks\*\*/],
    ["README.zh.md", zhReadme, /(\d+) \+[^\n]*?= \*\*\d+ 项\*\*/]
  ]) {
    const line = text.match(intro);
    assert.ok(line !== null, name + " must quote the per-suite breakdown before the total");
    const numbers = (line[0].match(/(\d+)(?= \+| =)/g) || []).map(Number);
    assert.deepEqual(numbers, breakdown, name + " 的逐支数字必须与各脚本实际断言数一致：" + JSON.stringify(numbers) + " vs " + JSON.stringify(breakdown));
  }
});

// --- i18n key count ---------------------------------------------------------
const localeSource = read("src/client/10-locale.js");
const zhBlock = localeSource.slice(localeSource.indexOf("var zh = {"), localeSource.indexOf("var en = {"));
const KEY_COUNT = [...zhBlock.matchAll(/^\s+"[^"]+":/gm)].length;

/**
 * Every document that states a derived number.
 *
 * The rule is a **directory scan with a version-based exemption**, not a hand-maintained list.
 * The 0.8.0 review's P1-3 named the remaining blind spot precisely: the previous version of this
 * check enumerated ten files, so a NEW `docs/xxx.md` that quoted an old count would never be
 * read — the same "someone must remember to add it" failure the whole checker exists to remove.
 *
 * Historical documents are the only exemption, and the exemption is derived from the filename:
 * `docs/release-v<other>` and `docs/acceptance-<other>` describe what was true *then*, so
 * rewriting their numbers would falsify the record. Everything else is current by default, which
 * makes the default safe for a document that does not exist yet.
 */
function isHistoricalDoc(rel) {
  const match = /(?:docs\/)?(?:release-v|acceptance-)(\d+\.\d+\.\d+)(?:\.en)?\.md$/.exec(rel);
  return match !== null && match[1] !== VERSION;
}

/** Every markdown document whose numbers describe the current state. */
function currentDocs() {
  const out = ["README.md", "README.zh.md", "SECURITY.md"];
  const walk = (dir) => {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const rel = dir + "/" + entry.name;
      if (entry.isDirectory()) { walk(rel); continue; }
      if (!entry.name.endsWith(".md")) continue;
      if (isHistoricalDoc(rel)) continue;
      // CHANGELOG is handled section-by-section below: its older sections are history too.
      if (rel === "docs/CHANGELOG.md") continue;
      out.push(rel);
    }
  };
  walk("docs");
  return out;
}

/** Sections of `CHANGELOG.md` for the current version: those numbers must be current too. */
function currentChangelogSection() {
  const text = read("CHANGELOG.md");
  const start = text.indexOf("## [" + VERSION + "]");
  if (start < 0) return "";
  const next = text.indexOf("\n## [", start + 1);
  return next < 0 ? text.slice(start) : text.slice(start, next);
}

/**
 * Every integer immediately followed by one of `units`, per document.
 *
 * The 2026-11-25 readiness review caught a drift in exactly this shape: `release-v0.8.0.md` said
 * "client pure functions 82 → 91" while the live source is 105. `statedNumbers` matches "number +
 * unit", so a pure numeric evolution `82 → 91` slipped past every check. `statedEvolution` is the
 * companion: it matches `N → M <unit>` and reports the **target** M, because that is the number
 * claiming to be current.
 */
function statedNumbers(text, units) {
  const out = [];
  const pattern = new RegExp("(\\d+)\\s*(?:" + units.join("|") + ")", "g");
  for (const match of text.matchAll(pattern)) out.push({ value: Number(match[1]), raw: match[0] });
  return out;
}

/** Every `N → M <unit>` progression, reported as the target M. */
function statedEvolution(text, units) {
  const out = [];
  const pattern = new RegExp("(\\d+)\\s*(?:→|->)\\s*(\\d+)\\s*(?:" + units.join("|") + ")", "g");
  for (const match of text.matchAll(pattern)) out.push({ value: Number(match[2]), raw: match[0] });
  return out;
}

check("文档里的 i18n key 数来自真实字典，且**每一处**提及都一致", () => {
  assert.ok(KEY_COUNT > 200, "zh dictionary should have every key, got " + KEY_COUNT);
  const units = ["个 key", "keys", "key，", "key 一一对应"];
  const problems = [];
  const sources = currentDocs().map((rel) => [rel, read(rel)]);
  // Older CHANGELOG sections legitimately quote the count of their own release; only the section
  // for the version being shipped has to agree with today's dictionary.
  sources.push(["CHANGELOG.md（当前版本段）", currentChangelogSection()]);
  for (const [rel, text] of sources) {
    for (const hit of statedNumbers(text, units).concat(statedEvolution(text, units))) {
      // A historical sentence ("0.7.0 的 247 key") is legitimate as long as it is not a current
      // claim; the docs mark those with a version or a "当时/历史" qualifier, so anything else
      // must equal the live count.
      if (hit.value !== KEY_COUNT) problems.push(rel + " states " + hit.raw);
    }
  }
  assert.deepEqual(problems, [], "这些文档里的 key 数不是当前真源（" + KEY_COUNT + "）：" + problems.join("; "));
  assert.ok(i18nDoc.includes(KEY_COUNT + " 个 key"), "docs/i18n.md must state " + KEY_COUNT + " 个 key");
  assert.ok(!i18nDoc.includes("159 个 key"), "docs/i18n.md still quotes the pre-0.6 key count");
  assert.match(i18nDoc, /Intl\.PluralRules/, "docs/i18n.md must document the plural rules");
  assert.match(i18nDoc, /setFallback/, "docs/i18n.md must document the zh/en fallback");
});

check("UI 契约条数在所有文档里一致（headless-check 的实际条数）", () => {
  // The review's P0-2: the count appeared as 7 / 10 / 11 / 12 in different files at the same
  // moment. Derive it from the script itself and require every current-state mention to match.
  const headless = read("tools/harness/headless-check.mjs");
  const uiChecks = [...headless.matchAll(/^\s*await check\("/gm)].length;
  assert.ok(uiChecks >= 8, "headless-check should declare its contracts explicitly, got " + uiChecks);
  const units = ["条用户可见契约", "条契约", "条无头契约", "user-visible contracts", "headless UI checks", "条 UI 契约"];
  const problems = [];
  for (const rel of currentDocs()) {
    for (const hit of statedNumbers(read(rel), units).concat(statedEvolution(read(rel), units))) {
      if (hit.value !== uiChecks) problems.push(rel + " states " + hit.raw);
    }
  }
  for (const hit of statedNumbers(currentChangelogSection(), units).concat(statedEvolution(currentChangelogSection(), units))) {
    if (hit.value !== uiChecks) problems.push("CHANGELOG.md（当前版本段） states " + hit.raw);
  }
  assert.deepEqual(problems, [], "这些文档里的 UI 契约条数不是当前真源（" + uiChecks + "）：" + problems.join("; "));
  // README's "Verified on this machine" section is a current-state claim, not a historical note.
  // Derive these counts from the test files so a stale prose number cannot survive a green suite.
  const countChecks = (rel) => [...read(rel).matchAll(/^\s*check\(/gm)].length;
  const routeChecks = countChecks("tools/route-check.mjs");
  const cacheChecks = countChecks("tools/cache-check.mjs");
  const fileUsesChecks = countChecks("tools/file-uses-check.mjs");
  const clientChecks = countChecks("tools/client-core-check.mjs");
  const readme = read("README.md");
  const readmeZh = read("README.zh.md");
  assert.ok(readme.includes("security matrix: " + routeChecks + " assertions"), "README route count must match " + routeChecks);
  assert.ok(readme.includes("cache decisions: " + cacheChecks + " assertions"), "README cache count must match " + cacheChecks);
  assert.ok(readme.includes("operation-history route: " + fileUsesChecks + " assertions"), "README file-uses count must match " + fileUsesChecks);
  assert.ok(readme.includes("client pure functions: " + clientChecks + " assertions"), "README client count must match " + clientChecks);
  assert.ok(readmeZh.includes("route-check` " + routeChecks + " 项"), "中文 README 的 route-check 数字必须匹配 " + routeChecks);
});

/**
 * Every A item's regex must actually match a DECLARED headless contract.
 *
 * The 0.8.0 QA report's P0-1: `acceptance-auto` still matched `/筛选：默认简单态/` for a whole
 * release after the UI replaced that contract with the type picker. `check:ui` was 16/16 green,
 * `acceptance:auto` was red, and this checker only counted 16 items — so "right count, wrong
 * semantics" stayed green indefinitely and trained everyone to ignore the red light.
 *
 * The fix cannot be "remember to update both files": the assertion below derives the contract
 * names from `headless-check.mjs` and requires each A item to point at one. A rename in the UI
 * check that is not mirrored here is now a test failure, and the reverse (an A item matching a
 * contract that no longer exists) is exactly what the QA run hit.
 */
check("A 层每项都指向一个真实存在的 headless 契约（禁止靠条数对齐）", () => {
  const headlessNames = [...read("tools/harness/headless-check.mjs").matchAll(/await check\("([^"]+)"/g)]
    .map((match) => match[1]);
  assert.ok(headlessNames.length >= 8, "headless-check 应声明显式契约名，实际 " + headlessNames.length);
  const automation = read("tools/acceptance-auto.mjs");
  // Only the items that read the headless run are contract-bound; A1–A6 name a whole suite.
  const items = [...automation.matchAll(/item\("(A\d+)", "([^"]+)", \(\) => \(\{ ok: headless\.ok && \/(.+?)\/\.test\(headlessText\)/g)]
    .map((match) => ({ id: match[1], label: match[2], pattern: match[3] }));
  assert.ok(items.length >= 8, "应从 acceptance-auto 解析出至少 8 个契约型 A 项，实际 " + items.length);
  /**
   * Content overlap between an A label and the contract it points at.
   *
   * A shared CJK bigram (or an ASCII word of 3+ characters) is enough: the labels are written for
   * a tester ("能力缺席时降级提示可见且预览回落弹窗") while contracts are written for the failure
   * message ("能力缺席：降级提示可见，点行回落到弹窗且不调 openResource"), so requiring identical
   * wording would force one of the two audiences to read badly. What must not happen is a label
   * about a feature the contract no longer mentions at all.
   */
  const bigrams = (text) => {
    const out = new Set();
    const cjk = String(text).match(/[\u4e00-\u9fff]{2,}/g) || [];
    for (const run of cjk) for (let i = 0; i + 2 <= run.length; i += 1) out.add(run.slice(i, i + 2));
    for (const word of String(text).match(/[A-Za-z][A-Za-z0-9_-]{2,}/g) || []) out.add(word.toLowerCase());
    return out;
  };
  const problems = [];
  for (const item of items) {
    const matching = headlessNames.filter((name) => new RegExp(item.pattern).test(name));
    if (matching.length === 0) {
      // This is the exact failure QA hit: the regex outlived the contract it named, so the item
      // was a guaranteed FAIL that looked like a UI regression.
      problems.push(item.id + " 的 /" + item.pattern + "/ 匹配不到任何 headless 契约名（" + item.label + "）");
      continue;
    }
    const labelTokens = bigrams(item.label);
    const related = matching.some((name) => {
      const tokens = bigrams(name);
      for (const token of labelTokens) if (tokens.has(token)) return true;
      return false;
    });
    if (related !== true) {
      problems.push(item.id + " 的标签「" + item.label + "」与契约名「" + matching[0] + "」没有任何共同主题词");
    }
  }
  assert.deepEqual(problems, [], "A 项与 headless 契约脱钩：" + problems.join("; "));
});

check("验收清单里的断言总数与 UI 条数来自当前真源（两份文档不得互相打架）", () => {
  // The review found acceptance-0.8.0 quoting 244 / 11 while review-status quoted 256 / 12.
  // Both checklists are checklists, not archives: the 0.8.0 one describes what a tester must see
  // today, so its numbers have to be derived, not remembered.
  const gate = read("docs/acceptance-" + VERSION + ".md");
  const uiChecks = [...read("tools/harness/headless-check.mjs").matchAll(/^\s*await check\("/gm)].length;
  for (const hit of statedNumbers(gate, ["条用户可见契约", "条契约", "条无头契约"])) {
    assert.equal(hit.value, uiChecks, "docs/acceptance-" + VERSION + ".md 的 UI 条数必须是 " + uiChecks + "，实际 " + hit.raw);
  }
  // Any hard-coded suite total in the current checklist must equal the live total, and the
  // branch count must equal the number of scripts `npm test` actually runs. Both used to be
  // remembered by hand (the review found 244 / 11 there while review-status said 256 / 12).
  const liveTotal = counts.concat([cases.length]).reduce((a, b) => a + b, 0);
  const liveSuites = counts.length + 1;
  for (const match of gate.matchAll(/(\d+)\s*项\s*\/\s*(\d+)\s*支/g)) {
    assert.equal(Number(match[1]), liveTotal, "docs/acceptance-" + VERSION + ".md 的断言总数必须是 " + liveTotal + "，实际 " + match[0]);
    assert.equal(Number(match[2]), liveSuites, "docs/acceptance-" + VERSION + ".md 的检查支数必须是 " + liveSuites + "，实际 " + match[0]);
  }
  for (const hit of statedNumbers(gate, ["项，", "checks"]).concat(statedEvolution(gate, ["项，", "checks"]))) {
    assert.equal(hit.value, liveTotal, "docs/acceptance-" + VERSION + ".md 的断言总数必须是 " + liveTotal + "，实际 " + hit.raw);
  }
  // `review-status.md` states the same total in prose; the review found it quoting 256 while the
  // acceptance checklist said 244 at the same moment. Both describe today, so both are derived.
  const status = read("docs/review-status.md");
  for (const match of status.matchAll(/(\d+)\s*项\s*\/\s*(\d+)\s*支/g)) {
    assert.equal(Number(match[1]), liveTotal, "docs/review-status.md 的断言总数必须是 " + liveTotal + "，实际 " + match[0]);
  }
});

// --- per-suite counts stated as "label N → M" -------------------------------
check("文档里按套件名写的「N → M」演进数字，目标值必须等于该套件的当前断言数", () => {
  // The readiness review caught this shape: the CHANGELOG 0.8.0 section says
  // "客户端纯函数 82 → 88、无头 UI 契约 10 → 12、缓存 13 → 16", while the live suites are 105 / 13 / 18.
  // Neither "number + unit" nor "N → M unit" matches "label N → M", so the drift survived every guard.
  // This check keys on the SUITE LABEL instead, which is how a human writes these lines.
  const live = {};
  for (const rel of toolPaths) {
    if (rel.endsWith("docs-consistency-check.mjs")) continue;
    live[rel] = rel === "tools/i18n-check.mjs" ? 1 : suiteCount(rel);
  }
  const SUITES = [
    { label: /客户端纯函数|client pure functions/i, count: live["tools/client-core-check.mjs"], name: "client-core" },
    { label: /缓存(?:回归|测试|检查)?|cache/i, count: live["tools/cache-check.mjs"], name: "cache" },
    { label: /报告(?:回归|测试|检查)?|report/i, count: live["tools/report-check.mjs"], name: "report" },
    { label: /无头 ?UI|headless UI/i, count: live["tools/harness/headless-check.mjs"], name: "headless UI" },
    { label: /安全断言|route(?:-check)? 断言/i, count: live["tools/route-check.mjs"], name: "route" }
  ];
  const sources = currentDocs().map((rel) => [rel, read(rel)]);
  sources.push(["CHANGELOG.md（当前版本段）", currentChangelogSection()]);
  const problems = [];
  for (const [rel, text] of sources) {
    for (const line of text.split(/\r?\n/)) {
      for (const suite of SUITES) {
        // "客户端纯函数 82 → 88" / "客户端纯函数 82 → 105；缓存 13 → 18"
        const pattern = new RegExp("(?:" + suite.label.source + ")\\s*(\\d+)\\s*(?:→|->)\\s*(\\d+)", "gi");
        for (const match of line.matchAll(pattern)) {
          const target = Number(match[2]);
          if (target !== suite.count) {
            problems.push(rel + " 的 " + suite.name + " 演进写成 " + match[0] + "，当前真源是 " + suite.count);
          }
        }
      }
    }
  }
  assert.deepEqual(problems, [], problems.join(" | "));
});

// --- version, os, compatibility, packaging ----------------------------------
check("版本号只在 package.json 定义，文档同步", () => {
  for (const [name, text] of [["README.md", enReadme], ["README.zh.md", zhReadme]]) {
    assert.ok(text.includes("#v" + VERSION), name + " must reference #v" + VERSION);
  }
  assert.ok(existsSync(join(root, "docs/release-v" + VERSION + ".md")), "docs/release-v" + VERSION + ".md must exist");
  assert.ok(existsSync(join(root, "docs/release-v" + VERSION + ".en.md")), "docs/release-v" + VERSION + ".en.md must exist");
  assert.ok(read("CHANGELOG.md").includes("## [" + VERSION + "]"), "CHANGELOG.md must have a section for " + VERSION);
  assert.ok(market.includes(VERSION), "docs/market-submission.md must mention the current version");
  assert.ok(!market.includes("应回 `0.3.0`"), "docs/market-submission.md still quotes the old npm version 0.3.0");
  assert.ok(!market.includes("14 个文件"), "docs/market-submission.md still quotes the old pack file count");
  assert.ok(!market.includes("11-07"), "docs/market-submission.md still says the repo is too new to submit");
});

check("跨平台范围 / 实验性 在配置、README 与市场材料里一致", () => {
  // Shipped cross-platform support is a three-dialect contract, not a promise about macOS
  // Intel / Windows ARM64 / Linux desktop GUI. Both package declarations must agree verbatim so
  // npm can install the bundle only on targets the code has a dialect for.
  const supportedOs = ["win32", "darwin", "linux"];
  assert.deepEqual(Array.from(pkg.os || []), supportedOs, "package.json os must be win32/darwin/linux");
  assert.deepEqual(Array.from(pkg.dsh?.bundle?.platforms || []), supportedOs, "dsh.bundle.platforms must match package os");
  // The range is DERIVED from package.json, not restated here: hard-coding it is exactly how
  // this repo's "one fact, many copies" drift starts. What must hold is that the two
  // declarations agree, that the range keeps a lower bound, and that it does NOT cap the upper
  // end: capping `engines.dsh` is what made the plugin disappear wholesale after a DSH upgrade,
  // so compatibility is probed at runtime instead (lib/host-compat.js; tools/compat-check.mjs
  // owns the full check).
  assert.equal(pkg.dsh.compatibility.dsh, pkg.engines.dsh, "两处版本声明必须一致");
  assert.ok(!String(pkg.engines.dsh).includes("<"), "版本范围不得有上界：宿主升级改由运行时探测，不靠版本号整包拒绝");
  assert.ok(/^>=\d+\.\d+\.\d+/.test(String(pkg.engines.dsh)), "版本范围必须有显式下限");
  assert.match(read("index.js"), /PLUGIN_DSH_RANGE/, "the host must read the range from package.json, not a copy");
  // 0.9.2 起跨平台支持已随正式版本发布（released）。活跃文档必须如实描述「实验性 + 三平台支持 +
  // 保留 Windows x64」，但不得再自称 Unreleased/未发布——发布口径由 release-gate 对照外部真值，
  // 这里只钉住跨平台范围声明本身。历史版本段落（0.9.1 及更早）保留当时口径，不在本断言范围。
  for (const [name, text] of [["README.md", enReadme], ["README.zh.md", zhReadme]]) {
    assert.ok(/experimental|实验性/i.test(text), name + " must say the plugin is experimental");
    assert.match(text, /Windows x64/, name + " must name the retained Windows x64 desktop support");
    assert.match(text, /macOS Apple Silicon/, name + " must name Apple Silicon macOS support");
    assert.match(text, /Linux x64\/arm64/, name + " must name Linux x64/arm64 Web/CLI support (not a desktop GUI)");
    assert.equal(/Unreleased|未发布/.test(text), false, name + " must not call the shipped cross-platform scope unreleased");
  }
  assert.match(market, /实验性/, "market material must retain the experimental status");
  assert.match(market, /Windows x64/, "market material must keep the retained Windows x64 desktop support");
  assert.match(market, /macOS Apple Silicon/, "market material must name the macOS Apple Silicon target");
  assert.match(market, /Linux x64\/arm64/, "market material must name the Linux x64/arm64 target");
  assert.equal(/Unreleased|未发布/.test(market), false, "market material must not call the shipped cross-platform scope unreleased");
  assert.equal(/实验性\s*[·・]\s*仅\s*Windows/.test(market), false, "market material must not label the current target list Windows-only");
  const registryText = JSON.stringify(registry);
  assert.match(registryText, /experimental|实验性/i, "registry copy must retain the experimental status");
  assert.equal(/unreleased|尚未发布/i.test(registryText), false, "registry copy must not call the shipped cross-platform scope unreleased");
  assert.match(registryText, /macOS Apple Silicon/, "registry copy must name the macOS Apple Silicon target");
  assert.match(registryText, /Linux x64\/arm64/, "registry copy must name the Linux x64/arm64 target");
  assert.ok(registry.icon.includes("icon-512.png"), "registry icon must be the bitmap copy");
});

/**
 * Match a npm `files` entry against a relative path, with the same glob semantics npm uses for a
 * single-star entry: `docs/*.png` covers `docs/en-overview.png`.
 */
function filesEntryMatches(entry, rel) {
  if (!entry.includes("*")) return rel === entry || rel.startsWith(entry.replace(/\/$/, "") + "/");
  const escape = (part) => part.replace(/[.+?^${}()|[\]\\]/g, (ch) => "\\" + ch).replace(/\*/g, "[^/]*");
  return new RegExp("^" + entry.split("/").map(escape).join("/") + "$").test(rel);
}


check("package.json 的 files 覆盖 README 引用的资源且不含 private", () => {
  assert.equal(pkg.private, undefined, "package.json must not be private");
  // The whitelist is now explicit per-file (the 2026-11-25 readiness review flagged that the old
  // `"docs"` entry shipped the whole docs/ directory, including the acceptance checklists and
  // the review-status log with real machine paths). Assert that every resource a README actually
  // points at is still reachable, so tightening the list cannot silently break a link.
  assert.ok(Array.isArray(pkg.files), "files must be an array");
  for (const entry of pkg.files) {
    if (entry.includes("*")) continue;
    assert.ok(existsSync(join(root, entry)), "files entry does not exist on disk: " + entry);
  }
  // Every `docs/<name>.<ext>` the READMEs link to must be covered by some whitelist entry.
  const covered = (rel) => pkg.files.some((entry) => filesEntryMatches(entry, rel));
  // Only real link/image targets are checked: inline code that merely names a file is not a link,
  // and a link to an internal document that deliberately stays out of the package must be absolute.
  const missing = [];
  for (const [name, text] of [["README.md", enReadme], ["README.zh.md", zhReadme]]) {
    for (const ref of text.matchAll(/\]\((docs\/[A-Za-z0-9._/-]+\.(?:png|md|json|svg|yml))\)/g)) {
      if (!covered(ref[1])) missing.push(name + " -> " + ref[1]);
    }
  }
  assert.deepEqual(missing, [], "README 引用的 docs/ 资源不在 files 白名单里，npm 包内会断链：" + missing.join("; "));
});

// --- CI matrix / ghost script ----------------------------------------------
check("CI Node 套数与 README 一致，且不再引用不存在的脚本", () => {
  const ci = read(".github/workflows/ci.yml");
  // Every matrix leg must pin the same real Node floor/newer pair. Reading only the first matrix
  // would let a new macOS/Linux job drift to an untested Node with the check still green.
  const matrices = [...ci.matchAll(/^\s+node:\s*\[([^\]]+)\]\s*$/gm)];
  assert.equal(matrices.length, 4, "ci.yml must declare four Node matrices (Linux x64, Windows, Linux arm64, macOS arm64)");
  const versions = ["22", "24"];
  for (const matrix of matrices) {
    const got = matrix[1].split(",").map((value) => value.replace(/["'\s]/g, ""));
    assert.deepEqual(got, versions, "each CI Node matrix must keep floor 22 and newer 24");
  }
  const runners = [...ci.matchAll(/^\s{4}runs-on:\s*([^\s#]+)/gm)].map((match) => match[1]).sort();
  assert.deepEqual(runners, ["macos-15", "ubuntu-24.04-arm", "ubuntu-latest", "windows-latest"],
    "CI must keep the Windows and Linux x64 legs and add real macOS Apple Silicon + Linux arm64 runners");
  // These are real hosted runner labels, not architecture emulation disguised under ubuntu-latest
  // or macos-latest. The first step on each new leg must reject the wrong uname / Rosetta before tests.
  assert.match(ci, /test "\$\(uname -s\)" = "Linux"[\s\S]{0,160}test "\$\(uname -m\)" = "aarch64"/,
    "the Linux arm64 leg must assert Linux/aarch64 before running tests");
  assert.match(ci, /test "\$\(uname -s\)" = "Darwin"[\s\S]{0,220}test "\$\(uname -m\)" = "arm64"[\s\S]{0,220}sysctl\.proc_translated/,
    "the macOS leg must assert Darwin/arm64 and reject Rosetta before running tests");
  // R9: the pre-existing ubuntu-latest job is the Linux x64 leg. Without its own uname guard a
  // redirected/ARM runner would silently turn it into a second arm64 run under an old label.
  const ubuntuX64 = ci.slice(ci.indexOf("\n  check:\n"), ci.indexOf("\n  check-windows:\n"));
  assert.ok(ubuntuX64.indexOf("assert real Linux x64 runner") >= 0 && ubuntuX64.indexOf("assert real Linux x64 runner") < ubuntuX64.indexOf("actions/checkout@v7"),
    "the ubuntu-latest job must assert Linux/x86_64 in a step before checkout or tests");
  assert.match(ubuntuX64, /test "\$\(uname -s\)" = "Linux"[\s\S]{0,160}test "\$\(uname -m\)" = "x86_64"/,
    "the Linux x64 CI leg must reject non-Linux and non-x86_64 runners before running tests");
  assert.equal(ci.includes("tools/engines-check.mjs"), false, "ci.yml still references a deleted script");
  assert.ok(versions.includes("22"), "CI must test the engines floor (22)");
  assert.match(zhReadme, /两套 Node/, "README.zh.md must state the two-leg matrix");
  assert.match(enReadme, /two Node versions/i, "README.md must state the two-leg matrix");
  for (const version of versions) {
    assert.ok(zhReadme.includes(version) && enReadme.includes(version), "READMEs must name CI Node " + version);
  }
  for (const [name, text] of [["README.md", enReadme], ["README.zh.md", zhReadme]]) {
    for (const runner of runners) {
      assert.ok(text.includes(runner), name + " must name every real CI runner label (" + runner + ")");
    }
    assert.match(text, /不.*(?:等于|代表).*已.*(?:运行|通过)|不是.*(?:已.*运行|运行.*证据)|未.*运行|not.*(?:evidence|run)|unexecuted|pending/i,
      name + " must not present configured but unrun CI jobs as executed evidence");
    // The hard-gate wording changes from two legs to the real four-leg scope: only the Windows
    // leg requires a browser (DOC_LEDGER_REQUIRE_UI=1); a new arm64 leg must not claim that power.
    assert.equal(/hard gate in both CI legs|两条.*(?:硬门禁|门禁).*均.*硬/i.test(text), false,
      name + " still describes the old two-leg hard-gate scope");
  }
  assert.ok(ci.includes("check:ui"), "O07: the headless UI regression must run in CI");
});

  // The review caught the ENGLISH README still promising "advisory in CI for one release" while the
  // Chinese one and ci.yml had already made it a hard gate — the assertion only read ci.yml, so the
  // prose could drift. Both editions are checked now.
  assert.equal(/advisory (?:in CI )?for one release/i.test(enReadme), false,
    "README.md 仍把 UI 回归写成 advisory 观察期");
  assert.equal(/advisory in CI/i.test(zhReadme), false, "README.zh.md 仍把 UI 回归写成 advisory");
check("CI 的 UI 回归是硬门禁（advisory 观察期已过，不得悄悄回退）", () => {
  // The review's P1-2: 0.7.0 shipped the headless UI leg as `continue-on-error: true` "for one
  // release"; two releases later it was still advisory, so the only net that catches combination
  // bugs could not block anything. A comment is not a contract, so the shape is asserted here.
  const ci = read(".github/workflows/ci.yml");
  assert.equal(ci.includes("continue-on-error: true"), false, "CI must not mark the UI regression advisory again");
  assert.ok(ci.includes("check:ui"), "CI must run the headless UI regression");
  // The Windows leg is the hard gate (Edge is always present there); `REQUIRE_UI=1` turns a
  // missing browser into a failure instead of the script's default silent skip.
  assert.equal((ci.match(/DOC_LEDGER_REQUIRE_UI:\s*"1"/g) || []).length, 1,
    "exactly the Windows leg must require a browser (no silent skip on the unverified arm64 images)");
  assert.match(ci, /retrying once/, "a transient browser failure must be retried once, not tolerated forever");
});

// --- security documents -----------------------------------------------------
check("SECURITY.md 的防线清单与断言数来自 route-check", () => {
  assert.match(security, /四道防线|四条/, "SECURITY.md must describe the four-tier model");
  assert.ok(!security.includes("三条防线"), "SECURITY.md still describes the pre-rebinding three-line model");
  assert.ok(!security.includes("14 项断言"), "SECURITY.md still quotes the pre-rebinding 14 assertions");
  assert.ok(security.includes(routeCount + " 项断言"), "SECURITY.md must quote the real route-check count (" + routeCount + ")");
  assert.ok(zhReadme.includes(routeCount + " 项断言"), "README.zh.md must quote the real route-check count (" + routeCount + ")");
  assert.ok(enReadme.includes(routeCount + " assertions"), "README.md must quote the real route-check count (" + routeCount + ")");
  assert.match(security, /route-check/, "SECURITY.md must name the script that guards the defences");
  assert.match(security, /枚举/, "SECURITY.md must say /icon only accepts enumerated executables");
});

// --- theme / dead code ------------------------------------------------------
check("主题数量与已下线主题在样式、字典、README 中一致", () => {
  const styles = read("src/client/70-styles.js");
  const order = styles.match(/var THEME_ORDER = \[([^\]]+)\]/);
  assert.ok(order !== null, "THEME_ORDER must exist");
  const ids = order[1].split(",").map((value) => value.replace(/["'\s]/g, "")).filter(Boolean);
  assert.deepEqual(ids, ["card", "compact"], "only two density themes should remain");
  assert.equal(styles.includes("gridStyles"), false, "the grid theme implementation must be deleted");
  assert.equal(read("src/client/90-widgets.js").includes("rowSpine"), false, "timeline row decoration must be deleted");
  assert.match(zhReadme, /两套视觉主题/, "README.zh.md must describe two themes");
  assert.match(enReadme, /two visual themes/i, "README.md must describe two themes");
  assert.equal(read("src/client/10-locale.js").includes("theme.grid"), false, "dead theme keys must be deleted from the dictionary");
});

// --- README hygiene + file map + acceptance gate ----------------------------
check("README 无重复段落 / 无旧界面残留，且文件表覆盖每支工具脚本", () => {
  for (const [name, text] of [["README.md", enReadme], ["README.zh.md", zhReadme]]) {
    const seen = new Map();
    let inFence = false;
    for (const line of text.split(/\r?\n/)) {
      if (/^\s*```/.test(line)) { inFence = !inFence; continue; }
      if (inFence) continue;
      const trimmed = line.trim();
      if (trimmed.length < 40) continue;
      if (trimmed.startsWith("|")) continue;
      if (seen.has(trimmed)) {
        throw new Error(name + " repeats a line verbatim: " + trimmed.slice(0, 70));
      }
      seen.set(trimmed, true);
    }
  }
  const tools = readdirSync(join(root, "tools")).filter((name) => name.endsWith(".mjs"));
  for (const tool of tools) {
    assert.ok(zhReadme.includes(tool) || enReadme.includes(tool), "README file map is missing tools/" + tool);
  }
  assert.ok(zhReadme.includes("acceptance-" + VERSION), "README.zh.md must link the real-machine acceptance checklist");
  assert.ok(existsSync(join(root, "docs/acceptance-" + VERSION + ".md")), "docs/acceptance-" + VERSION + ".md must exist");
  const gate = read("docs/acceptance-" + VERSION + ".md");
  assert.match(gate, /Cordis|真实安装/, "acceptance checklist must gate a real Cordis install");
  // The old reverse assertion required the checklist to mention `file:` — that pinned the premise
  // the 2026-11-23 real-machine check disproved (the desktop is `dsh-app://app/`, not `file://`).
  // The checklist now states the actual scheme instead.
  assert.match(gate, /dsh-app:\/\/app/, "acceptance checklist must state the desktop dsh-app://app scheme");
});

check("README / CHANGELOG 不再描述已被删除的「简单 / 高级」筛选两态", () => {
  // QA (2026-12-04) P1-2: the two-mode switch was deleted from the source (120-frame-inner.js
  // says so explicitly in two comments) while both README editions still taught the reader to use
  // it — including "clear filters lives at the end of the third row in advanced mode". The check
  // named "README 无旧界面残留" only caught a line repeated verbatim, so semantic staleness had
  // zero coverage; its name promised more than it did. This is the missing half: a blacklist of
  // the retired vocabulary, scanned over the current documents AND the current CHANGELOG section.
  //
  // The stale names are derived from the source, not hand-picked: if a future change renames the
  // picker again, the sentence pattern here is one more thing that must move with it.
  const STALE = [
    /简单\s*\/\s*高级/,
    /（高级态）|（简单态）|高级态|简单态/,
    /simple\s*\/\s*advanced/i,
    /advanced mode|simple mode/i,
    /filterMode/
  ];
  // Explicit negations legitimately quote the dead names in order to bury them ("there is no
  // simple / advanced mode", "the old switch is gone"). Those are the only exemptions.
  const BURY = /(没有|不再|已删除|已下线|已废弃|不存在|删掉|删去|去除|去掉|改名|替换|no longer|there is no|removed|gone|deleted|instead of)/i;
  // Scope: the two README editions (what a reader is TAUGHT today) plus the current CHANGELOG
  // section. Historical records — release notes for older versions, the review-status log — must
  // keep describing what 0.7.0 actually did at the time, so rewriting them would falsify history.
  // That is the same historical-exemption rule the numeric checks already follow.
  const sources = [["README.md", enReadme], ["README.zh.md", zhReadme]];
  sources.push(["CHANGELOG.md（当前版本段）", currentChangelogSection()]);
  const problems = [];
  for (const [rel, text] of sources) {
    for (const line of text.split(/\r?\n/)) {
      if (BURY.test(line)) continue;
      for (const pattern of STALE) {
        const hit = line.match(pattern);
        if (hit !== null) problems.push(rel + " 仍在描述旧筛选两态（" + hit[0] + "）：" + line.trim().slice(0, 90));
      }
    }
  }
  assert.deepEqual(problems, [], problems.join(" | "));
  // And the source must still say it is gone, so this blacklist is not silently orphaned by a
  // rewrite that re-introduces the mode without documenting it.
  const frame = read("src/client/120-frame-inner.js");
  assert.match(frame, /simple\/advanced switch is GONE|filterMode. is no longer read/,
    "源码里那句「两态已删除」的说明必须保留（它是这条黑名单的依据）");
});

check("静态报告的第二套 UI 明确标注 frozen，且不追平插件能力（复核 §4 P2）", () => {
  // The review's O11 note: the data entry point was unified, but the second renderer stays. The
  // agreed position is "frozen", not "will catch up" — so the position itself has to be stated in
  // the source, in both READMEs and in the static report's own header, or the next person will
  // start porting the context menu into it again.
  for (const rel of ["lib/ui.js", "lib/ui.client.js"]) {
    assert.match(read(rel), /frozen|冻结/, rel + " must declare itself frozen");
  }
  for (const [name, text] of [["README.md", enReadme], ["README.zh.md", zhReadme]]) {
    assert.match(text, /frozen|冻结/, name + " must state the static report is frozen");
  }
  // "Frozen" means the panel's interactive features are NOT to be ported; the report is data +
  // template. Pin the sentence that says so rather than leaving it to prose.
  assert.match(zhReadme, /取数据 \+ 套模板|离线归档快照/, "README.zh.md must state the report is a data + template snapshot");
});

check("验收清单分层：A 层自动化项与脚本一一对应，B 层是唯一的安全采样门禁", () => {
  // The remediation review's P0 advice: a single 58-item list lets the one security-relevant item
  // hide among 57 others and be deferred forever. The checklist is now A / B / C, and this pins the
  // structure: the automation script's item ids must appear in the checklist, and the sample gate
  // must name the file it produces.
  const gate = read("docs/acceptance-" + VERSION + ".md");
  for (const marker of ["A 层", "B 层", "C 层"]) {
    assert.ok(gate.includes(marker), "验收清单必须保留 " + marker + " 的独立分段");
  }
  const automation = read("tools/acceptance-auto.mjs");
  const ids = [...automation.matchAll(/item\("(A\d+)"/g)].map((m) => m[1]);
  assert.ok(ids.length >= 10, "acceptance-auto 应声明 A 层各项，实际 " + ids.length);
  // Every automated item must be describable by the checklist, or a tester would tick a layer the
  // document never explained.
  assert.match(gate, /npm run acceptance:auto/, "验收清单必须给出 A 层的运行命令");
  // The B layer is the only security-relevant one: it must name the evidence file and the rule.
  assert.match(gate, /file-origin-sample\.md/, "B 层必须指明产出物文件");
  assert.match(gate, /Origin: null/, "B 层必须点名要裁决的具体规则");
  assert.ok(existsSync(join(root, "docs/file-origin-sample.md")), "桌面链路验证记录必须存在");
  const sample = read("docs/file-origin-sample.md");
  // 2026-11-23: the premise "desktop is file://" was measured false — the desktop loads the panel
  // from the host's own privileged scheme and forwards API calls to the loopback backend. The
  // evidence document must therefore describe THAT chain, and must not still claim an unsampled
  // file:// origin (that wrong claim is exactly what the R4 doc debt was).
  assert.match(sample, /dsh-app:\/\/app/, "链路记录必须写明桌面版是 dsh-app://app 私有协议");
  assert.match(sample, /forwardWebRequest/, "必须写明宿主转发层（谁把请求送到回环端口）");
  assert.match(sample, /observed/, "必须指向 /api/config 的 observed 观测字段");
  assert.equal(/未采样/.test(sample), false, "链路已实测，不能再自述「未采样」");
  assert.match(sample, /doc-ledger-origin-sample\.json/, "必须说明证据文件的路径");
  // The ordering constraint survives the premise change: the desktop link must be verified before
  // any tag is cut, so the B layer still precedes the release step.
  assert.match(gate, /顺序不可反|验证 → .*勾选 → .*tag|链路验证/, "清单必须写明「桌面链路验证先于打 tag」");
});

check("发布状态只有两种合法终态：unreleased（挂起计时+责任人+不假勾）或 released（日期+已勾选）", () => {
  // The remediation rounds added a guard against "pretending to be released", but the guard had no
  // "released" terminal state: flipping the docs back to released made `npm test` red, so the guard
  // itself became the release blocker (2026-11-25 readiness review, P0-5). This accepts either
  // terminal state and asserts the invariants of whichever one is live.
  const automation = read("tools/acceptance-auto.mjs");
  const status = read("docs/review-status.md");
  const gate = read("docs/acceptance-" + VERSION + ".md");
  const changelog = read("CHANGELOG.md");
  // The pending-clock machinery stays required in both states: it must keep being accurate.
  assert.match(automation, /RELEASE_PENDING_SINCE\s*=/, "acceptance-auto 必须声明挂起起始日期");
  assert.match(automation, /RELEASE_PENDING_MAX_DAYS\s*=\s*\d+/, "必须声明最长挂起天数");
  assert.match(automation, /RELEASE_PENDING_OWNER\s*=\s*"[^"]+"/, "必须声明责任人");
  assert.match(automation, /发布状态/, "运行时必须把发布状态打印出来");
  // The release step is stated in the "发布收尾" section; B-layer verification precedes it.
  assert.match(gate, /发布收尾/, "验收清单必须保留「发布收尾」段");
  const versionKey = VERSION.replace(/\./g, "\\.");
  const header = changelog.match(new RegExp("^## \\[" + versionKey + "\\]\\s*[-–]\\s*(.+)$", "m"));
  assert.ok(header !== null, "CHANGELOG 必须有 " + VERSION + " 段的标题");
  const unreleased = /未发布|unreleased/i.test(header[1]);
  if (unreleased) {
    // Unreleased must be honest about it: the state page says so and the checklist is not claimed
    // as fully ticked (a fake tick is the exact sin the guard was added to prevent).
    assert.match(status, /挂起|unreleased|未发布/, "review-status 必须说明当前发布状态");
    assert.match(changelog, /未发布|unreleased/, "CHANGELOG 当前段必须标明未发布");
    // Partial ticks are legitimate while unreleased: the A layer is genuinely verified by
    // `npm run acceptance:auto`, and pretending otherwise would be its own kind of dishonesty.
    // What must not happen is claiming the WHOLE gate is done while the state says unreleased.
    const total = [...gate.matchAll(/^- \[[ x]\]/gm)].length;
    const ticked = [...gate.matchAll(/^- \[x\]/gm)].length;
    assert.ok(total > 0, "验收清单必须仍是可勾选的清单");
    assert.ok(ticked < total, "未发布时清单不得全部勾选（" + ticked + "/" + total + "）");
    return;
  }
  // Released: a dated header, the state page saying so, and a fully ticked checklist.
  assert.match(header[1], /\d{4}-\d{2}-\d{2}/, "CHANGELOG 当前段标题必须是日期（不能仍是未发布）");
  assert.match(status, /已发布/, "review-status 必须写明已发布");
  const untucked = [...gate.matchAll(/^- \[ \]/gm)].length;
  assert.equal(untucked, 0, "已发布后清单必须全部勾选，未勾 " + untucked + " 项");
});

check("桌面版机制口径一致：dsh-app 私有协议 + 白名单，且文档/源码不再把桌面版与 file:// 绑定（R4）", () => {
  // The 2026-11-23 real-machine check reversed the desktop's premise (`file://` → `dsh-app://app/`).
  // The first pass only fixed a hand-picked blacklist of four phrases, and the 2026-11-25 readiness
  // review found 14 more places still binding the desktop to `file://`. So the claim is SCANNED
  // across every current document, the current CHANGELOG section and the source comments, with
  // only explicit negations exempted — no phrase list a new edit could slip past.
  const server = read("index.js");
  const securitySource = read("lib/request-security.js");
  assert.match(server, /from "\.\/lib\/request-security\.js"/, "index.js must wire the security module");
  assert.match(securitySource, /export function isHostProtocolUrl/, "host-protocol allowlist must exist");
  assert.match(securitySource, /url\.protocol === "dsh-app:"/, "allowlist must check the scheme exactly");
  assert.match(securitySource, /url\.host === "app"/, "allowlist must check the host exactly (no prefix match)");
  assert.match(server, /observed/, "/api/config must report what it observed");

  // A line that ties 桌面版 / desktop to `file://` is stale unless it is a negation or a rewrite of
  // the old claim. These contexts are matched by regex, not by hand-picked phrases.
  const STALE = /(桌面版|desktop)[^\n]{0,28}file:\/\//i;
  const EXCLUDE = /(不是|推翻|当时|原「|原为|已作废|不再|改成|纠正|替代|rather than|was disproved|disproved|formerly|not )/i;
  const sources = currentDocs().map((rel) => [rel, read(rel)]);
  sources.push(["CHANGELOG.md（当前版本段）", currentChangelogSection()]);
  sources.push(["index.js", server]);
  sources.push(["src/client/120-frame-inner.js", read("src/client/120-frame-inner.js")]);
  sources.push(["tools/harness/README.md", read("tools/harness/README.md")]);
  const problems = [];
  for (const [rel, text] of sources) {
    for (const line of text.split(/\r?\n/)) {
      if (EXCLUDE.test(line)) continue;
      if (STALE.test(line)) problems.push(rel + ": " + line.trim().slice(0, 120));
    }
  }
  assert.deepEqual(problems, [], "这些文档/源码仍在把桌面版与 file:// 绑定：" + problems.join(" | "));
  // And the rule matrix must be pinned where the change lives.
  const route = read("tools/route-check.mjs");
  assert.match(route, /dsh-app:\/\/evil/, "route-check must reject the host-confusion shape");
  assert.match(route, /dsh-app:\/\/app:8080/, "route-check must reject the port-confusion shape");
});

// --- source comments and stale claims --------------------------------------
check("源码注释不再宣称旧行为", () => {
  assert.equal(read("index.js").includes("ledger stays empty"), false, "index.js header still claims PTC ledgers are empty");
  assert.match(read("index.js"), /ptc-dispatch/, "index.js header must describe the three PTC channels");
  assert.equal(read("lib/ui.js").includes('@param mode - "plugin" polls the host routes'), false, "lib/ui.js still claims a plugin polling mode");
  assert.equal(read("lib/ui.client.js").includes("polls the host in plugin mode"), false, "lib/ui.client.js still claims a plugin polling mode");
  assert.equal(i18nDoc.includes("setFallback(zh)"), false, "i18n.md still documents the single-fallback signature");
});

for (const [name, body] of cases) {
  body();
  console.log("  · " + name);
}
console.log("ok - " + cases.length + " docs consistency checks");
