/**
 * Local UI harness for the panel.
 *
 * The GUI answers 401 to automation, so this serves the real `client.js` against a fake
 * cordis context and a synthetic ledger. It exists so UI work (keyboard handling, search,
 * menus, the preview hand-off) can be checked in a browser instead of by eye in the real
 * window, and so a scripted assertion has something to drive.
 *
 * Run: `node tools/harness/server.mjs` then open http://127.0.0.1:8899
 *
 * React: the page needs the UMD builds. `vendor/` ships them, so this works offline; the
 * `DOC_LEDGER_REACT_DIR` / `<repo>/node_modules` lookups and the unpkg redirect remain as
 * fallbacks. Nothing here runs in CI.
 */
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = dirname(dirname(HERE));
const PORT = Number(process.env.DOC_LEDGER_HARNESS_PORT || 8899);
// Pinned by default so every check is deterministic. The screenshot capture overrides it to a
// release-day stamp, so docs do not show a ledger that has been stale for weeks.
const NOW = Number(process.env.DOC_LEDGER_HARNESS_NOW) || Date.UTC(2026, 10, 6, 9, 0, 0);
const VERSION = JSON.parse(readFileSync(join(dirname(dirname(HERE)), "package.json"), "utf8")).version;

/**
 * A 16x16 PNG of a solid tint, built with zlib only.
 *
 * The harness serves tier B of the file glyph (the plugin extracts real shell icons; there is
 * no shell here), so it needs *some* image bytes. A solid square is enough: what the test cares
 * about is that the <img> loads, that a 404 falls back to tier C, and that both occupy the same
 * 16px box without shifting the row.
 */
function glyphPng(/* label, tint are unused by the solid fill but kept for call-site clarity */) {
  const size = 16;
  const rgba = Buffer.alloc(size * (1 + size * 4));
  const [r, g, b] = [0x4f, 0x7c, 0xf7];
  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (1 + size * 4);
    rgba[rowStart] = 0; // filter: none
    for (let x = 0; x < size; x += 1) {
      const at = rowStart + 1 + x * 4;
      rgba[at] = r;
      rgba[at + 1] = g;
      rgba[at + 2] = b;
      rgba[at + 3] = 255;
    }
  }
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([length, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type: RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(rgba)),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

function reactDir() {
  const candidates = [
    // Vendored copy first: the harness is the only way to verify UI work, and a machine with no
    // network got a blank page (the /react.js redirect to unpkg never resolves). A checked-in
    // UMD build makes this work offline and keeps CI independent of a CDN.
    join(HERE, "vendor"),
    process.env.DOC_LEDGER_REACT_DIR,
    join(REPO, "node_modules")
  ].filter((dir) => typeof dir === "string" && dir !== "");
  for (const dir of candidates) {
    const umd = join(dir, "react", "umd", "react.development.js");
    if (existsSync(umd)) return dir;
  }
  return null;
}

/** Sizes that make the rendered suffix visibly different row to row. */
const SIZE_BY_EXT = {
  md: 4301, java: 18264, yml: 892, json: 2048, png: 148532, pdf: 983040,
  xlsx: 24576, sql: 15360, txt: 640
};

/**
 * One fixture row in the LIVE wire shape (§4.2 payload slimming, 2026-12-04).
 *
 * `name` / `rel` / `sessionId` are deliberately NOT sent: they took 38.8% of the real body and the
 * client re-derives them from `path` + the session's `cwd` (`hydrateSessions`). Keeping the fixture
 * on the old shape would have made the harness pass while never exercising that code — the exact
 * "two gates that do not know each other" trap this project keeps closing.
 */
function file(rel, category, extra) {
  return Object.assign({
    path: "C:\\work\\demo-workspace\\" + rel,
    category,
    reads: 2,
    writes: 1,
    createdAt: NOW - 3600000,
    updatedAt: NOW - 1800000,
    firstUsedAt: NOW - 3600000,
    lastUsedAt: NOW - 1800000,
    created: "inferred",
    via: "dispatch",
    exists: true,
    // A plausible size per extension so the row's size suffix has something to render and
    // the fixture exercises the "no size on disk" path when `exists: false`.
    bytes: SIZE_BY_EXT[rel.slice(rel.lastIndexOf(".") + 1).toLowerCase()] ?? 1536
  }, extra ?? {});
}

/**
 * Three sessions, one of them a subagent child, with file names chosen so the fixtures
 * exercise multi-term search (`order md` must match only order-notes.md) and the
 * parent/child menu entries.
 */
const SESSIONS = [
  {
    sessionId: "session-a",
    title: "重构订单服务",
    createdAt: NOW - 7200000,
    parentSessionId: null,
    files: [
      file("src\\main\\java\\com\\example\\demo\\OrderService.java", "code"),
      file("src\\main\\java\\com\\example\\demo\\OrderDraft.java", "code", { created: "confirmed", writes: 4 }),
  // A second and third extension in the same family, so the extension row has something to show:
  // with only .java present the second level collapses by design.
  file("scripts\\deploy.ps1", "code", { reads: 3, writes: 0 }),
  file("scripts\\build.py", "code", { reads: 1, writes: 1 }),
      file("docs\\order-notes.md", "doc"),
      file("docs\\2026-11-06-订单服务重构说明.md", "doc"),
      file("config\\application.yml", "config"),
  // No-extension files in the same family as a real extension: the "无扩展名" chip is the one
  // bucket whose key is the empty string, which used to collide with "no extension chosen".
  file("NOTES", "config", { reads: 2, writes: 0 }),
  file("TODO", "config", { reads: 1, writes: 0 }),
      file("docs\\archive\\旧版设计稿.md", "doc", { exists: false, reads: 1, writes: 0, bytes: null }),
      // A second deleted row whose creation is CONFIRMED. Without it the fixture's only deleted row
      // is also inferred, so "deleted ∩ inferred" and "deleted" are the same set and the two view
      // toggles' asymmetry (each chip must honour the sibling term) is invisible to the UI test.
      file("docs\\archive\\旧版接口说明.md", "doc", { exists: false, created: "confirmed", reads: 1, writes: 1, bytes: null }),
  // `created: null` + writes > 0 is the engine's "modified, not created" case; without one of
  // these the split view's "Modified (only)" section is never exercised.
  file("docs\\legacy.config", "config", { created: null, writes: 2, reads: 0 }),
  // Heuristic rows: the panel must mark them (O03-A) instead of silently presenting guessed data.
  file("docs\\generated-notes.md", "doc", { via: "code", created: "inferred" }),
  file("docs\\literal-only.txt", "doc", { via: "literal", created: null, writes: 1 })
    ]
  },
  {
    sessionId: "session-child",
    title: "子任务：订单单测",
    createdAt: NOW - 3600000,
    parentSessionId: "session-a",
    files: [
      file("src\\test\\java\\com\\example\\demo\\OrderServiceTest.java", "code"),
      file("README.md", "doc"),
      // Also touched by session-a: the merged card sees one row for it, and the operation drawer
      // must group the timeline by both sessions (#11 attribution).
      file("docs\\order-notes.md", "doc", { reads: 1, writes: 0, created: null })
    ]
  },
  {
    sessionId: "session-c",
    title: "缓存穿透排查",
    createdAt: NOW - 1800000,
    parentSessionId: null,
    files: [file("src\\main\\java\\com\\example\\demo\\CacheGuard.java", "code")]
  }
].map((session) => {
  // The host stamps `sessionId` onto every row in `foldSessions` (the engine's file objects do not
  // know their session). The fixture has to do the same or the panel cannot attribute a row — the
  // operation drawer's session scope is exactly what depends on this field.
  const files = session.files.map((entry) => Object.assign({}, entry, { sessionId: session.sessionId }));
  return Object.assign({}, session, {
    // The stamped rows must actually be shipped: `Object.assign` would otherwise keep the
    // original `session.files` (no `sessionId`) and every drawer would fall back to path scope.
    files,
    cwd: "C:\\work\\demo-workspace",
    agentPreset: "PTC",
    live: false,
    counts: {
      files: files.length,
      used: files.length,
      created: files.filter((f) => f.created !== null && f.created !== undefined).length,
      confirmed: files.filter((f) => f.created === "confirmed").length,
      modified: files.filter((f) => !f.created && (f.writes || 0) > 0).length,
      reads: files.reduce((n, f) => n + f.reads, 0),
      writes: files.reduce((n, f) => n + f.writes, 0)
    }
  });
});

const ALL_FILES = SESSIONS.flatMap((s) => s.files);

/**
 * A deterministic, multi-page body for /api/file (P2-09 continuation).
 *
 * The harness used to answer one canned 200 KB string with `truncated:true` and no `nextOffset`,
 * which is exactly why a fake "load more" button could pass a UI check: there was no second page
 * to ask for. This body is generated once per file and sliced on REAL byte offsets, so a
 * continuation that omits `offset` returns the same page again and cannot grow the preview.
 * The lines are ASCII (apart from the header) so byte offsets stay on character boundaries.
 */
const PREVIEW_LIMIT = 204800; // 200 KB, the host's documented default page size.
const previewBodies = new Map();

/** The wire shape omits `name` on purpose; the server still needs one for /api/file and drawers. */
function displayName(file) {
  const base = String(file.path || "").split(/[\\/]/).pop() || "file";
  return base.replace(/\.[^.]+$/, "");
}

function previewBodyFor(file) {
  if (previewBodies.has(file.path)) return previewBodies.get(file.path);
  // A plausible document, not filler: screenshots quote this text, and "# undefined" made the
  // sample look broken. Byte offsets stay meaningful because the long tail below is ASCII.
  const lines = [
    "# " + displayName(file),
    "",
    "> 示例文档：正文超过 200 KB，用来验证截断、续读与编码回退。",
    "",
    "## 目标",
    "",
    "- 把下单与取消的状态迁移吸收到 `OrderDraft`，保留原有接口；",
    "- 不改调用方，只在 `OrderService` 内部换实现。",
    "",
    "## 验证",
    "",
    "- 单测覆盖创建、取消、重复取消三条路径；",
    "- 预演续读按钮：第二页必须真的比第一页长。",
    "",
    "## 附录：逐行样本（用于真实分页）",
    ""
  ];
  for (let i = 1; i <= 9000; i += 1) {
    lines.push(String(i).padStart(5, "0") + " | " + "0123456789".repeat(5));
  }
  const text = lines.join("\n");
  previewBodies.set(file.path, text);
  return text;
}

function json(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": String(body.length) });
  res.end(body);
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1:" + PORT);
  const path = url.pathname;

  if (path === "/" || path === "/index.html") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end(readFileSync(join(HERE, "index.html")));
    return;
  }
  if (path === "/client.js") {
    res.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store" });
    res.end(readFileSync(join(REPO, "client.js")));
    return;
  }
  if (path === "/react.js" || path === "/react-dom.js") {
    const dir = reactDir();
    const packageName = path === "/react.js" ? "react" : "react-dom";
    if (dir === null) {
      // Dev-machine fallback: the page pulls React from a CDN. CI never runs this.
      const target = "https://unpkg.com/" + packageName + "@18/umd/" + packageName + ".development.js";
      res.writeHead(302, { location: target });
      res.end();
      return;
    }
    res.writeHead(200, { "content-type": "text/javascript; charset=utf-8" });
    res.end(readFileSync(join(dir, packageName, "umd", packageName + ".development.js")));
    return;
  }
  // The panel fetches /api/config with no query of its own; the capability scenario is chosen by
  // the page URL, which the browser sends as Referer. That keeps the server stateless while still
  // letting a headless check drive the "capabilities are missing" branch.
  if (path === "/doc-ledger/api/config") {
    let capability = "";
    try {
      capability = new URL(String(req.headers.referer || "/"), "http://127.0.0.1").searchParams.get("capability") || "";
    } catch { capability = ""; }
    const none = capability === "none";
    return json(res, 200, {
      ok: true,
      data: {
        debug: false,
        maxSessions: 40,
        plugin: { version: VERSION + "-harness" },
        runtime: { platform: "win32", dialect: "win32", node: process.versions.node, electron: false },
        compatibility: { dsh: ">=0.2.0-rc.1", os: ["win32", "darwin", "linux"] },
        // Keep the fixture on the production Windows payload shape. The client gates native actions
        // on `desktop`; omitting it makes a healthy host look like an older host without desktop
        // integration, so this harness would report a false degraded banner and hide menu entries.
        desktop: {
          backend: "win32",
          available: true,
          actions: { open: true, reveal: true, choose: true, openWith: true },
          icons: { app: "win32", file: "win32" },
        },
        // The same shape the host reports (O01's capability table): every dependency is probed and
        // named, so the panel's degraded banner can be driven from a fixture instead of by hand.
        capabilities: { sessionQuery: !none, webServer: true, logger: true },
        degraded: none ? [{ code: "sessionQuery", detail: "harness: sessionQuery capability disabled" }] : []
      }
    });
  }
  if (path === "/doc-ledger/api/all") {
    const scope = url.searchParams.get("scope") === "current" ? "current" : "all";
    return json(res, 200, {
      ok: true,
      data: {
        generatedAt: NOW, rev: "demo", channelRev: "demo-channel", currentSessionId: "session-a", partial: false,
        totalSessions: SESSIONS.length, truncated: false, maxSessions: 40,
        sessions: scope === "current" ? [SESSIONS[0]] : SESSIONS
      }
    });
  }
  if (path === "/doc-ledger/api/file") {
    const wanted = url.searchParams.get("path") ?? "";
    const hit = ALL_FILES.find((f) => f.path === wanted);
    // P1-02 / P1-4: the harness used to answer 200 for ANY ledger path, which is precisely why
    // the literal-row dead preview entry stayed green in CI while production answered 403.
    // Replicate the production previewable gate here: ledger whitelist + literal exclusion,
    // re-checked on EVERY page so a continuation cannot bypass it.
    if (hit === undefined || hit.via === "literal") {
      return json(res, 403, { ok: false, error: "台账白名单不允许预览：" + wanted });
    }
    if (hit.exists === false) {
      return json(res, 404, { ok: false, error: "文件已不存在：" + wanted });
    }
    const rawOffset = Number(url.searchParams.get("offset"));
    const rawLimit = Number(url.searchParams.get("limit"));
    const offset = Number.isFinite(rawOffset) && rawOffset > 0 ? Math.floor(rawOffset) : 0;
    const limit = Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(Math.floor(rawLimit), PREVIEW_LIMIT) : PREVIEW_LIMIT;
    const body = Buffer.from(previewBodyFor(hit), "utf8");
    const start = Math.min(offset, body.length);
    const end = Math.min(start + limit, body.length);
    const text = body.slice(start, end).toString("utf8");
    const truncated = end < body.length;
    const data = {
      text: text,
      bytes: body.length,
      shown: end - start,
      truncated: truncated,
      lines: (text.match(/\n/g) || []).length,
      encoding: "utf-8+gb18030",
      replacements: 0,
      mtime: NOW
    };
    // Contract v1.1: no nextOffset once there is nothing left to read.
    if (truncated === true) data.nextOffset = end;
    return json(res, 200, { ok: true, data: data });
  }
  if (path === "/doc-ledger/api/openwith") {
    return json(res, 200, {
      ok: true,
      data: {
        ext: ".md",
        apps: [
          { exe: "C:\\Program Files\\Microsoft VS Code\\Code.exe", label: "VS Code", isDefault: true },
          { exe: "C:\\Windows\\notepad.exe", label: "记事本", isDefault: false }
        ],
        default: "C:\\Program Files\\Microsoft VS Code\\Code.exe"
      }
    });
  }
  if (path === "/doc-ledger/api/file-uses") {
    // The operation drawer (#10 phase 2). The fixture answers both scopes so the headless check
    // can prove the drawer renders a timeline AND that it names the sessions of a merged row.
    const wanted = url.searchParams.get("path") ?? "";
    const session = url.searchParams.get("session") ?? "";
    const hit = ALL_FILES.find((f) => f.path === wanted);
    if (hit === undefined) return json(res, 404, { ok: false, error: "台账里没有该文件的操作记录" });
    const group = (sessionId, reads, writes, base) => ({
      sessionId,
      name: displayName(hit),
      via: hit.via || "dispatch",
      created: hit.created ?? null,
      reads,
      writes,
      uses: [
        { kind: "read", op: "read", time: base, seq: 3, turn: 1 },
        { kind: "write", op: "write", time: base + 60000, seq: 9, turn: 2 },
        { kind: "read", op: "read", time: base + 120000, seq: 14, turn: 3 }
      ]
    });
    const groups = session !== ""
      ? [group(session, hit.reads || 0, hit.writes || 0, NOW - 3600000)]
      : [group("session-a", 2, 1, NOW - 3600000), group("session-child", 1, 0, NOW - 7200000)];
    return json(res, 200, { ok: true, data: { path: wanted, scope: session === "" ? "path" : "session", groups, truncated: false, generatedAt: NOW } });
  }
  if (path === "/doc-ledger/api/open") return json(res, 200, { ok: true, data: { ok: true } });
  if (path === "/doc-ledger/api/_clienterror") { res.writeHead(204); res.end(); return; }
  // Tier B of the file glyph: the real plugin extracts these through shell32. The harness has
  // no shell, so it serves a tiny drawn PNG per known extension and 404s the rest — which is
  // exactly the contract the client has to handle (and the way tier C gets exercised).
  if (path === "/doc-ledger/fileicon") {
    const ext = String(url.searchParams.get("ext") || "").toLowerCase();
    const known = { md: "#4f7cf7", js: "#eab308", json: "#eab308", java: "#e76f00", yml: "#64748b", yaml: "#64748b" };
    const tint = known[ext];
    if (tint === undefined) { res.writeHead(404); res.end(); return; }
    const png = glyphPng(ext.slice(0, 2).toUpperCase(), tint);
    res.writeHead(200, { "content-type": "image/png", "content-length": String(png.length), "cache-control": "no-store" });
    res.end(png);
    return;
  }

  res.writeHead(404, { "content-type": "text/plain" });
  res.end("not found");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("doc-ledger harness on http://127.0.0.1:" + PORT);
  console.log("react: " + (reactDir() === null ? "not found locally, /react.js redirects to unpkg" : reactDir()));
});
