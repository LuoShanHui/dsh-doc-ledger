# DSH 兼容性说明

> 记录 2026-12-14 宿主从 **0.2.2-rc.5 升级到 0.3.0-rc.1** 时本插件发生的事，
> 以及此后「版本升级不再按版本号拒绝、改由运行时探测说话」的做法。
> 面向两类读者：升级前想知道「会不会坏」的安装者，以及要改动本插件的维护者。

---

## 一、一句话结论

插件声明 `engines.dsh: ">=0.2.0-rc.1"` —— **只有下限，没有上限**。
同一份源码在 0.2.x 与 0.3.x 上都工作；未来任何版本都不会因为版本号被整包拒绝。
能不能用的真实判据由 `lib/host-compat.js` 在宿主里逐个接口探测，缺哪个就说哪个。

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
`slots` / `sidebarRightTabs` / `locale` 时，插件**照常挂载**、只少那一项能力，并在客户端诊断日志
里写明 `client-services-missing:<ids>`；以前的写法会让 fiber 一直 pending（没有页签、没有面板、
日志里也没有原因）。`compat-check` 直接求值构建产物来钉住这一点：缺全部必需服务时 `apply()` 不
得抛错、不得注册插槽。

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

## 四、其余宿主接口的核对结果（0.3.0-rc.1）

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
| 覆盖所有必须支持的版本 | `0.2.0-rc.1` / `0.2.2-rc.5` / `0.2.3-alpha.4` / `0.3.0-rc.1` 缺一即红 |
| **不封顶** | 任意未来版本（`0.3.0` / `0.4.0-rc.1` / `1.0.0` / `2.7.3`）都必须被接受 —— 封顶会在升级当天让插件整包消失 |
| 两处声明一致 | `engines.dsh` 与 `dsh.compatibility.dsh` 分叉 |
| 活跃文档不得声明旧范围 | 历史上写过的两个范围（含 `<0.3.0-0`）不得再出现在活跃文档里 |
| 运行时探测与自适配 | 健康 / 0.2.x 形态 / 缺接口三种假宿主给出正确 verdict；宿主拒绝 `auth` 时退回并带回原始原因 |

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
3. **命令行核对**：`curl http://127.0.0.1:<port>/doc-ledger/api/config`，看
   `data.host.verdict` 与 `data.host.surfaces` —— 这是插件对「宿主还能不能被我调用」的唯一声明。
4. **不要用版本豁免代替修复**：`dsh plugin allow-version` 只对「版本号被拒」有意义，
   而现在本插件不设上限，不会走到那一步。
5. 若真的出现 `incompatible`：说明宿主去掉了本插件必需的接口，此时需要的是改插件（或降低 DSH 版本），
   而不是放宽任何版本范围。
