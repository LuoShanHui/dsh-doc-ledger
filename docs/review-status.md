# 评审落地状态（0.7.0 / 0.8.0）

> 对应 `deliverables/software-company/dsh-doc-ledger-optimization-review-2026-11-20.md` 的 §14 执行顺序。
> 本文件只记录「做到哪、怎么验、还剩什么」，事实以代码与 `npm test` 为准。

## 0.7.0（稳定版，已发布）

按评审 ①–⑥ 执行：O10 / #15 / #20 前半（文档一致性）、O07 + #19（无头 UI 回归进 CI）、
#3 / #9 / #16 / #18 / #2（纯展示层）、#6 + #20 后半（删网格主题）、O08 真机头采样清单 + O02 的
`os` 声明 + #14 真机门禁 + #17 降级、#4 的「默认简单态」低风险子集。

验证：`npm test` 221 项 / 13 支 + 7 条无头契约 + `docs/acceptance-0.7.0.md` 真机清单。
详见 `docs/release-v0.7.0.md` 与 `CHANGELOG.md` 的 0.7.0 段落。

## 0.8.0（本版，已实现）

| 评审项 | 落点 | 验证 |
|---|---|---|
| ⑦ O01 能力层 | `HOST_CAPABILITIES` 声明表 → `/api/config` 的 `capabilities` / `degraded` | `route-check` 32 项里的能力断言 |
| ⑦ O11 报告统一数据入口 | `lib/session-log.js` 是宿主落盘格式的唯一绑定；`buildReport()` 补 header 播种 | `report-check` 的 O11 对拍 2 项 |
| ⑧ #4 完整减法 / #7 / #5 | 0.7.0 已做简单/高级两态与条件条；本版补 `favouriteOnly` 维度与搜索语法文档化 | `client-core-check` + 无头回归 |
| ⑨ #1 的 via 外显 | `finalize()` 聚合文件级 `via`，进 `slimFile` / `ledgerForDisk` / 快照指纹 | `ledger-scan-check` 16 项 + 无头回归 |
| ⑨ #10 /api/file-uses | 按需路由（会话作用域 / 路径聚合两种形态）+ 操作记录抽屉 | `file-uses-check` 14 项 + 无头回归 |
| ⑨ #11 跨会话归属 | 路径聚合按会话分组；合并行打 `merged: true` | 同上 |
| ⑨ #12 导出闭环 | 下载为文件（Blob + `<a download>`，失败回落剪贴板）+ 导出带收藏/备注列 | 无头回归的导出下载场景 |
| ⑨ #13 收藏 / 备注 | 行菜单收藏 + 备注，`localStorage` 按绝对路径；行标记 + 筛选 chip + 条件条 | `client-core-check` 6 项 + 无头回归 |
| ⑩ O05 缓存失效依赖图 | `CACHE_GRAPH` + 单一 `invalidate(reason)` 入口 | `cache-check` 16 项（含 3 条不变式） |
| O06 状态机（可行内核） | `deriveViewState()` 收敛派生视图状态 | `client-core-check` 3 组组合断言 |

验证：`npm test` **256 项 / 14 支**，`npm run check:ui` **12 条**无头契约，
`npm run check:client` 逐字节一致，`docs/acceptance-0.8.0.md` 真机清单。

## 明确未做（附原因）

| 项 | 状态 | 原因 |
|---|---|---|
| **O05 的 A 方案全量**（落盘介质收敛到单一目录 + manifest、`dependsOn` 驱动自动传播） | 只做声明化 + 不变式 | 评审自己标为「性能回归风险最高」，要求先用 `?timing=1` 与真机数字对拍；本版没有真机基线，动热路径等于盲改 |
| **O06 的 A 方案全量**（`useReducer` + 1739 行重切 3-4 分片） | 只做 `deriveViewState` | 重切是纯搬移但风险集中在 memo 比较器与 roving tabindex；先让派生状态收敛，重切留到有更长的无头回归网时再做 |
| **#4 完整 IA 减法**（删第二 / 三行 UI、删同家族互斥规则） | 0.7.0 已做「默认简单态」子集 | 完整减法要重做状态机（依赖 O06 全量），且评审要求「先减法后重切」；与稳定版目标冲突时优先不引入新缺陷 |
| **#13 批量多选**（Shift / Ctrl + 批量动作） | 只做收藏 / 备注 | 与 roving tabindex 焦点模型冲突，a11y 回归面大；评审明确降到 P2 |
| **O11 的 A 方案全量**（删 `lib/ui.*` 第二套渲染，报告只吃 `/api/all` 快照） | 只做数据入口收敛 | 删第二套渲染会失去「完全离线、不依赖插件已安装」的能力，评审给的取舍是倾向 A 但需产品确认；本版先把宿主格式绑定收敛到一处 |
| **#8 预览分流**（按类型前置分流到宿主预览 + 续读） | 未做 | 依赖真机验证宿主对 image / pdf 的解码策略，桌面版 `file://` 行为未采样 |
| **O02 完整跨平台** | 只做 `os` 声明 + 降级 | 平台专属 API（`reg.exe` / `SHGetFileInfo` / `explorer.exe`）没有跨平台等价物，需宿主配合 |
| **O12 静态报告 i18n / 主题统一** | 未做 | 评审定为 P2「搭 O06 的车」，而 O06 全量未做 |
| **O09 / O04 / #17 的完整版** | 未做 | 评审列为「可暂缓」或技术上不成立（#17 的宿主版本读取点不存在） |
