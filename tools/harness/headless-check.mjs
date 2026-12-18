/**
 * Headless UI regression for the panel (O07).
 *
 * The harness already serves the REAL client.js against a fake cordis context. This script drives
 * that page with headless Chrome/Edge over the DevTools protocol — no npm dependency, no CDN:
 * Node's built-in WebSocket carries the CDP connection and the browser is discovered locally.
 *
 * It exists because the review's O07 is the hard prerequisite for every later structural change:
 * the 187 pure-function assertions cannot see "cancelling a family left an invisible extension
 * filter", and the project itself calls the harness the only UI verification it has. Six paths
 * plus a small accessibility subset are pinned here; the wording of a failure names the user-
 * visible contract, not the selector.
 *
 * Usage:
 *   node tools/harness/headless-check.mjs            # skip (exit 0) when no browser is installed
 *   DOC_LEDGER_REQUIRE_UI=1 node ...                 # treat "no browser" as a failure (CI gate)
 *   DOC_LEDGER_BROWSER=/path/to/chrome node ...      # explicit binary
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = dirname(dirname(HERE));
const PORT = Number(process.env.DOC_LEDGER_UI_PORT || 8897);
const BASE = "http://127.0.0.1:" + PORT;

const failures = [];
let passed = 0;
function check(name, body) {
  return Promise.resolve()
    .then(body)
    .then(() => { passed += 1; console.log("  · " + name); })
    .catch((error) => { failures.push(name + ": " + (error && error.message ? error.message : error)); console.log("  x " + name + " — " + (error && error.message ? error.message : error)); });
}
function assert(condition, message) {
  if (condition !== true) throw new Error(message);
}

/** Locate a Chromium-family binary without adding a dependency. */
function findBrowser() {
  const explicit = process.env.DOC_LEDGER_BROWSER || process.env.CHROME_BIN;
  if (explicit) return existsSync(explicit) ? explicit : null;
  const candidates = [];
  if (process.platform === "win32") {
    const roots = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA].filter(Boolean);
    for (const root of roots) {
      candidates.push(join(root, "Microsoft", "Edge", "Application", "msedge.exe"));
      candidates.push(join(root, "Google", "Chrome", "Application", "chrome.exe"));
    }
    candidates.push(join(process.env.SystemRoot || "C:\\Windows", "System32", "msedge.exe"));
  } else if (process.platform === "darwin") {
    candidates.push("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
    candidates.push("/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge");
  }
  for (const name of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome", "msedge"]) {
    for (const dir of String(process.env.PATH || "").split(process.platform === "win32" ? ";" : ":")) {
      if (!dir) continue;
      candidates.push(join(dir, name));
      if (process.platform === "win32") candidates.push(join(dir, name + ".exe"));
    }
    candidates.push("/usr/bin/" + name, "/usr/local/bin/" + name, "/snap/bin/" + name);
  }
  for (const path of candidates) {
    try {
      if (existsSync(path)) return path;
    } catch { /* a malformed PATH entry is not a browser */ }
  }
  return null;
}

function serveHarness() {
  const child = spawn(process.execPath, [join(HERE, "server.mjs")], {
    cwd: REPO,
    env: Object.assign({}, process.env, { DOC_LEDGER_HARNESS_PORT: String(PORT) }),
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.stderr.on("data", (chunk) => process.stderr.write("[harness] " + chunk));
  return child;
}

async function waitForHttp(url, timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch { /* not listening yet */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("harness server did not start at " + url);
}

/** Minimal DevTools-protocol client: one page target, one websocket, request/response by id. */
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
      const waiter = list.shift();
      waiter.resolve(message.params);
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

  close() {
    try { this.ws.close(); } catch { /* already gone */ }
  }
}

/** Helpers installed into every page before its own scripts run. */
const PAGE_HELPERS = [
  "window.__h = {",
  "  q: function (selector) { return document.querySelector(selector); },",
  "  all: function (selector) { return Array.prototype.slice.call(document.querySelectorAll(selector)); },",
  "  click: function (node) { if (!node) throw new Error('nothing to click'); node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })); },",
  "  key: function (node, key, extra) { var init = Object.assign({ key: key, bubbles: true, cancelable: true }, extra || {}); node.dispatchEvent(new KeyboardEvent('keydown', init)); },",
  "  btn: function (text) { return this.all('button').find(function (b) { return b.textContent.replace(/\\s+/g, ' ').trim().indexOf(text) >= 0; }); },",
  "  text: function () { return document.body.innerText; }",
  "};"
].join("\n");

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

/**
 * Delete the browser's temporary profile, tolerating Windows' delayed handle release.
 *
 * Windows keeps a directory busy for a moment after the owning process dies, so an immediate
 * recursive delete can fail with EPERM/EACCES/EBUSY. Retrying briefly covers the common case; if it
 * still fails, the leftover lives under the OS temp directory and is not worth failing the run over
 * (a cleanup problem must never be reported as a UI regression).
 */
async function removeProfile(dir) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      rmSync(dir, { recursive: true, force: true });
      return true;
    } catch (error) {
      const code = error && error.code;
      if (code !== "EPERM" && code !== "EACCES" && code !== "EBUSY" && code !== "ENOTEMPTY") return false;
      await new Promise((resolve) => setTimeout(resolve, 100 + attempt * 50));
    }
  }
  return false;
}

async function main() {
  const browserPath = findBrowser();
  if (browserPath === null) {
    const message = "skip - headless UI checks: no Chrome/Edge found (set DOC_LEDGER_BROWSER, or DOC_LEDGER_REQUIRE_UI=1 to fail)";
    console.log(message);
    if (process.env.DOC_LEDGER_REQUIRE_UI === "1") process.exitCode = 1;
    return;
  }

  const harness = serveHarness();
  const profile = mkdtempSync(join(tmpdir(), "doc-ledger-headless-"));
  let browser = null;
  let cdp = null;
  const portFile = join(profile, "DevToolsActivePort");
  try {
    await waitForHttp(BASE + "/", 15000);
    const args = [
      "--headless=new",
      "--disable-gpu",
      "--disable-extensions",
      "--disable-dev-shm-usage",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      "--user-data-dir=" + profile,
      "--window-size=980,980",
      "about:blank"
    ];
    if (process.platform !== "win32") args.unshift("--no-sandbox");
    browser = spawn(browserPath, args, { stdio: ["ignore", "ignore", "pipe"] });
    browser.stderr.on("data", (chunk) => process.stderr.write("[browser] " + chunk));

    // Wait until the port file exists AND can be read in one go.
    //
    // `existsSync` followed by `readFileSync` is a race on Windows: the file appears as soon as the
    // browser creates it, but the browser still holds it while writing, so the immediate read can
    // fail with EBUSY (measured 2026-12-04 under `npm run verify`, where the browser starts later
    // and slower). The read is therefore the polling condition — it either succeeds with both lines
    // or the loop retries.
    const started = Date.now();
    let portLines = null;
    while (portLines === null) {
      if (Date.now() - started > 15000) throw new Error("browser did not expose a DevTools port");
      try {
        if (existsSync(portFile)) {
          const content = readFileSync(portFile, "utf8");
          const lines = content.split("\n");
          // The file is written in two lines (port, then the browser websocket path); a partial
          // write leaves the second one empty.
          if (lines.length >= 2 && lines[0].trim() !== "" && lines[1].trim() !== "") portLines = lines;
        }
      } catch (error) {
        // EBUSY / EACCES while the browser still holds the handle: retry, it is not a failure.
        const code = error && error.code;
        if (code !== "EBUSY" && code !== "EACCES" && code !== "EPERM") throw error;
      }
      if (portLines === null) await sleep(100);
    }
    const lines = portLines;
    const devtoolsPort = Number(lines[0]);
    const browserWs = "ws://127.0.0.1:" + devtoolsPort + lines[1].trim();
    const page = await fetch("http://127.0.0.1:" + devtoolsPort + "/json/new?about:blank", { method: "PUT" })
      .then((response) => response.json())
      .catch(async () => {
        const list = await fetch("http://127.0.0.1:" + devtoolsPort + "/json/list").then((r) => r.json());
        return list.find((target) => target.type === "page");
      });
    cdp = await CDP.open(page.webSocketDebuggerUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: PAGE_HELPERS });

    async function evaluate(expression) {
      const result = await cdp.send("Runtime.evaluate", { expression: expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) {
        const detail = result.exceptionDetails.exception && result.exceptionDetails.exception.description;
        throw new Error("page script failed: " + (detail || result.exceptionDetails.text));
      }
      return result.result.value;
    }

    async function waitFor(expression, label, timeoutMs = 8000) {
      const started = Date.now();
      while (Date.now() - started < timeoutMs) {
        if (await evaluate("Boolean(" + expression + ")") === true) return;
        await sleep(100);
      }
      throw new Error("timed out waiting for " + label);
    }

    async function navigate(query) {
      const loaded = cdp.once("Page.loadEventFired");
      await cdp.send("Page.navigate", { url: BASE + "/" + (query || "") });
      await loaded;
      await waitFor('window.__h && window.__h.q("[data-doc-ledger-root]")', "the panel root");
      await waitFor('window.__h.all("[data-row-index]").length > 0', "the first ledger rows");
    }

    console.log("browser: " + browserPath);
    console.log("harness: " + BASE);

    // 1. The type picker (P2): the bar is a list of ARMED tokens, browsing happens in an overlay,
    // and — the whole point — opening the overlay must not move the list underneath it.
    await check("类型选择器：空态只有入口，弹层钻取到扩展名，打开弹层不推动列表", async () => {
      await navigate("");
      const resting = await evaluate('({ tokens: window.__h.all("[data-type-token]").length, add: Boolean(window.__h.btn("添加类型")), firstRowY: window.__h.all("[data-row-index]")[0].getBoundingClientRect().top })');
      assert(resting.tokens === 0, "无筛选时类型行不应有任何 token，实际 " + resting.tokens);
      assert(resting.add === true, "类型行必须有一个进入选择器的入口");
      // Opening the overlay must not reflow the list: it floats over it.
      await evaluate('window.__h.click(window.__h.btn("添加类型")); true');
      await waitFor('document.querySelector("[data-type-picker]") !== null', "the type picker overlay");

      // P1-05: the picker search box suppresses the UA outline, so focus MUST be drawn by the
      // theme-derived ring. Measured before the fix: focus() left boxShadow empty (WCAG 2.4.7).
      // A headless page has no OS focus, so element.focus() sets activeElement but dispatches no
      // focus event; dispatch focusin/focusout explicitly to drive the React onFocus/onBlur path.
      const pickerFocus = await evaluate('(function () { var i = window.__h.q("[data-picker-search]"); i.dispatchEvent(new FocusEvent("focusin", { bubbles: true })); return { shadow: i.style.boxShadow || "" }; })()');
      assert(pickerFocus.shadow !== "" && pickerFocus.shadow !== "none",
        "焦点进入弹层搜索框后必须出现主题派生的焦点环，实际 box-shadow=" + JSON.stringify(pickerFocus.shadow));
      const pickerBlur = await evaluate('(function () { var i = window.__h.q("[data-picker-search]"); i.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); return i.style.boxShadow; })()');
      assert(pickerBlur === "", "焦点离开后焦点环必须清除，实际 " + JSON.stringify(pickerBlur));

      const opened = await evaluate('({ firstRowY: window.__h.all("[data-row-index]")[0].getBoundingClientRect().top, families: document.querySelectorAll("[data-picker-family]").length })');
      assert(Math.abs(opened.firstRowY - resting.firstRowY) < 2,
        "打开弹层不能推动列表：首行 y 从 " + resting.firstRowY + " 变成 " + opened.firstRowY);
      assert(opened.families >= 2, "弹层必须列出所有类型家族，实际 " + opened.families);
      // Drill into one family and take the whole thing.
      await evaluate('window.__h.click(window.__h.btn("代码")); true');
      await waitFor('document.querySelector("[data-picker-family-all]") !== null', "the family level of the picker");
      await evaluate('window.__h.click(document.querySelector("[data-picker-family-all]")); true');
      await waitFor('window.__h.all("[data-type-token]").length === 1', "the armed token in the bar");
      const armed = await evaluate('({ tokens: window.__h.all("[data-type-token]").length, clear: Boolean(window.__h.btn("清除筛选")), rows: window.__h.all("[data-row-index]").length })');
      assert(armed.tokens === 1, "按下整个家族后应有一颗 token，实际 " + armed.tokens);
      assert(armed.clear === true, "筛选生效时必须能看到清除入口（否则就是隐形筛选）");
      assert(armed.rows > 0, "勾选代码后列表不应变成空态");
      // Narrow it to one extension: the token becomes a breadcrumb and the count must follow the
      // narrower state, not the family (the "says 6, opens 5" defect this rework started from).
      await evaluate('window.__h.click(window.__h.all("[data-picker-ext]")[0]); true');
      await waitFor('document.querySelector("[data-type-token][data-family-sub=\\"1\\"]") !== null', "the narrowed breadcrumb token");
      const narrowed = await evaluate('(function () { var token = document.querySelector("[data-type-token]"); var files = document.querySelector("[data-filtered-files]"); return { label: token.innerText, files: Number(files.getAttribute("data-filtered-files")) }; })()');
      assert(narrowed.label.indexOf("\u25b8") >= 0, "细分后的 token 必须显示层级（A ▸ B），实际 " + narrowed.label);
      assert(narrowed.files > 0, "细分后列表不应变成空态");
      // Clearing resets both levels and the bar returns to just the entry.
      await evaluate('window.__h.click(window.__h.btn("清除筛选")); true');
      await waitFor('window.__h.all("[data-type-token]").length === 0', "the bar to return to its empty state");
      const cleared = await evaluate('({ rows: window.__h.all("[data-row-index]").length })');
      assert(cleared.rows > 0, "清除后列表必须恢复");

      // Focus return (QA 2026-12-04 P1-3): closing the overlay must hand focus back to the
      // button that opened it, or the next Tab restarts at the top of the page. Measured before
      // the fix: Esc -> <body>, "Done" -> <body>, while the quick-look dialog already did this.
      const addSelector = '[data-type-add]';
      // The overlay is still open from the drilling above (clearing the filter does not close it),
      // which is exactly the state a reader is in when they press Esc.
      await waitFor('document.querySelector("[data-type-picker]") !== null', "the overlay still open after clearing");
      // The overlay is a NON-modal popover with no focus trap, so it must not claim to be a dialog.
      const role = await evaluate('(function () { var box = document.querySelector("[data-type-picker]"); return { role: box.getAttribute("role"), modal: box.getAttribute("aria-modal") }; })()');
      assert(role.role === "group", "非模态弹层应声明 role=group，实际 " + role.role);
      assert(role.modal === null, "非模态弹层不得声明 aria-modal，实际 " + role.modal);
      await evaluate('window.__h.key(document.body, "Escape"); true');
      await waitFor('document.querySelector("[data-type-picker]") === null', "the overlay to close on Escape");
      const afterEsc = await evaluate('document.activeElement === document.querySelector("' + addSelector + '")');
      assert(afterEsc === true, "Esc 关闭弹层后焦点必须回到「＋ 添加类型」");
      // The same for the "Done" button, which is the mouse path.
      await evaluate('window.__h.click(window.__h.btn("添加类型")); true');
      await waitFor('document.querySelector("[data-type-picker]") !== null', "the overlay once more");
      await evaluate('window.__h.click(document.querySelector("[data-picker-close]")); true');
      await waitFor('document.querySelector("[data-type-picker]") === null', "the overlay to close via Done");
      const afterDone = await evaluate('document.activeElement === document.querySelector("' + addSelector + '")');
      assert(afterDone === true, "点「完成」关闭弹层后焦点必须回到「＋ 添加类型」");

      // P2-06: a pointerdown outside the popover (e.g. the main search box) must close it through
      // the SAME closePicker() path, so focus returns to the trigger instead of falling to <body>.
      await evaluate('window.__h.click(window.__h.btn("添加类型")); true');
      await waitFor('document.querySelector("[data-type-picker]") !== null', "the overlay once more for outside-click");
      await evaluate('(function () { var e = new PointerEvent("pointerdown", { bubbles: true, cancelable: true }); document.body.dispatchEvent(e); return true; })()');
      await waitFor('document.querySelector("[data-type-picker]") === null', "the overlay to close on an outside pointerdown");
      const afterOutside = await evaluate('document.activeElement === document.querySelector("' + addSelector + '")');
      assert(afterOutside === true, "外部点击关闭弹层后焦点必须回到「＋ 添加类型」");
    });

    // 1a1. The three view toggles each show how many rows ARMING them would leave, so the contract
    // is: read the number, click, and the filtered result must contain exactly that many files.
    // The two predicates used to be asymmetric (deletedPasses ignored inferredOnly while
    // inferredPasses honoured deletedOnly), so the deleted chip promised 2 and delivered 1.
    //
    // Compare against the summary line (filtered to N files), not the row elements: with the split
    // view on, the same row renders in two groups, so counting row nodes double-counts.
    await check("视图 chip：已删除 / 仅推断 的数字等于点下去后的行数（互不无视）", async () => {
      await navigate("");

      // P2-08: a 0-row, unarmed chip is aria-disabled=true. Its accessible name must say why,
      // or a screen reader announces "unavailable" with no explanation. The favourites chip is
      // the one guaranteed to start at 0 on the harness fixture (no starred files yet).
      const deadChip = await evaluate('(function () { var b = window.__h.q("[data-favourite-toggle]"); return { disabled: b.getAttribute("aria-disabled"), pressed: b.getAttribute("aria-pressed"), label: b.getAttribute("aria-label") || "", title: b.getAttribute("title") || "" }; })()');
      assert(deadChip.disabled === "true" && deadChip.pressed === "false",
        "0 条且未选中的 chip 必须标 aria-disabled=true 且 aria-pressed=false，实际 " + JSON.stringify(deadChip));
      assert(deadChip.label.indexOf("0 条") >= 0,
        "禁用 chip 的可访问名称必须说明原因（0 条 / 暂不可用），实际 " + JSON.stringify(deadChip.label));
      assert(deadChip.title === deadChip.label, "悬停提示与可访问名称必须同源，实际 " + JSON.stringify(deadChip));

      const chipCount = (label) => '(() => { var b = window.__h.btn("' + label + '"); return b === null ? null : Number(b.textContent.replace(/[^0-9]/g, "")); })()';
      const filteredFiles = () => '(() => { var el = document.querySelector("[data-filtered-files]"); return el === null ? null : Number(el.getAttribute("data-filtered-files")); })()';
      await evaluate('window.__h.click(window.__h.btn("仅推断")); true');
      await waitFor('window.__h.btn("仅推断").getAttribute("aria-pressed") === "true"', "inferred toggle armed");
      const promisedDeleted = await evaluate(chipCount("已删除"));
      assert(typeof promisedDeleted === "number" && !Number.isNaN(promisedDeleted), "「已删除」chip 必须带数字");
      await evaluate('window.__h.click(window.__h.btn("已删除")); true');
      await waitFor('window.__h.btn("已删除").getAttribute("aria-pressed") === "true"', "deleted toggle armed");
      const bothArmed = await evaluate(filteredFiles());
      assert(bothArmed === promisedDeleted,
        "「已删除」chip 承诺 " + promisedDeleted + " 个文件，点下去后筛选结果是 " + bothArmed + " 个（chip 在骗人）");
      const named = await evaluate('window.__h.q("[data-active-conditions]").textContent');
      assert(named.indexOf("已删除") >= 0, "生效条件条必须列出「已删除」：" + named);
      assert(named.indexOf("仅推断") >= 0, "生效条件条必须列出「仅推断」：" + named);
      await evaluate('window.__h.click(window.__h.btn("清除筛选")); true');
      await waitFor('window.__h.btn("已删除").getAttribute("aria-pressed") === "false"', "view toggles reset");
    });

    // 1a. The data channel (O03-A): a heuristic row must be visibly marked, an exact row not.
    await check("数据通道：code / literal 启发式行带可见标记，dispatch 行不标", async () => {
      await navigate("");
      await waitFor('document.querySelectorAll("[data-via]").length >= 2', "at least one heuristic row");
      const via = await evaluate('({ code: Array.from(document.querySelectorAll("[data-via=\\"code\\"]")).length, literal: Array.from(document.querySelectorAll("[data-via=\\"literal\\"]")).length, dispatch: Array.from(document.querySelectorAll("[data-row-index]")).filter(function (row) { return row.querySelector("[data-via]") === null; }).length })');
      assert(via.code >= 1, "程序文本扫描的行要标「文本推断」");
      assert(via.literal >= 1, "字面量猜测的行要标「路径推断」");
      assert(via.dispatch >= 1, "精确通道的行不标（否则标记失去意义）");
      const literalText = await evaluate('document.querySelector("[data-via=\\"literal\\"]").textContent');
      assert(literalText.indexOf("路径推断") >= 0, "标记文字要说明来源：" + literalText);
      const tip = await evaluate('document.querySelector("[data-via=\\"code\\"]").getAttribute("title")');
      assert(typeof tip === "string" && tip.length > 4, "标记要有说明性 title");

      // P1-02: the literal row used to offer a first menuitem "预览" whose /api/file call was
      // guaranteed 403 in production (literal rows are excluded from the preview whitelist),
      // while the harness answered 200 for everything and hid the defect. The explanation row
      // stays, but no menuitem may offer a preview/quick action on a literal row.
      await evaluate('(function () { var mark = document.querySelector("[data-via=\\"literal\\"]"); var row = mark.closest("[data-row-index]"); row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 40, clientY: 40 })); return true; })()');
      await waitFor('document.querySelectorAll("[data-menu-item]").length > 0', "the literal row menu");
      // The reveal action uses the host-neutral menu.reveal label now shared by Windows and POSIX.
      const literalMenu = await evaluate('({ items: window.__h.all("[data-menu-item]").map(function (n) { return n.textContent; }), note: document.querySelector("[data-preview-guessed]") !== null, open: window.__h.all("[data-menu-item]").some(function (n) { return n.textContent.indexOf("选择其他程序") >= 0; }), reveal: window.__h.all("[data-menu-item]").some(function (n) { return n.textContent.indexOf("在文件管理器中显示") >= 0; }), copy: window.__h.all("[data-menu-item]").some(function (n) { return n.textContent.indexOf("复制完整路径") >= 0; }) })');
      assert(literalMenu.note === true, "literal 行必须保留「预览不可用」的说明项");
      assert(literalMenu.items.every((text) => text.indexOf("预览") < 0 && text.indexOf("快速查看") < 0),
        "literal 行不得有任何 menuitem 预览入口，实际 " + JSON.stringify(literalMenu.items));
      assert(literalMenu.open && literalMenu.reveal && literalMenu.copy,
        "literal 行仍须保留打开方式 / 定位 / 复制：" + JSON.stringify(literalMenu.items));
      await evaluate('window.__h.key(document.querySelector("[role=menu]"), "Escape"); true');
      await waitFor('document.querySelectorAll("[data-menu-item]").length === 0', "the literal row menu to close");

      // The harness must reproduce the production /api/file gate, not answer 200 for every
      // ledger path: a literal row is 403, a whitelisted dispatch row is 200. Without this the
      // 18 contracts would stay green while production refused the very action they test.
      const gate = await evaluate('Promise.all([fetch("/doc-ledger/api/file?path=" + encodeURIComponent("C:\\\\work\\\\demo-workspace\\\\docs\\\\literal-only.txt")).then(function (r) { return r.status; }), fetch("/doc-ledger/api/file?path=" + encodeURIComponent("C:\\\\work\\\\demo-workspace\\\\docs\\\\order-notes.md")).then(function (r) { return r.status; })])');
      assert(gate[0] === 403, "harness 门禁必须拒绝 literal 行：/api/file 应 403，实际 " + gate[0]);
      assert(gate[1] === 200, "harness 门禁必须放行台账白名单行：/api/file 应 200，实际 " + gate[1]);
    });

    // 1a2. The operation drawer (#10 phase 2): the timeline is reachable from the row menu, it
    // renders the calls, and the merged view names the sessions that touched the file.
    //
    // Which scope opens first is decided by the ROW, not the drawer: a row of a real session card
    // asks "this session's timeline" (the host verifies the path belongs to it), while a row of the
    // merged card stands for several sessions and asks by path. Both branches are asserted here
    // because that difference IS the feature.
    await check("操作记录抽屉：合并行按路径分组会话，单会话行只看本会话，Esc 关闭", async () => {
      await navigate("");
      /**
       * Open the drawer from a row whose file name contains `needle`.
       *
       * The scenario needs a path that MORE THAN ONE session touched: the cross-session grouping is
       * the whole assertion, and row 0 is whichever file happens to sort first (usually one that
       * only this session saw, which would make the assertion vacuous or flaky).
       */
      const openDrawer = async function (needle) {
        await evaluate("(function () { var row = window.__h.all('[data-row-index]').filter(function (node) { return node.textContent.indexOf(" + JSON.stringify(needle) + ") >= 0; })[0]; if (!row) throw new Error('no row for ' + " + JSON.stringify(needle) + "); row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 })); return true; })()");
        await waitFor('[].slice.call(document.querySelectorAll("[data-menu-item]")).some(function (item) { return item.textContent.indexOf("操作记录") >= 0; })', "the operation-history menu entry");
        await evaluate('window.__h.click([].slice.call(document.querySelectorAll("[data-menu-item]")).find(function (item) { return item.textContent.indexOf("操作记录") >= 0; })); true');
        await waitFor('window.__h.q("[data-uses-scope]") !== null', "the operation drawer");
        await waitFor('window.__h.q("[data-uses-scope]").getAttribute("data-uses-status") === "ok"', "the drawer payload");
      };

      // Scope 1: this session (the default current-session view renders one real card).
      // order-notes.md is touched by session-a and session-child, so the widened query has two groups.
      await openDrawer("order-notes.md");
      const scoped = await evaluate('(function () { var box = window.__h.q("[data-uses-scope]"); return { scope: box.getAttribute("data-uses-scope"), uses: box.querySelectorAll("[data-use]").length, groups: box.querySelectorAll("[data-uses-group]").length, text: box.innerText }; })()');
      assert(scoped.scope === "session", "会话卡的行应查本会话，实际 " + scoped.scope);
      assert(scoped.uses >= 3, "抽屉必须列出逐次操作，实际 " + scoped.uses);
      assert(scoped.groups === 0, "单会话视图不分组，实际 " + scoped.groups);
      assert(/读|写/.test(scoped.text), "操作要带类型标签：" + scoped.text.slice(0, 120));

      // Scope 2: every session that touched the path (#11 attribution).
      await evaluate('window.__h.click(window.__h.q("[data-uses-scope-toggle]")); true');
      await waitFor('window.__h.q("[data-uses-scope]").getAttribute("data-uses-scope") === "path"', "the cross-session scope");
      // QA: the scope attribute flips to "path" in the SAME state update that sets status:"loading"
      // (see load() in 115-overlays.js), so waiting only on scope used to read groups=[] under a
      // slow fetch / parallel load and report a false failure. Wait for the actual payload.
      await waitFor('window.__h.q("[data-uses-scope]").getAttribute("data-uses-status") === "ok"', "the cross-session drawer payload");
      const cross = await evaluate('(function () { var box = window.__h.q("[data-uses-scope]"); return { uses: box.querySelectorAll("[data-use]").length, groups: box.querySelectorAll("[data-uses-group]").length, text: box.innerText }; })()');
      assert(cross.groups >= 2, "跨会话视图要为每个会话分组，实际 " + cross.groups);
      assert(cross.text.indexOf("重构订单服务") >= 0, "分组标题要用会话名而不是裸 id：" + cross.text.slice(0, 200));
      assert(cross.uses >= scoped.uses, "拓宽作用域后不应减少记录");

      await evaluate('window.__h.key(document.body, "Escape"); true');
      await waitFor('window.__h.q("[data-uses-scope]") === null', "the drawer to close on Escape");

      // A merged-card row opens in the cross-session scope by itself. "区分会话" is on by default,
      // so the all-sessions view has to be merged explicitly to get that one card.
      await evaluate('window.__h.click(window.__h.btn("全部会话")); true');
      await waitFor('window.__h.all("[data-card]").length >= 2', "the per-session cards");
      await evaluate('window.__h.click(window.__h.btn("区分会话")); true');
      await waitFor('window.__h.q("[data-card=\'__flat__\']") !== null', "the merged all-sessions card");
      await openDrawer("order-notes.md");
      const mergedScope = await evaluate('window.__h.q("[data-uses-scope]").getAttribute("data-uses-scope")');
      assert(mergedScope === "path", "合并卡的行本身就是跨会话的，应直接按路径查询，实际 " + mergedScope);
    });

    // 1a3. Favourites and notes (#13): the menu entry toggles the star, the marker reaches the row,
    // the chip narrows the list, and the condition bar explains why — a favourite filter that is on
    // but invisible would be the same defect class the whole filter panel was rebuilt for.
    await check("收藏与备注：菜单可收藏、行上出现标记、筛选 chip 与生效条件条同步", async () => {
      await navigate("");
      // The same document can appear in more than one section of a card ("created" and "used"), so
      // the marker is counted per occurrence, never assumed to be one node.
      const starCount = function () { return 'document.querySelectorAll("[data-favourite]").length'; };
      const openRowMenu = async function () {
        await evaluate('(function () { var row = window.__h.q("[data-row-index]"); row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 40, clientY: 40 })); return true; })()');
        await waitFor('document.querySelectorAll("[data-menu-item]").length > 0', "the row menu");
      };
      const pickMenu = async function (text) {
        await evaluate('(function () { var item = [].slice.call(document.querySelectorAll("[data-menu-item]")).filter(function (node) { return node.textContent.indexOf(' + JSON.stringify(text) + ') >= 0; })[0]; if (!item) throw new Error("no menu item: " + ' + JSON.stringify(text) + '); item.click(); return true; })()');
      };

      assert((await evaluate(starCount())) === 0, "初始不应有任何收藏标记");
      const targetName = await evaluate('window.__h.q("[data-row-index]").textContent');

      await openRowMenu();
      await pickMenu("收藏");
      await waitFor(starCount() + ' > 0', "the star marker on the row");
      const starred = await evaluate('({ markers: document.querySelectorAll("[data-favourite]").length, title: document.querySelector("[data-favourite]").getAttribute("title"), stored: window.localStorage.getItem("dsh.docLedger.v1.favourites") })');
      assert(starred.markers > 0, "收藏后行上要出现标记");
      assert(starred.title.length > 4, "收藏标记要有说明性 title");
      assert(starred.stored !== null && starred.stored.indexOf("order") < 0, "收藏必须按绝对路径存进本机偏好：" + starred.stored);

      // The chip narrows the list, and the always-visible condition bar names the term.
      await evaluate('window.__h.click(window.__h.q("[data-favourite-toggle]")); true');
      await waitFor('window.__h.q("[data-active-conditions]").getAttribute("data-active-conditions") === "1"', "the favourite condition chip");
      const narrowed = await evaluate('({ rows: window.__h.all("[data-row-index]").map(function (row) { return row.textContent; }), chips: document.querySelectorAll("[data-condition-favourite]").length, text: window.__h.q("[data-active-conditions]").innerText })');
      assert(narrowed.rows.length > 0, "只看收藏时至少要有那一行");
      assert(narrowed.rows.length < 10, "只看收藏应显著缩短列表，实际 " + narrowed.rows.length);
      assert(narrowed.chips === 1, "生效条件条要列出「仅收藏」，实际 " + narrowed.chips);
      assert(narrowed.text.indexOf("收藏") >= 0, "条件条文字要说明是收藏：" + narrowed.text.slice(0, 120));
      assert(narrowed.rows.every(function (text) { return text.indexOf("2026-11-06") >= 0; }), "剩下的行必须都是收藏的那个文件");

      // Removing it from the bar restores the list.
      await evaluate('window.__h.click(window.__h.q("[data-condition-favourite] button")); true');
      await waitFor('window.__h.q("[data-active-conditions]").getAttribute("data-active-conditions") === "0"', "the condition to clear");
      const restored = await evaluate('({ rows: window.__h.all("[data-row-index]").length, armed: window.__h.q("[data-favourite-toggle]").getAttribute("aria-pressed") })');
      assert(restored.armed === "false", "移除条件后 chip 必须复位，实际 " + restored.armed);
      assert(restored.rows > 10, "移除条件后列表必须恢复，实际 " + restored.rows);

      // Unstar through the menu: the marker disappears again.
      await openRowMenu();
      await pickMenu("收藏");
      await waitFor(starCount() + ' === 0', "the star marker to disappear");

      // U12: the note contract is now the in-panel editor, not window.prompt. Drive the real
      // path: open the row menu, type into the focused textarea, submit, then assert the same
      // user-visible marker and title as before. Nothing is written directly to state.
      await openRowMenu();
      await pickMenu("备注");
      await waitFor('window.__h.q("[data-note-editor] [data-note-input]") !== null', "the in-panel note editor");
      const noteFocus = await evaluate('document.activeElement === window.__h.q("[data-note-input]")');
      assert(noteFocus === true, "备注编辑器打开后输入框必须自动聚焦");
      await evaluate('(function () { var box = window.__h.q("[data-note-input]"); var setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set; box.focus(); setter.call(box, "接口还没定"); box.dispatchEvent(new Event("input", { bubbles: true })); return true; })()');
      await waitFor('window.__h.q("[data-note-input]").value === "接口还没定"', "the typed note in the editor");
      await evaluate('window.__h.click(window.__h.q("[data-note-save]")); true');
      await waitFor('document.querySelectorAll("[data-note]").length > 0', "the note marker");
      const noted = await evaluate('({ title: document.querySelector("[data-note]").getAttribute("title"), text: document.querySelector("[data-note]").textContent, editorGone: window.__h.q("[data-note-editor]") === null })');
      assert(noted.title.indexOf("接口还没定") >= 0, "备注内容的悬停提示要带上正文：" + noted.title);
      assert(noted.text.length > 0, "备注标记要有可见文字");
      assert(noted.editorGone === true, "提交后备注编辑器必须关闭");

      // P2-05: the three non-submit exits (scrim, the two Esc handlers, cancel) all used to drop
      // focus to <body>. closeNote() now owns the restore for every path. Drive Esc from the
      // textarea and confirm focus lands back on the row that opened the editor.
      await openRowMenu();
      await pickMenu("备注");
      await waitFor('window.__h.q("[data-note-editor] [data-note-input]") !== null', "the note editor again");
      const noteInvoker = await evaluate('(function () { var row = document.querySelector("[data-row-index]"); return row.getAttribute("data-row-index"); })()');
      await evaluate('window.__h.key(window.__h.q("[data-note-input]"), "Escape"); true');
      await waitFor('window.__h.q("[data-note-editor]") === null', "the note editor to close on Escape");
      const noteFocusAfterEsc = await evaluate('(function () { var row = document.querySelector("[data-row-index]"); return { sameRow: row.getAttribute("data-row-index") === ' + JSON.stringify(noteInvoker) + ', focused: document.activeElement === row, tag: document.activeElement.tagName }; })()');
      assert(noteFocusAfterEsc.sameRow === true && noteFocusAfterEsc.focused === true,
        "Esc 关闭备注编辑器后焦点必须回到发起行，实际 activeElement=" + noteFocusAfterEsc.tag);
    });

    // 1a4. Export as a file (#12's download half): the menu offers it, the content matches the copy
    // path, and a refused download degrades to the clipboard instead of failing silently.
    await check("导出下载：菜单有下载项，内容与复制一致，被拒绝时回落到剪贴板", async () => {
      await navigate("");
      // Record what the download path produces without letting the browser actually save a file.
      await evaluate('(function () { window.__blobs = []; window.__created = []; var original = URL.createObjectURL; URL.createObjectURL = function (blob) { window.__blobs.push(blob); return original.call(URL, blob); }; var realClick = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { window.__created.push({ name: this.download, href: this.href }); }; return true; })()');
      await evaluate('window.__h.click(window.__h.btn("导出")); true');
      await waitFor('[].slice.call(document.querySelectorAll("[data-menu-item]")).some(function (item) { return item.textContent.indexOf("下载为 Markdown") >= 0; })', "the download menu entries");
      await evaluate('window.__h.click([].slice.call(document.querySelectorAll("[data-menu-item]")).find(function (item) { return item.textContent.indexOf("下载为 Markdown") >= 0; })); true');
      await sleep(400);
      const saved = await evaluate('({ created: window.__created, blobs: window.__blobs.length })');
      assert(saved.blobs >= 1, "下载必须真的产生一个 Blob");
      assert(saved.created.length === 1, "必须触发一次 a.click()，实际 " + saved.created.length);
      assert(/^doc-ledger-(current|all)-\d*\.md$/.test(saved.created[0].name), "文件名要带范围与时间戳：" + saved.created[0].name);
      assert(saved.created[0].href.indexOf("blob:") === 0, "下载地址必须是 blob URL");

      // Refusing the API is what a sandboxed file:// origin may do: the content must still land.
      await evaluate('(function () { window.__copied = null; Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: function (text) { window.__copied = text; return Promise.resolve(); } } }); URL.createObjectURL = function () { throw new Error("refused"); }; return true; })()');
      await evaluate('window.__h.click(window.__h.btn("导出")); true');
      await waitFor('document.querySelectorAll("[data-menu-item]").length > 0', "the export menu again");
      await evaluate('window.__h.click([].slice.call(document.querySelectorAll("[data-menu-item]")).find(function (item) { return item.textContent.indexOf("下载为 CSV") >= 0; })); true');
      await sleep(400);
      const copied = await evaluate('window.__copied');
      assert(typeof copied === "string" && copied.indexOf("#") >= 0, "下载被拒绝时必须回落到剪贴板，且内容带导出头部");
    });

    // 1a5. Search grammar beyond prefixes (#7 / review P1-5): a date range narrows the list, and a
    // malformed date is "no constraint" rather than "nothing matches" (a typo must not look like an
    // empty ledger).
    await check("搜索语法：before:/after: 收窄列表，非法日期不误伤", async () => {
      await navigate("");
      const type = async function (text) {
        await evaluate('(function () { var input = window.__h.q("input"); var setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set; input.focus(); setter.call(input, ' + JSON.stringify(text) + '); input.dispatchEvent(new Event("input", { bubbles: true })); return true; })()');
        await sleep(300);
      };
      const all = await evaluate('window.__h.all("[data-row-index]").length');
      assert(all > 5, "初始应有多行，实际 " + all);

      // The fixture's files are all stamped in 2026-11, so a 2026 window keeps them and a 2020
      // window drops every one of them.
      await type("after:2026-01-01");
      await waitFor('window.__h.all("[data-row-index]").length > 0', "rows inside the date window");
      await type("after:2020-01-01 before:2020-12-31");
      await waitFor('window.__h.all("[data-row-index]").length === 0', "rows outside the date window");
      // A malformed date is not a filter at all.
      await type("after:not-a-date");
      await waitFor('window.__h.all("[data-row-index]").length === ' + all, "the full list again");
      // The condition bar must name the date term, or a narrowed list would look unexplained.
      await type("after:2026-01-01");
      await waitFor('window.__h.q("[data-active-conditions]").getAttribute("data-active-conditions") === "1"', "the date condition chip");
      const bar = await evaluate('window.__h.q("[data-active-conditions]").innerText');
      assert(bar.indexOf("after:2026-01-01") >= 0, "条件条要写出日期条件原文：" + bar.slice(0, 120));
      await evaluate('window.__h.click(window.__h.q("[data-active-conditions]").querySelectorAll("button")[0]); true');
      await waitFor('window.__h.all("[data-row-index]").length === ' + all, "the list restored");
    });

    // 1b. The single active-conditions bar (#5) and the search grammar (#7).
    await check("生效条件条：每个条件可单独移除，空态列出全部条件；搜索语法可用", async () => {
      await navigate("");
      const initial = await evaluate('({ bar: Boolean(window.__h.q("[data-active-conditions]")), active: window.__h.q("[data-active-conditions]").getAttribute("data-active-conditions"), buttons: window.__h.q("[data-active-conditions]").querySelectorAll("button").length })');
      assert(initial.bar === true, "面板必须常驻一条生效条件条");
      assert(initial.active === "0", "没有筛选时条件条应为空态");
      assert(initial.buttons === 0, "没有筛选时不应有清除按钮");

      // ext: scopes the search to that extension; the condition bar must show the term as a chip.
      await evaluate('(function () { var input = window.__h.q("input"); var setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set; input.focus(); setter.call(input, "ext:java"); input.dispatchEvent(new Event("input", { bubbles: true })); return true; })()');
      await waitFor('window.__h.q("[data-active-conditions]").getAttribute("data-active-conditions") === "1"', "the search condition chip");
      const scoped = await evaluate('({ rows: window.__h.all("[data-row-index]").map(function (row) { return row.textContent; }), buttons: window.__h.q("[data-active-conditions]").querySelectorAll("button").length })');
      assert(scoped.rows.length > 0, "ext:java 应仍有行");
      assert(scoped.rows.every(function (text) { return /java/i.test(text); }), "ext:java 只应留下 .java 行");
      assert(scoped.buttons >= 2, "条件条应有单条移除与清除全部两个动作");

      // Removing the chip clears the term AND the visible draft.
      await evaluate('window.__h.click(window.__h.q("[data-active-conditions]").querySelectorAll("button")[0]); true');
      await waitFor('window.__h.q("[data-active-conditions]").getAttribute("data-active-conditions") === "0"', "the condition bar to reset");
      const reset = await evaluate('({ value: window.__h.q("input").value, rows: window.__h.all("[data-row-index]").length })');
      assert(reset.value === "", "移除搜索条件后输入框也必须清空（否则用户看到的是一个不再生效的词）");
      assert(reset.rows > 0, "移除后列表必须恢复");

      // Empty state must name the conditions that produced it.
      await evaluate('(function () { var input = window.__h.q("input"); var setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set; setter.call(input, "zzz-no-such-doc"); input.dispatchEvent(new Event("input", { bubbles: true })); return true; })()');
      await waitFor('document.body.innerText.indexOf("zzz-no-such-doc") >= 0 && document.body.innerText.indexOf("生效条件") >= 0', "the empty state to list the active conditions");
      const empty = await evaluate('document.body.innerText');
      assert(empty.indexOf("没有匹配当前生效条件") >= 0, "空态应说明是条件导致的无匹配：" + empty.slice(0, 200));
    });

    // 1c. N5: a syntax example must be *visible* in the search box, not merely applied to the
    // list. This is the U7 × U8 regression: setQuery narrowed the list while resetToken wiped
    // the input, so the reader saw a blank box and assumed the click did nothing. The same case
    // also pins the opposite direction — the first × must still clear both query and draft.
    await check("搜索语法示例：点击后回填搜索框，点 × 仍清空", async () => {
      await navigate("");
      const allRows = await evaluate('window.__h.all("[data-row-index]").length');
      await evaluate('window.__h.click(window.__h.all("[data-doc-ledger-root] button").find(function (b) { return (b.getAttribute("aria-label") || "").indexOf("搜索语法") === 0; })); true');
      await waitFor('window.__h.q("[data-search-help]") !== null', "the syntax help panel");
      const example = await evaluate('window.__h.q("[data-search-help] button").textContent');
      assert(typeof example === "string" && example.length > 0, "示例按钮必须有可见文本");
      await evaluate('window.__h.click(window.__h.q("[data-search-help] button")); true');
      await waitFor('window.__h.q("[data-search-help]") === null', "the help panel to close");
      const backfilled = await evaluate('({ value: window.__h.q("[data-doc-ledger-root] input").value, focused: document.activeElement === window.__h.q("[data-doc-ledger-root] input"), active: window.__h.q("[data-active-conditions]").getAttribute("data-active-conditions"), rows: window.__h.all("[data-row-index]").length })');
      assert(backfilled.value === example, "示例必须真实回填到搜索框，实际 value=" + JSON.stringify(backfilled.value) + " 期望=" + JSON.stringify(example));
      assert(backfilled.focused === true, "回填后焦点必须回到搜索框");
      assert(backfilled.active === "1" && backfilled.rows < allRows, "示例必须真正收窄列表，实际 " + allRows + " -> " + backfilled.rows);
      await evaluate('window.__h.click(window.__h.q("[data-active-conditions]").querySelectorAll("button")[0]); true');
      await waitFor('window.__h.q("[data-active-conditions]").getAttribute("data-active-conditions") === "0"', "the condition bar to reset");
      const cleared = await evaluate('({ value: window.__h.q("[data-doc-ledger-root] input").value, rows: window.__h.all("[data-row-index]").length })');
      assert(cleared.value === "", "点第一个 × 后搜索框必须清空，实际 value=" + JSON.stringify(cleared.value));
      assert(cleared.rows === allRows, "点 × 后列表必须恢复，实际 " + cleared.rows);
    });

    // 1d. N6: the all-sessions "not auto-refreshed" note must be a visible, wrapping line of its
    // own (it used to be appended to a nowrap/ellipsis summary and was always cut off), and the
    // scope choice must survive a remount because the reader asked to always remember it.
    await check("U17 全部会话提示可见；scope 跨挂载记忆且可切回", async () => {
      await navigate("");
      const initial = await evaluate('(function(){var n=window.__h.q("[data-dl-paused-note]");return n?{flag:n.getAttribute("data-dl-paused-note"),display:getComputedStyle(n).display,text:n.textContent}:null;})()');
      assert(initial !== null, "提示节点必须始终在树中，不能按状态插入/移除（会改变后续子节点 index）");
      assert(initial.flag === "0" && initial.display === "none" && initial.text === "",
        "当前会话视图提示应隐藏且无文本，实际 " + JSON.stringify(initial));

      await evaluate('window.__h.click(window.__h.btn("全部会话")); true');
      await waitFor('window.__h.q("[data-dl-paused-note]").getAttribute("data-dl-paused-note") === "1"', "the visible paused note");
      const all = await evaluate('(function(){var n=window.__h.q("[data-dl-paused-note]");var s=getComputedStyle(n);var r=n.getBoundingClientRect();return {text:n.textContent,display:s.display,whiteSpace:s.whiteSpace,width:r.width,height:r.height,stored:window.localStorage.getItem("dsh.docLedger.v1.scope")};})()');
      assert(all.text.indexOf("此视图不自动刷新") >= 0, "提示必须写出「此视图不自动刷新」，实际 " + JSON.stringify(all.text));
      assert(all.display !== "none" && all.width > 0 && all.height > 0, "提示必须真实可见，实际 " + JSON.stringify(all));
      assert(all.whiteSpace !== "nowrap", "提示必须能换行，不能重蹈 summaryText 被省略号截断的覆辙");
      assert(all.stored === JSON.stringify("all"), "scope 必须写入 localStorage，实际 " + JSON.stringify(all.stored));

      // The harness clears localStorage on every page load, so a real navigation cannot test
      // persistence. Mount a second Frame in the SAME document: that re-runs useViewPreferences'
      // initialisation, i.e. the same path a real reopen / reload takes.
      await evaluate('(function(){var d=document.createElement("div");d.id="n6-restore-root";document.body.appendChild(d);window.__n6root=ReactDOM.createRoot(d);window.__n6root.render(React.createElement(window.__slots.Frame,{sessionId:"session-a"}));return true;})()');
      await waitFor('window.__h.q("#n6-restore-root [data-dl-paused-note]") !== null && window.__h.q("#n6-restore-root [data-dl-paused-note]").getAttribute("data-dl-paused-note") === "1"', "the restored paused note");
      const restored = await evaluate('(function(){var root=window.__h.q("#n6-restore-root");var n=root.querySelector("[data-dl-paused-note]");return {text:n.textContent,bar:root.querySelector("[data-active-conditions]").innerText};})()');
      assert(restored.text.indexOf("此视图不自动刷新") >= 0, "重新挂载后提示仍在，实际 " + JSON.stringify(restored.text));
      assert(restored.bar.indexOf("全部会话") >= 0, "重新挂载后 scope 仍为全部会话，实际 " + JSON.stringify(restored.bar));

      const restoredButton = await evaluate('(function(){var bs=Array.prototype.slice.call(document.querySelectorAll("#n6-restore-root button"));var b=bs.find(function(x){return x.textContent.trim()==="当前会话";});if(!b)return null;window.__h.click(b);return true;})()');
      assert(restoredButton === true, "重新挂载后应能点回「当前会话」");
      await waitFor('window.__h.q("#n6-restore-root [data-dl-paused-note]").getAttribute("data-dl-paused-note") === "0"', "the hidden paused note again");
      await sleep(100);
      const back = await evaluate('(function(){var n=window.__h.q("#n6-restore-root [data-dl-paused-note]");return {text:n.textContent,display:getComputedStyle(n).display,stored:window.localStorage.getItem("dsh.docLedger.v1.scope")};})()');
      assert(back.text === "" && back.display === "none", "切回当前会话后提示应清空且隐藏，实际 " + JSON.stringify(back));
      assert(back.stored === JSON.stringify("current"), "切回后偏好也应更新，实际 " + JSON.stringify(back.stored));
    });

    // 2. Theme switch keeps the tree mounted and only offers the two surviving presets.
    await check("主题：只剩卡片 / 紧凑两项，切换后卡片与行不丢", async () => {
      await navigate("");
      await evaluate('window.__h.click(window.__h.btn("主题")); true');
      await waitFor('window.__h.q("[role=menu]")', "the theme menu");
      const labels = await evaluate('window.__h.all("[role=menu] [data-menu-item]").map(function (n) { return n.textContent.trim(); })');
      assert(labels.length === 2, "主题菜单应只剩两项，实际 " + JSON.stringify(labels));
      assert(labels.join("|").indexOf("网格") === -1 && labels.join("|").indexOf("时间轴") === -1, "已下线主题不得出现在菜单里");
      const before = await evaluate('getComputedStyle(window.__h.q("[data-doc-ledger-root]")).backgroundColor');
      const rowsBefore = await evaluate('window.__h.all("[data-row-index]").length');
      await evaluate('window.__h.click(window.__h.all("[role=menu] [data-menu-item]").find(function (n) { return n.textContent.indexOf("紧凑") >= 0; })); true');
      await sleep(150);
      const after = await evaluate('getComputedStyle(window.__h.q("[data-doc-ledger-root]")).backgroundColor');
      const rowsAfter = await evaluate('window.__h.all("[data-row-index]").length');
      assert(before !== after, "切换主题后根节点的配色应变化（卡片与紧凑是不同结构）");
      assert(rowsBefore === rowsAfter, "切换主题不应丢行，实际 " + rowsBefore + " -> " + rowsAfter);
      await evaluate('window.__h.click(window.__h.btn("主题")); true');
      await waitFor('window.__h.q("[role=menu]")', "the theme menu again");
      await evaluate('window.__h.click(window.__h.all("[role=menu] [data-menu-item]").find(function (n) { return n.textContent.indexOf("卡片") >= 0; })); true');
    });

    // 3. Capability absence must be visible, and the preview falls back to the raw-text dialog.
    await check("能力缺席：降级提示可见，点行回落到弹窗且不调 openResource", async () => {
      await navigate("?capability=none");
      const notice = await evaluate('({ text: window.__h.q("[data-degraded]") ? window.__h.q("[data-degraded]").textContent : "" })');
      assert(notice.text !== "", "能力缺席时必须有可见的降级提示");
      assert(notice.text.indexOf("openResource") >= 0 || notice.text.indexOf("sessionQuery") >= 0, "提示必须点名缺失的能力：" + notice.text);
      await evaluate('window.__h.click(window.__h.all("[data-row-index]")[0]); true');
      await waitFor('window.__h.q("[role=dialog]")', "the raw-text preview dialog");
      const calls = await evaluate('window.__calls.filter(function (c) { return c.kind === "openResource"; }).length');
      assert(calls === 0, "没有 openResource 时不得假装调用，实际 " + calls);
      await evaluate('window.__h.click(window.__h.btn("关闭")); true');
    });

    // 3a. COLD BOOT: the host services arrive AFTER apply() (measured 1–3 ms late on DSH
    // 0.3.0-rc.1/rc.2, 2026-12-15). The panel must not freeze that transient into the permanent
    // "host has no openResource" banner, and clicking a row must still use the late host preview.
    await check("服务晚到：不误报降级，点行仍走宿主预览", async () => {
      await navigate("?capability=late");
      const initial = await evaluate('({ degraded: window.__h.q("[data-degraded]") ? window.__h.q("[data-degraded]").textContent : "", rows: window.__h.all("[data-row-index]").length })');
      assert(initial.rows > 0, "服务晚到时台账仍必须渲染出数据行，实际 " + initial.rows);
      assert(initial.degraded === "", "服务晚到不得被误报为宿主缺能力：" + initial.degraded);
      await evaluate('window.__h.click(window.__h.all("[data-row-index]")[0]); true');
      await sleep(150);
      const after = await evaluate('({ calls: window.__calls.filter(function (c) { return c.kind === "openResource"; }).length, dialog: Boolean(window.__h.q("[role=dialog]")) })');
      assert(after.calls === 1, "点行应恰好调用一次宿主 openResource，实际 " + after.calls);
      assert(after.dialog === false, "宿主预览可用时不得回落到内置原文弹窗");
    });

    // 3b. The 创建 / 修改 toggle is LAYOUT, not a filter (2026-12-04 user report).
    //
    // The merged section is a union (created OR modified) but the card head used to report it
    // under the short "created" label, so clicking 拆开 moved files between buckets: on the
    // harness fixture 创建 went 14 -> 12. On the real ledger 42 of 83 sessions disagreed and 318
    // files changed bucket. The contract now is: none of the numbers may move.
    await check("§创建/修改：拆开与合并的数字完全一致，且与摘要行同源", async () => {
      await navigate("");
      const read = async () => evaluate('(function () { var heads = []; [].slice.call(document.querySelectorAll("[data-card]")).forEach(function (card) { var spans = card.querySelectorAll("span"); for (var i = 0; i < spans.length; i += 1) { var text = spans[i].innerText || ""; if (text.indexOf("使用") >= 0 && text.indexOf("创建") >= 0) { heads.push(text); return; } } }); var summary = (document.body.innerText || "").split("\\n").filter(function (line) { return line.indexOf("会话") >= 0 && line.indexOf("创建") >= 0; })[0] || ""; return { summary: summary, heads: heads }; })()');
      // Parse "使用 N · 创建 C [· 修改 M]" out of a head string.
      const parts = (text) => {
        const num = (label) => { const m = new RegExp(label + "\\s*(\\d+)").exec(text); return m === null ? 0 : Number(m[1]); };
        return { used: num("使用"), created: num("创建"), modified: num("修改") };
      };
      const merged = await read();
      assert(merged.heads.length > 0, "必须有会话卡片");
      assert(merged.summary !== "", "必须有摘要行");
      const mergedHead = parts(merged.heads[0]);
      const mergedSummary = parts(merged.summary);
      // The summary and the card head must answer the same question the same way.
      assert(mergedHead.created === mergedSummary.created,
        "摘要行与卡片头的「创建」必须一致：head=" + mergedHead.created + " summary=" + mergedSummary.created);
      assert(mergedHead.modified === mergedSummary.modified,
        "摘要行与卡片头的「修改」必须一致：head=" + mergedHead.modified + " summary=" + mergedSummary.modified);
      assert(mergedHead.created + mergedHead.modified > 0, "这个夹具必须有写过的文件");
      // Now toggle split and require the numbers to be IDENTICAL.
      await evaluate('(function () { var b = [].slice.call(document.querySelectorAll("button")).find(function (x) { return x.textContent.trim() === "拆开"; }); if (!b) throw new Error("没有拆开按钮"); b.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); return true; })()');
      await waitFor('document.body.innerText.indexOf("修改（仅改动）") >= 0', "the split sections");
      const split = await read();
      const splitHead = parts(split.heads[0]);
      assert(splitHead.created === mergedHead.created,
        "拆开后「创建」必须不变：合并=" + mergedHead.created + " 拆开=" + splitHead.created + "（切换视图不应改变任何数字）");
      assert(splitHead.modified === mergedHead.modified,
        "拆开后「修改」必须不变：合并=" + mergedHead.modified + " 拆开=" + splitHead.modified);
      assert(splitHead.used === mergedHead.used, "拆开不应改变「使用」计数");
      // And the split sections must actually partition the union the head advertises.
      const counted = await evaluate('(function () { var heads = []; [].slice.call(document.querySelectorAll("[data-card]")).forEach(function (card) { var spans = card.querySelectorAll("span"); for (var i = 0; i < spans.length; i += 1) { var text = spans[i].innerText || ""; if (text.indexOf("使用") >= 0 && text.indexOf("创建") >= 0) { heads.push(text); return; } } }); return heads[0] || ""; })()');
      assert(counted.indexOf("修改") >= 0, "拆开态卡片头必须同时给出创建与修改两个数：" + counted);
      // Put it back so later contracts see the default layout.
      await evaluate('(function () { var b = [].slice.call(document.querySelectorAll("button")).find(function (x) { return x.textContent.trim() === "合并"; }); if (b) b.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); return true; })()');
      await waitFor('document.body.innerText.indexOf("修改（仅改动）") === -1', "the merged layout again");

      // P2-10: 主理人裁决 — the summary's 创建/修改 numbers are FULL-SCOPE totals. The fix is an
      // honest "全部" annotation plus an assertion pinning the semantics, NOT a change to the
      // statistic (which would break the merged/split invariant verified above).
      const summaryText = (await read()).summary;
      assert(summaryText.indexOf("全部") >= 0,
        "摘要行必须标注「创建 / 修改」为全量总量，实际 " + JSON.stringify(summaryText));
      await evaluate('(function () { var input = window.__h.q("input"); var setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set; input.focus(); setter.call(input, "ext:java"); input.dispatchEvent(new Event("input", { bubbles: true })); return true; })()');
      await waitFor('window.__h.q("[data-active-conditions]").getAttribute("data-active-conditions") === "1"', "the filter to apply");
      await sleep(200);
      const filteredSummary = parts((await read()).summary);
      assert(filteredSummary.created === mergedSummary.created && filteredSummary.modified === mergedSummary.modified,
        "摘要的「创建 / 修改」是全量总量，不随筛选变化：" + JSON.stringify(mergedSummary) + " -> " + JSON.stringify(filteredSummary));
      await evaluate('window.__h.click(window.__h.q("[data-active-conditions]").querySelectorAll("button")[0]); true');
      await waitFor('window.__h.q("[data-active-conditions]").getAttribute("data-active-conditions") === "0"', "the filter to clear");
    });

    // 3c. Split/merge and card expansion are PER SESSION / PER VIEW (2026-12-04 user report).
    //
    // Bug 1: `splitWrites` was one panel-wide boolean, so clicking 拆开 on one card relabelled
    //   EVERY card's button (measured: 3 cards, 1 click, 3 buttons flipped) while only the clicked
    //   card's sections actually split. Each session is independent.
    // Bug 2: `cardOpen` was one map shared by both scopes, so collapsing the current-session card
    //   left it collapsed in the all-sessions view, whose documented default is collapsed-anyway
    //   but whose state must be its OWN.
    await check("§拆开/合并与卡片展开按会话/按视图独立，互不影响", async () => {
      await navigate("");
      const clickText = async (text) => evaluate('(function () { var b = [].slice.call(document.querySelectorAll("button")).find(function (x) { return x.textContent.trim() === ' + JSON.stringify(text) + '; }); if (!b) throw new Error("no button " + ' + JSON.stringify(text) + '); b.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); return true; })()');
      const labels = () => evaluate('(function () { var out = {}; [].slice.call(document.querySelectorAll("button")).forEach(function (b) { var t = b.textContent.trim(); if (t === "拆开" || t === "合并") { var c = b.closest("[data-card]"); out[c ? c.getAttribute("data-card") : "?"] = t; } }); return out; })()');
      const sections = () => evaluate('(function () { var out = {}; [].slice.call(document.querySelectorAll("[data-card]")).forEach(function (c) { out[c.getAttribute("data-card")] = c.innerText.indexOf("修改（仅改动）") >= 0; }); return out; })()');
      const expandedOf = (index) => evaluate('(function () { var c = document.querySelectorAll("[data-card]")[' + index + ']; var h = c.querySelector("[aria-expanded]"); return h === null ? null : h.getAttribute("aria-expanded"); })()');

      // --- Bug 1: one 拆开 click must split exactly one session ---
      await clickText("全部会话");
      await waitFor('window.__h.all("[data-card]").length >= 2', "several session cards");
      await clickText("全部展开");
      await sleep(2500);
      const before = await sections();
      const ids = Object.keys(before);
      assert(ids.length >= 2, "需要至少两张卡片，实际 " + ids.length);
      assert(Object.values(before).every(function (v) { return v === false; }), "初始应为合并态：" + JSON.stringify(before));
      await evaluate('(function () { var bs = [].slice.call(document.querySelectorAll("button")).filter(function (b) { return b.textContent.trim() === "拆开"; }); if (bs.length === 0) throw new Error("没有拆开按钮"); bs[0].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); return true; })()');
      await sleep(800);
      const after = await sections();
      const splitCount = Object.values(after).filter(function (v) { return v === true; }).length;
      assert(splitCount === 1, "点一张卡的「拆开」只能拆开那一张，实际拆开 " + splitCount + " 张：" + JSON.stringify(after));
      const afterLabels = await labels();
      const mergedButtons = Object.values(afterLabels).filter(function (v) { return v === "合并"; });
      assert(mergedButtons.length === 1,
        "按钮文字也必须只变一个（旧缺陷：3 张卡的按钮全变「合并」），实际 " + mergedButtons.length + " 个：" + JSON.stringify(afterLabels));

      // --- Bug 2: current-session expansion must not leak into the all-sessions view ---
      // Reset the ALL-sessions scope to its documented default (collapsed) first: the Bug 1 block
      // above ran 全部展开, and that is legitimate state for THAT view. The assertion is about
      // cross-view LEAKAGE, so each scope starts from its own known state.
      // NOTE: the bulk button only exists in the all-sessions + 区分会话 layout, so this block must
      // still BE in that view when it resets it (it switched away at the end of Bug 1).
      // The bulk button's label flips between 全部展开 / 全部收起, so click whichever is present.
      // 全部收起 only exists while everything is open; if it is not offered, the scope is already
      // collapsed and there is nothing to reset.
      const inAll = await evaluate('(function () { return [].slice.call(document.querySelectorAll("button")).some(function (x) { return x.textContent.trim() === "全部会话"; }); })()');
      // Make sure we are in the all-sessions view before using its bulk control.
      await evaluate('(function () { var b = [].slice.call(document.querySelectorAll("button")).find(function (x) { return x.textContent.trim() === "全部会话"; }); if (b !== undefined) b.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); return true; })()');
      await sleep(1200);
      // The bulk control's live labels are 全部展开 / 全部折叠 (not 收起).
      const bulkLabel = await evaluate('(function () { var b = [].slice.call(document.querySelectorAll("button")).find(function (x) { var t = x.textContent.trim(); return t === "全部折叠" || t === "全部展开"; }); return b === undefined ? "(none)" : b.textContent.trim(); })()');
      await evaluate('(function () { var b = [].slice.call(document.querySelectorAll("button")).find(function (x) { return x.textContent.trim() === "全部折叠"; }); if (b === undefined) return false; b.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); return true; })()');
      // Collapsing is chunked/asynchronous in the panel; give the bulk pass room to settle.
      await sleep(2500);
      const resetAll = await evaluate('(function () { return [].slice.call(document.querySelectorAll("[data-card]")).map(function (c) { var h = c.querySelector("[aria-expanded]"); return h === null ? null : h.getAttribute("aria-expanded"); }); })()');
      assert(resetAll.every(function (v) { return v === "false"; }), "批量按钮为「" + bulkLabel + "」，点击后所有卡都应收起：" + JSON.stringify(resetAll));
      await clickText("当前会话");
      await sleep(700);
      const curBefore = await expandedOf(0);
      assert(curBefore === "true", "当前会话卡默认展开，实际 " + curBefore);
      await evaluate('(function () { var h = document.querySelector("[data-card] [aria-expanded]"); h.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); return true; })()');
      await sleep(600);
      const curCollapsed = await expandedOf(0);
      assert(curCollapsed === "false", "点卡片头应收起，实际 " + curCollapsed);
      await clickText("全部会话");
      await sleep(1200);
      const allExpanded = await evaluate('(function () { return [].slice.call(document.querySelectorAll("[data-card]")).map(function (c) { var h = c.querySelector("[aria-expanded]"); return { id: c.getAttribute("data-card"), exp: h === null ? null : h.getAttribute("aria-expanded") }; }); })()');
      const leaked = allExpanded.filter(function (row) { return row.exp === "true"; });
      assert(leaked.length === 0,
        "当前会话的收起不能泄漏到全部会话视图（每张卡是独立视图状态），实际展开 " + leaked.length + " 张：" + JSON.stringify(allExpanded));
      // Switching back must still remember the current-session card was collapsed.
      await clickText("当前会话");
      await sleep(900);
      const curAgain = await expandedOf(0);
      assert(curAgain === "false", "切回当前会话后仍应是收起的，实际 " + curAgain);
    });

    // 4. Sort menu and the split view.
    await check("排序与拆分：排序菜单六项且可切换，拆开后出现「修改（仅改动）」", async () => {
      await navigate("");
      const firstRowBefore = await evaluate('window.__h.all("[data-row-index]")[0].textContent');
      const sortLabels = await evaluate('window.__h.all("[aria-label]").map(function (n) { return n.getAttribute("aria-label"); }).filter(function (label) { return label.indexOf("排序方式") === 0; })');
      assert(sortLabels.length > 0, "没有找到排序按钮，现有 aria-label：" + JSON.stringify(sortLabels));
      await evaluate('window.__h.all("[aria-label]").find(function (n) { return (n.getAttribute("aria-label") || "").indexOf("排序方式") === 0; }).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); true');
      await waitFor('window.__h.q("[role=menu]")', "the sort menu");
      const menuItems = await evaluate('window.__h.all("[role=menu] [data-menu-item]").map(function (n) { return n.textContent.trim(); })');
      assert(menuItems.length === 6, "使用过的排序菜单应有六个键，实际 " + JSON.stringify(menuItems));
      const pathItem = await evaluate('!!window.__h.all("[role=menu] [data-menu-item]").find(function (n) { return n.textContent.indexOf("路径") >= 0; })');
      assert(pathItem === true, "排序菜单里没有路径项：" + JSON.stringify(menuItems));
      await evaluate('window.__h.all("[role=menu] [data-menu-item]").find(function (n) { return n.textContent.indexOf("路径") >= 0; }).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); true');
      await sleep(200);
      const firstRowAfter = await evaluate('window.__h.all("[data-row-index]")[0].textContent');
      assert(firstRowBefore !== firstRowAfter, "切换排序后首行应变化，实际没有变化");
      const splitAvailable = await evaluate('window.__h.all("button").map(function (b) { return b.textContent.trim(); }).filter(function (label) { return label === "拆开" || label === "合并"; })');
      assert(splitAvailable.length > 0, "当前会话卡里应有拆分按钮，现有按钮：" + JSON.stringify(await evaluate('window.__h.all("button").map(function (b) { return b.textContent.trim(); })')));
      await evaluate('window.__h.all("button").find(function (b) { return b.textContent.trim() === "拆开"; }).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); true');
      await waitFor('document.body.innerText.indexOf("修改（仅改动）") >= 0', "the split view section");
      await evaluate('window.__h.all("button").find(function (b) { return b.textContent.trim() === "合并"; }).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); true');
      await waitFor('document.body.innerText.indexOf("修改（仅改动）") === -1', "the merged view");
    });

    // 5. Host preview hand-off and the quick look: one call, one dialog, never both.
    await check("打开闭环：点行只调一次 openResource，Shift+回车开弹窗且不再调用", async () => {
      await navigate("");
      await evaluate('window.__h.click(window.__h.all("[data-row-index]")[0]); true');
      await sleep(200);
      const afterClick = await evaluate('window.__calls.filter(function (c) { return c.kind === "openResource"; }).length');
      assert(afterClick === 1, "点行应恰好调用一次 openResource，实际 " + afterClick);
      assert(await evaluate('window.__h.q("[role=dialog]") === null'), "点行走宿主预览时不应同时弹窗");
      await evaluate('var row = window.__h.all("[data-row-index]")[0]; row.focus(); window.__h.key(row, "Enter", { shiftKey: true }); true');
      await waitFor('window.__h.q("[role=dialog]")', "the quick-look dialog");
      const afterShift = await evaluate('window.__calls.filter(function (c) { return c.kind === "openResource"; }).length');
      assert(afterShift === 1, "Shift+回车是原文弹窗，不应再调 openResource，实际 " + afterShift);

      // P2-07: the "▾" split button had no accessible name and no exposed expanded state.
      const arrow = await evaluate('(function () { var b = window.__h.q("[role=dialog] button[aria-haspopup=menu]"); return b === null ? null : { label: b.getAttribute("aria-label"), expanded: b.getAttribute("aria-expanded") }; })()');
      assert(arrow !== null, "预览弹层必须有一个 aria-haspopup=menu 的箭头按钮");
      assert(typeof arrow.label === "string" && arrow.label.length > 0,
        "箭头按钮必须有可读的 aria-label，实际 " + JSON.stringify(arrow));
      assert(arrow.expanded === "false" || arrow.expanded === "true",
        "箭头按钮必须暴露 aria-expanded，实际 " + JSON.stringify(arrow));
      await evaluate('window.__h.click(window.__h.q("[role=dialog] button[aria-haspopup=menu]")); true');
      await waitFor('window.__h.q("[role=dialog] button[aria-haspopup=menu]").getAttribute("aria-expanded") === "true"', "the program dropdown to open");
      await evaluate('window.__h.click(window.__h.q("[role=dialog] button[aria-haspopup=menu]")); true');

      // P2-09: the truncation notice is a real "续读" button. The harness now serves real
      // byte-offset pages, so appending proves the client sent `offset` and consumed `nextOffset`
      // rather than re-rendering a canned string.
      await waitFor('window.__h.q("[data-preview-continue]") !== null', "the continue-reading button");
      const continueBox = await evaluate('(function () { var b = window.__h.q("[data-preview-continue]"); var r = b.getBoundingClientRect(); return { tag: b.tagName, w: r.width, h: r.height, disabled: b.disabled }; })()');
      assert(continueBox.tag === "BUTTON" && continueBox.w > 0 && continueBox.h > 0 && continueBox.disabled === false,
        "截断提示必须是真实可见、可点的按钮：" + JSON.stringify(continueBox));
      const beforeMore = await evaluate('(function () { var box = window.__h.q("[data-preview-progress]"); return { text: window.__h.q("[role=dialog] pre").textContent.length, shown: Number(box.getAttribute("data-shown")), next: Number(box.getAttribute("data-next-offset")), total: Number(box.getAttribute("data-total")) }; })()');
      // On the first page the host's nextOffset IS the number of bytes already read, so shown
      // equals next here; the invariant is that both are real and strictly below the total.
      assert(beforeMore.shown > 0 && beforeMore.next >= beforeMore.shown && beforeMore.next < beforeMore.total,
        "首段必须给出真实的已读 / 下一段偏移 / 总量：" + JSON.stringify(beforeMore));
      await evaluate('window.__h.click(window.__h.q("[data-preview-continue]")); true');
      await waitFor('Number(window.__h.q("[data-preview-progress]").getAttribute("data-shown")) > ' + beforeMore.shown, "the appended page");
      const afterMore = await evaluate('(function () { var box = window.__h.q("[data-preview-progress]"); return { text: window.__h.q("[role=dialog] pre").textContent.length, shown: Number(box.getAttribute("data-shown")), next: Number(box.getAttribute("data-next-offset")), total: Number(box.getAttribute("data-total")) }; })()');
      assert(afterMore.text > beforeMore.text,
        "续读必须把真实下一段正文追加到 <pre>，实际 " + beforeMore.text + " -> " + afterMore.text);
      assert(afterMore.shown >= beforeMore.next,
        "已读字节数必须至少推进到首段给出的 nextOffset：" + JSON.stringify(afterMore));
      assert(afterMore.shown <= afterMore.total, "已读不得超过总量：" + JSON.stringify(afterMore));
      assert(afterMore.next > beforeMore.next, "下一段偏移必须前进（offset 真的被消费了）");

      await evaluate('window.__h.click(window.__h.btn("关闭")); true');
    });

    // 6. Bilingual rendering: no raw keys, and the shell actually switches language.
    await check("双语：?locale=en 无裸 key，中文页仍是中文", async () => {
      await navigate("?locale=en");
      const english = await evaluate('window.__h.text()');
      assert(english.indexOf("All sessions") >= 0, "英文界面应出现 All sessions");
      // A raw key is a namespace followed by a literal dot. Leaving that dot unescaped also matched
      // ordinary English prose such as "export and" in the degraded copy.
      const raw = english.match(/(?:toolbar|filter|summary|section|menu|preview|export|search|empty|row|enter|degraded)\.[a-zA-Z_.]+/g) || [];
      assert(raw.length === 0, "英文界面出现裸 key：" + raw.slice(0, 3).join(", "));
      await navigate("");
      const chinese = await evaluate('window.__h.text()');
      assert(chinese.indexOf("全部会话") >= 0, "默认界面应为中文");
      assert(chinese.indexOf("本台账基于工具调用推断") >= 0, "覆盖率说明必须常驻（#1 的可信度外显）");
    });

    // 6b. §4.2 payload slimming: the host stopped sending `name` / `rel` / `sessionId` on every row
    // (38.8% of the real body) and the client re-derives them. The harness fixture uses the LIVE wire
    // shape, so this asserts the derivation actually reaches the DOM — a blank name or an absolute
    // path where the relative one belongs would otherwise only be visible on a real machine.
    await check("§4.2 行载荷瘦身后，面板仍显示文件名与相对路径（客户端派生生效）", async () => {
      await navigate("");
      const rows = await evaluate('(function () { return window.__h.all("[data-row-index]").slice(0, 8).map(function (row) { var dir = row.querySelector("[data-dl-dir]") || row.querySelector("[title]"); return { text: row.innerText, title: dir === null ? "" : (dir.getAttribute("title") || "") }; }); })()');
      assert(rows.length > 0, "页面上必须有行");
      // The derivation is proven by the DOM carrying a NAME and a RELATIVE directory, not by the row
      // happening to have an extension: the fixture deliberately contains extensions-less files
      // (NOTES / TODO) so the no-extension bucket is exercised, and they render a bare name.
      // Compare each row's node text against the payload: a row whose `name` failed to derive would
      // show the full path instead, and one whose `rel` failed would show the cwd prefix (asserted
      // separately below).
      const payloadRows = await evaluate('(function () { var sessions = (window.__lastPayload && window.__lastPayload.sessions) || []; var out = []; sessions.forEach(function (s) { (s.files || []).forEach(function (f) { out.push({ path: f.path, hasName: typeof f.name === "string" && f.name !== "", hasRel: f.rel !== undefined && f.rel !== null, hasSession: f.sessionId !== undefined && f.sessionId !== "" }); }); }); return out.slice(0, 40); })()');
      for (const row of rows) {
        const shown = (row.text || "").trim();
        assert(shown.length > 0, "行不能是空白（name 派生失败）");
      }
      // Every row must show SOMETHING name-like: either an extension or a bare identifier such as
      // NOTES/TODO. A row that fell back to the raw path would still pass this, which is why the
      // cwd-prefix check below is the real guard.
      for (const row of rows) {
        const shown = (row.text || "").trim();
        assert(/[A-Za-z0-9_.-]{2,}/.test(shown), "行内必须出现文件名或路径片段，实际：" + shown.slice(0, 80));
      }
      // The relative path must actually be RELATIVE where the cwd contains the file: the fixture's
      // cwd is C:\work\demo-workspace, so no row may print that prefix as its visible directory.
      const leaked = rows.filter(function (row) { return (row.text || "").indexOf("C:\\work\\demo-workspace") >= 0; });
      assert(leaked.length === 0, "cwd 之内的行不应显示绝对路径前缀：" + (leaked[0] ? leaked[0].text.slice(0, 90) : ""));
    });

    // 7. Accessibility subset: one roving Tab stop per card, real buttons, state on aria-pressed.
    await check("可访问性：每张卡只有一个行 Tab 停靠点，筛选 chip 都是带 aria-pressed 的真按钮", async () => {
      await navigate("");
      const audit = await evaluate('(function () { var cards = window.__h.all("[data-card]"); return { perCard: cards.map(function (card) { return card.querySelectorAll("[data-row-index][tabindex=\'0\']").length; }), chips: window.__h.all("[data-filter-mode] button").map(function (button) { return { pressed: button.getAttribute("aria-pressed"), tabIndex: button.tabIndex }; }) }; })()');
      assert(audit.perCard.length > 0, "页面上必须至少有一张会话卡");
      assert(audit.perCard.every(function (count) { return count === 1; }), "每张卡应恰好一个行 Tab 停靠点，实际 " + JSON.stringify(audit.perCard));
      assert(audit.chips.every(function (chip) { return chip.tabIndex >= 0; }), "筛选 chip 必须可 Tab 到达");
      assert(audit.chips.every(function (chip) { return chip.pressed === "true" || chip.pressed === "false"; }), "筛选 chip 必须有 aria-pressed 状态");

      // P1-03: Tab stops existed but were invisible — focus() changed no outline, shadow or fill.
      const rowRing = await evaluate('(function () { var row = window.__h.q("[data-row-index]"); row.dispatchEvent(new FocusEvent("focusin", { bubbles: true })); var on = row.style.boxShadow || ""; row.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); return { on: on, off: row.style.boxShadow }; })()');
      assert(rowRing.on !== "" && rowRing.on !== "none",
        "文件行聚焦后必须出现主题派生的焦点环，实际 " + JSON.stringify(rowRing));
      assert(rowRing.off === "", "文件行失焦后焦点环必须清除，实际 " + JSON.stringify(rowRing.off));

      // P1-04: Enter/Space must activate a menuitem, and Tab must close the menu and return focus
      // to the row that opened it (WAI-ARIA menu pattern) instead of being swallowed.
      const openRowMenu = async function () {
        await evaluate('(function () { var row = window.__h.q("[data-row-index]"); row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 40, clientY: 40 })); return true; })()');
        await waitFor('document.querySelectorAll("[data-menu-item]").length > 0', "the row menu");
      };
      await openRowMenu();
      const firstItem = await evaluate('document.querySelector("[data-menu-item]").textContent');
      const openBefore = await evaluate('window.__calls.filter(function (c) { return c.kind === "openResource"; }).length');
      await evaluate('window.__h.key(document.querySelector("[data-menu-item]"), "Enter"); true');
      await waitFor('document.querySelectorAll("[data-menu-item]").length === 0', "the menu to close on Enter");
      // The first menuitem of a dispatch row is "在侧边栏预览", so Enter must produce exactly one
      // real openResource call — proving activation, not merely that the menu disappeared.
      const openAfter = await evaluate('window.__calls.filter(function (c) { return c.kind === "openResource"; }).length');
      assert(openAfter === openBefore + 1,
        "Enter 必须真正激活首个菜单项「" + firstItem + "」，openResource " + openBefore + " -> " + openAfter);
      await openRowMenu();
      await evaluate('window.__h.key(document.querySelector("[role=menu]"), "Tab"); true');
      await waitFor('document.querySelectorAll("[data-menu-item]").length === 0', "the menu to close on Tab");
      const tabFocus = await evaluate('document.activeElement === window.__h.q("[data-row-index]")');
      assert(tabFocus === true, "Tab 关闭菜单后焦点必须交回发起行，实际 " + await evaluate('document.activeElement.tagName'));
    });

    await check("响应式与辅助功能：520/720/1280 无横向溢出，减少动效与高对比度媒体查询生效", async () => {
      const viewport = async function (width, height) {
        await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
      };
      for (const width of [520, 720, 1280]) {
        await viewport(width, 780);
        await navigate("");
        await waitFor('window.__h.all("[data-row-index]").length > 0', "rows at " + width + "px");
        const audit = await evaluate(`(function () {
          var visible = [].slice.call(document.querySelectorAll("button, [role=button], input")).filter(function (node) {
            var r = node.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });
          return {
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            outside: visible.filter(function (node) {
              var r = node.getBoundingClientRect();
              return r.left < -1 || r.right > window.innerWidth + 1;
            }).map(function (node) { return (node.textContent || node.getAttribute("aria-label") || node.tagName).trim().slice(0, 40); })
          };
        })()`);
        assert(audit.overflow <= 1, width + "px 视口出现横向溢出：" + audit.overflow);
        assert(audit.outside.length === 0, width + "px 视口有控件越界：" + JSON.stringify(audit.outside));
      }

      await viewport(520, 780);
      await navigate("");
      await waitFor('window.__h.q("[data-row-index]") !== null', "a row for the narrow preview");
      await evaluate('window.__h.key(window.__h.q("[data-row-index]"), "Enter", { shiftKey: true }); true');
      await waitFor('window.__h.q("[role=dialog]") !== null', "the preview dialog at 520px");
      const modal = await evaluate('(function () { var d = window.__h.q("[role=dialog]"); var r = d.getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width, overflow: d.scrollWidth - d.clientWidth, viewport: window.innerWidth }; })()');
      assert(modal.left >= -1 && modal.right <= modal.viewport + 1, "预览弹窗必须完整落在 520px 视口内：" + JSON.stringify(modal));
      assert(modal.overflow <= 1, "预览弹窗内部不得横向溢出：" + JSON.stringify(modal));
      await evaluate('(function () { var close = [].slice.call(window.__h.q("[role=dialog]").querySelectorAll("button")).find(function (button) { return button.textContent.trim() === "关闭"; }); if (!close) throw new Error("preview close button not found"); window.__h.click(close); return true; })()');

      await cdp.send("Emulation.setEmulatedMedia", {
        features: [
          { name: "prefers-reduced-motion", value: "reduce" },
          { name: "forced-colors", value: "active" }
        ]
      });
      await navigate("");
      const motion = await evaluate('(function () { var b = window.__h.q("[data-refresh]"); var s = getComputedStyle(b); return { reduced: matchMedia("(prefers-reduced-motion: reduce)").matches, forced: matchMedia("(forced-colors: active)").matches, transition: s.transitionDuration, css: document.getElementById("doc-ledger-scrollbars").textContent }; })()');
      await cdp.send("Emulation.setEmulatedMedia", { features: [] });
      await viewport(980, 980);
      assert(motion.reduced === true && motion.forced === true, "媒体查询模拟没有生效：" + JSON.stringify({ reduced: motion.reduced, forced: motion.forced }));
      assert(parseFloat(motion.transition) <= 0.00001 || motion.transition === "0s", "减少动效时 transition 必须接近 0：" + motion.transition);
      assert(/prefers-reduced-motion/.test(motion.css) && /forced-colors/.test(motion.css), "辅助功能样式必须实际注入");
    });

    await check("切出再切回：搜索、卡片展开、滚动与数据快照不丢，后台静默刷新", async () => {
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: 520, height: 420, deviceScaleFactor: 1, mobile: false });
      await navigate("");
      await waitFor('window.__h.q("[data-card]") !== null', "the initial card");
      const initialRows = await evaluate('window.__h.all("[data-row-index]").length');
      await evaluate(`(function () {
        var input = document.querySelector("input");
        var setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        setter.call(input, "order");
        input.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      })()`);
      await sleep(250);
      await waitFor('window.__h.all("[data-row-index]").length < ' + initialRows, "the filtered rows");
      await evaluate('window.__h.click(window.__h.q("[data-card] > [role=button]")); true');
      await waitFor('window.__h.q("[data-card] > [role=button]").getAttribute("aria-expanded") === "false"', "the collapsed card");

      await evaluate(`(function () {
        var original = window.fetch;
        window.__memoryOriginalFetch = original;
        window.__memoryFetchCount = 0;
        window.fetch = function (input, init) {
          var url = String(input);
          if (url.indexOf("/api/all") < 0) return original.apply(window, arguments);
          window.__memoryFetchCount += 1;
          var args = arguments;
          return new Promise(function (resolve, reject) {
            setTimeout(function () {
              original.apply(window, args).then(resolve, reject);
            }, 250);
          });
        };
        return true;
      })()`);
      await evaluate('window.__setFrameMounted(false); true');
      await waitFor('window.__h.q("[data-card]") === null', "the unmounted panel");
      await evaluate('window.__setFrameMounted(true); true');
      await waitFor('window.__h.q("[data-card]") !== null', "the restored panel");
      const restored = await evaluate('(function () { var input = document.querySelector("input"); var head = window.__h.q("[data-card] > [role=button]"); return { query: input.value, open: head.getAttribute("aria-expanded"), loading: window.__h.q("[data-loading]") !== null, fetches: window.__memoryFetchCount }; })()');
      assert(restored.query === "order", "搜索词必须恢复，实际 " + JSON.stringify(restored));
      assert(restored.open === "false", "卡片折叠状态必须恢复，实际 " + JSON.stringify(restored));
      assert(restored.loading === false, "有内存快照时重新挂载不得出现冷加载态");
      assert(restored.fetches >= 1, "重新挂载仍必须在后台请求最新数据");
      await sleep(350);
      await evaluate('window.fetch = window.__memoryOriginalFetch; delete window.__memoryOriginalFetch; delete window.__memoryFetchCount; true');

      await evaluate(`(function () {
        var input = document.querySelector("input");
        var setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        setter.call(input, "");
        input.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      })()`);
      await sleep(250);
      const head = await evaluate('window.__h.q("[data-card] > [role=button]").getAttribute("aria-expanded")');
      if (head !== "true") await evaluate('window.__h.click(window.__h.q("[data-card] > [role=button]")); true');
      await waitFor('window.__h.q("[data-card] > [role=button]").getAttribute("aria-expanded") === "true"', "the expanded card");
      await waitFor('window.__h.q("[data-row-index]") !== null', "the restored rows");
      const scrollBefore = await evaluate('(function () { var list = [].slice.call(document.querySelectorAll("[data-dl-scroll]")).find(function (node) { return node.querySelector("[data-card]"); }); if (!list || list.scrollHeight <= list.clientHeight) return -1; var target = Math.min(180, list.scrollHeight - list.clientHeight); list.scrollTop = target; list.dispatchEvent(new Event("scroll", { bubbles: true })); return target; })()');
      assert(scrollBefore > 0, "测试窗口必须产生可滚动列表");
      await sleep(80);
      await evaluate('window.__setFrameMounted(false); true');
      await waitFor('window.__h.q("[data-card]") === null', "the second unmount");
      await evaluate('window.__setFrameMounted(true); true');
      await waitFor('window.__h.q("[data-card]") !== null', "the second restore");
      await sleep(250);
      const scrollAfter = await evaluate('(function () { var list = [].slice.call(document.querySelectorAll("[data-dl-scroll]")).find(function (node) { return node.querySelector("[data-card]"); }); return list ? list.scrollTop : -1; })()');
      // Lazy-mounted rows can settle across a few frames and Windows scrollbars round differently;
      // a one-row drift is acceptable, while returning to 0 or a large jump is not.
      assert(Math.abs(scrollAfter - scrollBefore) <= 12, "滚动位置必须恢复：" + scrollBefore + " -> " + scrollAfter);
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: 980, height: 980, deviceScaleFactor: 1, mobile: false });
    });

    await check("请求竞态：较慢的旧刷新不能覆盖后发的新刷新", async () => {
      await navigate("");
      await waitFor('window.__h.all("[data-row-index]").length > 0', "the initial current-session rows");
      await evaluate(`(function () {
        var original = window.fetch;
        var seen = 0;
        window.__dlRaceOriginalFetch = original;
        window.__dlRaceSeen = function () { return seen; };
        window.fetch = function (input, init) {
          var url = String(input);
          if (url.indexOf("/api/all?scope=current") < 0) return original.apply(window, arguments);
          seen += 1;
          var ordinal = seen;
          return original.apply(window, arguments).then(function (response) {
            return response.json().then(function (payload) {
              var session = payload && payload.data && payload.data.sessions && payload.data.sessions[0];
              if (session) session.title = ordinal === 1 ? "STALE_RACE_RESPONSE" : "CURRENT_RACE_RESPONSE";
              if (payload && payload.data) payload.data.rev = ordinal === 1 ? "stale-race-rev" : "current-race-rev";
              var rebuilt = new Response(JSON.stringify(payload), {
                status: response.status,
                statusText: response.statusText,
                headers: { "content-type": "application/json" }
              });
              if (ordinal !== 1) return rebuilt;
              return new Promise(function (resolve) { setTimeout(function () { resolve(rebuilt); }, 450); });
            });
          });
        };
        return true;
      })()`);
      await evaluate('window.__h.click(window.__h.q("[data-refresh]")); true');
      await sleep(20);
      await evaluate('window.__h.click(window.__h.q("[data-refresh]")); true');
      await sleep(700);
      const race = await evaluate('(function () { var text = window.__h.text(); var seen = window.__dlRaceSeen(); window.fetch = window.__dlRaceOriginalFetch; delete window.__dlRaceOriginalFetch; delete window.__dlRaceSeen; return { seen: seen, current: text.indexOf("CURRENT_RACE_RESPONSE") >= 0, stale: text.indexOf("STALE_RACE_RESPONSE") >= 0, text: text.slice(0, 500) }; })()');
      assert(race.seen === 2, "竞态场景必须真正发出两次 current 请求，实际 " + race.seen);
      assert(race.current === true, "后发的新刷新响应必须落地");
      assert(race.stale === false, "慢的旧刷新响应不得覆盖新响应");
    });

    if (failures.length > 0) {
      console.log("\nfailed - " + failures.length + " headless UI checks");
      for (const failure of failures) console.log("  ! " + failure);
      process.exitCode = 1;
    } else {
      console.log("\nok - " + passed + " headless UI checks");
    }
  } finally {
    if (cdp !== null) cdp.close();
    if (browser !== null) {
      try { browser.kill(); } catch { /* already exited */ }
      spawnSync(process.platform === "win32" ? "taskkill" : "kill", process.platform === "win32" ? ["/PID", String(browser.pid), "/T", "/F"] : ["-9", String(browser.pid)], { stdio: "ignore" });
    }
    try { harness.kill(); } catch { /* already exited */ }
    // The browser's temp profile is cleaned up BEST EFFORT.
    //
    // Measured 2026-12-04: the 18 contracts all passed, then `rmSync` threw EPERM because Edge had
    // not released its file handles yet — and that exception escaped through the `finally`, turning
    // a green run into exit 1. `npm run check:ui` alone usually won the race; `npm run verify`
    // (which starts the browser after five other gates) usually lost it, so the same code was
    // "green" and "red" depending on how it was invoked. A cleanup failure is not a test result:
    // retry briefly, then leave the directories for the OS temp cleaner.
    await removeProfile(profile);
  }
}

main().catch((error) => {
  console.error("headless check crashed: " + (error && error.stack ? error.stack : error));
  process.exitCode = 1;
});
