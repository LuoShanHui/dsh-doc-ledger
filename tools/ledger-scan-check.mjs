/**
 * Regression checks for the PTC program scanner and the created/modified decision.
 *
 * The shapes below are shortened copies of real session programs: they are the cases
 * that used to be misread, so they are pinned here instead of being re-discovered.
 *
 *   node tools/ledger-scan-check.mjs
 */
import assert from "node:assert/strict";
import {
  buildLedger as buildLedgerForPlatform,
  createLedger as createLedgerForPlatform,
  displayTitleOf,
  finalize,
  resolvePath as resolvePathForPlatform,
  scanProgram as scanProgramForPlatform
} from "../lib/ledger.js";

// These cases pin the Windows scanner/path rules. Exercise win32 explicitly so the same
// regressions run on macOS/Linux CI runners instead of silently using the host dialect.
const WIN = "win32";
const resolvePath = (raw, base) => resolvePathForPlatform(raw, base, WIN);
const scanProgram = (code) => scanProgramForPlatform(code, WIN);
const buildLedger = (events, options = {}) => buildLedgerForPlatform(events, { ...options, platform: WIN });
const createLedger = (header, options = {}) => createLedgerForPlatform(header, { ...options, platform: WIN });
const cwd = "E:\\work";
const session = { type: "session", id: "s1", cwd, createdAt: 1_700_000_000_000 };

/** Declared before the first case so a new block can push its label right where it asserts. */
const cases = [];

function resolve(input, base) { return resolvePath(input, base); }
function scanned(code) { return scanProgram(code); }

function program(code, time) {
  return { type: "tool/call", seq: 1, time, data: { name: "run_code", callId: "c1", arguments: JSON.stringify({ code }) } };
}

function ledgerOf(events) {
  return buildLedger([session, ...events]);
}

// --- path shapes ------------------------------------------------------------
// resolvePath used to flatten every input to its segments and join them again, which threw the
// prefix away: a UNC path lost its leading "\\\\" and a rooted "/x.md" lost its separator. The
// result was a bare name like "abs\\x.md", and a bare name can collide with a real file in the
// working directory — an unrelated document then looks like the one that was opened.
{
  const cwd = "D:\\work\\proj";
  const shapes = [
    ["\\\\server\\share\\x.md", "\\\\server\\share\\x.md", "UNC 保留前导双反斜杠"],
    ["//server/share/x.md", "\\\\server\\share\\x.md", "UNC 正斜杠写法归一"],
    ["/abs/x.md", "D:\\abs\\x.md", "根路径落在 cwd 所在盘符上，而不是退化为裸文件名"],
    ["\\plan-notes.md", "D:\\plan-notes.md", "单反斜杠同样按盘符根解析"],
    ["C:/a/b.md", "C:\\a\\b.md", "盘符 + 正斜杠归一"],
    ["c:\\a\\b.md", "C:\\a\\b.md", "盘符统一大写"],
    ["rel/x.md", "D:\\work\\proj\\rel\\x.md", "相对路径拼到 cwd"],
    [".\\a\\b.md", "D:\\work\\proj\\a\\b.md", "点前缀被吃掉"]
  ];
  for (const [input, want, why] of shapes) {
    assert.equal(resolve(input, cwd), want, why + "：" + input);
  }
  // ".." must not walk past the anchor: a drive is one segment, a UNC share is two.
  assert.equal(resolve("..\\..\\escape.md", cwd), "D:\\escape.md", "不能越过盘符");
  assert.equal(
    resolve("\\\\server\\share\\a\\..\\..\\..\\escape.md", cwd),
    "\\\\server\\share\\escape.md",
    "不能越过 UNC 的 host\\share"
  );
  // A rooted path under a UNC cwd inherits the share, and the prefix has to survive the join.
  assert.equal(resolve("/abs/x.md", "\\\\nas\\team"), "\\\\nas\\team\\abs\\x.md");
  assert.equal(resolve("rel/a.md", "\\\\nas\\team"), "\\\\nas\\team\\rel\\a.md");
  // No cwd at all must stay harmless rather than throwing.
  assert.equal(resolve("", cwd), "");
  assert.equal(resolve("docs/a.md", ""), "docs\\a.md");
}

// --- file:// URIs -----------------------------------------------------------
// The old expansion only stripped the scheme, so "/C:/a%20b.md" looked like a drive-less rooted
// path and the cwd was prepended on top of the drive letter: "C:\C:\a b.md". 2 076 such
// literals sit in this machine's real logs (all in URL context today, none in a tool argument),
// so this was a latent flood of unopenable ghost rows rather than a live one.
{
  const cwd = "E:\\work";
  const uris = [
    ["file:///C:/a%20b.md", "C:\\a b.md", "file:/// 标准形式：盘符不再被拼第二次"],
    ["file:///D:/x/y.md", "D:\\x\\y.md", "盘符不是 cwd 所在盘也照原样"],
    ["file://C:/x/y.md", "C:\\x\\y.md", "非标准 file://C:/ 仍识别"],
    ["file://server/share/x.md", "\\\\server\\share\\x.md", "权威段是真 UNC host"],
    ["FILE:///C:/Upper.md", "C:\\Upper.md", "scheme 大小写不敏感"],
    ["file:///E:/work/rel%2Fx.md", "E:\\work\\rel\\x.md", "合法百分号转义照常解码"],
    ["file:///E:/work/100%zz.md", "E:\\work\\100%zz.md", "坏转义不丢整行"]
  ];
  for (const [input, want, why] of uris) {
    assert.equal(resolve(input, cwd), want, why + "：" + input);
  }
  cases.push("file:// URI 解出真实盘符 / UNC，不再产生 C:\\C:\\ 幽灵路径");
}

// --- Windows case identity --------------------------------------------------
// Windows is case-insensitive, so the map key must be folded or one document becomes several
// rows and `created` lies: a read of C:\work\Notes.MD followed by a write of c:\work\notes.md
// used to produce two rows, the second marked created:"inferred" although it was an edit of an
// existing file. Real ledgers had five such groups in a single session.
{
  const caseCwd = "C:\\work";
  const events = [
    { type: "session", id: "s1", cwd: caseCwd },
    { type: "tool/call", time: 1000, seq: 1, data: { name: "read", callId: "r1", arguments: JSON.stringify({ file_path: "C:\\work\\Notes.MD" }) } },
    { type: "tool/call", time: 2000, seq: 2, data: { name: "write", callId: "w1", arguments: JSON.stringify({ file_path: "c:\\work\\notes.md" }) } }
  ];
  const ledger = buildLedger(events);
  assert.equal(ledger.files.length, 1, "大小写变体是同一个文件，只能有一行");
  assert.equal(ledger.counts.files, 1, "counts.files 必须是 1");
  assert.equal(ledger.counts.created, 0, "读过的老文件被改写，不得计入 created");
  const only = ledger.files[0];
  assert.equal(only.created, null, "已存在文件的改写，created 必须是 null（不是 inferred）");
  assert.equal(only.reads, 1);
  assert.equal(only.writes, 1);
  // Display keeps the first spelling; the other one is preserved as an alias, not dropped.
  assert.equal(only.path, "C:\\work\\Notes.MD", "展示路径保留首次出现的写法");
  // resolvePath upper-cases the drive letter, so the alias keeps the differing *name* casing.
  assert.deepEqual(only.aliases, ["C:\\work\\notes.md"], "另一种写法进 aliases");
  cases.push("大小写变体是同一个文件：读 C:\\W\\A.md + 写 c:\\w\\a.md 只产生 1 行，且 created=null");
}

{
  // The fold has to survive the other write paths too: a case-varied write first (created), a
  // case-varied presentation (confirmed), and two spellings that must not double-count counts.
  const caseLedger = buildLedger([
    { type: "session", id: "s2", cwd: "C:\\W" },
    { type: "tool/call", time: 1000, seq: 1, data: { name: "write", callId: "w1", arguments: JSON.stringify({ file_path: "C:\\W\\A.md" }) } },
    { type: "deliverables/presented", time: 2000, seq: 2, data: { files: [{ path: "c:\\w\\a.md" }] } },
    { type: "tool/call", time: 3000, seq: 3, data: { name: "read", callId: "r1", arguments: JSON.stringify({ file_path: "C:\\w\\A.MD" }) } }
  ]);
  assert.equal(caseLedger.files.length, 1, "三种写法仍然是一行");
  assert.equal(caseLedger.files[0].created, "confirmed", "呈现 + 写入跨大小写仍算确认创建");
  assert.equal(caseLedger.files[0].writes, 1, "写入次数不得因写法不同而翻倍");
  assert.equal(caseLedger.counts.created, 1);
  assert.equal(caseLedger.counts.reads, 1);
  cases.push("大小写不产生重复行：counts.files === 1（多条写路径同源）");
}
/** Path bound to a variable, then written with fs: the reported OrderDraft.java case. */
const CREATE_VIA_VARIABLE = `
const target = "demo-app/src/main/java/com/example/demo/OrderDraft.java";
const content = ["package com.x.bean.tpl;", "", "public class OrderDraft {", "}"].join("\\n");
fs.writeFileSync(target, content, "utf8");
console.log("created:", target);
`;

/** Nested tools.edit calls with the path in a variable, followed by an unrelated grep. */
const EDIT_VIA_VARIABLE = `
const p = "demo-app/src/main/java/com/example/demo/OrderService.java";
await tools.edit({ file_path: p, old_string: "a", new_string: "b" });
const g = await tools.grep({ pattern: "OrderDraft", path: "." });
`;

/** Absolute literal, written through an fs call. */
const ABSOLUTE_WRITE = `
fs.writeFileSync("E:\\\\work\\\\demo-app\\\\src\\\\main\\\\java\\\\com\\\\example\\\\demo\\\\A.java", "class A {}", "utf8");
`;

cases.push("路径前缀（UNC / 根路径 / 盘符）不被压平成裸文件名");

{
  const found = scanProgram(CREATE_VIA_VARIABLE);
  assert.equal(found.length, 1, "one write expected");
  assert.equal(found[0].path, "demo-app/src/main/java/com/example/demo/OrderDraft.java");
  assert.equal(found[0].op, "write");
  // The scan reports the channel it came from; this is the engine's confidence marker.
  assert.equal(found[0].via, "code");
  cases.push("variable + fs.writeFileSync -> write");
}

{
  const found = scanProgram(EDIT_VIA_VARIABLE);
  assert.equal(found.length, 1, "one edit expected");
  for (const entry of found) {
    assert.equal(entry.path, "demo-app/src/main/java/com/example/demo/OrderService.java");
    assert.equal(entry.op, "edit");
  }
  cases.push("nested tools.edit + later tools.grep -> no phantom path");
}

{
  const found = scanProgram(ABSOLUTE_WRITE);
  assert.ok(found.some((entry) => entry.path.endsWith("A.java") && entry.op === "write"));
  assert.ok(found.every((entry) => entry.via === "code"), "有 fs 调用的绝对路径归 code 通道，不是 literal");
  cases.push("absolute literal fs write -> write");
}

{
  // A path string the program never fed to a tool is the "literal" channel: the engine guessed the
  // operation from the path alone. The exported per-use records stay via-free (O03-A exposes the
  // channel at file level only).
  const literal = `
const out = "E:\\\\work\\\\demo-app\\\\src\\\\main\\\\java\\\\com\\\\example\\\\demo\\\\A.java";
console.log("todo:", out);
`;
  const foundLiteral = scanProgram(literal);
  assert.ok(foundLiteral.length === 1 && foundLiteral[0].via === "literal", "未被消费的路径字面量是 literal 通道");
  const onlyLiteral = ledgerOf([program(literal, 1000)]);
  const literalFile = onlyLiteral.files.find((entry) => entry.name === "A.java");
  assert.equal(literalFile.via, "literal");
  assert.ok(literalFile.uses.every((use) => use.via === undefined), "对外 uses 不含 via");
}

{
  // Write first, read later (verification) must still count as created.
  const ledger = ledgerOf([
    program(CREATE_VIA_VARIABLE, 1000),
    { type: "tool/call", seq: 2, time: 5000, data: { name: "read", callId: "c2", arguments: JSON.stringify({ file_path: "demo-app/src/main/java/com/example/demo/OrderDraft.java" }) } },
  ]);
  const file = ledger.files.find((entry) => entry.name === "OrderDraft.java");
  assert.equal(file.created, "inferred");
  assert.equal(file.createdAt, 1000);
  assert.equal(file.reads, 1);
  assert.equal(file.writes, 1);
  // Mixed evidence: the program-text scan ("code") makes the row partly inferred even though a
  // later direct tool call ("dispatch") exists. The worst channel is what the reader must see.
  assert.equal(file.via, "code", "混合通道按最差的那条标注");
  assert.equal(JSON.stringify(file.uses.map((use) => use.op).sort()), JSON.stringify(["read", "write"]), "uses 仍然逐次保留");
  cases.push("write then read -> created (inferred)");
}

{
  // Read first, write later is a modification.
  const ledger = ledgerOf([
    { type: "tool/call", seq: 1, time: 1000, data: { name: "read", callId: "c1", arguments: JSON.stringify({ file_path: "E:\\\\work\\\\B.java" }) } },
    { type: "tool/call", seq: 2, time: 2000, data: { name: "edit", callId: "c2", arguments: JSON.stringify({ file_path: "E:\\\\work\\\\B.java" }) } },
  ]);
  const file = ledger.files.find((entry) => entry.name === "B.java");
  assert.equal(file.created, null);
  assert.equal(file.writes, 1);
  assert.equal(file.via, "dispatch", "直接工具调用是精确通道");
  cases.push("read then edit -> modified (not created)");
}

{
  // An edit as the first touch implies the file already existed.
  const ledger = ledgerOf([
    { type: "tool/call", seq: 1, time: 1000, data: { name: "edit", callId: "c1", arguments: JSON.stringify({ file_path: "E:\\\\work\\\\C.java" }) } },
  ]);
  assert.equal(ledger.files.find((entry) => entry.name === "C.java").created, null);
  cases.push("edit first -> modified");
}

{
  // Written *and* presented is a confirmed creation.
  const ledger = ledgerOf([
    { type: "tool/call", seq: 1, time: 1000, data: { name: "write", callId: "c1", arguments: JSON.stringify({ file_path: "E:\\\\work\\\\D.md" }) } },
    { type: "deliverables/presented", seq: 2, time: 2000, data: { files: [{ path: "E:\\\\work\\\\D.md" }] } },
  ]);
  assert.equal(ledger.files.find((entry) => entry.name === "D.md").created, "confirmed");
  cases.push("written + presented -> confirmed");
}

{
  // Presented without a write is *not* a creation: the session only handed over a document it
  // read. 14 of 38 confirmed rows on this machine were exactly this (writes 0, created shown).
  const ledger = ledgerOf([
    { type: "tool/call", seq: 1, time: 1000, data: { name: "read", callId: "c1", arguments: JSON.stringify({ file_path: "E:\\\\work\\\\E.md" }) } },
    { type: "deliverables/presented", seq: 2, time: 2000, data: { files: [{ path: "E:\\\\work\\\\E.md" }] } },
  ]);
  const file = ledger.files.find((entry) => entry.name === "E.md");
  assert.equal(file.created, null, "只展示不写，不算创建");
  assert.equal(file.presented, 1, "展示事实仍然记录");
  assert.equal(file.createdAt, null, "没有创建时间可报");
  cases.push("仅 presented -> 不算创建");
}

{
  // One fs call, one use. The second fs pass used to record the same call again under a
  // different name, so a single readFileSync became two reads (515 duplicate pairs across
  // this machine, 150 extra uses in 10 sessions).
  const found = scanProgram(`
fs.readFileSync("E:\\\\work\\\\a.md", "utf8");
fs.writeFileSync("E:\\\\work\\\\b.md", "x");
`);
  assert.equal(found.length, 2, "one entry per fs call, not two");
  assert.deepEqual(found.map((entry) => entry.op).sort(), ["read", "write"]);
  const ledger = ledgerOf([program(`
fs.readFileSync("E:\\\\work\\\\a.md", "utf8");
`, 1000)]);
  assert.equal(ledger.files.find((entry) => entry.name === "a.md").reads, 1, "reads must not double count");
  cases.push("one fs call -> exactly one use（不再重复计数）");
}

{
  // `"dir" + name` names a directory prefix, not a document. Recording it put 8 folders
  // (app.asar, os-services, …) into real ledgers as unopenable "documents".
  const found = scanProgram(`
for (const f of files) {
  const r = await tools.read({ file_path: "E:\\\\work\\\\src\\\\" + f });
}
fs.readFileSync("E:\\\\work\\\\" + name);
`);
  assert.deepEqual(found, [], "a concatenated literal must not become a document");
  cases.push("拼接路径不产生伪文档（目录前缀）");
}

{
  // The other half of a join: the *right-hand* side of `base + "/x.md"` is a suffix, not a path.
  //
  // The check above only ever covered a concatenation inside a field (`file_path: "dir/" + f`),
  // so the literal fallback stayed blind to `process.cwd() + "/lib/ledger.js"` and recorded the
  // suffix as a document of its own. Measured on this machine: 55 of 717 literal-derived uses
  // resolved to a non-absolute path, 16 unopenable phantom rows, and 63 rows supported only by a
  // literal did not exist on disk at all.
  for (const code of [
    `const m = await import(pathToFileURL(process.cwd() + "/lib/ledger.js").href);`,
    `const f = os.homedir() + "/.dsh/doc-ledger-ledgers.json.gz";`,
    `const { buildReport } = await import(root + "/tools/report.mjs");`,
  ]) {
    assert.deepEqual(scanProgram(code), [], "拼接的右半截不是文档：" + code);
  }
  cases.push("拼接的右半截（base + \"/x.md\"）不产生伪文档");
}

{
  // A literal that is not concatenated still has to work, and a bound variable too.
  const found = scanProgram(`
const p = "E:\\\\work\\\\real.md";
fs.writeFileSync(p, "y");
await tools.read({ file_path: "E:\\\\work\\\\other.md" });
`);
  assert.equal(found.length, 2);
  assert.ok(found.some((entry) => entry.path.endsWith("real.md") && entry.op === "write"));
  assert.ok(found.some((entry) => entry.path.endsWith("other.md") && entry.op === "read"));
  cases.push("普通字面量与变量绑定仍然识别");
}

{
  // Directories and bundles must not become documents. Real rows that used to appear:
  // app.asar (stat-ed, never opened), os-services and the workspace roots (readdir targets).
  const statOnly = scanProgram(`
const p = "C:\\\\Program Files\\\\App\\\\resources\\\\app.asar";
const st = fs.statSync(p);
`);
  assert.deepEqual(statOnly, [], "a stat-ed path is not a document read");
  const listed = scanProgram(`
fs.readdirSync("E:\\\\work\\\\os-services", { withFileTypes: true });
`);
  assert.deepEqual(listed, [], "a readdir target is not a document read");
  // …but a path that is stat-ed and then actually read still counts.
  const both = scanProgram(`
const p = "E:\\\\work\\\\x.md";
if (fs.existsSync(p)) { fs.readFileSync(p, "utf8"); }
`);
  assert.equal(both.length, 1);
  assert.equal(both[0].op, "read");
  cases.push("stat/readdir 目标不算文档，stat 后真读仍算");
}

{
  // A program that throws must not keep its scanned rows. Before the fix, `program: true`
  // carried no id to roll back, so 73 failed programs left 146 rows behind.
  const bad = `fs.writeFileSync("E:\\\\work\\\\Gone.md", "x");`;
  const ledger = buildLedger([
    session,
    { type: "tool/call", seq: 1, time: 1000, data: { name: "run_code", callId: "p1", arguments: JSON.stringify({ code: bad }) } },
    { type: "tool/result", seq: 2, time: 1200, data: { toolCallId: "p1", isError: true } },
  ]);
  assert.equal(ledger.files.length, 0, "a failed program leaves no rows");
  // …while a successful one keeps them, and an unrelated earlier call survives the rollback.
  const mixed = buildLedger([
    session,
    { type: "tool/call", seq: 1, time: 900, data: { name: "read", callId: "ok", arguments: JSON.stringify({ file_path: "E:\\\\work\\\\Keep.md" }) } },
    { type: "tool/result", seq: 2, time: 950, data: { toolCallId: "ok" } },
    { type: "tool/call", seq: 3, time: 1000, data: { name: "run_code", callId: "p2", arguments: JSON.stringify({ code: bad }) } },
    { type: "tool/result", seq: 4, time: 1200, data: { toolCallId: "p2", isError: true } },
  ]);
  assert.deepEqual(mixed.files.map((entry) => entry.name), ["Keep.md"]);
  assert.equal(mixed.files[0].reads, 1);
  cases.push("失败的程序调用回滚，成功的不受影响");
}

{
  // Tools the tables used to miss. `read_image` alone was 164 real calls on this machine,
  // and the IDE write tools created files that never appeared in any ledger.
  const ledger = ledgerOf([
    { type: "tool/call", seq: 1, time: 1000, data: { name: "read_image", callId: "i1", arguments: JSON.stringify({ file_path: "E:\\\\work\\\\shot.png" }) } },
    { type: "tool/call", seq: 2, time: 1100, data: { name: "modlens_read_image", callId: "i2", arguments: JSON.stringify({ path: "E:\\\\work\\\\chart.png" }) } },
    { type: "tool/call", seq: 3, time: 1200, data: { name: "mcp__intellij__create_new_file", callId: "w1", arguments: JSON.stringify({ pathInProject: "src/New.java" }) } },
    { type: "tool/call", seq: 4, time: 1300, data: { name: "mcp__index__ide_refactor_safe_delete", callId: "w2", arguments: JSON.stringify({ file: "src/Old.java" }) } },
  ]);
  assert.equal(ledger.files.find((entry) => entry.name === "shot.png").reads, 1, "read_image 是文档读取");
  assert.equal(ledger.files.find((entry) => entry.name === "chart.png").reads, 1, "modlens_read_image 也是");
  const created = ledger.files.find((entry) => entry.name === "New.java");
  assert.equal(created.writes, 1, "IDE 新建文件要记账");
  assert.equal(created.created, "inferred");
  assert.equal(ledger.files.find((entry) => entry.name === "Old.java").writes, 1, "IDE 删除是写类操作");
  cases.push("read_image / IDE 写工具不再漏记");
}

{
  // Shell writes were previously invisible because only fs calls and path literals were scanned.
  const code = [
    'await tools.shell({ command: "git diff > review.diff" });',
    'await tools.shell({ command: "echo ok >> logs/build.log" });',
    'await tools.shell({ command: "Set-Content -Path C:\\\\work\\\\notes.md -Value hello" });',
    'const compared = "not-a-file.txt" > 1;',
    'const fn = (x) => "also-not-a-file.txt";'
  ].join("\n");
  const found = scanProgram(code);
  const writes = new Map(found.filter((entry) => entry.op === "write").map((entry) => [entry.path, entry]));
  assert.equal(writes.get("review.diff")?.via, "code", "相对重定向目标必须记为程序文本写");
  assert.equal(writes.get("logs/build.log")?.kind, "write", "追加重定向也是写");
  assert.equal([...writes.values()].find((entry) => entry.path.endsWith("\\notes.md"))?.op, "write", "PowerShell Set-Content 必须被识别");
  assert.equal(writes.has("not-a-file.txt"), false, "JS 比较运算不能被当成 shell 重定向");
  assert.equal(writes.has("also-not-a-file.txt"), false, "箭头函数不能被当成 shell 重定向");
  const ledger = ledgerOf([program(code, 1000)]);
  assert.equal(ledger.files.find((entry) => entry.name === "review.diff")?.created, "inferred");
  assert.equal(ledger.files.find((entry) => entry.name === "notes.md")?.created, "inferred");
  cases.push("Shell 重定向 / PowerShell 写入进入台账，JS 比较与箭头函数不误报");
}

{
  // P3-01: one file with more uses than the engine's spread-argument limit used to throw
  // RangeError in finalize(), which dropped the whole session (and, via P2-02's old swallow,
  // left the panel showing "no documents"). 200k uses is above V8's ~125k argument ceiling.
  const COUNT = 200000;
  const state = createLedger({ id: "s-huge", cwd: "E:\\work", createdAt: 1000 });
  const uses = Array.from({ length: COUNT }, (_, i) => ({
    kind: "read", op: "read", time: i + 1, seq: i, turn: 1, via: "dispatch"
  }));
  state.files.set("e:\\work\\huge.md", {
    path: "E:\\work\\huge.md", aliases: [], uses, firstSeenAt: 1, lastSeenAt: COUNT
  });
  const ledger = finalize(state, { stat: null });
  assert.equal(ledger.files.length, 1);
  assert.equal(ledger.files[0].reads, COUNT);
  assert.equal(ledger.files[0].firstUsedAt, 1);
  assert.equal(ledger.files[0].lastUsedAt, COUNT);
  cases.push("P3-01：20 万次 uses 不走 Math.max(...arr)，引擎不再抛 RangeError");
}

{
  // 2026-12-15: Agent-Teams child sessions showed raw UUIDs in the panel. Their first prompt is a
  // relayed agent-message, not a human-source message, so DSH's title service never emits
  // session/title for them; readTitleSnapshots() returns nothing. DSH's durable display name for
  // such a child is the subagent/descriptor label ("so enumeration can identify the conversation").
  const label = "分析 DSH 0.3.0-rc.2 变更影响";
  const ledger = buildLedger([
    { type: "session", id: "s-sub", cwd, createdAt: 1000, origin: "subagent", parentSession: "session-parent", delegationDepth: 1 },
    { type: "subagent/descriptor", seq: 1, time: 1000, data: { version: 3, mode: "continuable", provider: "spawn", label } },
    { type: "tool/call", seq: 2, time: 1100, data: { name: "read", callId: "r1", arguments: JSON.stringify({ file_path: "E:\\work\\doc.md" }) } }
  ]);
  assert.equal(ledger.subagentLabel, label, "subagent/descriptor 的 label 必须进入台账");
  assert.equal(displayTitleOf("s-sub", undefined, ledger), label, "没有 session/title 的子代理会话用 descriptor label 作标题");
  assert.equal(displayTitleOf("s-sub", "   ", ledger), label, "空白 DSH 标题不得压掉 label");
  assert.equal(displayTitleOf("s-sub", "DSH 自己生成的名字", ledger), "DSH 自己生成的名字",
    "有 session/title 时必须优先用 DSH 标题（旧子代理的 label 常是内部名）");
  assert.equal(displayTitleOf("s-plain", null, { subagentLabel: null }), "s-plain", "既无标题也无 label 时才回落 sessionId");
  assert.equal(displayTitleOf("s-plain", "", { subagentLabel: "  " }), "s-plain", "空白 label 不得成为标题");
  assert.equal(displayTitleOf("s-plain", undefined, undefined), "s-plain", "没有台账时也不能抛错");
  const relabeled = buildLedger([
    { type: "session", id: "s-sub2", cwd, createdAt: 1000 },
    { type: "subagent/descriptor", seq: 1, time: 1000, data: { version: 3, mode: "continuable", provider: "spawn", label: "旧任务" } },
    { type: "subagent/descriptor", seq: 2, time: 2000, data: { version: 3, mode: "one-shot", provider: "spawn", label: "新任务" } },
    { type: "subagent/descriptor", seq: 3, time: 3000, data: { version: 3, mode: "one-shot", provider: "spawn", label: "   " } }
  ]);
  assert.equal(relabeled.subagentLabel, "新任务", "descriptor 标签以最后一条非空 label 为准");
  cases.push("子代理会话标题：DSH 标题 > subagent/descriptor.label > sessionId");
}

console.log("ok - " + cases.length + " checks");
for (const name of cases) console.log("  · " + name);
