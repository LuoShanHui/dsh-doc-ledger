# dsh-doc-ledger 0.9.1 验收清单

> **状态：0.9.1 已发布（released，2026-12-15）。** A / B / C 三层与发布收尾均已完成；`v0.9.1` tag、npm `latest = 0.9.1`、
> GitHub Release 均已存在。本清单覆盖 0.9.1 增量（冷启动误报、子代理标题、门禁与文档）；0.9.0 的完整分层验收按史实保留在 `docs/acceptance-0.9.0.md`。

> **未发布跨平台扩展不纳入本次已发布验收（2026-12-18）：** 本轮 macOS Apple Silicon、Linux 及路径/宿主能力扩展已提交并推送分支 `feat/cross-platform-macos-linux`（未合并、未升版、未发布）。reviewer 对 t7 的第二次独立只读复验为 PASS（R1–R9 关闭、无未解决 blocker/high、新增 findings 0）；其后真机 CI 暴露 Node JS `realpathSync` 与内核语义差异，commit `345e9c6` 改用 `fs.realpathSync.native` 并补强回归，commit `a8b7bd0` 同步行数；GitHub Actions run `50218247700`（commit `a8b7bd0`）8/8 jobs 全通过，Linux x64/arm64 与 macOS arm64 真实 runner 执行了原生 POSIX 分支。CI 为纯 Node 自动套件、不安装真实 DSH 宿主；真实安装态 macOS/Linux 宿主、Finder/TCC、默认 APFS 真卷、SSH 端到端与旧 DSH 0.2.x 宿主尚未验收，不能写成跨平台已发布或真实安装态验收通过。下方保留 0.9.1 发布当时的历史事实。

## 安装方式

1. **发布后（当前状态）**：`~/.dsh/profiles/<profile>/package.json` 写
   `"dsh-doc-ledger": "github:LuoShanHui/dsh-doc-ledger#v0.9.1"` 或 npm `dsh-doc-ledger@0.9.1`，
   用宿主自带 pnpm 执行 `pnpm install`，`cordis.patch.yml` 追加 `doc-ledger` 行后重载页面。
2. **发布前自查**：使用本地目录依赖 `file:<path>/dsh-doc-ledger`。
   顺序不可反：先完成本地审计与桌面链路验证，再打 tag / push / publish。

## A 层 · 自动可验

- [x] `npm run check`：所有运行时、客户端与工具脚本语法通过
- [x] `npm test`（2026-12-15 发布当时的历史基线）：**402 条断言，20 支检查**，含引擎新用例、发布门禁自测、结构预算、路线图体检、兼容性探测与文档一致性
- [x] `npm run check:client`：提交的 `client.js` 与 24 个源码分片逐字节一致（284 325 字节）
- [x] `npm run check:ui`：**23 条无头契约**，含能力缺席降级、冷启动服务晚到不误报、打开闭环与请求竞态
- [x] `npm run acceptance:auto`：A1–A19 全 PASS（released 状态）
- [x] `npm run pack:smoke`：真实 tarball 安装与运行时导入通过（45 文件预算内）
- [x] `npm run check:structure`：主文件行数、`useState` 与 `apply()` 长度在预算内
- [x] `npm run check:docs`：版本、数字、兼容性口径一致

## B 层 · 桌面链路

产出物写入 `docs/file-origin-sample.md`；桌面 renderer 使用 `dsh-app://app/` 私有协议（不是 `file://`），
请求由宿主 `forwardWebRequest` 转发到回环端口。0.9.1 未改转发、准入与 origin 校验，沿用 0.9.0 的真机链路结论并在 0.3.0-rc.2 上复核：

- [x] 真实 DSH Desktop 加载修复版本后，`/api/config` 的 `observed` 记录 `dsh-app://app/` 转发形态；rc.2 样本 3 条（`~/.dsh/doc-ledger-origin-sample.json`）
- [x] `/api/config` 返回 `host.verdict = "ok"` 且 `host.surfaces` 各项为真（0.9.0 实测；0.9.1 未改探测层）
- [x] 无真实流量产生 `Origin: null` 拒绝记录

## C 层 · 人工目视（真实 Cordis 宿主）

- [x] 真实 Cordis 运行时挂载、切换会话、关闭 / 重开不报错（0.3.0-rc.2 实机热重载；0.9.1 的冷启动服务晚到路径由 `?capability=late` 与延迟服务用例覆盖）
- [x] 缺全部必需服务的宿主 ctx 下 `apply()` 不抛错、不注册插槽；服务晚到（apply 后 1–3 ms）时 inject 回调补注册页签与插槽
  （`compat-check` 真实求值）；`client-services-pending:` / `client-service-ready:` 与 `host-preview:` 诊断行由回调写出
- [x] 伪造 `dsh-auth-*` / `dsh-desktop-session=` cookie 的请求回 401，跨站 / 外部 Origin / 重绑定 Host 回 403（`route-check`）
- [x] 520px 侧栏下无横向溢出，预览弹窗完整可见；焦点环、减少动效、强制高对比度可辨认（0.9.0 目视；0.9.1 无布局 / 样式改动）
- [x] 切出文档台账再切回，搜索词、卡片展开与滚动位置保持，且不出现冷加载态（0.9.0 目视 + 无头 A19）
- [x] 子代理会话卡片显示 `subagent/descriptor.label` 标题而非裸 sessionId（本机 59 个子代理日志核验 59/59 有标题）

## 发布收尾

- [x] A / B / C 全部完成
- [x] 用户明确授权 commit、tag、push、GitHub Release 与 npm publish
- [x] 发布后重跑 `node tools/release-gate.mjs`：tag / npm / GitHub Release / npm README / 仓库 README 五处一致
- [x] `docs/plugin-registry-entry.json` 追加 0.9.1（commit `aa28404e`，publishTimestamp `1797330753`）
