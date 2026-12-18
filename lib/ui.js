/**
 * Server-side composition of the STATIC REPORT page only: one HTML document with the stylesheet,
 * the embedded payload and the browser app inlined. The interactive panel is the React client
 * bundle (client.js); this second UI is deliberately frozen as an offline archive snapshot (see
 * README "它做什么" / #16) and must not grow features the panel already owns.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { SUPPORTED_DIALECTS } from "./path-dialect.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(HERE, "ui.css"), "utf8");
const app = readFileSync(join(HERE, "ui.client.js"), "utf8");

const HEAD = [
  '<!doctype html>',
  '<html lang="zh-CN">',
  "<head>",
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  "<title>文档台账</title>",
  "<style>",
  css,
  "</style>",
  "</head>",
].join("\n");

const SHELL_TOP = [
  '<body>',
  '<div class="app">',
  '  <div class="topbar">',
  '    <div class="brand"><h1>文档台账</h1><span class="meta" id="meta"></span></div>',
  '    <div class="seg">',
  '      <button data-scope="session" aria-pressed="true">当前会话</button>',
  '      <button data-scope="all" aria-pressed="false">全部会话</button>',
  "    </div>",
  '    <span class="spacer"></span>',
  '    <button class="btn" id="refresh">刷新</button>',
  "  </div>",
  '  <div class="banner" id="banner">离线归档快照，不含打开 / 预览能力。含真实绝对路径，分享前请检查；台账由工具调用推断，字面量 shell 写入可识别，动态目标 / 解压 / 无路径参数的写入可能未收录。</div>',
  '  <div class="banner" id="difference">与插件面板的差异（冻结快照）：仅中文、单主题、无打开 / 预览、单分区最多列出 500 行（面板为 100 行 + 「显示更多」）。要带当前筛选的同范围结果，请在面板里用「导出 / 下载」——那份内容带筛选摘要；本页由 node tools/report.mjs 生成，不读取面板的实时筛选。</div>',
  '  <div class="toolbar">',
  '    <div class="search"><input id="search" placeholder="搜索文档路径、说明或会话…  Ctrl+K"></div>',
  '    <select id="sort-used" title="使用清单排序">',
  '      <option value="lastUsed">最近使用</option>',
  '      <option value="firstUsed">首次使用</option>',
  '      <option value="reads">使用次数</option>',
  '      <option value="type">类型</option>',
  '      <option value="path">路径</option>',
  "    </select>",
  '    <select id="sort-created" title="创建清单排序">',
  '      <option value="createdAt">创建时间</option>',
  '      <option value="updatedAt">更新时间</option>',
  '      <option value="type">类型</option>',
  '      <option value="path">路径</option>',
  "    </select>",
  '    <label class="check" id="group-toggle"><input type="checkbox" id="group-by-session"> 区分会话</label>',
  "  </div>",
  '  <div class="chips" id="chips"></div>',
  '  <div class="content" id="content"></div>',
  "</div>",
  '<div class="modal" id="modal">',
  '  <div class="card">',
  "    <header><span class=\"p\" id=\"modal-path\"></span><span class=\"spacer\"></span><button class=\"btn\" id=\"modal-close\">关闭</button></header>",
  '    <pre id="modal-body"></pre>',
  '    <div class="foot" id="modal-foot"></div>',
  "  </div>",
  "</div>",
  '<div class="toast" id="toast"></div>',
].join("\n");

/** Serialise a payload for inline script use, escaping the script terminator. */
function embed(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

/**
 * Render the whole page.
 * @param data - payload of the ledger UI (generatedAt, platform, sessions, currentSessionId).
 *   A legacy payload without `platform` defaults to the host dialect; an explicit invalid value fails fast.
 * @param mode - "static" is the only maintained mode (a frozen report); "plugin" remains in the
 *   client shim for a retired in-hoster page and is not reachable from the plugin.
 */
export function renderHtml(data, mode) {
  const selected = data !== null && typeof data === "object" && data.platform !== undefined ? data.platform : process.platform;
  if (typeof selected !== "string" || !SUPPORTED_DIALECTS.includes(selected)) {
    throw new TypeError("unsupported static report platform: " + String(selected) + "; allowed: " + SUPPORTED_DIALECTS.join(", "));
  }
  const pageData = data !== null && typeof data === "object" && data.platform === selected ? data : Object.assign({}, data, { platform: selected });
  return [
    HEAD,
    SHELL_TOP,
    "<script>",
    "window.__LEDGER__ = " + embed(pageData) + ";",
    "window.__LEDGER_PLATFORM__ = " + embed(selected) + ";",
    'window.__LEDGER_MODE__ = "' + mode + '";',
    "</script>",
    "<script>",
    app,
    "</script>",
    "</body>",
    "</html>",
  ].join("\n");
}
