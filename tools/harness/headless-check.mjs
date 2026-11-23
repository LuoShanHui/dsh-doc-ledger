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

    const started = Date.now();
    while (!existsSync(portFile)) {
      if (Date.now() - started > 15000) throw new Error("browser did not expose a DevTools port");
      await sleep(100);
    }
    const lines = readFileSync(portFile, "utf8").split("\n");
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

    // 1. Simple/advanced filter model: the default must not hide an active condition.
    await check("筛选：默认简单态，高级态与清除入口可达，取消后没有隐形筛选", async () => {
      await navigate("");
      const initial = await evaluate('({ mode: window.__h.q("[data-filter-mode]").getAttribute("data-filter-mode"), groups: window.__h.q("[data-filter-mode]").querySelectorAll("[role=group]").length })');
      assert(initial.mode === "simple", "默认筛选态应为 simple，实际 " + initial.mode);
      assert(initial.groups === 1, "简单态刚开始只应有类型这一行，实际 " + initial.groups);
      await evaluate('window.__h.click(window.__h.btn("更多筛选")); true');
      await waitFor('window.__h.q("[data-filter-mode]").getAttribute("data-filter-mode") === "advanced"', "advanced filter mode");
      const advanced = await evaluate('window.__h.q("[data-filter-mode]").querySelectorAll("[role=group]").length');
      assert(advanced >= 2, "高级态应展开扩展名行，实际行数 " + advanced);
      await evaluate('window.__h.click(window.__h.btn("收起筛选")); true');
      await waitFor('window.__h.q("[data-filter-mode]").getAttribute("data-filter-mode") === "simple"', "simple filter mode");
      await evaluate('window.__h.click(window.__h.btn("代码")); true');
      await waitFor('window.__h.q("[data-filter-mode]").querySelectorAll("[role=group]").length >= 2', "the extension row for the ticked family");
      const active = await evaluate('({ clear: Boolean(window.__h.btn("清除筛选")), rows: window.__h.all("[data-row-index]").length, pressed: window.__h.btn("代码").getAttribute("aria-pressed") })');
      assert(active.clear === true, "简单态下筛选生效时必须能看到清除入口（否则就是隐形筛选）");
      assert(active.rows > 0, "勾选代码后列表不应变成空态");
      assert(active.pressed === "true", "类型 chip 必须反映选中状态");
      await evaluate('window.__h.click(window.__h.btn("清除筛选")); true');
      await waitFor('window.__h.q("[data-filter-mode]").querySelectorAll("[role=group]").length === 1', "the filter area to collapse after clearing");
      const cleared = await evaluate('({ pressed: window.__h.btn("代码").getAttribute("aria-pressed"), rows: window.__h.all("[data-row-index]").length })');
      assert(cleared.pressed === "false", "清除后类型 chip 必须复位");
      assert(cleared.rows > 0, "清除后列表必须恢复");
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
      await evaluate('window.__h.click(window.__h.btn("关闭")); true');
    });

    // 6. Bilingual rendering: no raw keys, and the shell actually switches language.
    await check("双语：?locale=en 无裸 key，中文页仍是中文", async () => {
      await navigate("?locale=en");
      const english = await evaluate('window.__h.text()');
      assert(english.indexOf("All sessions") >= 0, "英文界面应出现 All sessions");
      const raw = english.match(/(?:toolbar|filter|summary|section|menu|preview|export|search|empty|row|enter|degraded).[a-zA-Z_.]+/g) || [];
      assert(raw.length === 0, "英文界面出现裸 key：" + raw.slice(0, 3).join(", "));
      await navigate("");
      const chinese = await evaluate('window.__h.text()');
      assert(chinese.indexOf("全部会话") >= 0, "默认界面应为中文");
      assert(chinese.indexOf("本台账基于工具调用推断") >= 0, "覆盖率说明必须常驻（#1 的可信度外显）");
    });

    // 7. Accessibility subset: one roving Tab stop per card, real buttons, state on aria-pressed.
    await check("可访问性：每张卡只有一个行 Tab 停靠点，筛选 chip 都是带 aria-pressed 的真按钮", async () => {
      await navigate("");
      const audit = await evaluate('(function () { var cards = window.__h.all("[data-card]"); return { perCard: cards.map(function (card) { return card.querySelectorAll("[data-row-index][tabindex=\'0\']").length; }), chips: window.__h.all("[data-filter-mode] button").map(function (button) { return { pressed: button.getAttribute("aria-pressed"), tabIndex: button.tabIndex }; }) }; })()');
      assert(audit.perCard.length > 0, "页面上必须至少有一张会话卡");
      assert(audit.perCard.every(function (count) { return count === 1; }), "每张卡应恰好一个行 Tab 停靠点，实际 " + JSON.stringify(audit.perCard));
      assert(audit.chips.every(function (chip) { return chip.tabIndex >= 0; }), "筛选 chip 必须可 Tab 到达");
      assert(audit.chips.every(function (chip) { return chip.pressed === "true" || chip.pressed === "false"; }), "筛选 chip 必须有 aria-pressed 状态");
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
    rmSync(profile, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error("headless check crashed: " + (error && error.stack ? error.stack : error));
  process.exitCode = 1;
});
