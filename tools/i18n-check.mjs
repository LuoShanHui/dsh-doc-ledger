/**
 * i18n integrity regression.
 *
 * Reads the REAL dictionary fragment through a vm (it is `var zh = {...}` inside the
 * factory closure, not an ESM export), then checks:
 *  - zh / en have exactly the same key set;
 *  - no empty values or TODO placeholders;
 *  - every t("key") in the source fragments resolves to a dictionary key;
 *  - every dictionary key is referenced (with an explicit allowlist for keys reached
 *    only through dynamic tables: CATEGORY_LABEL and the sort-key arrays);
 *  - the {placeholder} sets of zh and en match for every key.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { clientFragmentFiles, manifestDrift } from "./client-manifest.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dir = join(root, "src", "client");
// The fragment set comes from the shared manifest module, and the SCAN is over every
// `.js` file in src/client/ — not over a hand-written list. The old hand-written copy listed
// 23 fragments while the directory has 24 (109-ui-memory.js was missing), which silently
// disabled the dangling-key assertion for that fragment: a `t("nope.key")` inside it passed
// with exit 0. Verified by mutation; see docs/roadmap.md D3.
const names = clientFragmentFiles();
// Evaluate only the locale fragment to get the two objects.
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(readFileSync(join(dir, "10-locale.js"), "utf8"), sandbox, { filename: "10-locale.js" });
const zh = sandbox.zh;
const en = sandbox.en;
assert.ok(zh && en, "locale fragment must define zh and en");

const zhKeys = Object.keys(zh).sort();
const enKeys = Object.keys(en).sort();
assert.deepEqual(zhKeys, enKeys, "zh and en key sets must match exactly");

const placeholders = (value) => {
  const out = [];
  for (const m of String(value).matchAll(/\{(\w+)\}/g)) out.push(m[1]);
  return out.sort().join(",");
};

for (const key of zhKeys) {
  assert.ok(typeof zh[key] === "string" && zh[key] !== "", "empty zh value: " + key);
  assert.ok(typeof en[key] === "string" && en[key] !== "", "empty en value: " + key);
  assert.ok(!/TODO|待译|XXX/i.test(zh[key] + en[key]), "TODO placeholder in: " + key);
  assert.equal(placeholders(zh[key]), placeholders(en[key]), "placeholder mismatch: " + key);
}

// Keys referenced only through runtime tables (not a literal t("...") in source).
const DYNAMIC = new Set([
  "category.doc", "category.sheet", "category.slide", "category.image", "category.code",
  "category.web", "category.config", "category.data", "category.archive", "category.other",
  "sort.lastUsed", "sort.firstUsed", "sort.reads", "sort.exists", "sort.type", "sort.path",
  "sort.createdAt", "sort.updatedAt", "sort.writes",
  // reached through a lookup table (categoryLabel / theme.<id>)
  "category.doc",
  "category.sheet",
  "category.slide",
  "category.image",
  "category.code",
  "category.web",
  "category.config",
  "category.data",
  "category.media",
  "category.archive",
  "category.binary",
  "category.other",
  "theme.card",
  "theme.compact",
  // reached through the Freshness component's key table (literal keys, selected by unit)
  "summary.updatedNow",
  "summary.updatedSeconds",
  "summary.updatedMinutes",
  "summary.updatedHours",
  // reached through the data-channel badge's conditional lookup (O03-A)
  "row.viaCode", "row.viaLiteral", "row.viaCodeTitle", "row.viaLiteralTitle",
  // reached through the pause-reason key table
  "toolbar.pausedManual",
  "toolbar.pausedPreview",
  "toolbar.pausedAll",
  "toolbar.pausedHidden"
]);

// The manifest and the directory must agree. A fragment on disk that the manifest omits
// would be excluded from the bundle AND from every scan that trusts the manifest — the exact
// hole this change set out to close (109-ui-memory.js was the live example). Assert the drift
// is empty so the next added fragment cannot silently fall out of coverage.
const drift = manifestDrift();
assert.deepEqual(drift.missing, [], "src/client/ 里有分片没进 manifest（它会被排除出 client.js，也会被所有扫描漏掉）：" + drift.missing.join(", "));
assert.deepEqual(drift.extra, [], "manifest 里的分片在 src/client/ 里不存在：" + drift.extra.join(", "));

const referenced = new Set();
for (const name of names) {
  const text = readFileSync(join(dir, name), "utf8");
  for (const m of text.matchAll(/\bt\("([^"]+)"/g)) referenced.add(m[1]);
}
// Dynamic tables store keys as string values inside the fragment: count them too.
const categoryText = readFileSync(join(dir, "40-format.js"), "utf8");
for (const m of categoryText.matchAll(/"(category\.\w+)"/g)) referenced.add(m[1]);
const sectionsText = readFileSync(join(dir, "100-sections.js"), "utf8");
for (const m of sectionsText.matchAll(/label: "(sort\.\w+)"/g)) referenced.add(m[1]);
// A key prefix joined with a variable at runtime (e.g. t("theme." + theme)) is not a literal
// key. The previous version expanded such a prefix to EVERY dictionary key with that prefix,
// which made the "unused key" assertion powerless: a dead `theme.timeline` would have been
// marked referenced by the expansion itself. The 2026-11-23 remediation review named that as the
// remaining hole (P2-8). Now each dynamic prefix must declare the exact ids it can take, and the
// ids are read from the source that owns them (THEME_ORDER), so the list cannot drift.
const DYNAMIC_PREFIX = new Map([
  // `t("theme." + theme)`: the ids come from the style factory's own order table.
  ["theme.", (() => {
    const styles = readFileSync(join(dir, "70-styles.js"), "utf8");
    const order = styles.match(/var THEME_ORDER = \[([^\]]+)\]/);
    assert.ok(order !== null, "70-styles.js must declare THEME_ORDER for the theme.<id> keys");
    return order[1].split(",").map((v) => v.replace(/["'\s]/g, "")).filter(Boolean);
  })()]
]);
for (const key of [...referenced]) {
  if (!key.endsWith(".")) continue;
  referenced.delete(key);
  const ids = DYNAMIC_PREFIX.get(key);
  assert.ok(ids !== undefined,
    "动态前缀 " + key + " 没有在 DYNAMIC_PREFIX 里声明可取的 id —— 无条件展开会让死 key 检测失效");
  for (const id of ids) {
    assert.ok(zhKeys.includes(key + id), "动态前缀 " + key + " 的 id " + id + " 在字典里不存在");
    referenced.add(key + id);
  }
  // Any dictionary key under this prefix that the owner table does NOT list, and that no literal
  // `t("theme.next")`-style call site reaches either, is dead weight: nothing can ever display it.
  // (Sibling keys such as `theme.title` are fine — they have their own literal call sites.)
  const leftovers = zhKeys.filter((full) => full.startsWith(key)
    && !ids.includes(full.slice(key.length))
    && !referenced.has(full));
  assert.deepEqual(leftovers, [], "这些键在动态前缀下永远不会被取到：" + leftovers.join(", "));
}

// Plural variants (`key_one`, `key_other`, ...) are reached through the base key by t().
const VARIANT = /_(one|other|zero|two|few|many)$/;
const baseOf = (key) => key.replace(VARIANT, "");

const dangling = [...referenced].filter((k) => !zhKeys.includes(k));
const unused = zhKeys.filter((k) => {
  if (referenced.has(k)) return false;
  if (DYNAMIC.has(k)) return false;
  if (VARIANT.test(k) && (referenced.has(baseOf(k)) || DYNAMIC.has(baseOf(k)))) return false;
  return true;
});
assert.deepEqual(dangling, [], "t() references keys missing from the dictionaries");
assert.deepEqual(unused, [], "dictionary keys never referenced (add to DYNAMIC if reached through a table)");

// --- plural coverage ------------------------------------------------------
// A string with a count in it must offer `_one` / `_other`, or English shows "1 files".
// `count` and `n` are the parameters the runtime feeds to Intl.PluralRules, so those are the
// only fields that can be pluralised — a template with several counters (summary.line) uses
// label + number instead, which reads fine in both languages.
const COUNT_PARAM = /\{(n|count)\}/;
/**
 * A parenthesis that only wraps the number is not a quantity phrase: "{title} ({count})"
 * reads the same at 1 and 3. Only a count followed by a noun needs `_one` / `_other`.
 */
const BARE_COUNT = /[（(]\s*\{(n|count)\}\s*[)）]/;
const missingPlurals = [];
for (const key of zhKeys) {
  if (VARIANT.test(key) || DYNAMIC.has(key)) continue;
  const zhText = zh[key] ?? "";
  const enText = en[key] ?? "";
  const counted = (COUNT_PARAM.test(zhText) || COUNT_PARAM.test(enText))
    && !(BARE_COUNT.test(zhText) && BARE_COUNT.test(enText));
  if (!counted) continue;
  for (const form of ["_one", "_other"]) {
    if (!zhKeys.includes(key + form)) missingPlurals.push(key + form);
  }
}
assert.deepEqual(missingPlurals, [], "counted strings must define _one and _other");

// A plural variant that no base string uses is dead weight.
const orphanVariants = zhKeys.filter((key) => VARIANT.test(key) && !zhKeys.includes(baseOf(key)));
assert.deepEqual(orphanVariants, [], "plural variants without a base key");

console.log("ok - " + zhKeys.length + " i18n keys, " + referenced.size + " referenced, zh/en + placeholders match");
