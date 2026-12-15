# UI harness

给面板做浏览器验证用的小工具：它把**真实的 `client.js`** 挂到一个**假的 cordis 上下文**上，
数据来自 `server.mjs` 里的合成台账，所以不需要登录 GUI、也不会碰到真实会话。

## 跑起来

```bash
node tools/harness/server.mjs          # 或 npm run harness
# 然后打开 http://127.0.0.1:8899
# 换会话：http://127.0.0.1:8899/?session=session-child
# 换语言：http://127.0.0.1:8899/?locale=en
# 模拟旧版 / 受限宿主（可选服务缺席）：http://127.0.0.1:8899/?capability=none
# 模拟冷启动（服务在 apply 之后 1–3 ms 才就绪）：http://127.0.0.1:8899/?capability=late
```

端口可以用 `DOC_LEDGER_HARNESS_PORT` 改。

## 无头回归（进 CI）

`npm run check:ui` 用无头 Chrome / Edge 驱动同一个页面，断言 23 条用户可见契约：
默认简单筛选态与取消后无隐形筛选、主题只剩卡片 / 紧凑且切换不丢行、能力缺席时降级提示可见且
预览回落到弹窗、`?capability=late` 冷启动服务晚到时不得误报降级且点行仍走宿主预览、排序菜单与拆分视图、点行只调一次 `openResource`（Shift+回车只开弹窗）、
双语无裸 key、每张卡只有一个行 Tab 停靠点。

- 零 npm 依赖：Node 自带的 `WebSocket` 走 DevTools 协议，浏览器按 `DOC_LEDGER_BROWSER` /
  `CHROME_BIN` / 常见安装路径自动发现（Windows Edge/Chrome、Linux `google-chrome`、macOS）。
- 找不到浏览器时脚本打印 `skip` 并 **退出 0**；设 `DOC_LEDGER_REQUIRE_UI=1` 可把它变成硬门禁。
- CI 里它是硬门禁（失败自动重试一次）；Windows leg 用 `DOC_LEDGER_REQUIRE_UI=1` 把「缺浏览器」判成失败。

## 重拍 README 截图

`node tools/harness/capture-screenshots.mjs`（可选 `--only=overview,filter,sort`）用同一套 harness +
DevTools 协议生成 `docs/*.png`：7 个场景 × 中英 = 14 张主图（默认卡片主题），另加紧凑 / 暗色对照各一张
（中英各一），共 18 张。`?scheme=dark` 模拟暗色宿主——它会在页面加载前定义与 DSH 同名的
`--dsw-*` token，否则面板的 `var(--dsw-*)` 全落到浅色兜底，"暗色"只剩一圈深色页边。

`--only=social` 另外排一张 1280×640 的 `docs/social-preview.png`（GitHub OG / 商店头图）：文字在浏览器里
排版，面板截图以 data URI 内嵌，不需要任何外部素材。

## React 从哪来

页面需要 React 18 的 UMD 构建，服务端按顺序找：

1. **`tools/harness/vendor/`（已随仓库提供）**——离线可用，这是默认路径；
2. `DOC_LEDGER_REACT_DIR` 指向的目录（形如 `…/node_modules`）；
3. 仓库自己的 `node_modules`；
4. 都没有时 `/react.js` 会 **302 到 unpkg**（最后兜底，需要联网）。

vendor 里的两个文件是 React 18.3.1 的 UMD 开发版，附各自的 LICENSE，从这里来：

```bash
pnpm add react@18 react-dom@18 --dir <临时目录>
# 取 node_modules/react/umd/react.development.js 与 react-dom/umd/react-dom.development.js
```

先前的顺序把 vendor 排在最后，导致无网机器上 harness 直接白屏——而 harness 是验证 UI 的**唯一**手段。

**vendor 只存在于 git，不进 npm 包。** `package.json` 的 `files` 逐个列出了 `tools` 下的内容而不是
整个目录，正是为了排除这 1.2 MB 的 React——它占了打包体积的 80%，而装插件读台账的人从不跑
harness。注意 `files` 白名单存在时 `.npmignore` 会被忽略，所以排除只能写在这里（实测过：
加 `.npmignore` 后 `npm pack --dry-run` 里 vendor 依然在）。

从 npm 装的用户想跑 harness，按上面第 2、3 档准备 React 即可（设 `DOC_LEDGER_REACT_DIR`
或装 `react`/`react-dom` 到 `node_modules`）。

## 假的东西有哪些

| 真实运行时 | harness 里 |
|---|---|
| 宿主 `sessionQuery` | `/doc-ledger/api/all` 返回 3 个固定会话（其中 `session-child` 的父会话是 `session-a`） |
| 文件读取 | `/doc-ledger/api/file` 永远返回同一段「截断 + 3 个无法解码字符」的正文，用来验证提示行 |
| `openwith` | 两个假程序（VS Code 默认 / 记事本） |
| `sidebarRight.openResource` | 记录到 `window.__calls`，不真的开 tab |
| `uiWorkspace.openSession` | 记录到 `window.__calls`，不真的切会话 |
| `sidebarRightTabs.register` | 空实现 |

## fixture 是故意这么造的

- `order-notes.md` + `OrderService.java` + `OrderServiceTest.java`：用来验证多词搜索
  （`order` 命中三个，`order md` 只命中 `order-notes.md`）；
- `旧版设计稿.md` 的 `exists: false`：验证「已删除」标记与「走弹窗而不是宿主预览」；
- `session-child` 的 `parentSessionId`：验证右键菜单里的「跳到父会话 / 跳到子会话」；
- 6 个文件分布在 4 个分区：行够多，能验证 roving tabindex（每卡只有 1 个 Tab 停靠点）。

## 可以自动化的断言

页面把服务调用记在 `window.__calls`，把根节点标成 `data-doc-ledger-root`，所以无头驱动可以这样断言
（`tools/harness/headless-check.mjs` 已把这些断言变成 `npm run check:ui`）：

```js
const root = await page.locator('[data-doc-ledger-root]');
await page.locator('[data-row-index]').first().focus();
await page.keyboard.press('ArrowDown');                       // 行内移动
await root.getByText('全部会话').click();                       // 视图切换
await page.locator('[data-row-index]').first().click();        // 宿主预览：__calls 里应出现 openResource
```

页面上给无头断言留的稳定钩子：`[data-doc-ledger-root]`、`[data-row-index]`、`[data-card]`、
`[data-filter-mode="simple|advanced"]`、`[data-created-badge]`、`[data-degraded]`、
`[data-freshness]`、`[data-skeleton]`，以及 `window.__calls`。

## 覆盖不到的东西

- 宿主半侧的路由与安全（用 `tools/route-check.mjs`，那是真 HTTP server）；
- 缓存决策（`tools/cache-check.mjs`）；
- 真实 DSH 的 slot 生命周期、locale 切换、主题变量、桌面版 `dsh-app://app/` 转发链路——这些只能在真窗口里看
  （验收清单见 `docs/acceptance-0.7.0.md`）。
