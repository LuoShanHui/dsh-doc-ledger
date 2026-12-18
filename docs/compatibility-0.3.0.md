# DSH 兼容性说明

>
> 历史复核：2026-12-14 宿主从 **0.2.2-rc.5 升级到 0.3.0-rc.1**、2026-12-15 复核 **0.3.0-rc.2**。
> **当前状态（2026-12-18，Unreleased）：** 本机安装并运行的宿主已升级至 **0.3.0-rc.3**，目标兼容基线为 `VERIFIED_AGAINST = 0.3.0-rc.3`（历史实测到 rc.2）。t5 收尾时工具常量仍为 rc.2、直跑 2/6 失败，那是历史快照；t6 已同步 `MUST_SUPPORT` / `VERIFIED_AGAINST` 并处理后旧 os fixture，t8 最终集成重跑 `node tools/compat-check.mjs` 得 `ok - 6 compat checks`（输出 `installed 0.3.0-rc.3`）。本轮扩展已提交并推送分支 `feat/cross-platform-macos-linux`（未合并、未发布；版本已在 0.9.2 发布候选中升到 `0.9.2`）；GitHub Actions run `50218247700`（commit `a8b7bd0`）8/8 jobs 通过。这是本机运行时/兼容探测门禁与纯 Node CI 自动套件，不是旧宿主或真实安装态新平台验收；历史复核保留，本轮记录见 §八与 [跨平台验收记录](acceptance-cross-platform.md)。
> 主题：版本升级不再按版本号拒绝，改由运行时探测说话。面向两类读者：升级前想知道「会不会坏」的安装者，以及要改动本插件的维护者。

---

## 一、一句话结论

插件声明 `engines.dsh: ">=0.2.0-rc.1"` —— **只有下限，没有上限**。

对既有 Windows 安装，同一份源码兼容 0.2.x 与 0.3.x 的必需宿主接口；未来版本仍由 `lib/host-compat.js` 逐个接口探测，缺哪个就报告哪个。`engines.dsh` 范围不等于所有组合的验收声明：**0.2.x 兼容只承诺既有 Win32 路径与 core，未在 0.2.x 上运行本轮 POSIX 实现；macOS/Linux 目标由纯函数、注入/假宿主、本机 Windows 门禁及 GitHub Actions 真实 Linux/macOS runner 的纯 Node 套件覆盖（原生 POSIX 分支在 Windows 本机显式跳过，CI run 50218247700 已执行通过），尚无真实安装态宿主验收**。`desktopFiles` 是可选能力，缺席时读取、统计、预览仍可用，原生动作按能力降级；当前安装态、工具常量与实跑证据均为 **0.3.0-rc.3 / 6 项 compat checks**，历史两版实际复核仍保留，t8 最终本地证据见 §八与验收记录。
---

## 二、2026-12-14 升级时到底发生了什么

### 2.1 症状：插件整个消失

升级后访问 `/doc-ledger/api/config` 返回 **404**（不是 500，不是 401）。
404 来自宿主：它**没有挂载**本插件的行，而不是插件报错。

### 2.2 原因（唯一原因）：版本范围的上限

本插件当时声明：

```json
{ "engines": { "dsh": ">=0.2.0-rc.1 <0.3.0-0" } }
```

宿主在装载前用 `semver.satisfies(runtime, range, { includePrerelease: true })` 判定，
`0.3.0-rc.1` 落在上限之外 ⇒ **整个 bundle 被跳过**，插件一行代码都没跑。

这是 `dsh.bundle` 形态的插件，所以宿主走「跳过 bundle」而不是「禁用行」，启动时打印：

```
dsh: skipping profile bundle "dsh-doc-ledger": <原因>
```

`dsh.compatibility.dsh` 写的是同一个范围。宿主判定只读 `engines.dsh`，
但两处都留在仓库里就会再次分叉（本仓反复出现的「同一事实多份拷贝」）。

### 2.3 更正：路由准入**不是**这次的原因，也不是「未文档化」

第一版清理（0.8.3 之后的那次改动）把原因写成了「0.3.0 引入了未文档化的
`webServer` 默认认证，所以插件被 401 挡住」。这个说法两处都不对，记录如下以免后人再被误导：

| 说法 | 事实 | 证据 |
|---|---|---|
| 这条变更「不在升级指南里」 | 指南里有：`docs/upgrade-guide/v0.2.2-rc.2/connection-page-peer`，标题就是「Token Provider 与路由准入迁移」，写明注册新增 `auth: anonymous \| required \| deny`、默认 `required` | `app.asar` 内 `@deepseek-ai/dsh/docs/upgrade-guide/` |
| 「0.3.0 才引入」 | 上一代宿主 `@deepseek-ai/dsh-host-webserver`（0.2.2-rc.5）里**完全没有** `auth` 这套机制；0.3.0-rc.1 才有 `authorize()` / `authPolicy()` / `webserver/authorize` waterfall。变更落在这一代没错，但它**不是**插件消失的原因 | 两个版本的 `dsh-host-webserver/lib/index.js` 对照 |
| 「所以插件被 401 挡住」 | 不是。插件当时是 404 —— 它根本没被挂载。桌面端的转发请求带着 `Cookie: dsh-desktop-session=<secret>`（`lib/main.js` 的 `forwardWebRequest` 先删掉原 cookie 再写入这一个），本来就能通过宿主认证 | 启动日志与 `/api/config` 的 404 |

**结论**：这次升级需要修的只有一处 —— 版本上限。路由准入是顺手做的加固，不是修复。

### 2.4 第一版加固引入的漏洞（已修）

第一版给出的准入策略是「看到像宿主凭据的 cookie 名字就返回 `anonymous`」：

```js
if (/\bdsh-desktop-session=/.test(cookie)) return "anonymous";
if (/\bdsh-auth-[^=]+=/.test(cookie)) return "anonymous";
```

这**不是适配，是绕过**：cookie 由客户端提供，而这段只校验名字、不校验内容，
所以任何本机进程发 `Cookie: dsh-auth-x=1` 就能跳过 `authentication.authenticate()`，
直接够到 `/api/open`（启动程序）与 `/api/file`（读文件内容）；而插件自己的 `originProblem()`
对「什么来源头都没带」的请求是放行的 —— 正是 `curl` 的形状。

现在的做法是**声明最严格的策略** `ROUTE_AUTH = "required"`（`lib/request-security.js`）：
准入交给宿主（`client-connection` 的 `webserver/authorize` 监听器先查可信 Host/Origin，
再调 `authentication.authenticate()`），插件只保留 handler 内那层 origin 围栏。
桌面端不受影响：它的转发 cookie 是宿主自己签发并识别的，`required` 能正常认证通过。

---

## 三、为什么不封顶，以及怎么保证「真的不能用了才提示」

版本号是「我调用的那些接口还在不在」的**代理指标**，而它两个方向都会错：

- 新版宿主**接口一个没动**，插件却被整包拒绝（0.3.0 当天就是这样）；
- 同版本宿主**改了契约**，插件被放进来，然后在运行时静默降级。

所以判据换成真实的：**探测这次真的要用的那几个接口**。

### 3.1 `lib/host-compat.js`：接口清单只有一份

`HOST_SURFACES` 声明本插件调用过的每一个宿主接口（`webServer.register`、
`sessionQuery.listSessions` / `readSession` / `readTitleSnapshots`、`ctx.effect`），每条带
`fatal` 与一句人话说明；探测读的就是**同一对适配器**（`hostWebServer()` / `hostSessions()`），
所以「声明」与「实际调用」不可能分叉。`probeHostCompatibility(ctx)` 逐个用真实查表探测，给出三态结论：

| verdict | 含义 | 面板表现 |
|---|---|---|
| `ok` | 声明的接口全部在 | 正常 |
| `degraded` | 缺非必需接口（如标题快照） | 能用，横幅说明缺什么、影响什么 |
| `incompatible` | 缺必需接口（如 `webServer.register`） | 面板不可用，日志与 `/api/config` 都写明缺哪一个 |

探测**不读版本号、不 import 宿主包**，因此不可能谎报能力。

### 3.2 适配器：宿主调用只从这里出去

`hostSessions(ctx)` / `hostWebServer(ctx)` 是其余代码唯一能碰到这两个服务的入口：

- 在位的接口原样转发（`query.listSessions()` → `hostSessions(ctx).listSessions()`）；
- 缺失的接口**抛出点名该接口的错误**（`dsh-doc-ledger: 宿主没有 sessionQuery.readSession`），
  而不是静默返回空数组 —— 空数组会被读成「这个会话没有文档」，是这里唯一不能给的答案；
- 调用方本来就有失败落点：`replay()` 的异常进 `warnings[]`、`fetchTitles()` 自己兜底、
  `/api/all` 回 500，所以「缺接口」是一条可见的降级，不是崩溃。

`compat-check` 有两条源码断言钉住这件事：`index.js` 里不得再出现 `ctx.get("sessionQuery")`
或 `ctx.get("webServer")`。

客户端侧是同一个办法：`src/client/50-host.js` 的 `CLIENT_SURFACES` 一张表列出宿主客户端服务，
可选（`sidebarRight` / `uiWorkspace`）与必需（`locale` / `sidebarRightTabs` / `slots`）都在里面，
`hostPreviewReady()` / `canJumpToSession()` 与降级横幅都读它，横幅不再各自写 `=== false` 判断。
新增一项服务只改这一处，横幅行来自可选条目的 `label()`（字面 `t()` 调用点，所以 i18n 的死 key
检查仍然有效）。

**必需服务不再是硬依赖**：`exports.inject` 为空数组，每项能力经 `ctx.inject([...])` 接线。宿主缺
`slots` / `sidebarRightTabs` / `locale` 时，插件**照常挂载**、只少那一项能力；`apply()` 写出
`client-services-pending:<尚未就绪的 id>`，每个能力真正接上时再写 `client-service-ready:<id>`。
以前的写法会让 fiber 一直 pending（没有页签、没有面板、日志里也没有原因）。

**服务可能晚到，探测必须实时（2026-12-15 修正）**：DSH 的客户端条目是**并发激活**的，
`dsh.client.inject` 只是加载/预取提示，不保证 apply 顺序（宿主 `dsh-client-modules/src/client/manifest.ts`：
“Cordis activation order is unrelated and remains owned by fiber service waiting”）。冷启动时
`locale` / `slots` / `sidebarRightTabs` / `sidebarRight` 可能在 `apply()` 之后 1–3 ms 才就绪。
因此 `CLIENT_SURFACES` 的可选探测与 `hostPreviewReady()` / `hostPreviewOpen()` / `jumpToSession()`
**每次调用都从 `hostCtx` 现查**（`hostService(hostCtx, ...)`），不缓存服务引用；
`sidebarRight` 的就绪另经 `ctx.inject(["sidebarRight"])` 记日志，但能力不依赖它才可用。
`compat-check` 直接求值构建产物来钉住这一点：缺全部必需服务时 `apply()` 不得抛错、不得注册插槽；
服务在 apply 之后才提供时，各 inject 回调必须补注册页签与插槽。

### 3.3 自适配注册：一个字段不该让插件消失

`registerRouteCompat()` 先带 `auth` 注册；若宿主改为**校验**路由对象（而不是像 0.3.x 那样忽略未知键）
而抛错，就退回不带 `auth` 的注册并**把宿主的原始原因写进日志与 `/api/config`**。
这样「新增可选字段」永远只是降级，不会变成启动失败。

### 3.4 面板与日志都会说话

- 启动时若 verdict 不是 `ok`，`ctx.logger.warn` 打一行，点到具体接口；
- `/api/config` 新增：`host.verdict`、`host.surfaces`（逐接口布尔）、`host.admission`
  （宿主是否懂 `auth`、是否有 `connection` 服务）、`routeAuth`、`routeAdaptation`；
- 缺失项同时以 `degraded: [{code:"host.<接口>", detail}]` 下发，客户端横幅本来就会渲染未知 code 的
  `detail` —— 所以新增一个宿主接口**不需要改客户端**。

### 3.5 「等真的不能用了再提示」的实际行为

| 场景 | 结果 |
|---|---|
| 宿主 0.4 / 0.5 / 1.0，本插件用到的接口都在 | 正常加载运行，**不会**因为版本号被拒 |
| 宿主把 `webServer.register` 改名/移除 | 插件加载，`verdict=incompatible`，日志与面板都点名该接口，路由不注册 |
| 宿主删掉 `readTitleSnapshots` | `verdict=degraded`，台账照常，标题回退到首条提示词 |
| 宿主开始拒绝 `auth` 字段 | 自动退回不带 `auth` 的注册，`routeAdaptation` 记录原因 |
| 宿主把整个插件生态改成不兼容的新契约（真·不能用了） | 这就是唯一的「不能用了」：此时才由面板横幅与启动日志报出具体缺失项 |

---

## 四、其余宿主接口的核对结果（0.3.0-rc.1 / 0.3.0-rc.2）

2026-12-15 对 rc.1 → rc.2 做了逐包 diff（npm 包解包对照）：本插件用到的客户端/宿主包
**src 全部未变**（`dsh-client-ui-sidebar-right` / `dsh-client-locale` / `dsh-client-ui-slots` /
`dsh-client-ui-workspace` / `dsh-client-ui-renderer` / `dsh-client-shortcuts` / `dsh-host-webserver` /
`dsh-session-query` 等），rc.2 的实质变化只有 CUA（`dsh-web-app/cua.patch.yml`、slot 目录与文档）。
升级指南 `v0.3.0-rc.1` 仅 `cua-bundle-retired`、`v0.3.0-rc.2` 仅 `cua-native-cleanup`。
**结论：rc.2 不存在接口级不兼容。** 下面这张表两代都核对过：

| 宿主接口 | 0.3.0 现状 | 本插件用法 | 结论 |
|---|---|---|---|
| `ctx.sessionQuery.listSessions(signal)` | 存在，签名不变 | 列举会话 | ✅ |
| `ctx.sessionQuery.readSession(id)` | 存在，签名不变 | 读单个会话日志 | ✅ |
| `ctx.sessionQuery.readTitleSnapshots(ids, signal)` | 存在，签名不变 | 读标题快照 | ✅ |
| `ctx.sessionQuery.inspectSession(...)` | **已移除**（v0.2.2-rc.5 指南条目） | **本插件从未使用** | ✅ 不受影响 |
| `ctx.webServer.register({...})` | 契约不变，新增 `auth` 字段 | 注册路由 | ✅ |
| 前缀路由匹配 | 不变（`pathname === prefix` 或 `startsWith(prefix + "/")`，最长前缀优先） | 路由前缀 | ✅ |
| `handler(req, res)` | 扩展为 `(req, res, peer)` | 只取前两个参数 | ✅ |
| `ctx.effect` | 不变 | 注册/释放路由 | ✅ |
| `window.__ModuleLoader__.load`（客户端） | 不变 | 客户端插件入口 | ✅ |
| `ctx.locale.bind(NS)` / `locale/change` | 不变 | 国际化 | ✅ |
| `theme/change` | 不变 | 主题跟随 | ✅ |

---

## 五、门禁怎么守住这条策略

### 5.1 `tools/compat-check.mjs`（6 条）

| 断言 | 拦什么 |
|---|---|
| `engines.dsh` 存在且是字符串 | 空范围会拒绝所有版本；缺失会让宿主改用 peerDependencies 判定 |
| 覆盖所有必须支持的版本 | `0.2.0-rc.1` / `0.2.2-rc.5` / `0.2.3-alpha.4` / `0.3.0-rc.1` / `0.3.0-rc.2` 缺一即红；本机运行版本未列入或与 `VERIFIED_AGAINST` 不一致也红（CI 无安装则跳过） |
| **不封顶** | 任意未来版本（`0.3.0` / `0.4.0-rc.1` / `1.0.0` / `2.7.3`）都必须被接受 —— 封顶会在升级当天让插件整包消失 |
| 两处声明一致 | `engines.dsh` 与 `dsh.compatibility.dsh` 分叉 |
| 活跃文档不得声明旧范围 | 历史上写过的两个范围（含 `<0.3.0-0`）不得再出现在活跃文档里；README×2 与本文必须写明 `VERIFIED_AGAINST` |
| 运行时探测与自适配 | 健康 / 0.2.x 形态 / 缺接口三种假宿主给出正确 verdict；宿主拒绝 `auth` 时退回并带回原始原因；客户端服务晚到（apply 后 1–3 ms）时 inject 回调补注册、可选探测实时读 |

> **semver 判定来源**：门禁自带一个无依赖的最小比较器（`>=` / `<=` / `>` / `<` / `=` / `||` 与预发布优先级），
> 所以 CI（不装依赖、无 DSH 安装目录）也能跑；宿主自己的 semver 可解析时，门禁会再按宿主那份判一次，
> 两份结论不一致即判红 —— 本地比较器不会悄悄偏离运行时。

### 5.2 `tools/route-check.mjs`（61 条里的 2 条）

| 断言 | 内容 |
|---|---|
| 声明的是宿主认证 | `ROUTE_AUTH === "required"`，且不得是 `anonymous` / `deny` |
| 注册处显式写 `auth` 且走兼容注册器 | 源码里必须有 `auth: ROUTE_AUTH` 与 `registerRouteCompat(`；**不得**再出现按 cookie 名字判断凭据的写法 |

---

## 六、给升级者的操作清单

1. **升级 DSH 之后先看启动输出**：`dsh: skipping profile bundle "<包名>": <原因>` 才是插件没加载；
   版本范围已经不会触发它了，出现说明是别的 manifest 问题。
2. **打开面板**：正常显示即 `ok`；出现横幅就是 `degraded`/`incompatible`，横幅文字直接说明缺哪个接口、影响什么。
   注意区分「尚未就绪」与「宿主没有」：冷启动日志里的 `client-services-pending` 是 apply 瞬间的快照，
   看随后是否出现 `client-service-ready:*` / `host-preview:yes`；横幅在面板渲染时按实时探测决定。
3. **命令行核对**：`curl http://127.0.0.1:<port>/doc-ledger/api/config`，看
   `data.host.verdict` 与 `data.host.surfaces` —— 这是插件对「宿主还能不能被我调用」的唯一声明。
4. **不要用版本豁免代替修复**：`dsh plugin allow-version` 只对「版本号被拒」有意义，
   而现在本插件不设上限，不会走到那一步。
5. 若真的出现 `incompatible`：说明宿主去掉了本插件必需的接口，此时需要的是改插件（或降低 DSH 版本），
   而不是放宽任何版本范围。
6. **冷启动复验**：完全退出 DSH 再启动（不是只刷新页面 / 热重载），打开面板确认没有降级横幅、点文件走宿主预览；
   本地 `npm.cmd run check:ui` 的 `?capability=late` 契约用假宿主复现同样的「服务晚到」时序。

---

## 七、2026-12-15 复核：DSH 0.3.0-rc.2 与 0.9.0 冷启动竞态

> 本节复核所涉修复已随 **0.9.1**（2026-12-15）发布。

升级到 **0.3.0-rc.2** 后，面板出现一条横幅：
「缺什么：宿主没有 openResource……升级到兼容区间的 DSH」。排查结论：

1. **不是 rc.2 弄坏的**。升级指南只有 CUA 两条；20+ 个相关包 rc.1→rc.2 的 src 几乎全同（见 §四）。
2. **同一症状在 rc.1 上已经存在**：2026-12-15 10:05:53（当时 app.asar 尚未被 rc.2 替换）的客户端日志已经是
   `client-services-missing:locale,sidebarRightTabs,slots` + `host-preview:no`（修复后对应 `client-services-pending`）；
   12-14 17:39 的 `none/yes` 是已启动实例的热重载（服务已在位）。三次冷启动（10:05 rc.1、11:28 rc.2、16:24 rc.2）
   全部复现，随后 1–3 ms 内 `tab-ok`、`session-nav:yes` 补齐 —— 台账主体一直是好的。
3. **根因是 0.9.0 引入的时序假设**：0.8.3 的 `exports.inject` 含 `sidebarRight`，apply 会等它；
   0.9.0 把 `exports.inject` 改成 `[]` 后，其余能力都挪进了 `ctx.inject`，唯独
   `130-apply.js` 顶层仍执行一次 `hostSidebar = hostService(ctx, "sidebarRight")`，且
   `CLIENT_SURFACES.sidebarRight.available` 读这份缓存。冷启动时 apply 早于 `sidebarRight` 就绪，缓存为 null
   后永不重取 ⇒ `hostPreviewReady()` 恒 false、按钮/菜单入口消失、点行回落到内嵌弹窗，并误报横幅。
   同时快捷键 `run` 里的 `scoped.sidebarRight.openTab` 属于未 inject 的属性读取，Cordis 会抛
   `cannot get property "sidebarRight" without inject`（独立 Cordis 4.2.0 复现）。
4. **修复**：删掉两份缓存，可选探测与 `hostPreviewOpen()`/`jumpToSession()` 实时读 `hostService(hostCtx, ...)`；
   快捷键改用 `hostService(hostCtx, "sidebarRight")` 并 try/catch 上报；日志改为 pending/ready；
   `sidebarRight` 另经 `ctx.inject` 记到达。`compat-check` 增加「服务晚到」行为用例、源码断言与
   `MUST_SUPPORT`/`VERIFIED_AGAINST` 运行版本门禁；`check:ui` 增加 `?capability=late` 冷启动契约。
5. **为什么之前全绿仍漏掉**：客户端行为用例的假 ctx 一次性给全服务；harness 的 `ctx.inject` 同步回调、
   服务全在 apply 前就位，只测了「服务不存在」没测「服务晚到」；0.9.0 的实机验收是热状态。`

---

## 八、2026-12-17 兼容基线更新：DSH 0.3.0-rc.3

> 本节是 0.9.2 发布候选的补充，不更改上文 0.2/0.3 历史复核，也不表示新版本已发布。

1. 本机安装并运行的 DSH 由 0.3.0-rc.2 升到 **0.3.0-rc.3**；t5 实测了该安装态，当时 `node tools/compat-check.mjs` 仍为 **2/6 失败**（常量仍是 rc.2、README 的运行时门禁期待 rc.2），这是历史快照。t6 已同步 `MUST_SUPPORT` / `VERIFIED_AGAINST = 0.3.0-rc.3` 并处理旧 os fixture；t8 最终集成重跑得 `ok - 6 compat checks`（`installed 0.3.0-rc.3`），程序实际对照本机安装版本。这条是安装态运行时门禁，不是对新平台或旧宿主的真机替代。
2. t2/t3/t4 的实现报告列出三方言纯函数/注入 fixture、服务委托和客户端能力门控，后经 t7 首轮 FAIL、t10–t15 修复及第二次独立只读复验 PASS；t6/t8 已把自动测试与本地集成结果同步到验收记录。Windows 本机最终 `npm.cmd test` 为 exit 0，22 支声明计数合计 433 项，其中 432 项实际通过（含 20 项 docs-consistency）、1 项原生 POSIX 显式跳过；`check:client`、`pack:smoke`、`acceptance:auto` 与真实 Edge 驱动的 `check:ui` 也通过。随后 GitHub Actions run `50218247700`（commit `a8b7bd0`）8/8 jobs 通过：Linux x64/arm64 与 macOS arm64 的纯 Node 套件执行全部 11 项 route-platform checks（含 native realpath 修复后的原生 POSIX 回归），Windows 两腿保留硬 UI 门禁；该 CI 不安装真实 DSH 宿主，跳过/纯 Node 绿灯仍不算真实安装态验收。
3. **未对 rc.3 逐包 diff/源码复核**，不声称已解释 rc.2→rc.3 每个变化；也不把旧 rc.1/rc.2 的源码比对移花接木为 rc.3 已审。宿主版本仍不设上限，运行时能力探测优先。
4. **未做真实安装态 macOS Apple Silicon、Linux x64/arm64 宿主验收**，未验证真实 Finder/宿主应用、Linux headless/桌面环境、真实 APFS 路径、SSH 隧道浏览器端到端。GitHub Actions run `50218247700` 已在真实 Linux x64/arm64 与 macOS arm64 runner 通过纯 Node 套件及原生 POSIX 分支（含 `fs.realpathSync.native` 修复），但 CI 不安装/不运行真实 DSH 宿主，不能替代安装态验收。
5. 本轮实现当时不升版本；0.9.2 发布候选随后把 `package.json` 从 `0.9.1` 升到 `0.9.2`，不发布、不合并，改动已提交并推送分支 `feat/cross-platform-macos-linux`。0.9.1 的已发布说明和历史验收记录保持原样。
