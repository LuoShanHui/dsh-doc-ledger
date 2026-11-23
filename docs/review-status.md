# 评审落地状态（0.7.0 / 0.8.0）

> 对应 `deliverables/software-company/dsh-doc-ledger-optimization-review-2026-11-20.md` 的 §14 执行顺序。
> 本文件只记录「做到哪、怎么验、还剩什么」，事实以代码与 `npm test` 为准。

## 0.7.0（稳定版，代码完成 · 未发布 / unreleased）

按评审 ①–⑥ 执行：O10 / #15 / #20 前半（文档一致性）、O07 + #19（无头 UI 回归进 CI）、
#3 / #9 / #16 / #18 / #2（纯展示层）、#6 + #20 后半（删网格主题）、O08 真机头采样清单 + O02 的
`os` 声明 + #14 真机门禁 + #17 降级、#4 的「默认简单态」低风险子集。

验证（0.7.0 当时）：`npm test` 当时是 221 项断言、13 支检查 + 当时那七条无头契约 + `docs/acceptance-0.7.0.md` 真机清单（**0 项勾选**）。
详见 `docs/release-v0.7.0.md` 与 `CHANGELOG.md` 的 0.7.0 段落。

## 0.8.0（差异化版，代码完成 · 未发布 / unreleased）

| 评审项 | 落点 | 验证 |
|---|---|---|
| ⑦ O01 能力层 | `HOST_CAPABILITIES` 声明表 → `/api/config` 的 `capabilities` / `degraded` | `route-check` 32 项里的能力断言 |
| ⑦ O11 报告统一数据入口 | `lib/session-log.js` 是宿主落盘格式的唯一绑定；`buildReport()` 补 header 播种 | `report-check` 的 O11 对拍 2 项 |
| ⑧ #4 完整减法 / #7 / #5 | 0.7.0 已做简单/高级两态与条件条；本版**实现** `parseQuery` 搜索语法（`ext:` / `type:` / `session:` / `-` 否定），并补 `favouriteOnly` 维度 | `client-core-check` + 无头回归 |
| ⑨ #1 的 via 外显 | `finalize()` 聚合文件级 `via`，进 `slimFile` / `ledgerForDisk` / 快照指纹 | `ledger-scan-check` 16 项 + 无头回归 |
| ⑨ #10 /api/file-uses | 按需路由（会话作用域 / 路径聚合两种形态）+ 操作记录抽屉；rebinding 断言与 `/api/file` 同级 | `file-uses-check` 14 项 + `route-check` 35 项 + 无头回归 |
| ⑨ #11 跨会话归属 | 路径聚合按会话分组；合并行打 `merged: true` | 同上 |
| ⑨ #12 导出闭环 | 下载为文件（Blob + `<a download>`，失败回落剪贴板）+ 导出带收藏/备注列 | 无头回归的导出下载场景 |
| ⑨ #13 收藏 / 备注 | 行菜单收藏 + 备注，`localStorage` 按绝对路径；行标记 + 筛选 chip + 条件条 | `client-core-check` 6 项 + 无头回归 |
| ⑩ O05 缓存失效依赖图 | `CACHE_GRAPH` + 单一 `invalidate(reason)` 入口 | `cache-check` 18 项（含 3 条不变式 + rev / channelRev 拆分） |
| O06 状态机（可行内核 + 第一次切片） | `deriveViewState()` 收敛派生视图状态；`115-overlays.js` 移出抽屉 / 收藏 / 备注（`useState` 35 → 32） | `client-core-check` 3 组组合断言 + 1 条切片守卫 |

验证（当前）：`npm test` **293 项 / 14 支**，`npm run check:ui` **13 条**无头契约，
`npm run check:client` 逐字节一致；`docs/acceptance-0.8.0.md` 真机清单**0 项勾选**。

> **状态口径**：两个版本的代码与自动断言都完成了，但**都没有真机验收、也没有 git tag**，
> 因此都是 unreleased。详见 `CHANGELOG.md` 顶部与 `docs/acceptance-0.8.0.md`。

## 落地复核（2026-11-23）的整改

复核报告 `deliverables/software-company/dsh-doc-ledger-implementation-review-2026-11-23.md` 的结论是
「实现度远超预期，但发布纪律没跟上，且数字漂移与状态膨胀两类根因换了位置复发」。本轮逐条处理：

| 复核项 | 处理 |
|---|---|
| P0-1 发布门禁形同虚设 | **采用路径 2**：`CHANGELOG` 的 0.7.0 / 0.8.0 段落改为「未发布（unreleased）」并写明原因；`market-submission.md` 明确「验收清单未勾选、无 tag 前不得写已完成」；`review-status.md` 两版状态同步。真机验收仍需人工完成，本轮不做假勾选 |
| P0-2 数字漂移 + 工具盲区 | 断言从「任意一处正确即通过」改为「**每一处提及都必须等于真源**」，扫描范围扩到 review-status / 当前验收清单 / 当前 release notes / SECURITY / market / ci.yml；历史版本段刻意排除。新增「UI 契约条数」「验收清单与 review-status 的断言总数同源」两条断言。当次抓出并修掉 4 处真实漂移 |
| P0-C UI 回归转硬门禁 | 两个 leg 去掉 `continue-on-error`，改为「失败自动重试一次再判」；Windows leg 设 `DOC_LEDGER_REQUIRE_UI=1`（唯一支持平台，找不到浏览器必须失败）。并加断言防止 advisory 悄悄回退 |
| P1-1 状态机膨胀 | 做第一次切片：`115-overlays.js` 移出抽屉 / 收藏 / 备注，`FrameInner` 2239 → 2110 行、`useState` 35 → 32；新增结构守卫禁止回迁 |
| P1-3 新接口安全断言缺口 | `route-check` 补 3 项针对 `/api/file-uses` 的 rebinding / Origin / Referer 断言（32 → 35） |
| P1-4 `via` 污染 `snapshotRev` | 拆出独立 `channelRev`：`snapshotRev` 回到只哈希计数类字段，轮询 0 重渲染契约恢复；客户端按 `channelRev` 只补受影响的行。2 项断言钉住拆分 |
| P1-5 搜索语法口径 | 更正为「已实现」；placeholder 明示语法；补齐 `before:` / `after:`（日 / 月 / 年粒度、区间组合、非法日期不误伤、`-after:` 取反），6 项纯函数 + 1 条无头断言 |
| P2 备注持久化边界 | 备注输入框带一句「按本机绝对路径保存，换设备 / 文件重命名后不迁移」 |

**仍未做（需人工 / 真机）**：验收清单的 25 + 33 项勾选与 `v0.7.0` / `v0.8.0` tag（P0-A 路径 1 的前置）；
O06 的 `useReducer` 全量重切；O05 的落盘介质收敛与 manifest。

## 桌面版支持（方案 B′，2026-11-23 第二轮实测后落地）

真机只读验证（DSH Desktop 0.8.0 打包版，运行态插件 0.5.0）推翻了此前的前提：

| 项 | 此前假设 | 真机事实 |
|---|---|---|
| 页面来源 | `file://` | **`dsh-app://app/`**（宿主私有 scheme：standard+secure+cors+fetch+codeCache） |
| 请求路径 | 浏览器跨源 `fetch` 到回环 | 不出浏览器网络栈：主进程 `forwardWebRequest` 用 Node `fetch` 转发，剥离 host/origin/cookie/sec-fetch-site 并注入 `dsh-auth-token` |
| 是否需要 nonce / CORS / 绝对 BASE | 需要 | **都不需要**（原方案 B 的 150–200 行前提全部落空） |
| 桌面版是否可用 | 「装了没数据」 | **一直可用**（`client.log` 有 `all ok sessions=59`、`href: dsh-app://app/`） |

据此实现的方案 B′（§5 的六项改动全部落地）：

1. `originProblem` 增加 `isHostProtocolUrl` 精确白名单（`dsh-app://app` 放行；`evil` / `:8080` / `null` 仍拒）；
2. `/api/config` 增加 `observed`（host / origin / referer / sec-fetch-site / hasAuthCookie）；
3. `debug: true` 下首个通过请求落一条 `PASS` 样本（解「健康桌面永远没有证据」的 R3）；
4. `route-check` 37 → **46**（9 项桌面断言）；
5. 15 处「桌面版 = `file://`」文档措辞纠正 + 一条一致性断言（R4）；
6. 验收 B 层从「采样 `Origin: null`」改为「验证转发链路」。

本机复测（运行态插件 0.5.0）：`Origin: dsh-app://app` → 403、`Referer: dsh-app://app/` → 403、
仅带 `dsh-auth-token` cookie → 200。前两条正是 R1/R2 要消除的风险，方案 B′ 把前两条改为 200 并保留第三条语义。
证据与 0.8.0 复验步骤见 `docs/file-origin-sample.md`。

## 产物归属（`deliverables/`）

三份评审 / 复核文档在 `deliverables/software-company/` 下并已进 git（`4643f67` / `76db9b2` 起）。
`package.json` 的 `files` 白名单不含 `deliverables`，所以**不会进 npm 包**，只随源码仓库分发。
若不想让它们随仓库分发，执行 `git rm -r --cached deliverables` 并加一行 `.gitignore` 即可；
在那之前它们是「本轮改动的依据文件」，建议保留。

## 第三轮整改（2026-11-23 整改核实简报）

简报 §3 的 5 条问题，本轮逐条处理（代码侧可做的全部完成）：

| 简报项 | 处理 | 验证 |
|---|---|---|
| 3.1 P0 真机验收 0/58 + 桌面链路采样 | 验收清单改 **A/B/C 三层**：A 层 `npm run acceptance:auto` 输出 16 项 PASS 表可直接勾；B 层单列为唯一安全门禁，产出物模板 `docs/file-origin-sample.md` 已建；插件把被 `originProblem` 拒绝的请求头自动写进 `~/.dsh/doc-ledger-origin-sample.json`（去重 / 截断 / 上限），桌面版一次尝试即可产出证据，**规则未改** | `acceptance:auto` 16 项 PASS；route-check 37 项（含 2 项采样断言）；docs-consistency 断言三层结构与产出物存在 |
| 3.2 P1 状态机总量净增 | 第三次切片 `117-prefs.js`（`useViewPreferences`）；连同上轮 overlays、本轮 export：`FrameInner` 2239 → **2030 行**、`useState` 35 → **27**，守卫同步收紧 | 结构守卫禁止三类状态回迁 |
| 3.3 P1 检查器文件集合是硬编码白名单 | `CURRENT_DOCS` 枚举 → `docs/` 目录扫描 + 按版本号豁免历史文档 | 实测新建 `docs/probe-tmp.md` 写旧数字会被拦下 |
| 3.4 P2 i18n 动态前缀让死 key 检测失效 | 无条件展开 → 显式 `DYNAMIC_PREFIX`（theme id 从 `THEME_ORDER` 派生），表外无字面调用即判死键 | 实测临时加 `theme.timeline` 被拦下 |
| 3.5 提示 `deliverables/` 已进 git | 保留追踪（不进 npm 包），并在本文件写明一行取消追踪的方法 | — |

**仍需你/真机完成**：A 层勾选（`npm run acceptance:auto` 已可一键出结果）、B 层采样（`docs/file-origin-sample.md`）、
C 层目视、打 `v0.7.0` / `v0.8.0` tag。**待你拍板**：桌面版 `file://` 是否在支持范围内（决定 `Origin: null`
是加白名单还是写成明确设计决定）；0.7.0 / 0.8.0 是否在验收后发布。

### 状态机现状（诚实口径）

八次切片后：`120-frame-inner.js` **1470 行 / 14 个 `useState`**（评审建议 <1500 已达标），
状态分散到八个单一职责 hook（113-mounting 2 / 114-data 3 / 115-overlays 3 / 116-filter 5 /
117-prefs 5 / 119-preview 3，118-export 与 121-menus 无状态）。

**但别误读成「状态总量下降了」**：全仓库面板侧 `useState` 合计仍是 **35 个**（只比上一轮的 36 少 1），
因为 0.8.0 新增的抽屉 / 收藏 / 备注 / 搜索 / 下载这些能力本身的 state 还在。真正变化的是**形状**：
没有任何组件再持有超过 14 个自由状态，每个 hook 只回答一个问题，八组「禁止回迁」守卫防止增长反弹。
这正是复核报告说的「从不可控变成可分批偿还」——下一步若还要降总量，得靠 `useReducer` 合并
（例如把 116-filter 的 5 个开关 + 117-prefs 的 5 个偏好并成一个 reducer），那是独立的一步。

## 明确未做（附原因）

| 项 | 状态 | 原因 |
|---|---|---|
| **O05 的 A 方案全量**（落盘介质收敛到单一目录 + manifest、`dependsOn` 驱动自动传播） | 只做声明化 + 不变式 | 评审自己标为「性能回归风险最高」，要求先用 `?timing=1` 与真机数字对拍；本版没有真机基线，动热路径等于盲改 |
| **O06 的 A 方案全量**（`useReducer` + 全量重切 3-4 分片） | 已做 `deriveViewState` + **八次切片**：115-overlays（抽屉 / 收藏备注）、118-export（导出纯函数）、117-prefs（排序 / 布局偏好）、119-preview（快速查看对话框）、121-menus（三份菜单模型纯函数化）、116-filter（类型筛选 + 三个视图开关）、114-data（快照数据层 / 轮询）、113-mounting（懒挂载 + 分块展开）| `120-frame-inner.js` 2239 → **1470 行**（**低于评审建议的 <1500**）、`useState` 35 → **14**（−34.3% / −60%），八组禁止回迁守卫。`useReducer` 仍未换，但状态已经分散到八个单一职责 hook，后续可以按需收敛|
| **#4 完整 IA 减法**（删第二 / 三行 UI、删同家族互斥规则） | 0.7.0 已做「默认简单态」子集 | 完整减法要重做状态机（依赖 O06 全量），且评审要求「先减法后重切」；与稳定版目标冲突时优先不引入新缺陷 |
| **#13 批量多选**（Shift / Ctrl + 批量动作） | 只做收藏 / 备注 | 与 roving tabindex 焦点模型冲突，a11y 回归面大；评审明确降到 P2 |
| **O11 的 A 方案全量**（删 `lib/ui.*` 第二套渲染，报告只吃 `/api/all` 快照） | 只做数据入口收敛 | 删第二套渲染会失去「完全离线、不依赖插件已安装」的能力，评审给的取舍是倾向 A 但需产品确认；本版先把宿主格式绑定收敛到一处 |
| **#8 预览分流**（按类型前置分流到宿主预览 + 续读） | 未做 | 依赖真机验证宿主对 image / pdf 的解码策略；桌面版链路本身已采样（`dsh-app://app/`），但**宿主预览的解码能力**仍未验 |
| **O02 完整跨平台** | 只做 `os` 声明 + 降级 | 平台专属 API（`reg.exe` / `SHGetFileInfo` / `explorer.exe`）没有跨平台等价物，需宿主配合 |
| **O12 静态报告 i18n / 主题统一** | 未做 | 评审定为 P2「搭 O06 的车」，而 O06 全量未做 |
| **O09 / O04 / #17 的完整版** | 未做 | 评审列为「可暂缓」或技术上不成立（#17 的宿主版本读取点不存在） |
