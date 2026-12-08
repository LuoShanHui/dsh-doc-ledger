/**
 * Screenshot capture for README / marketplace evidence.
 *
 * Drives the same local harness as headless-check (real client.js + fake cordis ctx + synthetic
 * ledger) over the DevTools protocol and writes docs/*.png.
 *
 *   node tools/harness/capture-screenshots.mjs
 *   node tools/harness/capture-screenshots.mjs --only=overview,filter --verbose
 *
 * Groups:
 *   - 14 primary shots (7 scenes x zh/en) in the default card theme;
 *   - compact pair (overview) so the second theme keeps visual evidence;
 *   - dark pair (overview) for the dark palette.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = dirname(dirname(HERE));
const OUT = join(REPO, "docs");
const PORT = Number(process.env.DOC_LEDGER_CAPTURE_PORT || 8902);
const BASE = "http://127.0.0.1:" + PORT;
const VERSION = JSON.parse(readFileSync(join(REPO, "package.json"), "utf8")).version;
// Release-day stamp: file times read plausibly instead of "stale for 769 hours".
const STAMP = Date.UTC(2026, 11, 8, 8, 40, 0);
const ARGS = process.argv.slice(2);
const ONLY = (ARGS.find((a) => a.startsWith("--only=")) || "").slice(7).split(",").filter(Boolean);
const VERBOSE = ARGS.includes("--verbose");
const want = (name) => ONLY.length === 0 || ONLY.includes(name);

function findBrowser() {
  const explicit = process.env.DOC_LEDGER_BROWSER || process.env.CHROME_BIN;
  if (explicit) return existsSync(explicit) ? explicit : null;
  const candidates = [];
  if (process.platform === "win32") {
    for (const root of [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA].filter(Boolean)) {
      candidates.push(join(root, "Microsoft", "Edge", "Application", "msedge.exe"));
      candidates.push(join(root, "Google", "Chrome", "Application", "chrome.exe"));
    }
    candidates.push(join(process.env.SystemRoot || "C:\\Windows", "System32", "msedge.exe"));
  } else if (process.platform === "darwin") {
    candidates.push("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
  }
  for (const name of ["google-chrome", "chromium", "chrome", "msedge"]) {
    for (const dir of String(process.env.PATH || "").split(process.platform === "win32" ? ";" : ":")) {
      if (!dir) continue;
      candidates.push(join(dir, name));
      if (process.platform === "win32") candidates.push(join(dir, name + ".exe"));
    }
  }
  for (const path of candidates) {
    try { if (existsSync(path)) return path; } catch { /* malformed PATH entry */ }
  }
  return null;
}

function serveHarness() {
  const child = spawn(process.execPath, [join(HERE, "server.mjs")], {
    cwd: REPO,
    env: Object.assign({}, process.env, {
      DOC_LEDGER_HARNESS_PORT: String(PORT),
      DOC_LEDGER_HARNESS_NOW: String(STAMP)
    }),
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.stderr.on("data", (chunk) => { if (VERBOSE) process.stderr.write("[harness] " + chunk); });
  return child;
}

async function waitForHttp(url, timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try { if ((await fetch(url)).ok) return; } catch { /* not listening yet */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("harness server did not start at " + url);
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.waiters = new Map();
    ws.addEventListener("message", (event) => {
      let message = null;
      try { message = JSON.parse(String(event.data)); } catch { return; }
      if (message.id !== undefined) {
        const slot = this.pending.get(message.id);
        if (slot === undefined) return;
        this.pending.delete(message.id);
        if (message.error) slot.reject(new Error(message.error.message || "CDP error"));
        else slot.resolve(message.result);
        return;
      }
      const list = this.waiters.get(message.method);
      if (list === undefined || list.length === 0) return;
      list.shift().resolve(message.params);
    });
  }
  static async open(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", () => reject(new Error("could not open the browser websocket")), { once: true });
    });
    return new CDP(ws);
  }
  send(method, params = {}) {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  once(method) {
    return new Promise((resolve) => {
      const list = this.waiters.get(method) || [];
      list.push({ resolve });
      this.waiters.set(method, list);
    });
  }
  close() { try { this.ws.close(); } catch { /* already gone */ } }
}

const PAGE_HELPERS = [
  "window.__h = {",
  "  q: function (s) { return document.querySelector(s); },",
  "  all: function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); },",
  "  click: function (n) { if (!n) throw new Error('nothing to click'); n.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })); },",
  "  key: function (n, k, extra) { n.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, extra || {}))); },",
  "  menu: function (n, x, y) { n.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window })); },",
  "  btn: function (text) { var set = Array.isArray(text) ? text : [text]; return this.all('button').find(function (b) { var t = b.textContent.replace(/\\s+/g, ' ').trim(); return set.some(function (s) { return t.indexOf(s) >= 0; }); }); },",
  "  item: function (text) { var set = Array.isArray(text) ? text : [text]; return this.all('[role=menu] [data-menu-item], [data-menu-item]').find(function (b) { var t = b.textContent.replace(/\\s+/g, ' ').trim(); return set.some(function (s) { return t.indexOf(s) >= 0; }); }); }",
  "};"
].join("\n");

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

async function main() {
  const browserPath = findBrowser();
  if (browserPath === null) throw new Error("no Chrome/Edge found; set DOC_LEDGER_BROWSER");

  const harness = serveHarness();
  const profile = mkdtempSync(join(tmpdir(), "doc-ledger-shots-"));
  let browser = null;
  let cdp = null;
  try {
    await waitForHttp(BASE + "/", 15000);
    const args = [
      "--headless=new", "--disable-gpu", "--disable-extensions", "--disable-dev-shm-usage",
      "--no-first-run", "--no-default-browser-check", "--hide-scrollbars",
      "--force-device-scale-factor=1", "--remote-debugging-port=0",
      "--user-data-dir=" + profile, "--window-size=980,980", "about:blank"
    ];
    if (process.platform !== "win32") args.unshift("--no-sandbox");
    browser = spawn(browserPath, args, { stdio: ["ignore", "ignore", "pipe"] });
    browser.stderr.on("data", (chunk) => { if (VERBOSE) process.stderr.write("[browser] " + chunk); });

    const portFile = join(profile, "DevToolsActivePort");
    let lines = null;
    const started = Date.now();
    while (lines === null) {
      if (Date.now() - started > 15000) throw new Error("browser did not expose a DevTools port");
      try {
        if (existsSync(portFile)) {
          const content = readFileSync(portFile, "utf8").split("\n");
          if (content.length >= 2 && content[0].trim() !== "" && content[1].trim() !== "") lines = content;
        }
      } catch (error) {
        const code = error && error.code;
        if (code !== "EBUSY" && code !== "EACCES" && code !== "EPERM") throw error;
      }
      if (lines === null) await sleep(100);
    }
    const devtoolsPort = Number(lines[0]);
    const page = await fetch("http://127.0.0.1:" + devtoolsPort + "/json/new?about:blank", { method: "PUT" })
      .then((r) => r.json())
      .catch(async () => (await (await fetch("http://127.0.0.1:" + devtoolsPort + "/json/list")).json()).find((t) => t.type === "page"));
    cdp = await CDP.open(page.webSocketDebuggerUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: PAGE_HELPERS });

    async function evaluate(expression) {
      const result = await cdp.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) {
        const d = result.exceptionDetails;
        throw new Error("page script failed: " + ((d.exception && d.exception.description) || d.text));
      }
      return result.result.value;
    }
    async function waitFor(expression, label, timeoutMs = 8000) {
      const startedAt = Date.now();
      while (Date.now() - startedAt < timeoutMs) {
        try { if ((await evaluate("Boolean(" + expression + ")")) === true) return; } catch { /* retry */ }
        await sleep(100);
      }
      throw new Error("timed out waiting for " + label);
    }
    async function viewport(width, height) {
      await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    }
    async function navigate(query) {
      const loaded = cdp.once("Page.loadEventFired");
      await cdp.send("Page.navigate", { url: BASE + "/" + (query || "") });
      await loaded;
      await waitFor('window.__h && window.__h.q("[data-doc-ledger-root]")', "the panel root");
      await waitFor('window.__h.all("[data-row-index]").length > 0', "the ledger rows");
      await evaluate('(function () { var s = document.createElement("style"); s.textContent = "*{transition:none !important; animation:none !important} [data-freshness]{display:none !important}"; document.head.appendChild(s); var b = document.querySelector("[data-doc-ledger-root]"); if (b && b.scrollTop) b.scrollTop = 0; window.scrollTo(0, 0); return true; })()');
      await sleep(200);
    }
    async function shot(name, width, height) {
      if (width) await viewport(width, height);
      const png = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false });
      const bytes = Buffer.from(png.data, "base64");
      writeFileSync(join(OUT, name), bytes);
      console.log("shot " + name + " (" + bytes.length + " bytes)");
    }
    const query = (locale, extra) => {
      const params = [];
      if (locale === "en") params.push("locale=en");
      if (extra) params.push(extra);
      return params.length === 0 ? "" : "?" + params.join("&");
    };
    async function pickTheme(theme) {
      const labels = theme === "compact" ? ["紧凑", "Compact"] : ["卡片", "Card"];
      await evaluate('window.__h.click(window.__h.btn(["主题", "Theme"])); true');
      await waitFor('document.querySelectorAll("[role=menu] [data-menu-item]").length >= 2', "the theme menu");
      const picked = await evaluate('(function () { var it = window.__h.item(' + JSON.stringify(labels) + '); if (it === null) return false; window.__h.click(it); return true; })()');
      if (picked !== true) throw new Error("theme item missing: " + labels.join("/"));
      await sleep(300);
    }
    async function pickScope(scope, locale) {
      const label = scope === "all"
        ? ["全部会话", "All sessions"]
        : ["当前会话", "Current session"];
      await evaluate('(function () { var b = window.__h.btn(' + JSON.stringify(label) + '); if (b) window.__h.click(b); return true; })()');
      await sleep(250);
    }
    async function expandAll(locale) {
      const label = locale === "en" ? "Expand all" : "全部展开";
      const clicked = await evaluate('(function () { var b = window.__h.btn(' + JSON.stringify(label) + '); if (!b) return false; window.__h.click(b); return true; })()');
      if (clicked === true) await sleep(600);
    }
    async function stampVersion() {
      // Only the plugin build string carries the "-harness" tag; the DSH compatibility range does
      // not, so this cannot rewrite ">=0.2.0-rc.1 <0.3.0-0" into nonsense.
      await evaluate('(function (v) { window.__h.all("[data-runtime-info]").forEach(function (n) { n.textContent = n.textContent.replace(/v?\\d+\\.\\d+\\.\\d+-harness/g, "v" + v); }); return true; })(' + JSON.stringify(VERSION) + ')');
    }
    async function ensureSeparate() {
      // The merged list is one "__flat__" card; per-session cards are what the README shows.
      const flat = await evaluate('document.querySelector(\'[data-card="__flat__"]\') !== null');
      if (flat === true) {
        await evaluate('(function () { var b = window.__h.btn(["区分会话", "Group by session"]); if (b) window.__h.click(b); return true; })()');
        await waitFor('document.querySelector(\'[data-card="__flat__"]\') === null', "the per-session cards");
        await sleep(350);
      }
    }
    async function prepare(locale, options) {
      const opts = options || {};
      await pickTheme(opts.theme || "card");
      await pickScope(opts.scope || "current", locale);
      await ensureSeparate();
      if (opts.expand === true) await expandAll(locale);
      if (opts.expandFirst === true) {
        await evaluate('(function () { var card = window.__h.q("[data-card]"); var head = card && (card.querySelector(\'[aria-expanded="false"]\') || card.querySelector("[aria-expanded]")); if (head && head.getAttribute("aria-expanded") === "false") { window.__h.click(head); return true; } return false; })()');
        await sleep(600);
      }
      await stampVersion();
      await sleep(250);
    }

    const scenes = ["overview", "current", "filter", "menu", "sort", "session", "preview"];
    if (scenes.some(want)) await viewport(465, 760);

    if (want("overview")) {
      for (const locale of ["zh", "en"]) {
        await navigate(query(locale));
        // All-sessions opens with its cards collapsed (the documented default); expanding one
        // would make this shot look identical to "current session" while hiding the other cards.
        await prepare(locale, { theme: "card", scope: "all" });
        await shot(locale + "-overview.png");
      }
    }

    if (want("current")) {
      for (const locale of ["zh", "en"]) {
        await navigate(query(locale, "session=session-a"));
        await prepare(locale, { theme: "card", scope: "current", expand: true });
        await shot(locale + "-current.png");
      }
    }

    if (want("filter")) {
      for (const locale of ["zh", "en"]) {
        await navigate(query(locale, "session=session-a"));
        await prepare(locale, { theme: "card", scope: "current" });
        const addLabel = locale === "en" ? "+ Add type" : "＋ 添加类型";
        const codeLabel = locale === "en" ? "Code" : "代码";
        await evaluate('window.__h.click(window.__h.btn(' + JSON.stringify(addLabel) + ')); true');
        await waitFor('document.querySelector("[data-type-picker]") !== null', "the type picker");
        await evaluate('(function () { var f = window.__h.all("[data-picker-family]").find(function (n) { return n.textContent.indexOf(' + JSON.stringify(codeLabel) + ') >= 0; }); if (!f) throw new Error("family missing"); window.__h.click(f); return true; })()');
        await waitFor('document.querySelector("[data-picker-family-all]") !== null', "the family drill level");
        await evaluate('window.__h.click(document.querySelector("[data-picker-family-all]")); true');
        await waitFor('window.__h.all("[data-type-token]").length === 1', "the armed token");
        const narrowed = await evaluate('(function () { var list = window.__h.all("[data-picker-ext]"); if (list.length === 0) return false; window.__h.click(list[0]); return true; })()');
        if (narrowed === true) await waitFor('document.querySelector("[data-type-token][data-family-sub=\\"1\\"]") !== null', "the narrowed token");
        await sleep(400);
        const state = await evaluate('({ tokens: window.__h.all("[data-type-token]").map(function (n) { return n.textContent.trim(); }), picker: document.querySelector("[data-type-picker]") !== null, exts: window.__h.all("[data-picker-ext]").length })');
        console.log("  filter " + locale + ": " + JSON.stringify(state));
        await shot(locale + "-filter.png");
      }
    }

    if (want("menu")) {
      for (const locale of ["zh", "en"]) {
        await navigate(query(locale, "session=session-a"));
        await prepare(locale, { theme: "card", scope: "current" });
        await evaluate('(function () { var rows = window.__h.all("[data-row-index]"); var row = rows.find(function (n) { return n.textContent.indexOf("\u5df2\u5220\u9664") < 0 && n.textContent.indexOf("Deleted") < 0; }) || rows[0]; var r = row.getBoundingClientRect(); window.__h.menu(row, Math.round(r.left + 30), Math.round(r.top + 12)); return true; })()');
        await waitFor('window.__h.all("[data-menu-item]").length > 0', "the row menu");
        await evaluate('(function () { var it = window.__h.item(["打开方式", "Open with"]); if (it) { it.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, view: window })); it.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true, view: window })); } return true; })()');
        await sleep(500);
        await shot(locale + "-menu.png");
      }
    }

    if (want("sort")) {
      for (const locale of ["zh", "en"]) {
        await navigate(query(locale, "session=session-a"));
        await prepare(locale, { theme: "card", scope: "current" });
        await evaluate('(function () { var b = window.__h.all("[aria-label]").find(function (n) { var l = n.getAttribute("aria-label") || ""; return l.indexOf("排序方式") === 0 || l.indexOf("Sort by") === 0; }); if (!b) throw new Error("sort trigger missing"); b.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); return true; })()');
        await waitFor('window.__h.all("[role=menu] [data-menu-item]").length >= 6', "the sort menu");
        await sleep(300);
        await shot(locale + "-sort.png");
      }
    }

    if (want("session")) {
      for (const locale of ["zh", "en"]) {
        await navigate(query(locale, "session=session-a"));
        await prepare(locale, { theme: "card", scope: "current" });
        await evaluate('(function () { var cards = window.__h.all("[data-card]"); var card = cards.find(function (c) { return (c.getAttribute("data-card") || "") !== "__flat__"; }) || cards[0]; var head = card.querySelector("[aria-expanded]") || card.firstElementChild; var r = head.getBoundingClientRect(); window.__h.menu(head, Math.round(r.left + 24), Math.round(r.top + 10)); return true; })()');
        await waitFor('window.__h.all("[data-menu-item]").length > 0', "the session menu");
        await sleep(300);
        await shot(locale + "-session.png");
      }
    }

    if (want("preview")) {
      for (const locale of ["zh", "en"]) {
        await navigate(query(locale, "session=session-a"));
        await prepare(locale, { theme: "card", scope: "current" });
        await evaluate('(function () { var row = window.__h.all("[data-row-index]")[0]; row.focus(); window.__h.key(row, "Enter", { shiftKey: true }); return true; })()');
        await waitFor('document.querySelector("[role=dialog]") !== null', "the quick-look dialog");
        await sleep(600);
        await shot(locale + "-preview.png", 520, 780);
        await viewport(465, 760);
      }
    }

    if (want("compact")) {
      await viewport(465, 760);
      for (const locale of ["zh", "en"]) {
        await navigate(query(locale));
        await prepare(locale, { theme: "compact", scope: "all" });
        await shot(locale + "-compact.png");
      }
    }

    if (want("dark")) {
      await viewport(465, 760);
      // ?scheme=dark is the harness's honest stand-in for a dark host: it sets the same
      // data-ds-theme-source attribute DSH sets, before the bundle builds its palette.
      for (const locale of ["zh", "en"]) {
        await navigate(query(locale, "scheme=dark"));
        await prepare(locale, { theme: "card", scope: "all" });
        const dark = await evaluate('(function () { var root = window.__h.q("[data-doc-ledger-root]"); var card = document.querySelector("[data-card]"); var c = getComputedStyle(card || document.body); return { panelBg: root ? getComputedStyle(root).backgroundColor : "?", rootBg: getComputedStyle(document.getElementById("root")).backgroundColor, bodyBg: getComputedStyle(document.body).backgroundColor, cardBg: c.backgroundColor, cardColor: c.color, html: document.documentElement.getAttribute("data-ds-theme-source"), media: window.matchMedia("(prefers-color-scheme: dark)").matches }; })()');
        console.log("  dark " + locale + ": " + JSON.stringify(dark));
        await shot(locale + "-dark.png");
      }
    }

    if (want("social")) {
      // The 1280x640 GitHub OG / store card: type set in the browser (crisp at 1x), with a current
      // panel shot embedded as a data URI so nothing outside this repo is needed.
      await viewport(1280, 640);
      const panel = readFileSync(join(OUT, "zh-current.png")).toString("base64");
      const html = '<!doctype html><html><head><meta charset="utf-8"><style>'
        + 'html,body{margin:0;width:1280px;height:640px;overflow:hidden}'
        + 'body{background:radial-gradient(120% 140% at 10% 0%, #161d2b 0%, #0b0d11 55%, #08090c 100%);'
        + 'font-family:"Microsoft YaHei","Segoe UI",system-ui,sans-serif;color:#f2f5f9}'
        + '.stage{position:absolute;inset:0;display:flex;align-items:center}'
        + '.left{width:740px;padding-left:80px;box-sizing:border-box}'
        + '.bar{width:6px;height:66px;border-radius:3px;background:linear-gradient(#7aa0ff,#3b6fe0)}'
        + 'h1{font-size:86px;line-height:1;margin:28px 0 0;letter-spacing:3px;font-weight:800}'
        + '.brand{font-size:44px;color:#8aa9ff;margin:12px 0 0;font-weight:600;letter-spacing:1px}'
        + '.tag{margin:36px 0 0;font-size:27px;line-height:1.55;color:#cfd6e2}'
        + '.tag b{color:#fff}'
        + '.meta{margin-top:40px;font-size:19px;color:#8d97a6;letter-spacing:.6px}'
        + '.meta i{color:#3b6fe0;font-style:normal;margin:0 8px}'
        + '.right{flex:1;padding-right:72px;display:flex;justify-content:flex-end}'
        + '.shot{width:352px;height:576px;border-radius:16px;overflow:hidden;'
        + 'box-shadow:0 32px 90px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.09)}'
        + '.shot img{width:100%;height:100%;object-fit:cover;object-position:top center;display:block}'
        + '</style></head><body><div class="stage"><div class="left">'
        + '<div class="bar"></div><h1>文档台账</h1><div class="brand">doc-ledger</div>'
        + '<div class="tag">每个会话用了哪些文档、<br>创建 <b>/</b> 修改了哪些</div>'
        + '<div class="tag" style="font-size:24px;color:#9fb0c8">时间排序 · 类型分组 · 搜索 · 两种预览<br>'
        + '卡片 / 紧凑两套主题 · 跟随宿主明暗</div>'
        + '<div class="meta">DSH sidebar plugin<i>·</i>Windows<i>·</i>v' + VERSION + '</div>'
        + '</div><div class="right"><div class="shot"><img src="data:image/png;base64,' + panel + '"></div></div></div></body></html>';
      const loaded = cdp.once("Page.loadEventFired");
      await cdp.send("Page.navigate", { url: "about:blank" });
      await loaded;
      await evaluate('(function () { document.open(); document.write(' + JSON.stringify(html) + '); document.close(); return true; })()');
      await evaluate('new Promise(function (resolve) { var img = document.querySelector("img"); if (img && img.complete) { resolve(true); return; } if (img) { img.addEventListener("load", function () { resolve(true); }); img.addEventListener("error", function () { resolve(false); }); } else { resolve(false); } })');
      await sleep(400);
      await shot("social-preview.png");
    }

    console.log("done: " + OUT);
  } finally {
    if (cdp !== null) cdp.close();
    if (browser !== null) { try { browser.kill(); } catch { /* gone */ } }
    try { harness.kill(); } catch { /* gone */ }
    for (let i = 0; i < 10; i += 1) {
      try { rmSync(profile, { recursive: true, force: true }); break; } catch { await sleep(100 + i * 50); }
    }
  }
}

main().catch((error) => { console.error((error && error.stack) || String(error)); process.exitCode = 1; });
