# dsh-doc-ledger 0.9.1 · 已发布

> 发布状态：已发布（2026-12-15）。`v0.9.1` tag、npm `dsh-doc-ledger@0.9.1` 与 GitHub Release 同步发布。

## 主要改动

### DSH 0.3.0-rc.2 冷启动：不再误报「宿主没有 openResource」

- `src/client/50-host.js` 删除 `hostSidebar` / `workspaceNav` 的一次性缓存：可选能力探测、`hostPreviewReady()`、
  `hostPreviewOpen()` 与 `jumpToSession()` 每次从 `hostCtx` 现查；`sidebarRight` 在 apply 后 1–3 ms 才到位也能正确命中。
- `src/client/130-apply.js` 的 `host-preview` 改为 apply 时探测 + `ctx.inject(["sidebarRight"])` 到达补记；
  诊断日志由 `client-services-missing` 改为 `client-services-pending` / `client-service-ready:<id>`。
- 快捷键命令不再读取未 inject 的 `scoped.sidebarRight`（Cordis 4.2 会抛 `cannot get property "sidebarRight" without inject`），
  改为 `hostService(hostCtx, "sidebarRight")` 并带错误上报。
- `tools/harness/index.html` 新增 `?capability=late` 冷启动模式，`check:ui` 新增第 23 条契约
  「服务晚到：不误报降级，点行仍走宿主预览」。

### Agent Teams 子代理会话：标题不再回落为裸 sessionId

- 新子代理的首条消息来源是 `agent-message`，DSH 标题服务只给 `source.kind = "user"` 的会话写 `session/title`，
  因此原先面板把 `readTitleSnapshots()` 的空结果回落成 sessionId。
- `lib/ledger.js` 捕获 `subagent/descriptor` 事件里的持久 `label`，新增 `displayTitleOf()`：
  DSH 标题 > descriptor label > sessionId；`index.js` 用于 `/api/all` 与磁盘缓存。
  本机 59 个子代理会话核验 59/59 有标题（0 个裸 ID）；旧子代理已有 DSH 标题时仍优先使用 DSH 标题。

### 兼容性与门禁

- DSH 0.3.0-rc.2 逐包 diff 未改本插件使用的接口；`docs/compatibility-0.3.0.md` 新增 §七复核记录。
- `tools/compat-check.mjs`：`MUST_SUPPORT` / `VERIFIED_AGAINST` 升到 `0.3.0-rc.2`；本机安装版本与
  `VERIFIED_AGAINST` 不一致即红；新增延迟服务行为用例（页签 / 插槽 / 快捷键）与源码断言。
- `tools/ledger-scan-check.mjs` 新增子代理标题回归（引擎 21 → 22）；断言总数 397 → 402
  （新增 0.9.1 release notes 后 release-notes 一致性 41 → 45），README / 验收 / 路线图数字同步。
- 发布说明与验收清单：`docs/release-v0.9.1.md`、`docs/acceptance-0.9.1.md`。

安装目标版本：`dsh-doc-ledger@0.9.1` / `#v0.9.1`。
