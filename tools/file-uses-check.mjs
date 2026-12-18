/**
 * `/api/file-uses` regression (item #10 phase 2 + the merged-view data chain).
 *
 * The engine keeps the per-call timeline in memory but the disk projection deliberately drops it,
 * so this route has to prove three things at once:
 *   1. the timeline it answers belongs to the session that was asked for — a path only *another*
 *      session touched must not be served as this one's (the "session enumeration" hazard);
 *   2. a path-only query aggregates every *resident* ledger without replaying the corpus;
 *   3. only the fields the drawer renders leave the host, and the ETag covers the use sequence
 *      (the snapshot `rev` deliberately ignores `uses`, so it cannot serve here).
 *
 * Dependency-free: the real handler from index.js is mounted on a real HTTP server with a fake
 * sessionQuery, and the responses are asserted with fetch.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { apply, ledgerPathGate } from "../index.js";

const SESSION_ALPHA = "s-alpha";
const SESSION_BETA = "s-beta";
const ALPHA_PATH = "C:\\work\\demo-workspace\\notes.md";
const BETA_PATH = "C:\\work\\demo-workspace\\beta.md";
const SHARED_PATH = "C:\\work\\demo-workspace\\shared.md";

/** alpha: read / write / read of notes.md, plus one read of the shared file. */
function alphaEvents() {
  return [
    { type: "session", time: 900, seq: 0, data: { cwd: "C:\\work\\demo-workspace", agentPreset: "node" } },
    { type: "tool/call", time: 1001, seq: 1, data: { name: "read", arguments: JSON.stringify({ file_path: ALPHA_PATH }), callId: "c1", turn: 1 } },
    { type: "tool/call", time: 1005, seq: 2, data: { name: "write", arguments: JSON.stringify({ file_path: ALPHA_PATH, content: "x" }), callId: "c2", turn: 2 } },
    { type: "tool/call", time: 1009, seq: 3, data: { name: "read", arguments: JSON.stringify({ file_path: ALPHA_PATH }), callId: "c3", turn: 3 } },
    { type: "tool/call", time: 1012, seq: 4, data: { name: "read", arguments: JSON.stringify({ file_path: SHARED_PATH }), callId: "c4", turn: 4 } },
  ];
}

/** beta: one earlier read of the shared file, and its own file. */
function betaEvents() {
  return [
    { type: "session", time: 950, seq: 0, data: { cwd: "C:\\work\\demo-workspace", agentPreset: "node" } },
    { type: "tool/call", time: 1020, seq: 1, data: { name: "read", arguments: JSON.stringify({ file_path: BETA_PATH }), callId: "d1", turn: 1 } },
    { type: "tool/call", time: 1030, seq: 2, data: { name: "read", arguments: JSON.stringify({ file_path: SHARED_PATH }), callId: "d2", turn: 2 } },
  ];
}

function sessionQuery() {
  return {
    async listSessions() {
      return [
        { header: { id: SESSION_ALPHA, createdAt: 1000, cwd: "C:\\work\\demo-workspace", agentPreset: "node" }, live: false },
        { header: { id: SESSION_BETA, createdAt: 950, cwd: "C:\\work\\demo-workspace", agentPreset: "node" }, live: false },
      ];
    },
    async readSession(id) {
      if (id === SESSION_ALPHA) return alphaEvents();
      if (id === SESSION_BETA) return betaEvents();
      throw new Error("unknown session " + id);
    },
  };
}

function mount(sessionQueryValue) {
  const cleanups = [];
  const registrations = [];
  const ctx = {
    effect: (fn) => {
      const dispose = fn();
      if (typeof dispose === "function") cleanups.push(dispose);
      return dispose;
    },
    get: (key) => (key === "sessionQuery" ? sessionQueryValue : undefined),
    webServer: { register: (spec) => { registrations.push(spec); return () => {}; } },
    logger: { info() {}, warn() {}, error() {} },
  };
  // This suite pins Windows path identity (drive paths, case folding). Pick win32 explicitly
  // rather than inheriting process.platform, so the same assertions run on POSIX CI runners.
  const savedPlatform = Object.getOwnPropertyDescriptor(process, "platform");
  try {
    Object.defineProperty(process, "platform", { ...savedPlatform, value: "win32", configurable: true });
    apply(ctx, { debug: false });
  } finally {
    Object.defineProperty(process, "platform", savedPlatform);
  }
  assert.equal(registrations.length, 1, "each mount registers exactly one prefix route");
  const route = registrations[0];
  const server = createServer((req, res) => route.handler(req, res));
  return { server, cleanup: () => { server.close(); cleanups.forEach((fn) => fn()); } };
}

async function start(sessionQueryValue) {
  const mounted = mount(sessionQueryValue);
  await new Promise((resolve) => mounted.server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + mounted.server.address().port + "/doc-ledger";
  return {
    base,
    async call(query, init = {}) {
      const response = await fetch(base + "/api/file-uses?" + query, init);
      const body = await response.text();
      let json = null;
      try { json = JSON.parse(body); } catch { json = null; }
      return { status: response.status, headers: response.headers, json, body };
    },
    close: mounted.cleanup,
  };
}

const cases = [];
function check(name, body) { cases.push([name, body]); }

const api = await start(sessionQuery());
const bare = await start(undefined);

check("缺少 path 参数回 400", async () => {
  const r = await api.call("session=" + SESSION_ALPHA);
  assert.equal(r.status, 400);
  assert.equal(r.json.ok, false);
});

check("POST 回 405（只读接口不接受写方法）", async () => {
  const r = await api.call("session=" + SESSION_ALPHA + "&path=" + ALPHA_PATH, { method: "POST" });
  assert.equal(r.status, 405);
  assert.equal(r.json.ok, false);
});

check("会话不在台账中回 403", async () => {
  const r = await api.call("session=does-not-exist&path=" + ALPHA_PATH);
  assert.equal(r.status, 403);
  assert.equal(r.json.ok, false);
});

check("路径属于另一会话回 403（全局路径集不能授权）", async () => {
  // beta.md is in the ledger, so a global path allowlist would have passed it; only beta's own
  // ledger can decide that it is not alpha's file.
  const r = await api.call("session=" + SESSION_ALPHA + "&path=" + BETA_PATH);
  assert.equal(r.status, 403);
  assert.equal(r.json.ok, false);
});

check("台账外路径：与归属失败同一回答（不是存在性探针）", async () => {
  const ghost = await api.call("session=" + SESSION_ALPHA + "&path=C:\\work\\demo-workspace\\ghost.md");
  const outsider = await api.call("session=" + SESSION_ALPHA + "&path=C:\\Windows\\win.ini");
  assert.equal(ghost.status, 403);
  assert.equal(outsider.status, 403);
  assert.equal(ghost.json.error, outsider.json.error, "两种「不知道」必须给同一个回答，否则就是存在性探针");
  // Without a session the answer is 404 for anything no resident ledger knows — same for a
  // real Windows file and for a made-up one, so that form leaks nothing either.
  const a = await api.call("path=C:\\Windows\\win.ini");
  const b = await api.call("path=C:\\work\\demo-workspace\\ghost.md");
  assert.equal(a.status, 404);
  assert.equal(b.status, 404);
  assert.equal(a.json.error, b.json.error);
});

check("sessionQuery 不可用时回 500，不抛", async () => {
  const r = await bare.call("session=" + SESSION_ALPHA + "&path=" + ALPHA_PATH);
  assert.equal(r.status, 500);
  assert.equal(r.json.ok, false);
});

check("单会话：返回逐次明细、计数与通道", async () => {
  const r = await api.call("session=" + SESSION_ALPHA + "&path=" + ALPHA_PATH);
  assert.equal(r.status, 200);
  const data = r.json.data;
  assert.equal(data.scope, "session");
  assert.equal(data.groups.length, 1);
  const group = data.groups[0];
  assert.equal(group.sessionId, SESSION_ALPHA);
  assert.equal(group.name, "notes.md");
  assert.equal(group.reads, 2, "两次读取");
  assert.equal(group.writes, 1, "一次写入");
  assert.equal(group.via, "dispatch", "直接工具调用是精确通道");
  assert.equal(group.uses.length, 3);
  assert.equal(JSON.stringify(group.uses.map((use) => use.op)), JSON.stringify(["read", "write", "read"]));
  assert.equal(JSON.stringify(group.uses.map((use) => use.time)), JSON.stringify([1001, 1005, 1009]), "按时间升序");
  assert.equal(group.uses[0].turn, 1, "保留轮次");
});

check("uses 只暴露渲染需要的五个字段", async () => {
  const r = await api.call("session=" + SESSION_ALPHA + "&path=" + ALPHA_PATH);
  for (const use of r.json.data.groups[0].uses) {
    assert.equal(JSON.stringify(Object.keys(use).sort()), JSON.stringify(["kind", "op", "seq", "time", "turn"]), "内部字段不外泄：" + JSON.stringify(use));
  }
});

check("路径大小写不敏感，返回台账里的规范路径", async () => {
  const r = await api.call("session=" + SESSION_ALPHA + "&path=" + ALPHA_PATH.toUpperCase());
  assert.equal(r.status, 200);
  assert.equal(r.json.data.path, ALPHA_PATH.toUpperCase(), "回显调用方给的路径");
  assert.equal(r.json.data.groups[0].name, "notes.md");
});

check("ETag 命中回 304", async () => {
  const first = await api.call("session=" + SESSION_ALPHA + "&path=" + ALPHA_PATH);
  const etag = first.headers.get("etag");
  assert.ok(typeof etag === "string" && etag.startsWith('"uses-'), "etag 描述 uses 序列：" + etag);
  const second = await api.call("session=" + SESSION_ALPHA + "&path=" + ALPHA_PATH, { headers: { "if-none-match": etag } });
  assert.equal(second.status, 304);
  assert.equal(second.body, "", "304 不带正文");
  // The same path in the other session has a different sequence, so it must not reuse the ETag.
  const third = await api.call("session=" + SESSION_BETA + "&path=" + BETA_PATH, { headers: { "if-none-match": etag } });
  assert.equal(third.status, 200, "不同会话的同一 ETag 不得命中");
});

check("同名路径在两个会话里各返回自己的明细（缓存互不干扰）", async () => {
  const beta = await api.call("session=" + SESSION_BETA + "&path=" + BETA_PATH);
  assert.equal(beta.status, 200);
  assert.equal(beta.json.data.groups[0].reads, 1);
  assert.equal(beta.json.data.groups[0].writes, 0);
  assert.equal(beta.json.data.groups[0].uses.length, 1);
  const alphaAgain = await api.call("session=" + SESSION_ALPHA + "&path=" + ALPHA_PATH);
  assert.equal(alphaAgain.json.data.groups[0].uses.length, 3, "两个会话的缓存互不干扰");
});

check("跨会话：同一路径聚合为按时间倒序的多组", async () => {
  // Populate both ledgers first (the path-only form only reads *resident* ledgers).
  await api.call("session=" + SESSION_ALPHA + "&path=" + SHARED_PATH);
  await api.call("session=" + SESSION_BETA + "&path=" + SHARED_PATH);
  const r = await api.call("path=" + SHARED_PATH);
  assert.equal(r.status, 200);
  const data = r.json.data;
  assert.equal(data.scope, "path");
  assert.equal(data.truncated, false);
  assert.equal(data.groups.length, 2, "两个会话都动过这个文件");
  // beta read the shared file at 1030, alpha at 1012 -> beta is the more recent group.
  assert.equal(JSON.stringify(data.groups.map((group) => group.sessionId)), JSON.stringify([SESSION_BETA, SESSION_ALPHA]), "最近活动在前");
  assert.equal(data.groups[0].uses[0].time, 1030);
  assert.equal(data.groups[1].uses[0].time, 1012);
});

check("跨会话：非常驻路径回 404（不为一次抽屉重放全库）", async () => {
  // A path that IS in a ledger, but whose owning session was never replayed in this process.
  const fresh = await start(sessionQuery());
  try {
    const r = await fresh.call("path=" + ALPHA_PATH);
    assert.equal(r.status, 404, "没有常驻 ledger 时只能诚实地说没有记录");
    assert.equal(r.json.ok, false);
    // ...and the same cold process can still answer once a session is named, because that form
    // replays exactly the one ledger the caller asked about.
    const scoped = await fresh.call("session=" + SESSION_ALPHA + "&path=" + ALPHA_PATH);
    assert.equal(scoped.status, 200, "单会话作用域不依赖常驻缓存");
  } finally {
    fresh.close();
  }
});

check("跨会话：单会话作用域不返回另一会话的记录", async () => {
  const r = await api.call("session=" + SESSION_BETA + "&path=" + SHARED_PATH);
  assert.equal(r.status, 200);
  assert.equal(r.json.data.groups.length, 1, "指定 session 时只看这一会话");
  assert.equal(r.json.data.groups[0].sessionId, SESSION_BETA);
  assert.equal(r.json.data.groups[0].uses.length, 1);
});

check("P2-04：file-uses 复用共享会话列表，session 作用域优先 log-index 短路且 usesCache 语义不变", async () => {
  const scratch = mkdtempSync(join(tmpdir(), "doc-ledger-uses-share-"));
  const SHORT_ID = "s-short";
  const logDir = join(scratch, ".dsh", "sessions", "proj", SHORT_ID);
  mkdirSync(logDir, { recursive: true });
  writeFileSync(join(logDir, "session.v4.jsonl.zstd"), "fixture-log", "utf8");
  const previousUser = process.env.USERPROFILE;
  const previousHome = process.env.HOME;
  const previousDshHome = process.env.DSH_HOME;
  process.env.USERPROFILE = scratch;
  process.env.HOME = scratch;
  process.env.DSH_HOME = join(scratch, ".dsh");
  let listCalls = 0;
  let replayCalls = 0;
  const base = sessionQuery();
  const counting = {
    async listSessions() {
      listCalls += 1;
      return [...await base.listSessions(), { header: { id: SHORT_ID, createdAt: 900, cwd: "C:\\work\\demo-workspace" }, live: false }];
    },
    async readSession(id) {
      replayCalls += 1;
      if (id === SHORT_ID) return alphaEvents();
      return base.readSession(id);
    }
  };
  let local;
  try {
    local = await start(counting);
    // Two path-only drawer openings share ONE directory walk (the 339 ms cost measured in QA).
    await local.call("path=" + SHARED_PATH);
    await local.call("path=" + SHARED_PATH);
    assert.equal(listCalls, 1, "路径聚合查询必须复用 5 s 共享列表，实际调用 " + listCalls + " 次");
    // A session whose log is on disk must not walk the listing at all.
    const short = await local.call("session=" + SHORT_ID + "&path=" + ALPHA_PATH);
    assert.equal(short.status, 200);
    assert.equal(listCalls, 1, "有日志可索引时指定会话不得再调用 listSessions()");
    assert.equal(short.json.data.groups[0].sessionId, SHORT_ID);
    const replaysAfterFirst = replayCalls;
    await local.call("session=" + SHORT_ID + "&path=" + ALPHA_PATH);
    assert.equal(replayCalls, replaysAfterFirst, "usesCache / ledger cache 命中时不得重复回放同一 stamp");
  } finally {
    if (local !== undefined) local.close();
    if (previousUser === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = previousUser;
    if (previousHome === undefined) delete process.env.HOME; else process.env.HOME = previousHome;
    if (previousDshHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = previousDshHome;
    rmSync(scratch, { recursive: true, force: true });
  }
});

check("预览白名单只收有实证的通道：literal / unknown / 缺失都不进去（/api/file 的防线）", () => {
  // QA (2026-12-04) P1-4: `GET /api/file?path=C:\Windows\win.ini` answered 200 with the file body.
  // The allowlist was "mentioned anywhere in a ledger", and the literal channel — 29% of real
  // rows, produced by matching strings that merely LOOK like paths — was enough to qualify. The
  // gate now has two tiers, and this pins the tier boundary as a pure function of the ledgers.
  const ledgers = [
    {
      files: [
        { path: "C:\\work\\exact.md", via: "dispatch" },
        { path: "C:\\work\\scanned.md", via: "code" },
        { path: "C:\\Windows\\win.ini", via: "literal" },
        { path: "C:\\work\\Mixed.md", via: "literal" },
        { path: "C:\\work\\unknown.md", via: "unknown" },
        { path: "C:\\work\\missing-via.md" }
      ]
    }
  ];
  const gate = ledgerPathGate(ledgers, "win32");
  assert.ok(gate.known.has("c:\\windows\\win.ini"), "「提到过」这一档仍要收录（打开方式要用）");
  assert.equal(gate.previewable.has("c:\\windows\\win.ini"), false, "literal 猜测不得进入预览白名单");
  assert.ok(gate.previewable.has("c:\\work\\exact.md"), "dispatch 精确行可预览");
  assert.ok(gate.previewable.has("c:\\work\\scanned.md"), "code 程序文本行可预览");
  assert.equal(gate.previewable.has("c:\\work\\mixed.md"), false, "文件级 via 取最差通道，有 literal 证据即不可预览");
  assert.equal(gate.previewable.has("c:\\work\\unknown.md"), false, "unknown 通道不可预览");
  assert.equal(gate.previewable.has("c:\\work\\missing-via.md"), false, "缺失 via 不可预览");
  assert.ok(gate.known.has("c:\\work\\unknown.md"), "unknown 仍是已知路径，可继续走打开方式");
  assert.ok(gate.known.has("c:\\work\\missing-via.md"), "缺失 via 仍是已知路径，可继续走打开方式");
  assert.equal(gate.previewable.size, 2);
  // Paths are folded like the rest of the host: Windows compares case-insensitively.
  assert.ok(gate.known.has("c:\\windows\\win.ini"));
  // Degenerate inputs must not throw (the gate runs on every cache rebuild).
  assert.deepEqual([...ledgerPathGate([], "win32").known], []);
  assert.deepEqual([...ledgerPathGate(undefined, "win32").previewable], []);
  assert.deepEqual([...ledgerPathGate([{ files: [{ path: "" }, null, { path: 5, via: "literal" }] }], "win32").known], []);
});

let failed = 0;
for (const [name, body] of cases) {
  try { await body(); console.log("  · " + name); } catch (error) { failed += 1; console.log("  x " + name + " — " + error.message); }
}
api.close();
bare.close();
console.log("ok - " + cases.length + " file-uses checks");
process.exit(failed === 0 ? 0 : 1);
