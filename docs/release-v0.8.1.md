# v0.8.1 · 承接版：三条 P3 收口与配置契约探测

[English](release-v0.8.1.en.md) · **中文**

0.8.0 的 tag 落在这批提交之前：0.8.0 段里写的 12-04 / 12-06 改动（修复契约 v1.1、8 项交互优化、
类型选择器与 P0 体验）并没有进入已发布的 0.8.0 产物。0.8.1 把它们装进一个可发布版本，同时收口
上一轮遗留的三条 P3，并在 `/api/config` 补一个配置契约探测字段。

## 改了什么

| 方向 | 内容 |
|---|---|
| 承接 `v0.8.0..HEAD` 六个提交 | 修复契约 v1.1（`/api/all` 的 `warnings` / `statRev`、`/api/file` 的分段续读、UNC 与网络路径拦截、落盘持久化语义）、8 项客户端交互优化、类型选择器与 P0 体验修复。逐项落点见 `CHANGELOG.md` 的 0.8.0 段与 `docs/review-status.md` |
| 配置契约兼容层（cordis 4.1） | `withStandardSchema()` 让同一份 `Config` 同时满足 Schemastery 与 Standard Schema：宿主导出 `Schema.object` 就就地附加 `~standard`，否则退回元数据兜底 + validator；`standardConfigValidator()` 保留未知键、只补文档默认值、永不拒绝（运行时 clamp 仍是权威）。五个可调项与 `engines` 一字未改 |
| `/api/config` 契约探测（本版新增） | 加载期定格 `CONFIG_CONTRACT` 三态：`"schemastery+standard"`（宿主有 cordis 且 `~standard` 已附）/ `"standard"`（无 cordis，元数据兜底）/ `"none"`（无任何校验器；当前不可达但枚举保留）。它是**载荷字段不是配置键**，`CONFIG_SCHEMA_FIELDS` 仍恰好五个键 |
| T9-F2 短命节点不再登记 | `90-widgets.js` 新增 `ringOnEphemeral()`：只写焦点环、不把节点登记进 `HOVER_NODES`；菜单项与预览下拉共 4 处短命节点改用它。持久控件仍走 `ringOn()`，主题切换的清理语义不变 |
| T9-F4「清除筛选」拆成两个动作 | 条件条 chip 改走 `clearFiltersKeepQuery()`（只清类型与视图，**保留**搜索词与草稿）；0 行空态按钮继续走 `clearAllFilters()`，文案换成「全部重置」系。字典新增 `filter.resetAll` / `filter.resetAllTitle`，key 数 418 → 420 |
| T9R2-1 零数据 / 加载态不画死态行 | `barCompact === true` 且 `ready !== true \|\| categoryChips.length === 0` 时，筛选行 `display:none`；节点仍留在树里（`filterBarRef` 有效、根节点子索引不变）。`deriveViewState()` 与 `showFilterBar` 判据未改 |
| 预览证据 fail-closed | `/api/file` 只放行 `dispatch` / `code`；`literal`、缺失与 `unknown` 保留打开方式 / 定位能力，但不可预览。ledger 无通道证据时输出 `unknown`，文件菜单使用同一判据，不再提供只会 403 的入口 |
| npm 包收敛 | 发布包只带运行时与 `tools/report.mjs`，不再带检查脚本、harness、构建和发布工具；新增 `npm run pack:smoke` 做真实 tarball 安装、导入、路由注册与产物字节校验 |

## 验证

- `npm test`：**345 项断言 / 15 支检查**（新增本版两篇 release note 使 release notes 由 29 升到 33 条），
  其中 docs consistency 20、i18n 420 keys / 364 referenced、release notes 33。
- `node tools/route-check.mjs`：59 个检查块，未新增 / 删除检查块；`/api/config` 块内补充
  `configContract` 三态与 `Config["~standard"]` 默认值 / 未知键 / 非法输入断言。
- `npm run check:ui`：19 条用户可见契约；`npm run check:client`：提交产物与源码分片逐字节一致（23 分片）。
- 本机实跑 `GET /api/config` 取回 `configContract = "standard"`（本机无 `@deepseek-ai/cordis`，属合法状态之一）。

## 升级提示

```json
"dsh-doc-ledger": "github:LuoShanHui/dsh-doc-ledger#v0.8.1"
```

或 npm：`"dsh-doc-ledger": "0.8.1"`。

> 0.8.1 修改了 `lib/ledger.js` 的无证据通道判定，引擎指纹会变化；从 0.8.0 或更早版本升级
> 都会有一次缓存重放。之后 `via` 随缓存落盘，不再重复支付这次成本。

## 用户可见行为变更（P3 收口）

- 条件条上的清除入口**不再清掉搜索框里的词**，只清类型与视图；要连搜索词一起清，用 0 行空态上的
  「全部重置」（两者标题文案已分开，不再互相冒充）。
- 冷加载与空台账时不再画一条 28px 的精简筛选行与三颗 0 计数 chip；数据 ready 且有至少一个家族后恢复。
- `literal`、缺失来源与 `unknown` 行不再提供会返回 403 的预览入口；打开方式 / 定位仍可用。

## 已实测结案与仍未验证（发布门禁）

上一轮遗留的 5 条 P3 已在**真实 Chromium**（Playwright Chromium 157 + `tools/harness/server.mjs`，
真实 `page.keyboard.*` / `page.mouse.click`）上逐条实测结案，原始读数见 `team/继续处理剩下的东西-5-条-011607/TEST.md`
§3.1–§3.5 与 §5：

- **T9-F2**：25 轮菜单开关后 `HOVER_NODES` 规模 1→1（Δ=0），`adds` 由 50 降到 26；预览下拉 4 个菜单项各 1 次 Δ=0；
  切主题触发 `clear()` 一次、size→0，持久控件的焦点环仍由 `clearHoverArtifacts` 清理。
- **T9-F3**：真实按键下 `rectCalls=1`、`contextmenu` 事件 1 次且 target 为 `role=menuitem` 且不在卡头内，两帧位置不变；
  `Shift+F10` 的 `ctxDelta=0` → 双触发未发生，**不改码**（原判「不成立」成立）。
- **T9-F4**：真实点条件条 chip 后 `draft="py"` 与「搜索「py」」都保留、类型与视图清空；真实点空态「全部重置」后
  `draft=""`、query 清空、列表恢复 27 行。
- **T9-F5**：真实预览弹层里点 `modalMeta` 后 `activeElement` 是 `role=dialog` + `tabindex=-1` 的弹层根，Tab / Shift+Tab
  折返仍在 → 前提不成立，**不改码**。
- **T9R2-1**：冷加载与空台账 `display:none`、高 0、`data-filter-bar-compact` 为 `null`；单家族 ready `flex/28px`；
  多家族 `flex/36px`；冷加载时打的探针标记仍在，证明节点未被重挂。

仍未实跑（不据此推断通过）：

- **Firefox / Safari 跨引擎复测**：F3 / F5 的「不成立」只对 Chromium 成立，不得外推；DSH 桌面宿主是 Electron/Chromium，主路径已覆盖。
- **发布动作本身**（`npm publish` / `git tag v0.8.1` / `git push`）：真值仍是 `tag=absent` / `npm=unpublished`。

真实 Cordis / 桌面版（`dsh-app://app/`）已实跑：tab 挂载、当前 / 全部会话、语言与主题切换、
推断行无预览入口、`/api/config.configContract === "standard"` 均通过；该真实宿主未导出 Schemastery，
因此 `"standard"` 是合法终态。证据见 `docs/file-origin-sample.md` §7。
逐项可勾选清单见 [`acceptance-0.8.1.md`](acceptance-0.8.1.md)。
