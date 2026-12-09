#!/usr/bin/env node
/**
 * A3 · explicit release-state gate.
 *
 * `docs-consistency-check` only asks "are the documents internally consistent?"; it never reads
 * git or the registry. That is how 0.8.0 stayed "unreleased" in four documents for weeks while
 * `v0.8.0` and npm `0.8.0` already existed. This gate uses the two external facts as truth:
 *
 *   1. git tag `v<package.version>` (exact ref, not `git tag -l` prefix matching);
 *   2. npm registry `npm view <name>@<version> version`.
 *
 * It DELIBERATELY does not join `npm test` (CI often clones with `fetch-depth: 1`, so a hard tag
 * assertion would red-light every build). Run it explicitly: `npm run release:gate`.
 *
 * Offline / CI use: `--tag=present|absent` and `--npm=published|unpublished` override only the
 * two probes; the document claims are still read from disk. `--self-test` exercises the decision
 * matrix with synthetic truths, so "the gate can detect a mismatch" is verifiable without network.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (rel) => readFileSync(join(root, rel), "utf8");
const pkg = JSON.parse(read("package.json"));
const VERSION = String(pkg.version);
const NAME = String(pkg.name);

const argv = process.argv.slice(2);
const arg = (name) => {
  const hit = argv.find((value) => value.startsWith("--" + name + "="));
  return hit === undefined ? null : hit.slice(name.length + 3);
};
const wantJson = argv.includes("--json");
const selfTestMode = argv.includes("--self-test");
const tagOverride = arg("tag");
const npmOverride = arg("npm");

/** The claim a document makes about the CURRENT version, read from its own status line(s). */
function classify(text) {
  // Word boundaries matter: the substring "released" also occurs inside "unreleased".
  const unreleased = /未发布|\bunreleased\b/i.test(text);
  const released = /已发布|\breleased\b/i.test(text);
  if (unreleased && !released) return "unreleased";
  if (released && !unreleased) return "released";
  // The acceptance checklist names BOTH words in its "publish later" instruction; the pending
  // checkbox is the authoritative shape there (see docs/acceptance-<version>.md).
  if (/- \[ \] 打 tag 之后才把|发布前自查（本清单此刻的状态）/.test(text)) return "unreleased";
  return "mixed";
}

function headingOf(text, pattern) {
  const line = text.split(/\r?\n/).find((row) => pattern.test(row));
  return line ?? "";
}

/** Read all four documents that the frozen baseline says must share one release status. */
function documentClaims() {
  const changelog = read("CHANGELOG.md");
  const currentSection = (() => {
    const start = changelog.indexOf("## [" + VERSION + "]");
    if (start < 0) return "";
    const next = changelog.indexOf("\n## [", start + 1);
    return next < 0 ? changelog.slice(start) : changelog.slice(start, next);
  })();
  const review = read("docs/review-status.md");
  const acceptanceAll = read("docs/acceptance-" + VERSION + ".md");
  const acceptanceLines = acceptanceAll.split(/\r?\n/)
    .filter((line) => /发布前自查|打 tag 之后/.test(line)).join("\n");
  const market = read("docs/market-submission.md");
  const marketLine = headingOf(market, new RegExp("当前版本.*" + VERSION.replace(/\./g, "\\.")));
  return [
    { file: "CHANGELOG.md", text: headingOf(currentSection, /^##\s*\[/), claim: classify(headingOf(currentSection, /^##\s*\[/)) },
    { file: "docs/review-status.md", text: headingOf(review, new RegExp("^##\\s+" + VERSION.replace(/\./g, "\\."))), claim: classify(headingOf(review, new RegExp("^##\\s+" + VERSION.replace(/\./g, "\\.")))) },
    { file: "docs/market-submission.md", text: marketLine, claim: classify(marketLine) },
    { file: "docs/acceptance-" + VERSION + ".md", text: acceptanceLines, claim: classify(acceptanceLines) }
  ];
}

/** True / false / null (unknown). Never guess a truth we cannot actually observe. */
function probeTag() {
  if (tagOverride !== null) {
    if (tagOverride !== "present" && tagOverride !== "absent") return null;
    return tagOverride === "present";
  }
  const result = spawnSync("git", ["rev-parse", "-q", "--verify", "refs/tags/v" + VERSION], {
    cwd: root, encoding: "utf8"
  });
  if (result.error !== undefined) return null;
  if (result.status === 0) return true;
  if (result.status === 1) return false;
  return null;
}

async function probeNpm() {
  if (npmOverride !== null) {
    if (npmOverride !== "published" && npmOverride !== "unpublished") return null;
    return npmOverride === "published";
  }
  // Query the registry directly: a spawned `npm` binary is not reliably on PATH for a plain
  // `node tools/release-gate.mjs` invocation, and the registry response IS the registry truth.
  try {
    const url = "https://registry.npmjs.org/" + encodeURIComponent(NAME) + "/" + encodeURIComponent(VERSION);
    const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (response.status === 200) return true;
    if (response.status === 404) return false;
    return null;
  } catch {
    return null; // network down / blocked: BLOCKED with guidance, never a guessed PASS
  }
}

/**
 * Pure decision matrix, exported implicitly through --self-test.
 * `published` means BOTH tag and npm carry this version; a split truth is always a FAIL.
 */
export function evaluateReleaseState({ tagPresent, npmPresent, claims }) {
  const guidance = [];
  let status = "PASS";
  if (tagPresent === null || npmPresent === null) {
    status = "BLOCKED";
    guidance.push("真值不可观测：显式传 --tag=present|absent 与 --npm=published|unpublished 后重跑，或恢复 git / registry 网络。");
  } else if (claims.some((entry) => entry.claim === "mixed") || new Set(claims.map((entry) => entry.claim)).size > 1) {
    status = "FAIL";
    guidance.push("同一版本在不同文档里出现互斥状态；先把四份文档统一到同一终态再重跑。");
  } else {
    const claim = claims[0]?.claim ?? "mixed";
    const published = tagPresent && npmPresent;
    if (tagPresent !== npmPresent) {
      status = "FAIL";
      guidance.push(tagPresent
        ? "git 有 tag 但 npm 未发布：确认是否打算发布；若发布需用户明确授权后 npm publish。"
        : "npm 已发布但 git 无 tag：补打 v" + VERSION + " tag 并核对发布包内容。");
    } else if (published && claim !== "released") {
      status = "FAIL";
      guidance.push("tag 与 npm 均已发布 " + VERSION + "，但文档仍写未发布：取得用户授权后按 A1 切到 released 终态并收尾验收清单（不得为迁就文档回滚 tag/publish）。");
      guidance.push("同时按 A2 核对已发布包是否含当前 HEAD 的修复；落后则需要用户授权后发 0.8.2。");
    } else if (!published && claim !== "unreleased") {
      status = "FAIL";
      guidance.push("文档自称已发布，但 git tag 与 npm 都没有 " + VERSION + "：先把文档切回 unreleased，或完成真实发布。");
    } else {
      guidance.push("真值与文档一致。注意本 gate 不校验 npm tarball 是否包含当前 HEAD（那是 A2，需要比对产物哈希）。");
    }
  }
  return { status, published: tagPresent === true && npmPresent === true, claims, guidance };
}

function selfTest() {
  const cases = [];
  const check = (name, body) => { cases.push([name, body]); };
  const claims = (claim) => [{ file: "fixture.md", claim }];
  check("真值与文档同为未发布 → PASS", () => {
    assert.equal(evaluateReleaseState({ tagPresent: false, npmPresent: false, claims: claims("unreleased") }).status, "PASS");
  });
  check("真值与文档同为已发布 → PASS", () => {
    assert.equal(evaluateReleaseState({ tagPresent: true, npmPresent: true, claims: claims("released") }).status, "PASS");
  });
  check("tag + npm 已发但文档写未发布 → FAIL（A1 原型）", () => {
    const result = evaluateReleaseState({ tagPresent: true, npmPresent: true, claims: claims("unreleased") });
    assert.equal(result.status, "FAIL");
    assert.ok(result.guidance.some((line) => line.includes("A1")));
  });
  check("文档写已发布但真值都没有 → FAIL", () => {
    assert.equal(evaluateReleaseState({ tagPresent: false, npmPresent: false, claims: claims("released") }).status, "FAIL");
  });
  check("tag / npm 分裂 → FAIL 且提示补齐较缺的一侧", () => {
    assert.equal(evaluateReleaseState({ tagPresent: true, npmPresent: false, claims: claims("released") }).status, "FAIL");
    assert.equal(evaluateReleaseState({ tagPresent: false, npmPresent: true, claims: claims("released") }).status, "FAIL");
  });
  check("真值不可观测 → BLOCKED 而不是假 PASS", () => {
    assert.equal(evaluateReleaseState({ tagPresent: null, npmPresent: true, claims: claims("released") }).status, "BLOCKED");
  });
  check("四份文档状态互斥 → FAIL", () => {
    const mixed = [{ file: "a", claim: "unreleased" }, { file: "b", claim: "released" }];
    assert.equal(evaluateReleaseState({ tagPresent: false, npmPresent: false, claims: mixed }).status, "FAIL");
  });
  let passed = 0;
  for (const [name, body] of cases) { body(); passed += 1; console.log("  · " + name); }
  console.log("ok - " + passed + " release-gate self checks");
}

if (selfTestMode) {
  selfTest();
  process.exit(0);
}

const tagPresent = probeTag();
const npmPresent = await probeNpm();
const claims = documentClaims();
const result = evaluateReleaseState({ tagPresent, npmPresent, claims });
const report = {
  package: NAME, version: VERSION, status: result.status,
  truth: { tag: tagPresent === null ? "unknown" : tagPresent ? "present" : "absent", npm: npmPresent === null ? "unknown" : npmPresent ? "published" : "unpublished" },
  claims: claims.map((entry) => ({ file: entry.file, claim: entry.claim, evidence: entry.text.slice(0, 160) })),
  guidance: result.guidance
};
if (wantJson) console.log(JSON.stringify(report, null, 2));
else {
  console.log("release-gate: " + NAME + "@" + VERSION + " → " + result.status);
  console.log("  truth: tag=" + report.truth.tag + ", npm=" + report.truth.npm);
  for (const entry of report.claims) console.log("  " + entry.claim.padEnd(11) + " " + entry.file + " — " + entry.evidence);
  for (const line of result.guidance) console.log("  → " + line);
}
process.exit(result.status === "PASS" ? 0 : 1);
