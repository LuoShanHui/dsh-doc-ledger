#!/usr/bin/env node
/**
 * Layer-A acceptance evidence (the "auto-verifiable" half of the release gate).
 *
 * The remediation review's P0 advice was to stop hanging 58 manual checkboxes in one list:
 *   - **A** items are already covered by `npm test` / `check:ui` / `check:client` / `check:docs`;
 *     the only thing missing was a machine-readable verdict, so a tester had to re-derive them by
 *     hand. This script produces that verdict.
 *   - **B** is the one real-machine step (verify the desktop link and record what the host forwards);
 *     it cannot be automated and
 *     is documented separately in `docs/acceptance-*` §B.
 *   - **C** is human visual inspection (slot props, theme tokens, locale switch).
 *
 * Each A item names the check that proves it. `docs-consistency-check` asserts that this table and
 * the acceptance checklist agree, so an item cannot be silently dropped from either side.
 *
 * Exit code 0 only when every A item passes. No dependencies.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
/**
 * The inner headless run binds `DOC_LEDGER_UI_PORT` (headless-check.mjs defaults to 8897).
 * `check:ui` uses 8897, so this gate defaults to 8898: an accidental parallel run of the two
 * cannot steal the other's port. `npm run verify` passes the same separation explicitly and also
 * runs every gate serially — see tools/verify.mjs for why that ordering is mandatory.
 */
const UI_PORT = String(process.env.DOC_LEDGER_UI_PORT || 8898);
const run = (script, args = []) => {
  const result = spawnSync(process.execPath, [join(root, script), ...args], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    env: Object.assign({}, process.env, { DOC_LEDGER_UI_PORT: UI_PORT })
  });
  const stdout = String(result.stdout || "");
  return { ok: result.status === 0, stdout, stderr: String(result.stderr || ""), status: result.status };
};

/**
 * How long the pending release may sit unreleased, and who owns it.
 *
 * The remediation review §4-P1-7: "两个版本长期挂在 unreleased 会积累『已写好但没人用过』的风险".
 * A date plus an owner in one place, reported on every run, turns "someone should remember" into a
 * visible number. Bump RELEASE_PENDING_SINCE only when a new release candidate replaces this one.
 */
const RELEASE_PENDING_SINCE = "2026-12-09";
const RELEASE_PENDING_OWNER = "LuoShanHui";
const RELEASE_PENDING_MAX_DAYS = 45;

function pendingDays() {
  const started = Date.parse(RELEASE_PENDING_SINCE + "T00:00:00Z");
  if (Number.isNaN(started)) return null;
  return Math.floor((Date.now() - started) / (24 * 60 * 60 * 1000));
}

const results = [];
function item(id, label, prove) {
  const outcome = prove();
  results.push({ id, label, ok: outcome.ok === true, detail: outcome.detail || "" });
}

// One run per gate, shared by the items that read it: the suite is ~20 s, and running it twice per
// item would make the evidence path slow enough that people stop running it.
const suite = run("tools/ledger-scan-check.mjs");
const suiteCount = (suite.stdout.match(/^ok - (\d+)/m) || [])[1] || "?";
const clientCore = run("tools/client-core-check.mjs");
const i18n = run("tools/i18n-check.mjs");
const docs = run("tools/docs-consistency-check.mjs");
const clientBuild = run("tools/build-client.mjs", ["--check"]);
const headless = run("tools/harness/headless-check.mjs");
const headlessLine = (headless.stdout.match(/^ok - (\d+) headless UI checks/m) || [])[1] || "?";
const headlessDetail = headless.ok
  ? headlessLine + " contracts"
  : "status=" + String(headless.status)
    + (headless.stderr ? "; " + headless.stderr.trim().split(/\r?\n/).slice(-2).join(" | ").slice(0, 300) : "")
    + (headless.stdout ? "; " + headless.stdout.trim().split(/\r?\n/).slice(-2).join(" | ").slice(0, 300) : "");

item("A1", "引擎折叠（16 个 PTC 场景）", () => ({ ok: suite.ok, detail: suiteCount + " checks" }));
item("A2", "预览解码与客户端纯函数", () => ({ ok: clientCore.ok }));
item("A3", "i18n 键集合 / 引用 / 占位符 / 动态前缀", () => ({ ok: i18n.ok, detail: (i18n.stdout.match(/^ok - [^\\n]+/) || [""])[0] }));
item("A4", "文档与代码一致性（数字、版本、防线、主题、frozen）", () => ({ ok: docs.ok }));
item("A5", "提交的 client.js 与源码分片逐字节一致", () => ({ ok: clientBuild.ok }));
item("A6", "无头 UI 回归：筛选不隐形 / 主题 / 抽屉 / 收藏 / 导出下载 / 日期搜索", () => ({ ok: headless.ok, detail: headlessDetail }));

// Items that are behaviour rather than a whole suite: their evidence is the same headless run, so
// they are derived from it rather than re-run.
const headlessText = headless.stdout;
item("A7", "数据通道标记：启发式行有「文本推断 / 路径推断」，精确行不标", () => ({ ok: headless.ok && /数据通道：/.test(headlessText) }));
item("A8", "操作记录抽屉：两种作用域与 Esc 关闭", () => ({ ok: headless.ok && /操作记录抽屉：/.test(headlessText) }));
item("A9", "收藏 / 备注闭环与生效条件条同步", () => ({ ok: headless.ok && /收藏与备注：/.test(headlessText) }));
item("A10", "导出下载与被拒回落剪贴板", () => ({ ok: headless.ok && /导出下载：/.test(headlessText) }));
item("A11", "搜索语法 before:/after:（非法日期不误伤）", () => ({ ok: headless.ok && /搜索语法：/.test(headlessText) }));
// A12 read the OLD contract name ("筛选：默认简单态") for a whole release while the UI had
// already replaced the two-mode switch with the type picker: 16/16 headless checks green,
// acceptance red, and docs-consistency kept quoting "16" so nobody noticed the semantics were
// gone. The label and the regex are now both derived from the live contract name, and
// docs-consistency-check asserts that every A item's regex matches a declared headless contract.
item("A12", "类型选择器：token / 弹层钻取 / 清除入口无隐形筛选", () => ({ ok: headless.ok && /类型选择器：/.test(headlessText) }));
item("A13", "主题只剩卡片 / 紧凑，切换不丢行", () => ({ ok: headless.ok && /主题：/.test(headlessText) }));
item("A14", "能力缺席时降级提示可见且预览回落弹窗", () => ({ ok: headless.ok && /能力缺席：/.test(headlessText) }));
item("A15", "双语无裸 key", () => ({ ok: headless.ok && /双语：/.test(headlessText) }));
item("A16", "a11y：每卡一个行 Tab 停靠点、chip 是带 aria-pressed 的真按钮", () => ({ ok: headless.ok && /可访问性：/.test(headlessText) }));
item("A17", "请求竞态：旧刷新不能覆盖后发的新刷新", () => ({ ok: headless.ok && /请求竞态：/.test(headlessText) }));
item("A18", "响应式 / 减少动效 / 强制高对比度", () => ({ ok: headless.ok && /响应式与辅助功能：/.test(headlessText) }));
item("A19", "切出再切回保留搜索 / 展开 / 滚动，并后台静默刷新", () => ({ ok: headless.ok && /切出再切回：/.test(headlessText) }));

// The pending-release clock is reported only while the current CHANGELOG section is unreleased.
// A released package must not print "pending" forever: that made the terminal output contradict
// the README and hid which fact was actually stale.
const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8");
const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const currentStart = changelog.indexOf("## [" + version + "]");
const nextStart = currentStart < 0 ? -1 : changelog.indexOf("\n## [", currentStart + 1);
const currentSection = currentStart < 0
  ? ""
  : (nextStart < 0 ? changelog.slice(currentStart) : changelog.slice(currentStart, nextStart));
const released = /已发布|\breleased\b/i.test(currentSection)
  && !/未发布|\bunreleased\b/i.test(currentSection);
if (released) {
  console.log("  发布状态：released " + version + "\n");
} else {
  const days = pendingDays();
  if (days === null) {
    console.log("  发布状态：pending（开始日期无法解析，检查 RELEASE_PENDING_SINCE）\n");
  } else if (days > RELEASE_PENDING_MAX_DAYS) {
    console.log("  ⚠ 发布状态：已挂起 " + days + " 天（上限 " + RELEASE_PENDING_MAX_DAYS + "，责任人 " + RELEASE_PENDING_OWNER + "）——超过上限应发布或明确降级\n");
  } else {
    console.log("  发布状态：pending " + days + " / " + RELEASE_PENDING_MAX_DAYS + " 天（责任人 " + RELEASE_PENDING_OWNER + "）\n");
  }
}

let failed = 0;
for (const result of results) {
  if (!result.ok) failed += 1;
  console.log("  " + (result.ok ? "PASS" : "FAIL") + "  " + result.id + "  " + result.label + (result.detail ? "  (" + result.detail + ")" : ""));
}
console.log("");
if (failed === 0) {
  console.log("A 层全部通过（" + results.length + " 项）——可以勾掉验收清单的 A 段。");
  if (released) {
    console.log("B / C 层是已发布版本的归档证据，见 docs/acceptance-" + version + ".md 与 docs/file-origin-sample.md。");
  } else {
    console.log("B 层（桌面版链路验证，见 docs/file-origin-sample.md）与 C 层（人工目视）仍需真机完成。");
  }
} else {
  console.log("A 层有 " + failed + " 项失败，不要勾任何 A 项。");
}
process.exit(failed === 0 ? 0 : 1);
