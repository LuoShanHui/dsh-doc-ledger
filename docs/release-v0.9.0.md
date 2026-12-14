# dsh-doc-ledger 0.9.0 · 发布候选（尚未发布）

> 发布状态：尚未发布（2026-12-14）。发布动作（tag / npm / GitHub Release）尚未执行。

## 主要改动

### 兼容性：升级不再按版本号拒绝

- `engines.dsh` 去掉上界（`>=0.2.0-rc.1`）：未来任何 DSH 版本都不会再让插件整包消失。
- 新增宿主适配层 `lib/host-compat.js`：逐接口探测 `webServer` / `sessionQuery` / `effect`，
  缺哪个就在 `/api/config` 的 `host.surfaces` 与面板横幅里点名哪个。
- 宿主若开始校验路由字段，注册自动退回不带 `auth` 的写法并记录原因，不再启动失败。

### 安全：路由准入交还宿主认证

- 删除「看到像宿主凭据的 cookie 名字就放行」的策略；路由显式声明 `required`。
- 伪造 cookie、跨站请求、外部 Origin、DNS 重绑定 Host 实测分别回 401 / 403。

### 客户端：缺能力即降级，不再整块不挂载

- `exports.inject` 从四个硬依赖改为空数组，每项能力经 `ctx.inject` 接线；缺服务只少那一项，
  并在客户端诊断日志写明缺哪几项。
- `CLIENT_SURFACES` 一张表收齐可选与必需宿主客户端服务，面板横幅与访问器都读它。

### 工程

- 新增 `tools/compat-check.mjs`（版本范围 + 运行时探测 + 客户端挂载行为）与 `tools/roadmap-check.mjs`。
- `route-check` 准入断言重写：钉住「不得整体 anonymous」「注册必须显式声明策略」。

安装目标版本：`dsh-doc-ledger@0.9.0` / `#v0.9.0`。
