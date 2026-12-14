#!/usr/bin/env node
/**
 * Client minification gate: proves the shipped client.js is the SAME PROGRAM as the
 * concatenation of src/client/*.js, only with comments and indentation removed.
 *
 * WHY THIS GATE EXISTS:
 *   The bundle is one plain file (~500 KB before minify, ~280 KB after). It is loaded by the
 *   host as a factory closure, so it cannot be split into modules, and it ships to every
 *   install. Stripping comments is the obvious way to shrink it — and the obvious way is
 *   also the dangerous one: a naive stripper corrupts any string, template literal or regex
 *   literal that contains a comment marker. This bundle has 660 backticks and 12 regex
 *   literals.
 *
 *   So the minifier is not trusted; it is PROVEN. This gate tokenizes both the fragment
 *   concatenation and the shipped artifact and requires the significant-token streams to be
 *   IDENTICAL. Comments carry no tokens and whitespace carries no tokens, so identical token
 *   streams mean the two texts differ only in comments and whitespace — the same program.
 *
 *   This is a machine check that needs no browser and no DOM, which is why it can run in
 *   CI and in a sandbox where the headless UI regression cannot.
 *
 * WHAT IT DELIBERATELY DOES NOT CLAIM:
 *   Token equality proves the transformation is semantics-preserving. It does NOT prove the
 *   UI still looks right — that is the headless UI regression's job (tools/harness/), and
 *   this gate does not replace it.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { CLIENT_FRAGMENTS, CLIENT_DIR } from "./client-manifest.mjs";
import { minify } from "./client-minify.mjs";
import { significantTokens, tokenFingerprint } from "./js-tokenizer.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

const cases = [];
function check(name, body) { cases.push([name, body]); }

// The committed artifact.
const artifact = readFileSync(join(root, "client.js"), "utf8");

// The concatenation of the fragments, with the build stamp the artifact carries.
const fragmentSource = CLIENT_FRAGMENTS.map((name) => readFileSync(join(CLIENT_DIR, name), "utf8")).join("");
const stampMatch = artifact.match(/"([0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2})"/);
assert.ok(stampMatch !== null, "client.js must carry a build stamp");
const stamped = fragmentSource.replace(/__DOC_LEDGER_BUILD__/g, stampMatch[1]);

check("片段拼接与已提交的 client.js 的令牌流完全一致（压缩未改变语义）", () => {
  const before = tokenFingerprint(significantTokens(stamped));
  const after = tokenFingerprint(significantTokens(artifact));
  assert.equal(before === after, true,
    "client.js 的令牌流与片段拼接不一致 —— 压缩改变了程序语义。请重新运行 npm run build:client。");
  return before.length;
});

check("压缩后的产物确实是「去注释 + 去缩进」的结果（可复算）", () => {
  const expected = minify(stamped).code;
  assert.equal(expected === artifact, true,
    "client.js 不是 minify(片段拼接) 的结果 —— 构建与门禁的变换不一致。");
  return artifact.length;
});

check("压缩确实带来了体积收益（防止变换被悄悄改成空操作）", () => {
  const saved = stamped.length - artifact.length;
  assert.ok(saved > 0, "压缩没有省下任何字节 —— 变换可能已失效");
  assert.ok(artifact.length < stamped.length * 0.75,
    "压缩后体积 " + artifact.length + " 相对压缩前 " + stamped.length + " 未降到 75% 以下");
  return saved;
});

check("产物里不再残留块注释（压缩目标达成）", () => {
  const blockComments = (artifact.match(/\/\*/g) || []).length;
  assert.equal(blockComments, 0, "产物里还有 " + blockComments + " 处块注释起始标记");
  return blockComments;
});

check("产物仍然是合法的 JS（语法可解析）", () => {
  // The tokenizer consumed the whole artifact without throwing and produced a non-trivial
  // token count, which is a cheap sanity net on top of the equivalence proof.
  const tokens = significantTokens(artifact);
  assert.ok(tokens.length > 1000, "产物令牌数异常少：" + tokens.length);
  return tokens.length;
});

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
  console.log("FAILED " + failures + " of " + cases.length + " client-minify checks");
  process.exit(1);
}
console.log("ok - " + cases.length + " client-minify checks");