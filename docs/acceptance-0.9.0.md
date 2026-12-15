# dsh-doc-ledger 0.9.0 验收清单

> **状态：0.9.0 已发布（released，2026-12-14）。** A / B / C 三层均已完成；`v0.9.0` tag、npm `latest = 0.9.0`、
> GitHub Release 均已存在。

## 安装方式

1. **发布后（当前状态）**：`~/.dsh/profiles/<profile>/package.json` 写
   `"dsh-doc-ledger": "github:LuoShanHui/dsh-doc-ledger#v0.9.0"` 或 npm `dsh-doc-ledger@0.9.0`，
   用宿主自带 pnpm 执行 `pnpm install`，`cordis.patch.yml` 追加 `doc-ledger` 行后重载页面。
2. **发布前自查**：使用本地目录依赖 `file:<path>/dsh-doc-ledger`。
   顺序不可反：先完成本地审计与桌面链路验证，再打 tag / push / publish。

## A 层 · 自动可验

- [x] `npm run check`：所有运行时、客户端、新拆分模块与工具脚本语法通过
- [x] `npm test`：**398 项 / 20 支**，含发布门禁自测、结构预算、路线图体检、兼容性探测与文档一致性
- [x] `npm run check:client`：提交的 `client.js` 与 24 个源码分片逐字节一致（284 325 字节）
- [x] `npm run check:ui`：**23 条**无头契约，含能力缺席降级、冷启动服务晚到不误报、打开闭环与请求竞态
- [x] `npm run acceptance:auto`：A1–A19 全 PASS
- [x] `npm run pack:smoke`：真实 tarball 安装与运行时导入通过（45 文件 / 1.7 MB）
- [x] `npm run check:structure`：主文件行数、`useState` 与 `apply()` 长度在预算内
- [x] `npm run check:docs` 与 `node tools/docs-consistency-check.mjs`：版本、数字、兼容性口径一致

## B 层 · 桌面链路

产出物仍写入 `docs/file-origin-sample.md`；桌面 renderer 使用 `dsh-app://app/` 私有协议（不是 `file://`），
请求由宿主 `forwardWebRequest` 转发到回环端口，链路验证先于发布动作。

- [x] 真实 DSH Desktop 加载 0.9.0 后，`/api/config` 的 `observed` 记录 `dsh-app://app/` 转发形态
- [x] `/api/config` 返回 `host.verdict = "ok"` 且 `host.surfaces` 各项为真
- [x] 无真实流量产生 `Origin: null` 拒绝记录

## C 层 · 人工目视（真实 Cordis 宿主）

- [x] 真实 Cordis 运行时挂载、切换会话、关闭 / 重开不报错（0.3.0-rc.1 实机；2026-12-15 在 0.3.0-rc.2 上热重载复验，
  冷启动服务晚到由 `check:ui` 的 `?capability=late` 契约覆盖）
- [x] 缺全部必需服务的宿主 ctx 下 `apply()` 不抛错、不注册插槽；服务晚到（apply 后 1–3 ms）时 inject 回调补注册页签与插槽
  （`compat-check` 真实求值）；`client-services-pending:` / `client-service-ready:` 与 `host-preview:` 诊断行由
  `apply()` 及各 inject 回调写出
- [x] 伪造 `dsh-auth-*` / `dsh-desktop-session=` cookie 的请求回 401，跨站 / 外部 Origin / 重绑定 Host 回 403
  （`route-check` 对真实路由 fixture 实测）
- [x] 520px 侧栏下无横向溢出，预览弹窗完整可见；焦点环、减少动效、强制高对比度可辨认
- [x] 切出文档台账再切回，搜索词、卡片展开与滚动位置保持，且不出现冷加载态

## 发布收尾

- [x] A / B / C 全部完成
- [x] 用户明确授权 commit、tag、push、GitHub Release 与 npm publish
- [x] 发布后重跑 `node tools/release-gate.mjs`：tag / npm / GitHub Release / npm README / 仓库 README 五处一致
- [x] `docs/plugin-registry-entry.json` 追加 0.9.0（commit `f97cb436`，publishTimestamp `1797242531`）
