# dsh-doc-ledger 0.9.2 验收清单

> **状态：0.9.2 已发布（released，2026-12-18）。** `v0.9.2` tag、npm `dsh-doc-ledger@0.9.2`（`latest = 0.9.2`）与 GitHub Release 均已发布；本清单记录 0.9.2 跨平台首发的验收证据与遗留未验项（下方未勾选项如实保留：0.9.3 仅修复发布包内文档口径，功能代码与 0.9.2 相同）。0.9.3 的发布门禁见 `docs/acceptance-0.9.3.md`；0.9.1 的完整分层验收按史实保留在 `docs/acceptance-0.9.1.md`。
>
> 发布顺序固定：`npm test` + `check:ui` + `check:client` 全绿 → 提交并合并到 `main` → 打 `v0.9.2` tag → `npm publish --registry https://registry.npmjs.org` → 创建 GitHub Release → 最后把六份文档（本清单、`CHANGELOG.md`、`docs/review-status.md`、`docs/market-submission.md`、两版 README）一起改成「已发布」。

## 安装方式

1. **发布后**：`~/.dsh/profiles/<profile>/package.json` 写 `"dsh-doc-ledger": "github:LuoShanHui/dsh-doc-ledger#v0.9.2"` 或 npm `dsh-doc-ledger@0.9.2`，用宿主自带 pnpm 执行 `pnpm install`，`cordis.patch.yml` 追加 `doc-ledger` 行后重载页面。
2. **发布前自查（当前状态）**：使用本地目录依赖 `file:<path>/dsh-doc-ledger`（本机 desktop profile 当前即此形态）。顺序不可反：先完成本地审计与桌面链路验证，再打 tag / push / publish。

## A 层 · 自动可验

- [x] `npm run check`：所有运行时、客户端、lib 与工具脚本语法通过（exit 0）
- [x] `npm test`：**437 项 / 22 支**（Windows 本机 Node v24.22.1 实际通过 436 项；另 1 项原生 POSIX 契约在 `route-platform-check` 显式跳过：`ok - 11 route platform checks (10 executed, 1 skipped on this host)`；声明计数含该跳过项，不是全部实际执行通过）
- [x] `npm run check:client`：提交的 `client.js` 与 24 个源码分片逐字节一致（302942 字节）
- [x] `npm run check:ui`：**23 条**无头契约（真实 Edge 驱动，`ok - 23 headless UI checks`）
- [x] `npm run check:docs`：**20 项**文档一致性通过（版本 0.9.2、派生总数 437、兼容性口径与 CI 矩阵一致）
- [x] `npm run acceptance:auto`：A 层 19 项全 PASS（脚本打印 `pending` 0.9.2 未发布状态）
- [x] `node tools/compat-check.mjs`：6 项通过（installed `0.3.0-rc.3`，`engines.dsh >=0.2.0-rc.1` 无上界）
- [x] `node tools/path-dialect-check.mjs`：12 项通过；`node tools/report-check.mjs`：10 项通过
- [x] `git archive HEAD` 干净副本中 `npm test` + `check:docs` 通过（exit 0），排除本机忽略目录干扰

## B 层 · 桌面链路（历史证据 + 0.9.2 复验）

产出物写入 `docs/file-origin-sample.md`；桌面 renderer 使用 `dsh-app://app/` 私有协议（不是 `file://`），请求由宿主 `forwardWebRequest` 转发到回环端口。

- [x] 0.9.0 / 0.9.1 历史真机复核（DSH 0.3.0-rc.2）：`/api/config` 的 `observed` 为 `dsh-app://app/` 转发形态，`doc-ledger-origin-sample.json` 有 5 条 PASS 样本，无真实 `Origin: null` 拒绝记录
- [ ] 在 0.9.2 运行态重新采样 `doc-ledger-origin-sample.json` 并追加 `docs/file-origin-sample.md`（本轮 `debug` 观测样本尚未刷新）
- [ ] 通过真实浏览器同源请求核验 0.9.2 运行态 `/api/config` 的 `host.verdict = "ok"`、`host.surfaces` 各项为真（本轮直连回环因宿主 `ROUTE_AUTH = "required"` 返回 401，未绕过认证探测）

## C 层 · 人工目视（真实 Cordis 宿主）

- [x] 真实 DSH Desktop `0.3.0-rc.3`（Windows）加载 0.9.2 修改版：右侧栏「文档台账」标签正常打开，标题、搜索框、筛选按钮渲染完整（2026-12-18 实机）
- [x] 当前会话视图：`data: current ok sessions=1 partial=true rev=39e0a66424c6`，列出本会话 10 个使用过的文档
- [x] 全部会话视图：110 个会话，顶部统计 `使用 2891 · 创建 788 · 修改 293`；客户端日志 `data: all ok sessions=110 partial=false`
- [x] 点击「刷新」重新拉取（`rev=18f4b668a61a`），切回「当前会话」仍显示 10 条；测试后右侧栏已收回折叠态
- [x] 新版跨平台代码在跑：`doc-ledger-ledgers.json.gz` 落盘为 `version=6`、`dialect="win32"`、`identityVersion=1`（旧版为 v5 且无 dialect）；16:31 之后客户端日志无新增错误
- [ ] 520px 侧栏无横向溢出、主题切换、预览弹窗等人工目视项（沿用 0.9.0/0.9.1 历史目视结论，本轮未重做）
- [ ] macOS Apple Silicon / Linux x64/arm64 真实安装态宿主、Finder/TCC、默认 APFS 真卷、SSH 隧道端到端与旧 DSH 0.2.x 宿主（均未验收，见 `docs/acceptance-cross-platform.md` §6）

## 发布收尾

- [ ] A / B / C 全部完成
- [x] 用户明确授权 commit、tag、push、GitHub Release 与 npm publish
- [x] 发布后把 CHANGELOG / review-status / market-submission / 两版 README 切到「已发布（released，含日期）」终态并重跑 `node tools/release-gate.mjs`（由 0.9.3 文档补丁完成）
- [x] `docs/plugin-registry-entry.json` 追加 0.9.2（commit `3c0e8459`，publishTimestamp `1797584724`）
- [x] `docs/awesome-plugin-entry.yml` 与 registry 描述去掉「current npm 0.9.1 is Windows x64」的旧口径，改为 0.9.2 实际平台声明（由 0.9.3 文档补丁完成）

## 已知边界

- 实验性：依赖宿主内部接口（`sessionQuery`、`webServer` 前缀路由、bundle patch）；宿主改接口时由运行时探测报出。
- 正式目标：Windows x64 Desktop、macOS Apple Silicon Desktop、Linux x64/arm64 Web/CLI；macOS Intel、Windows ARM64、Linux 桌面 GUI、鸿蒙不在支持清单；未知平台 fail-fast。
- Linux 仅本机回环或用户 SSH 隧道；不新增 trusted-host 或远程浏览器放行。
- macOS/Linux 无 `choose` 对话框（501）、无真实按扩展名文件图标（`/icon`、`/fileicon` 恒 204 no-store）；`desktopFiles` 缺席时只读降级 `backend: none`。
- 大小写敏感 APFS 非目标；macOS 按默认大小写不敏感 APFS 的折叠与 Unicode 规范化处理。
