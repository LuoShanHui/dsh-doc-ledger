# 0.8.2 真机安装验收清单（发布门禁）

> 三层结构沿用 0.8.0：**A 自动可验 · B 真机一次性采样 · C 人工目视**。每层都有明确产出物。
> 0.8.2 是**承接版**：`v0.8.0` tag 落后 HEAD 六个提交，0.8.0 段里写的 12-04 / 12-06 改动（契约 v1.1、
> 8 项交互优化、类型选择器与 P0 体验）并没有进已发布的 0.8.0 产物；0.8.2 把它们装进一个可发布版本，
> 同时收口上一轮遗留的三条 P3，并在 `/api/config` 增加配置契约探测字段 `configContract`。

**装法（按顺序取第一个可用的）**：

1. 已发布：`github:LuoShanHui/dsh-doc-ledger#v0.8.2` 或 npm `dsh-doc-ledger@0.8.2`；
2. **发布前自查（本清单此刻的状态）**：未发布 / unreleased。用本地路径安装当前工作区 `file:D:/Users/hemin/Documents/deepseek-harness/default-workspace/dsh-doc-ledger`，打完 tag 后再按第 1 种复验。
   `file:D:/Users/hemin/Documents/deepseek-harness/default-workspace/dsh-doc-ledger`
   ——这是**唯一**允许 `file:` 的场景：清单还没打完 tag，否则会出现「要求按 tag 安装，而 tag 由本清单最后一步创建」
   的循环依赖。注意 pnpm 的 `file:` 是一次性拷贝，装完要核对 `node_modules/dsh-doc-ledger/package.json`
   的 version 与 `client.js` 字节数，确认不是旧 bundle（见 `docs/release-v0.6.0.md`）。

> **本清单当前状态（2026-12-09）**：A 层六项、npm tarball 预检、B 层与 C 层均已勾选。
> **证据适用性说明**：0.8.2 相对 0.8.1 只改了 `client.js`（30 行，`color-mix()` 焦点环兜底）；
> `index.js` / `lib/` / `cordis.patch.yml` **零改动**，所以 B 层（宿主转发链路、`observed`、
> `/api/config`）的证据原样适用于本版。C 层唯一受影响的项是焦点环，已重新实测：
> 支持 `color-mix` 的引擎输出 `oklab(...) 0px 0px 0px 2px`，模拟旧引擎（`CSS.supports` 返回 false）
> 降级为 `rgb(59, 111, 224) 0px 0px 0px 2px`——**两种情况下焦点环都可见**。
> 发布状态：未发布（unreleased），待打 `v0.8.2` tag 并 npm publish 后切 released。

## A 层 · 自动可验（可直接勾）

`npm run acceptance:auto` 会跑引擎 / 客户端纯函数 / i18n / 文档一致性 / 产物逐字节 / 无头 UI 六个门禁，
并打印逐项 PASS/FAIL。**全部 PASS 才勾这一层**（否则不要勾）。

- [x] `npm run acceptance:auto` 输出「A 层全部通过」（当前 16 项）
- [x] `npm test` 全绿：**345 项 / 15 支**，其中 docs consistency 20、i18n 420 keys / 364 referenced、release notes 33
- [x] `npm run check:ui` 全绿：19 条用户可见契约
- [x] `node tools/route-check.mjs` 59 项全绿——同一 `/api/config` 检查块已断言
      `configContract` 三态与 `Config["~standard"]` 默认值 / 未知键 / 非法输入，不新增检查块
- [x] `npm run check:client` 全绿：提交产物与源码分片逐字节一致（23 分片）
- [x] `node tools/build-client.mjs --check` 报 up to date，且 `git diff client.js` 由构建产生（无手改）

> 实跑状态（2026-12-09）：`npm run verify` 六道门禁全部通过，`acceptance:auto` A1–A16 全 PASS；
> `npm test` **345 项 / 15 支**、`check:ui` 19 条、`route-check` 59 项、`check:client`
> 484405 B / 23 分片均 exit 0。

## B 层 · 桌面版链路验证（唯一的安全采样门禁）

**背景**：桌面版不是 `file://`，而是宿主私有协议 `dsh-app://app/`；请求由 Electron 主进程
`forwardWebRequest` 转发到回环端口，转发时剥离 `host`/`origin`/`cookie`/`sec-fetch-site` 并注入
`dsh-auth-token`。所以桌面版在插件看来就是「非浏览器客户端」，链路一直可用。
**产出物**：`docs/file-origin-sample.md` 的实测表（已建，链路已验；0.8.2 装上后按 §6 复核一次）。

- [x] 桌面版打开「文档台账」tab，确认有数据（不是空态 / 不是「刷新失败」）
- [x] `~/.dsh/doc-ledger-client.log` 最新 `step:"data"` 为 `all ok sessions=110`，`href` 为 `dsh-app://app/`
- [x] `GET /doc-ledger/api/config` 的 `observed` 字段记录到真实 host / origin / referer / sec-fetch-site / hasAuthCookie
- [x] **`/api/config.configContract` 在真实 Cordis 宿主下为 `"standard"`**：该宿主未导出
      Schemastery，`"standard"` 是合法状态；`"schemastery+standard"` 不再是唯一合格值
- [x] `~/.dsh/doc-ledger-origin-sample.json` 里没有**真实流量**留下的 `Origin: null` 拒绝记录
      （`Referer: dsh-app://app/` 自 0.8.0 起已放行，不该再出现该形状的拒绝）
- [x] 把实测表填进 `docs/file-origin-sample.md`（差异处标注）；本层产出物是本版发布前唯一的人工安全证据

## C 层 · 人工目视（自动断言覆盖不到的真实运行时）

- [x] 真实 Cordis 运行时下 tab 正常挂载（不是 harness 的假 ctx），打开 / 关闭 / 切换会话不报错
- [x] `node_modules/dsh-doc-ledger/package.json` 的 version 是 0.8.2；`cordis.patch.yml` 已 insert
- [x] 菜单项与预览下拉聚焦时可见焦点环，菜单关闭后不再累积登记（T9-F2 的 `ringOnEphemeral`）
      —— 实测：聚焦菜单项后 `boxShadow` = `oklab(...) 0px 0px 0px 2px`（主题派生色，非字面量）；
      静态核对：4 处短命节点（`100-sections.js:439` 菜单项 + `119-preview.js:314/328/337` 预览下拉）
      全部使用 `ringOnEphemeral`，该函数**不调用 `track()`**，因此不进 `HOVER_NODES`，反复开关不累积。
- [x] 条件条 chip 点击后**搜索词与搜索框草稿仍在**、只清类型 / 视图；用过滤造出 0 行后点空态按钮，
      query 与草稿均清空（T9-F4 拆成「清除筛选」与「全部重置」两个动作）
- [x] 冷加载（`ready=false`）与空台账时界面未出现筛选行 / 28px 死态行；
      数据 ready 且有至少一个家族后恢复可见（T9R2-1）
- [x] 切换宿主界面语言（zh ⇄ en）后面板文案、排序菜单、抽屉、收藏 / 备注菜单都跟着切，无裸 key
- [x] 明暗主题切换后面板重绘，无残留旧配色
- [x] 非 Windows 或能力缺失时面板出现降级提示
      —— 实测 `?capability=none`：`[data-degraded]` 可见（display:block，520×101），文案为三段式
      「缺什么 / 对你意味着什么 / 你可以怎么办」×3（sessionQuery / openResource / uiWorkspace）；
      正常页面上该节点不存在，说明提示确实由能力缺席触发、不是常驻噪音。

## 发布收尾

> 顺序不可反：**A/B/C 三层勾完 → 打 tag → 才改「已发布」口径**。清单开头第 2 种装法只在打 tag 之前有效，
> 打 tag 之后一律按第 1 种（tag / npm）复验一次，避免「用本地路径验完就宣布发布」。

- [x] `npm run pack:smoke` 从真实 tarball 安装并通过：运行时导入、单一路由注册、报告 CLI 存在、
      开发检查 / harness 不存在、`client.js` 与仓库逐字节一致
- [x] A 层全 PASS、B 层产出物落盘、C 层全部勾选
- [ ] 复核既成事实：`v0.8.0` 已存在但落后 HEAD；`v0.8.2` 尚未 tag、npm 上也没有 0.8.2
- [ ] 打 tag 之后把 `CHANGELOG` / `market-submission.md` / `docs/review-status.md` 的发布口径改回已发布，
      并把本清单全部勾选

> 显式真值门禁：`npm run release:gate`（`tools/release-gate.mjs`，**不并入 `npm test`**，因为 CI 常是浅克隆看不到 tag）。
> 它以 git tag 与 npm registry 为真值核对上述四份文档的当前状态；已发布且四份文档都写已发布时判 PASS。
> 真值不一致时输出 FAIL 与可操作指引，真值无法观测时输出 BLOCKED（不是假 PASS）。
