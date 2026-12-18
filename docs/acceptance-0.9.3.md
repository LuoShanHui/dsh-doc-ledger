# dsh-doc-ledger 0.9.3 验收清单

> **状态：0.9.3 已发布（released，2026-12-18）。** A / B / C 三层与发布收尾均已完成；`v0.9.3` tag、npm `latest = 0.9.3`、GitHub Release 均已存在。本清单覆盖 0.9.3 增量（发布口径修复、跨平台一致性断言与计数、registry 条目）；0.9.2 跨平台首发验收记录见 `docs/acceptance-0.9.2.md`，0.9.1 及更早按史实保留。

## 安装方式

1. **发布后（当前状态）**：`~/.dsh/profiles/<profile>/package.json` 写 `"dsh-doc-ledger": "github:LuoShanHui/dsh-doc-ledger#v0.9.3"` 或 npm `dsh-doc-ledger@0.9.3`，用宿主自带 pnpm 执行 `pnpm install`，`cordis.patch.yml` 追加 `doc-ledger` 行后重载页面。跨平台首发版本为 `0.9.2`（`#v0.9.2`），0.9.3 功能代码与之完全一致。
2. **发布前自查**：使用本地目录依赖 `file:<path>/dsh-doc-ledger`。顺序不可反：先完成本地审计与桌面链路验证，再打 tag / push / publish。

## A 层 · 自动可验

- [x] `npm run check`：所有运行时、客户端、lib 与工具脚本语法通过（exit 0）
- [x] `npm test`：**441 项 / 22 支**（Windows 本机 Node v24.22.1 实际通过 440 项；另 1 项原生 POSIX 契约在 `route-platform-check` 显式跳过：`ok - 11 route platform checks (10 executed, 1 skipped on this host)`；声明计数含该跳过项，不是全部实际执行通过）
- [x] `npm run check:client`：提交的 `client.js` 与 24 个源码分片逐字节一致（302942 字节，与 0.9.2 相同）
- [x] `npm run check:ui`：**23 条**无头契约（真实 Edge 驱动，`ok - 23 headless UI checks`）
- [x] `npm run check:docs`：**20 项**文档一致性通过（版本 0.9.3、派生总数 441、跨平台口径与 CI 矩阵一致）
- [x] `node tools/release-gate.mjs`：对照外部真值（git tag / npm registry / GitHub Release / npm README）通过，六份文档同为 `released`
- [x] `npm run pack:smoke`：`ok - pack smoke`（48 文件，runtime import 与 route registration 成功）
- [x] `npm run acceptance:auto`：A 层 19 项全 PASS（脚本打印 `released 0.9.3`）

## B 层 · 桌面链路（历史证据，0.9.3 未改转发、准入与 origin 校验）

产出物写入 `docs/file-origin-sample.md`；桌面 renderer 使用 `dsh-app://app/` 私有协议（不是 `file://`），请求由宿主 `forwardWebRequest` 转发到回环端口。

- [x] 0.9.0 / 0.9.1 历史真机复核（DSH 0.3.0-rc.2）：`/api/config` 的 `observed` 为 `dsh-app://app/` 转发形态，`doc-ledger-origin-sample.json` 有 5 条 PASS 样本，无真实 `Origin: null` 拒绝记录
- [x] 0.9.2 / 0.9.3 未改转发、准入与 origin 校验，沿用 0.9.0 / 0.9.1 真机链路结论（0.9.2 运行态实跑见 C 层）
- [x] 桌面链路验证先于打 tag：链路结论在 0.9.2 发布前已存在，0.9.3 仅改文档与断言，未引入新的路由行为

## C 层 · 人工目视（真实 Cordis 宿主）

- [x] 真实 DSH Desktop `0.3.0-rc.3`（Windows）加载 0.9.2 修改版：右侧栏「文档台账」标签正常打开，标题、搜索框、筛选按钮渲染完整（2026-12-18 实机；0.9.3 功能代码未变）
- [x] 当前会话视图：`data: current ok sessions=1 partial=true rev=39e0a66424c6`，列出本会话 10 个使用过的文档
- [x] 全部会话视图：110 个会话，顶部统计 `使用 2891 · 创建 788 · 修改 293`；客户端日志 `data: all ok sessions=110 partial=false`
- [x] 点击「刷新」重新拉取（`rev=18f4b668a61a`），切回「当前会话」仍显示 10 条；测试后右侧栏已收回折叠态
- [x] 新版跨平台代码在跑：`doc-ledger-ledgers.json.gz` 落盘为 `version=6`、`dialect="win32"`、`identityVersion=1`（旧版为 v5 且无 dialect）；16:31 之后客户端日志无新增错误
- [x] 520px 侧栏下无横向溢出、预览弹窗完整可见；焦点环、减少动效、强制高对比度可辨认（0.9.0 目视；0.9.1–0.9.3 无布局 / 样式改动）
- [x] 跨平台一致性断言改为已发布口径后，活跃文档不再自称 Unreleased（历史版本段落保留当时口径）

## 发布收尾

- [x] A / B / C 全部完成
- [x] 用户明确授权 commit、tag、push、GitHub Release 与 npm publish
- [x] 发布后重跑 `node tools/release-gate.mjs`：tag / npm / GitHub Release / npm README / 仓库 README 五处一致
- [x] `docs/plugin-registry-entry.json` 追加 0.9.2（commit `3c0e8459`）与 0.9.3（commit 见 registry 条目，publishTimestamp 为真实 npm 发布时间）

## 已知边界

- 实验性：依赖宿主内部接口（`sessionQuery`、`webServer` 前缀路由、bundle patch）；宿主改接口时由运行时探测报出。
- 正式目标：Windows x64 Desktop、macOS Apple Silicon Desktop、Linux x64/arm64 Web/CLI；macOS Intel、Windows ARM64、Linux 桌面 GUI、鸿蒙不在支持清单；未知平台 fail-fast。
- Linux 仅本机回环或用户 SSH 隧道；不新增 trusted-host 或远程浏览器放行。
- macOS/Linux 无 `choose` 对话框（501）、无真实按扩展名文件图标（`/icon`、`/fileicon` 恒 204 no-store）；`desktopFiles` 缺席时只读降级 `backend: none`。
- 真实安装态 macOS Apple Silicon / Linux 宿主、Finder/TCC、默认 APFS 真卷、SSH 隧道端到端与旧 DSH 0.2.x 宿主未验收（见 `docs/acceptance-cross-platform.md` §6）。
