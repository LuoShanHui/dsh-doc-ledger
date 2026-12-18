# dsh-doc-ledger 0.9.3 · 已发布

> 发布状态：已发布（2026-12-18）。`v0.9.3` tag、npm `dsh-doc-ledger@0.9.3` 与 GitHub Release 同步发布。

## 主要改动

### 修复：0.9.2 发布包内的文档仍写「未发布」

- `dsh-doc-ledger@0.9.2` 于 2026-12-18 发布到 npm（`latest = 0.9.2`，gitHead `3c0e84599500df1d8c2100bd327aa24f890dd71a`），功能代码完整；但打包进 tarball 的 README / CHANGELOG 是发布候选口径（写着「0.9.2 尚未发布」），npm registry 的 `readme` 字段因此被 `tools/release-gate.mjs` 判为 stale。
- npm 元数据不能原地修改，按门禁指引前滚发布文档补丁版 `0.9.3`：功能代码与 `0.9.2` 完全一致（`client.js` 302942 字节、24 分片逐字节未变），只把六份发布文档切到「已发布（released）」终态并补齐 registry 条目。

### 文档终态与市场条目

- README×2、SECURITY、CHANGELOG、`docs/market-submission.md`、`docs/review-status.md`、`docs/cross-platform-contract.md`、`docs/acceptance-cross-platform.md`、`docs/compatibility-0.3.0.md`、`docs/roadmap.md` 更新到 0.9.3 已发布口径。
- `docs/plugin-registry-entry.json` 追加 `0.9.2` 与 `0.9.3` 的真实 commit 与 publishTimestamp；registry 与 `docs/awesome-plugin-entry.yml` 描述改为已发布的跨平台平台矩阵（Windows x64 Desktop、macOS Apple Silicon Desktop、Linux x64/arm64 Web/CLI，实验性）。
- 新增 `docs/acceptance-0.9.3.md`；`docs/release-v0.9.2.md` / `.en.md` 与 `docs/acceptance-0.9.2.md` 保留为 0.9.2 首发记录。

### 门禁调整

- `tools/docs-consistency-check.mjs` 的跨平台一致性断言改为：实验性 + 三平台目标支持 + 保留 Windows x64，且活跃文档不得再自称 Unreleased / 未发布（历史版本段落保留当时口径）。
- `release-notes-check` 覆盖 13 个版本、53 项；`npm test` 合计 **441 项 / 22 支**（Windows 本机实际通过 440 项，1 项原生 POSIX 在 `route-platform-check` 显式跳过）。

### 验证

- 本机 Windows（Node v24.22.1，DSH Desktop `0.3.0-rc.3`）：`npm run check`、`npm test`、`check:client`、`check:ui`（23 条无头契约）、`pack:smoke`、`acceptance:auto`（A 层 19 项）与 `check:docs`（20 项）全部通过。
- `node tools/release-gate.mjs` 对照外部真值（git tag、npm registry、GitHub Release、npm README）通过：六份文档同为 released。
- 0.9.2 跨平台功能在本机 DSH Desktop 安装态实跑通过（文档台账打开、当前会话/全部会话切换、刷新、缓存 v6 `dialect=win32`）；真实安装态 macOS Apple Silicon / Linux 宿主、Finder/TCC、默认 APFS 真卷、SSH 端到端与旧 DSH 0.2.x 宿主仍未验收。

安装目标版本：`dsh-doc-ledger@0.9.3` / `#v0.9.3`（跨平台首发为 `0.9.2` / `#v0.9.2`）。
