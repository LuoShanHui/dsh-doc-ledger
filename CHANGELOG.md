# Changelog

本项目的版本记录，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。发布时同步 GitHub Releases。

## [0.9.3] - 2026-12-18 已发布（released）

> **状态：已发布（released）。** 2026-12-18 发布到 GitHub 与 npm，详见 `docs/release-v0.9.3.md`。0.9.3 是 0.9.2 的文档口径修复版：跨平台功能代码与 0.9.2 完全一致，只修正 0.9.2 发布包内 README / CHANGELOG 仍写「未发布」的问题。

### Fixed

- **发布包内 README / CHANGELOG 仍写「0.9.2 尚未发布」**：`dsh-doc-ledger@0.9.2` 于 2026-12-18 发布到 npm（`latest = 0.9.2`，gitHead `3c0e84599500df1d8c2100bd327aa24f890dd71a`），但该 tarball 的 README 是发布候选口径，npm registry 的 `readme` 字段因此被判 stale（`tools/release-gate.mjs` 的「npm 当前版本 README 仍不是当前发布口径」）。npm 元数据不能原地修改，按门禁指引前滚发布补丁版 `0.9.3`：文档切到 released 终态，registry 条目追加 0.9.2 与 0.9.3 的真实 commit/时间戳。
- **门禁与测试随版本口径更新**：`tools/docs-consistency-check.mjs` 的跨平台一致性断言改为「实验性 + 三平台目标支持 + Windows x64 保留」，不再要求活跃文档自称 Unreleased（历史版本段落仍保留当时口径）；`release-notes-check` 现覆盖 13 个版本、53 项；`npm test` 合计 **441 项 / 22 支**（Windows 本机实际通过 440 项，1 项原生 POSIX 显式跳过）。

### Changed

- 版本 `0.9.2` → `0.9.3`；新增 `docs/release-v0.9.3.md` / `.en.md` 与 `docs/acceptance-0.9.3.md`。
- 0.9.2 的改动内容（跨平台扩展、POSIX 能力委托与降级、路径方言与 realpath 授权、缓存 v6、门禁与真机 CI 证据）见下方 0.9.2 段与 `docs/release-v0.9.2.md`。

## [0.9.2] - 2026-12-18 已发布（released）

> **状态：已发布（released）。** 2026-12-18 发布到 npm（`dsh-doc-ledger@0.9.2`，`latest = 0.9.2`，gitHead `3c0e84599500df1d8c2100bd327aa24f890dd71a`；本机 `v0.9.2` tag 指向同一提交）。本段保留 0.9.2 候选时的改动清单与当时（未发布口径下）的验证记录；其中「尚未发布 / 未发布」等表述是候选时的历史状态，0.9.2 的最终文档口径与发布收尾见 0.9.3 与 `docs/acceptance-0.9.2.md`。

### Added

- **跨平台实现目标：** 保留 Windows x64 Desktop，新增 macOS Apple Silicon Desktop 与 Linux x64/arm64 的 Web/CLI。`package.json` 的 `os` 与 `dsh.bundle.platforms` 仅列 `win32`/`darwin`/`linux`；未知平台 fail-fast；macOS Intel、Windows ARM64、Linux 桌面 GUI、鸿蒙不在正式支持清单。
- **POSIX 能力委托与降级：** `desktopFiles` 为可选宿主服务，存在时委托打开、reveal 与打开方式并读取宿主应用图标；macOS/Linux 无 choose 系统对话框（501），无真实按扩展名文件图标，POSIX 静态 `/icon`、`/fileicon` 恒 204 no-store。缺失/不可用的宿主服务返回只读降级 backend `none`，不伪造原生能力。实际能力由 `/api/config` 的 runtime/capabilities/desktop/degraded 与客户端门控决定；Win32 既有 registry/explorer/Shell fallback 保留且只在 win32 使用。
- **路径身份、数据与运行时：** win32/darwin/linux 方言；POSIX file:// 与相对路径/.. 归一、允许列表与 realpath 校验（授权用内核语义的 `fs.realpathSync.native`；Node 的 JS `realpathSync` 会预折叠 `..`，与内核打开不一致，不用于授权）；macOS 按默认大小写不敏感 APFS（大小写折叠 + Unicode 规范化，大小写敏感卷非目标），Linux 区分大小写，Windows 保持既有身份；会话记录头在缓存命中之外也保持正确；遵循非空 DSH_HOME；exists 缓存 v6 按方言/身份隔离，旧用户数据兼容。
- **客户端与文档：** 菜单/图标/预览动作按运行时能力门控；应用图标使用宿主图像或 Tier C 绘制/隐藏；新增跨平台 i18n 文案。更新双语 README、兼容性说明、市场本地候选与路线图现行数字，新增跨平台契约与最终验收记录。

### Compatibility / Verification

- **保持 DSH 0.2.x 兼容路径与既有安全边界：** Linux 仅本机回环或用户 SSH 隧道，不新增 trusted-host 或远程浏览器放行。安装态运行时基线文档更新到本机运行的 DSH `0.3.0-rc.3`，保留 rc.1/rc.2 历史；`desktopFiles` 不成为必需依赖。
- **独立复验、修复归档与最终本地回归：** t7 独立只读审查首轮为 **FAIL / needs_revision**；R3 恢复 win32 扩展名旧语义并同步客户端，R4 报告复用 `dshHome()`，R1/R2/R5/R9 补正及扩展 POSIX/CI 验证，R6 修正授权注释，R7/R8 同步文档。修复后 reviewer 对 t7 的第二次独立只读复验为 **PASS**：R1–R9 全部关闭，无未解决 blocker/high，新增 findings 0。t8 最终集成在 Windows 本机 Node v24.22.1 重跑：`npm.cmd test` exit 0（t8 当时），22 支声明合计 433 项 = 412 项实际通过 + 1 项 native POSIX 显式跳过 + 20 项 docs-consistency 检查，即当时本机实际 432 项通过、1 项跳过，**不是 433 项全部执行通过**；`route-platform-check` 当时输出 10 executed、1 skipped。0.9.2 发布候选新增 release notes 与验收清单后，当前门禁总数为 **437 项 / 22 支**（含 release-notes 45 → 49 与 docs-consistency 20，本机实跑通过 436 项、1 项原生 POSIX 显式跳过），见 `docs/release-v0.9.2.md` 与 `docs/acceptance-0.9.2.md`。`npm.cmd run check`、`check:client`（302942 字节/24 分片）、`check:docs`（20 项）、`pack:smoke`、`acceptance:auto`（A 层 19 项）与 `check:ui`（真实 Edge，23 条无头契约）均 exit 0；`git diff --check` exit 0。
- **GitHub Actions 真机实跑与 native realpath 修复（2026-12-18）：** 首轮真机 CI 暴露 Node JS `fs.realpathSync` 会先按词法折叠 symlink 后的 `..`，授权结果与内核打开路径不一致；commit `345e9c6` 将 POSIX 授权和测试期望改用 `fs.realpathSync.native`，commit `a8b7bd0` 同步行数文档。GitHub Actions run `50218247700`（commit `a8b7bd0`）**8/8 jobs 全通过**：Windows x64（Node 22/24，保留 `DOC_LEDGER_REQUIRE_UI=1` 真实浏览器硬门禁）、Linux x64（`ubuntu-latest`）、Linux arm64（`ubuntu-24.04-arm`）与 macOS Apple Silicon（`macos-15`）各 Node 22/24。记录显示 Linux x64/arm64 与 macOS arm64 均实际执行全部 11 项 route-platform checks（含原生 POSIX symlink+`..`/allowlist/realpath 回归）；Linux arm64 无 Chrome/Edge 时无头 UI 显式跳过，Linux x64 与 macOS arm64 通过 23 条无头 UI 契约。Linux x64/arm64 与 macOS runner 虽为真实主机，但 CI 只跑纯 Node 自动套件，不安装/不运行真实 DSH 宿主。
- **尚未声明验收的范围：** 真实安装态 macOS Apple Silicon/Linux 宿主桌面、Finder/宿主应用枚举与图标/取消/通知、默认 APFS 真卷等价、SSH 隧道端到端、旧 DSH 0.2.x 宿主回归均未完成；只读/fake-host 测试、Windows 本机浏览器回归、纯 Node CI 绿灯与文档通过均不等于真实安装态宿主验收。具体证据与剩余项见 `docs/acceptance-cross-platform.md`、`docs/review-status.md` 与 `docs/cross-platform-contract.md` §14。


### Release candidate（当时记录）

- **版本与文档（2026-12-18，候选时）：** `package.json` 从 `0.9.1` 升到 **`0.9.2`**；新增中英 release notes（`docs/release-v0.9.2.md` / `docs/release-v0.9.2.en.md`）与验收清单（`docs/acceptance-0.9.2.md`），README×2、SECURITY、市场候选与 review-status 切换到 0.9.2 未发布口径。本机 Windows（Node v24.22.1，DSH `0.3.0-rc.3`）已安装并实跑 0.9.2 修改版：文档台账面板打开、当前会话/全部会话切换、刷新与缓存 v6（`dialect: win32`）重建均正常。tag、npm publish 与 GitHub Release 尚未执行。

## [0.9.1] - 2026-12-15 已发布（released）

> **状态：已发布（released）。** 2026-12-15 发布到 GitHub 与 npm，详见 `docs/release-v0.9.1.md`。

### Fixed

- **DSH 0.3.0-rc.2 冷启动误报「宿主没有 openResource…」并把预览降级为插件内弹窗**。
  0.9.0 把 `exports.inject` 改为空数组后，`sidebarRight` 等服务在 apply 之后才到达；旧代码在 apply 时
  `hostService(ctx, "sidebarRight")` 缓存一次，晚到后就永久为 `null`，`hostPreviewReady()` 恒为 false。
  现删除 `hostSidebar` / `workspaceNav` 缓存，可选探测、`hostPreviewOpen()`、`jumpToSession()` 每次从 `hostCtx`
  现查；`host-preview` 改为 apply 时探测 + `ctx.inject(["sidebarRight"])` 到达补记；诊断由
  `client-services-missing` 改为 `client-services-pending` / `client-service-ready:<id>`。
- **快捷键命令读取未 inject 的 `sidebarRight`**。`run` 直接读 `scoped.sidebarRight.openTab`，在 Cordis 4.2 上抛
  `cannot get property "sidebarRight" without inject`；改为 `hostService(hostCtx, "sidebarRight")` 并捕获上报。
- **Agent Teams 子代理会话标题回落为裸 sessionId**。新子代理首条消息来源是 `agent-message`，DSH 标题服务只给
  `source.kind = "user"` 的会话写 `session/title`，`readTitleSnapshots()` 返回空；现由 `lib/ledger.js` 捕获
  `subagent/descriptor` 的 `label`，`displayTitleOf()` 按「DSH 标题 > descriptor label > sessionId」选取，
  `index.js` 用于 `/api/all` 与磁盘缓存。本机 59 个子代理会话核验 59/59 有标题。

### Added

- **`tools/compat-check.mjs` 增补冷启动与服务晚到契约**：延迟服务行为用例（页签 / 插槽 / 快捷键）、
  源码断言（禁止缓存 `hostSidebar` / `workspaceNav` 与 `scoped.sidebarRight.`）、`MUST_SUPPORT` /
  `VERIFIED_AGAINST` 升到 `0.3.0-rc.2`、本机安装版本与 `VERIFIED_AGAINST` 不一致即红、文档必须写明已验证版本。
- **`tools/harness/index.html` 新增 `?capability=late` 冷启动模式**；`tools/harness/headless-check.mjs`
  新增第 23 条契约「服务晚到：不误报降级，点行仍走宿主预览」。
- **`tools/ledger-scan-check.mjs` 新增子代理标题回归**（引擎断言 21 → 22）；新增
  `docs/release-v0.9.1.md` / `.en.md` 与 `docs/acceptance-0.9.1.md`。

### Changed

- **DSH 0.3.0-rc.2 复核结论**：rc.2 未改到本插件使用的接口（逐包 diff 仅 CUA 相关）；`docs/compatibility-0.3.0.md`
  新增 §七记录根因、修复与复验。`engines.dsh` 仍为只留下限 `>=0.2.0-rc.1`。
- **门禁总数**：397 → 402（含 0.9.1 release notes 的 release-notes 一致性 41 → 45）；README × 2 的逐支拆分、
  验收清单与 `review-status` 同步；`index.js` 3,059 行、`apply()` 2,538 行（roadmap 同步）。

## [0.9.0] - 2026-12-14 已发布（released）

> **状态：已发布（released）。** 2026-12-14 发布到 GitHub 与 npm，详见 `docs/release-v0.9.0.md`。

### Fixed

- **DSH 0.3.0 兼容性：宿主升级后插件整体不被加载（404）**。
  `engines.dsh` 与 `dsh.compatibility.dsh` 的上限 `<0.3.0-0` 把新的运行时排除在外，
  宿主在装载前判定不通过 ⇒ **整个 bundle 被跳过**（不是单行被禁用），插件一行代码都没跑。
  这是那次升级的**唯一**原因。完整分析见 [`docs/compatibility-0.3.0.md`](docs/compatibility-0.3.0.md)。
- **更正上一版说明里的两处错误**：路由准入**不是**这次的原因（插件当时是 404，不是 401），
  也不是「未见于升级指南」—— 指南里有 `v0.2.2-rc.2/connection-page-peer`（「Token Provider 与路由准入迁移」）。
  上一代 `dsh-host-webserver`（0.2.2-rc.5）里没有 `auth` 机制，0.3.0-rc.1 才有；桌面转发的
  `Cookie: dsh-desktop-session=<secret>` 本来就能通过宿主认证。
- **修掉上一版准入策略里的凭据绕过**：`routeAuthPolicy` 只校验 cookie **名字**就返回 `anonymous`，
  而 cookie 由客户端提供、内容从不校验 ⇒ 任何本机进程发 `Cookie: dsh-auth-x=1` 即可跳过
  `authentication.authenticate()`，够到 `/api/open`（启动程序）与 `/api/file`（读文件）。
  现改为声明最严格的 `ROUTE_AUTH = "required"`（`lib/request-security.js`），准入交还宿主，
  插件只保留 handler 内的 origin 围栏。

### Added

- **`lib/host-compat.js`：宿主兼容探测层（升级不再靠版本号）**。
  `HOST_SURFACES` 声明本插件调用过的每个宿主接口（`webServer.register`、
  `sessionQuery.listSessions` / `readSession` / `readTitleSnapshots`、`ctx.effect`），
  `probeHostCompatibility()` 逐个真实查表探测并给出 `ok` / `degraded` / `incompatible`；
  缺项同时进入 `/api/config.degraded`（客户端横幅本来就会渲染未知 code 的 `detail`）与启动日志。
  `registerRouteCompat()` 先带 `auth` 注册，宿主若改为校验路由对象而抛错，就退回不带该字段的注册
  并记录宿主的原始原因 —— 一个可选字段不该让插件消失。
- **`/api/config` 新增字段**：`host.verdict`、`host.surfaces`（逐接口布尔）、`host.admission`
  （宿主是否懂 `auth`、是否有 `connection` 服务）、`routeAuth`、`routeAdaptation`。
- **宿主调用收敛进适配器**：`hostSessions()` / `hostWebServer()` 取代散落在 `index.js` 里的
  `ctx.get("sessionQuery")` / `ctx.get("webServer")`。缺失接口时方法抛出点名该接口的错误，
  而不是静默返回空台账（调用方本来就有失败落点：`warnings[]`、`fetchTitles()` 的兜底、`/api/all` 的 500）。
  `compat-check` 新增两条源码断言：`index.js` 不得再出现这两种直接访问。
- **客户端侧同样收口**：`src/client/50-host.js` 的 `CLIENT_SURFACES` 是宿主客户端服务的唯一清单 ——
  可选（`sidebarRight` / `uiWorkspace`）与必需（`locale` / `sidebarRightTabs` / `slots`）都在一张表里，
  `hostPreviewReady()` / `canJumpToSession()` 与降级横幅都读它；横幅不再各自写 `=== false` 判断。
  横幅行由可选条目的 `label()` 提供（字面 `t()` 调用点，i18n 门禁据此仍能查出死 key）。
- **缺服务不再导致整块不挂载**：`exports.inject` 从四个硬依赖改为**空数组**，每项能力经
  `ctx.inject([...])` 接线 —— 宿主缺 `slots` / `sidebarRightTabs` / `locale` 时，插件照常挂载、
  只少了那一项能力，并在客户端诊断日志里写明缺哪几项（`client-services-missing:`）。
  以前这种宿主会让 fiber 一直 pending：没有页签、没有面板、日志里也没有原因。
  `compat-check` 用真实求值钉住该行为：缺全部必需服务时 `apply()` 不得抛错、不得注册插槽；
  变异测试（把 `inject` 改回非空）会让门禁变红。
- **`tools/compat-check.mjs`（6 条断言）**：版本范围 + 运行时探测门禁。
  覆盖「`engines.dsh` 是字符串」「必须支持的四个版本都被包含」「**不封顶**（`0.3.0` / `0.4.0-rc.1` /
  `1.0.0` / `2.7.3` 都必须被接受）」「两处声明一致」「活跃文档不再声明历史范围」
  「三种假宿主的 verdict 正确 + 宿主拒绝 `auth` 时退回并带回原始原因」。
  门禁自带一个无依赖的最小 semver 比较器（CI 不装依赖，也没有 DSH 安装目录）；宿主自己的 semver
  可解析时会再用宿主那份判一次，两份不一致即判红 —— 本地比较器不能悄悄偏离运行时。
  动机：升级前 366 条断言里**没有一条读过 `engines.dsh`** —— 版本范围是 `package.json` 里的
  一个字符串，没有任何检查读它。
- **`tools/route-check.mjs` 的 2 条准入断言重写**：`ROUTE_AUTH === "required"`（不得是 `anonymous` / `deny`）；
  注册处必须有 `auth: ROUTE_AUTH` 且走 `registerRouteCompat(`，并且**不得**再出现按 cookie 名字判断凭据的写法。

### Changed

- **`engines.dsh` 改成只留下限 `>=0.2.0-rc.1`（取消上界）**。版本号是「我调用的接口还在不在」的
  代理指标，两个方向都会错：接口一个没动却被整包拒绝（0.3.0 当天就是这样），或者同版本改了契约被放进来再静默降级。
  判据改为运行时探测 —— 宿主真的去掉了必需接口时才报 `incompatible`，其余情况照常工作。
- 版本范围在 12 个文件里手写过同一个字符串（README × 2、市场条目、Issue 模板、harness、
  route-check）。本轮统一为 `>=0.2.0-rc.1`；**历史 release notes 与 CHANGELOG 的旧版本段按史实保留**。


## [0.8.3] - 2026-12-10 已发布（released）

> **状态：已发布（released）。** 2026-12-10 发布到 GitHub 与 npm，详见 release notes 与验收清单。

### Changed

- 发布门禁同时核对 tag、npm version、GitHub Release、npm README 和两版仓库 README；
  验收输出按 CHANGELOG 真实状态打印 `released` 或 `pending`。
- 客户端 `/api/all` 请求增加“最新请求胜出”的序号与 AbortController，旧响应不能覆盖新刷新。
- 后端拆出 runtime-config、request-security、path-policy、origin-sample 模块；
  `index.js` 由 3413 行降到约 3000 行。
- 标准 zstd 日志按 append frame 增量回放：实时会话只解压尾部新 frame，尾部损坏时自动全量回退。
- 程序扫描器识别字面量 shell 重定向与常见 PowerShell 写入，并排除 JS 比较 / 箭头函数误报。
- 无头 UI 回归覆盖 520 / 720 / 1280 视口、窄屏预览、减少动效和强制高对比度。
- 新增结构预算门禁，派生主文件行数、`useState` 数与 `apply()` 长度，替代失真的手写数字。
- 切出再切回文档台账时保留搜索、类型/视图筛选、卡片与分区展开、显示更多、当前行、滚动位置
  和 current/all 数据快照；回归采用后台静默刷新，交互状态按会话最多保留四份。

## [0.8.2] - 2026-12-09 已发布（released）

> **状态：已发布（released）。** 2026-12-09 打 `v0.8.2` tag 并发布到 npm（`latest = 0.8.2`）。
> 本版是 0.8.1 的修订发布：0.8.1 已于 2026-12-09 发布，
> 但随后发现两个只影响 CI 的问题并修复——Linux 上的平台依赖断言、以及 `color-mix()`
> 不受支持时焦点环被整条丢弃。为把 CI 修复与 `color-mix` 兜底一并交付，0.8.2 承接
> `v0.8.1..HEAD` 的提交重新发布；0.8.1 保持原样不撤回（其运行时行为对绝大多数用户无差异）。
>
> 承接内容：`v0.8.0..HEAD` 的十二个提交 —— 修复契约 v1.1、8 项交互优化、类型选择器、
> 发布包收敛（39 文件 / 1.7 MB）、预览证据 fail-closed、`color-mix` 焦点环兜底、CI 修复。
>
> 产物：39 文件 / 1.7 MB packed / 2.5 MB unpacked，shasum `75efa288500548740be07f0c65b011733f9446dc`。
> 验收：`npm run verify` 6 gate 全绿、`npm test` 345 项 / 15 支、`check:ui` 19 条、
> `route-check` 59 项、`npm run pack:smoke` 从真实 tarball 安装通过、CI 三个 job 全绿。

### Added

- **`/api/config` 的配置契约探测字段 `configContract`**：加载期定格三态字符串
  `"schemastery+standard"`（宿主导出了 `Schema.object` 且 `~standard` 已挂）/ `"standard"`
  （无 cordis，元数据兜底 + `~standard` validator 扛）/ `"none"`（无任何校验器；当前不可达，
  但枚举与分支保留）。它是**载荷字段、不是配置键**：`CONFIG_SCHEMA_FIELDS` 仍恰好五个键，
  `cordis.patch.yml` 一字未改，`route-check` 的 59 项断言不因此增减。出问题时面板能自证
  「宿主将用哪种契约校验我们的 Config」。
- **两版 README 的 `/api/config` 载荷表同步**：补 `configContract` 与既有的 `observed`，
  形状以本机实跑返回体为准（键序、嵌套、布尔名逐个对齐）。

### Changed

- **T9-F2 短命节点不再登记**：`90-widgets.js` 新增 `ringOnEphemeral()`——只写焦点环、
  **不**把节点登记进 `HOVER_NODES`；菜单项与预览下拉共 4 处短命节点改用它。持久控件仍走
  `ringOn()`，主题切换时 `clearHoverArtifacts()` 的清理语义不变。
- **T9-F4「清除筛选」拆成两个动作**：条件条 chip 改走 `clearFiltersKeepQuery()`（只清类型与视图，
  **保留**搜索词与搜索框草稿）；0 行空态的按钮继续走 `clearAllFilters()`，文案换成「全部重置」系。
  字典新增 `filter.resetAll` / `filter.resetAllTitle`，key 数 418 → 420。chip 上原有的三个
  `filter.clear*` key 原样保留，其「搜索框里的词保留」文案因此变真。
- **T9R2-1 零数据 / 加载态不再画死态筛选行**：`barCompact === true`
  且 `ready !== true || categoryChips.length === 0` 时给筛选行 `display:none`；节点仍留在树里
  （`filterBarRef` 有效、根节点子索引不变），`deriveViewState()` 与 `showFilterBar` 的既有判据未动。
- **预览证据改为 fail-closed**：`/api/file` 只放行 `dispatch` / `code`，`literal`、缺失与
  `unknown` 一律不可读取；ledger 在没有任何通道证据时输出 `unknown`，不再把“缺证明”兜底成
  `dispatch`。文件菜单同步使用同一判据，不再提供只能 403 的预览入口。
- **npm 包收敛为运行时 + 报告 CLI**：不再发布 `tools/*-check.mjs`、harness 与构建/发布脚本；
  新增 `npm run pack:smoke`，从真实 tarball 安装到临时消费者并验证导入、路由注册、报告 CLI
  与 `client.js` 字节一致。
- **截图证据重拍（18 张 + OG 卡）**：14 张主图改用当前构建与默认的「卡片」主题，排序菜单不再是裸
  `sort.*` key；另补紧凑主题与暗色对照各一组（中英各一），`screenshots.json` 与两版 README 图注同步。
  1280×640 的 `docs/social-preview.png`（GitHub OG / 商店头图）同步换成本次构建。同时修掉 harness
  预览正文里的 `# undefined`（`/api/file` 夹具把缺失的 `name` 直接拼进了标题）。

### 承接（`v0.8.0..HEAD` 六提交）

- **配置契约兼容层（cordis 4.1）**：`withStandardSchema()` 让同一份 `Config` 同时满足 Schemastery
  与 Standard Schema——宿主导出 `Schema.object` 就就地附加 `~standard`，否则退回元数据兜底 +
  validator；`standardConfigValidator()` 保留未知键、只补文档默认值、永不拒绝（运行时 clamp 仍是权威）。
- **8 项客户端交互优化**与**类型选择器 / P0 体验修复**（12-04 / 12-06 两批）：逐条见
  `docs/release-v0.8.2.md`；本段不重写 0.8.0 的历史条目，只做承接。

## [0.8.0] - 2026-12-02

> **状态：未发布。** 代码与自动断言已完成（`npm test` / `check:ui` / `check:client` 全绿，
> `npm run acceptance:auto` A 层 16 项 PASS 并已在清单里勾选），但**真机收尾尚未完成**：
> B 层（桌面 renderer 刷新后加载新 bundle + `observed` 取证）与 C 层人工目视仍空，该段撰写时尚未打 `v0.8.0` tag。
> 发布硬门禁是「真实 Cordis 安装 + **桌面转发链路复核**」——桌面版不是 `file://`，而是宿主私有协议
> `dsh-app://app/`（2026-11-23 真机实测，见 Added 第一项）；复核产出物是 `docs/file-origin-sample.md`
> （链路图 + 请求头形态表 + `observed` 取证）。**在 B/C 勾选与 tag 到位前，不按「已发布」口径对外。**
>
> 0.7.0 **不单独发版**，改动已并入 0.8.0（见下）；0.6.1 只打过 tag，未发 npm。
>
> **承接说明**：本段列出的 12-04 / 12-06 改动**实际随 0.8.2 发布**——`v0.8.0` tag 打在这批提交之前
> （落后 HEAD 六个提交），已发布的 0.8.0 产物不含它们。本段其余条目按历史时点保留，不回填。

**差异化版本：把引擎里早就算出来的数据交到用户手上（逐次操作时间轴、数据通道外显、跨会话归属、收藏 / 备注）。**
对应评审报告 `dsh-doc-ledger-optimization-review-2026-11-20.md`（内部评审记录，不随 npm 包分发）的 0.8.0 清单（⑦ ⑨）。

### 修复契约 v1.1（2026-12-04，主理人冻结；本段不宣称发布）

依据 `dsh-doc-ledger-修复基线-契约v1.1-2026-12-04.md` 与 `dsh-doc-ledger-功能与现存问题分析-2026-12-04.md`，
后端完成 P1-01、P2-01~04、P2-09 宿主侧、P3-01~04、B1、A3，前端并行完成交互条目；代码与本文件的
发布状态口径互不替代——tag / npm 既成事实的文档终态切换仍需用户授权（A1/A2）。

- **契约增量（全部向后兼容、可选字段）**：`/api/all` 新增 `warnings[{sessionId,reason}]`（会话回放失败 /
  超时 / 损坏不再静默消失）与 `statRev`（外部文件大小变化的粗粒度指纹，与 `rev` 解耦）；
  `/api/file` 新增可选 `offset`/`limit` 与 `nextOffset`/`truncated`，每一续读段都重新过台账白名单、
  literal 行排除与 `isLocalPath`；无更多内容时省略 `nextOffset`。降级响应与正常响应同构。
- **安全 / 稳定性**：`handleFile` 与 `handleOpen` 入口先用 `isLocalPath()` 拦下 UNC / 网络路径，返回统一
  `UNVERIFIED_PATH` 错误体，杜绝历史实测 20 秒 SMB 超时冻宿主；`/fileicon` 只接受台账中真实出现过
  的扩展名并限制批次与并发；`originSampleSeen` 去重集合设上限；`Math.max(...arr)` 换成循环，避免
  大会话栈溢出。
- **持久化与配置**：台账投影仅在原子 rename 成功后清脏标记，失败保留脏标记并经 `/api/config.degraded`
  暴露 `ledgerPersistence`、成功后自动消失；`/api/file-uses` 复用共享会话列表与 log-index 短路，
  保持 usesCache stamp 语义；导出 `Config`（宿主 Schemastery，无新依赖）并在 `cordis.patch.yml`
  列出全部五个可调项；`package.json` 补 `engines.dsh` 与 `dsh.client.inject/external`。
- **门禁**：新增显式 `tools/release-gate.mjs`（`npm run release:gate`，不并入 `npm test`），以 git tag
  与 npm registry 为真值核对四份文档状态，失败给可操作指引；`--self-test` 覆盖一致 / 不一致 /
  真值不可观测三类分支。新增断言分别落在 `route-check`、`file-uses-check`、`ledger-scan-check`。

### Added

- **桌面版链路支持：方案 B′（真机实测后的正确机制）**：2026-11-23 真机只读验证推翻了此前「桌面版是
  `file://`」的前提——桌面 renderer 用的是宿主私有协议 **`dsh-app://app/`**（`--standard-schemes=dsh-app`），
  `/doc-ledger/*` 由 Electron 主进程 `protocol.handle("dsh-app")` → `forwardWebRequest` 用 Node `fetch`
  转发到回环端口，转发时**剥离 `host`/`origin`/`cookie`/`sec-fetch-site`、注入 `dsh-auth-token`**。
  因此桌面版在插件看来就是「非浏览器客户端」，**一直在正常工作**；原方案 B 的 nonce / CORS / 绝对 BASE
  三块基石全部落空。据此实现方案 B′：
  - **`originProblem` 增加宿主协议精确白名单**（`isHostProtocolUrl`：`protocol === "dsh-app:"` 且
    `host === "app"`，逐字面量、无前缀匹配、无端口）：放行桌面 renderer 自己的 `Origin` / `Referer`，
    使宿主未来停止剥离那四个头时桌面版不会整体失效；`Origin: null` 仍**先于**白名单被拒
    （本机 `file://` 页面实测根本到不了回环，三种 fetch 全在浏览器网络层失败，放行它只会扩大攻击面）。
  - **`/api/config` 增加 `observed` 观测字段**：回报插件真正看到的 host / origin / referer /
    sec-fetch-site / hasAuthCookie，真机打开一次面板就能核对链路，不需要 DevTools 或抓包。
  - **采样文件补「通过样本」**：`debug: true` 时首个通过的 `/api/config` 也落一条 `PASS` 样本——
    只记录被拒请求的旧机制在健康桌面上永远采不到证据，B 层门禁因此「结构性无法回答」。
  - `route-check` 新增 **9 项桌面断言**（37 → 46）：`dsh-app://app` 放行、`Referer` 放行（含完整路径）、
    `dsh-app://evil` / `dsh-app://app:8080` / `Origin: null` 仍拒、宿主转发形态 200、`observed` 字段、
    PASS 样本去重。本机复测记录：当前运行态（插件 0.5.0）对 `Origin: dsh-app://app` 与
    `Referer: dsh-app://app/` 都是 403，正是 R1 / R2 要消除的风险。
  - **文档纠错（R4）**：把「桌面版 = `file://`」改成 `dsh-app://app/` 口径。11-23 先改了机制主段落，
    11-25 第四轮复核又找出 14 处残留（CHANGELOG 顶部状态说明 / 两条 release note / `review-status` 的
    「待你拍板」/ `tools/harness/README` / README 导出段 / 源码注释），一并改正。
    断言也从「4 条精确短语黑名单」升级为**对 `currentDocs()` + 当前 CHANGELOG 段 + 源码注释做正则扫描**
    （`/桌面版.{0,40}file:\/\//`，排除「不是 / 推翻 / 当时 / 原」等否定语境），并删掉要求清单必含
    `file:` 的反向旧断言。
- **`GET /api/file-uses?path=&session=`（#10 第二期）**：按需返回单个文件的逐次操作时间轴
  `uses[{kind,op,time,seq,turn}]`。两种形态共用一条路由——带 `session` 时只回该会话（面板的
  「操作记录」抽屉），不带时聚合**所有常驻台账**并按会话分组（合并视图的归属）。
  - 归属校验分两步：`session` 必须能解析到插件列出的会话，且该路径必须出现在**那个会话自己的**
    台账里——`knownPaths` 是全会话合集，单靠它无法判断「这个 path 属于这个 session」，
    否则 session=A 能查到只被 B 动过的文件历史。
  - 不 stat、不碰台账外的路径；两种「不知道」返回同一个 403，冷进程的按路径查询返回 404，
    所以它不会变成存在性探针。
  - 响应带独立 ETag（不是快照 `rev`——`rev` 刻意不含 `uses`，精确 dispatch 替换启发式记录时它不会变）。
  - `ledgerForDisk()` 仍然不落 `uses`：抽屉打开时回放**那一个**会话的日志，并做 15 秒 / 4 条的短缓存。
- **操作记录抽屉**：行菜单新增「操作记录」，按时间列出读 / 写 / 改 / 删除 / 交付（时间 + 轮次 + `seq`）；
  标题旁按钮切「跨会话」，分组标题用会话名。Esc 关闭，抽屉不挡列表、不打断轮询。
- **文件级 `via`（数据通道，O03-A）**：`finalize()` 从该文件所有 use 聚合出**最不确定**的一档
  （`literal` > `code` > `dispatch`），随 `slimFile()` 下发、随 `ledgerForDisk()` 落盘；
  `snapshotRev()` 把每行的通道编码进指纹，所以「精确记录替换启发式记录」会让静默轮询刷新。
  面板在行上标「文本推断 / 路径推断」，导出多一列「数据通道」，静态报告同样标注。
- **收藏与备注（#13 的非多选部分）**：行菜单可收藏（★）与写一句备注，都存在本机
  `localStorage`（按绝对路径，不进台账 / 缓存）。行上出现 ★ / 「备注」标记，筛选行多一个
  「收藏」计数与「仅收藏」视图（走同一条件集，计数与行数不会打架），生效条件条与导出头部同步显示。

- **导出为文件（#12 的下载半边）**：导出菜单新增「下载为 Markdown / CSV 文件」（Blob + `<a download>`），
  内容与头部跟复制路径完全一致。桌面版（`dsh-app://app/`）若拒绝下载（宿主私有 scheme 的下载策略
  可能与网页不同），回落到剪贴板并明确提示，不静默失败。导出同时多一列「收藏 / 备注」：★ 与备注正文随导出带走（#13 的「备注可随导出带走」）。
### Changed

- **类型筛选器改成「token + 弹层钻取」，去掉常驻两行（Picker）**：旧的「简单 / 高级两态」开关整个删掉——
  它存在的唯一目的是决定扩展名行显不显示，而弹层用「一次只显示一层」在结构上回答了同一个问题，
  不需要读者在脑子里记住一个模式。常驻区从**两行 102px 降到一行 36px**：没有筛选时只有一个
  `＋ 添加类型` 入口，已生效的类型是行上的 token（`代码 ▸ java` 带计数、行末 `×` 单独移除），
  家族 / 扩展名两级都在悬浮弹层里钻取（打开弹层不推动下面的列表，`‹ 返回所有类型` 回上一层）。
  弹层带「搜索类型或扩展名」输入框，Esc 或「完成」关闭，**关闭后焦点回到 `＋ 添加类型`**
  （此前会掉到 `<body>`，键盘用户的下一次 Tab 从页面顶部重新开始——WAI-ARIA 要求把焦点还给触发元素，
  预览弹窗一直是对的，类型弹层是漏网的那个）。弹层不设焦点陷阱（非模态 popover），因此语义从
  `role="dialog"` 改成 `role="group"`，不再让读屏误报成模态对话框。
  断言：无头 UI 契约新增「类型选择器：空态只有入口，弹层钻取到扩展名，打开弹层不推动列表」，
  替换掉按旧契约名匹配的验收项（见 Fixed 的 A12）。
- **O06 第一次切片：抽屉与收藏 / 备注移出 FrameInner**：新增分片 `src/client/115-overlays.js`
  （`useAnnotations()` / `useUsesDrawer()`），把复核点名的「状态数从 26 涨到 35」的增长曲线先止住：
  `120-frame-inner.js` 2239 → 2110 行、自由 `useState` 35 → 32，且**新增一条结构守卫**禁止这两个
  状态簇回迁（纯函数测试看不到状态放置位置，这正是这类回归容易溜过去的原因）。manifest 15 → 16 个分片。
- **派生视图状态收敛（O06 的可行内核）**：新增纯函数 `deriveViewState()`，把「暂停原因 / 筛选条是否挂载 /
  扩展名行是否可见 / 卡片默认开合 / 空态是否需要解释条件」从散落在 `FrameInner` 里的独立布尔组合
  收敛成一处派生。这些缺陷的共同形状是「两个布尔互相矛盾」——暂停标签与轮询门不一致、
  筛选条在唯一收窄入口处缺席、空面板就展开扩展名行。断言按**组合**枚举，而不是按分支枚举。
  第一次接线时就抓到一个：把「数据里有几个家族」当成了「读者勾了几个家族」，
  于是新面板上扩展名行凭空出现（无头回归当场报出来）。
- **能力探测表声明化（O01 轻量层）**：`/api/config` 的 `capabilities` 不再逐个手写，而是遍历
  `HOST_CAPABILITIES`（`sessionQuery` / `webServer` / `logger`，各有 `probe()` 与缺位说明）。
  新增一个宿主依赖时，声明处与面板的降级提示是同一份数据；`route-check` 断言每个能力都被探测并报告、
  每条 `degraded` 都带可读说明，且假 ctx 里真实存在的服务必须报 `true`（而不是恒 `false`）。
- **缓存失效依赖图（O05 的可行子集）**：新增导出的 `CACHE_GRAPH` / `CACHE_SOURCES` /
  `cachesInvalidatedBy(reason)` / `cacheGraphProblems()`，把 9 个缓存（ledger / knownPaths / exists /
  titles / snapshot / uses / openWith / icons / registry）的「介质 + 依赖 + 被什么原因清掉」声明在一处，
  并由 `invalidate(reason)` 作为唯一失效入口。断言钉的是**不变式**而不是 TTL 列表：
  「一个缓存必须被它依赖的每一个原因清掉」——0.5.0 / 0.6.0 两次「升级后数据陈旧」正是漏了这条。
  `force=1` 现在走 `invalidate("disk")`，不再手写 `existsCache.clear()`。
  注册表缓存刻意不随任何原因清空（一次枚举十几个 `reg.exe`），这一点也由断言钉住。
- **宿主落盘格式收敛到单一绑定（O11 的一部分）**：`tools/report.mjs` 里自带的 zstd 多帧解码、
  `session_projcache` 元数据读取与会话目录遍历移到 `lib/session-log.js`，静态报告与新增的对拍断言共用。
  `buildReport()` 补上 header 播种：日志里还没有 `session` 事件时（live 会话的常见形态）用 projcache 的
  `cwd` / `createdAt` 补齐，否则相对路径会按进程 cwd 解析、整份报告的行都是错的。
  `report-check` 新增两条断言：同一份日志在「报告链路」与「插件引擎链路」下必须给出同样的行与计数；
  无 `session` 事件的日志必须用 projcache 播种而不是丢掉 cwd。
- **客户端纯函数 82 → 114、无头 UI 契约 10 → 13、缓存 13 → 19、报告 4 → 6**：新增收藏 / 备注的纯函数回归与
  渲染级闭环（收藏 → 标记 → chip → 条件条 → 取消）；操作记录抽屉、导出下载各有一条独立场景；
  缓存失效图三条不变式断言；报告侧两条 O11 对拍断言。
- **新增 `tools/file-uses-check.mjs`（14 项）**：真实 handler + 真实 HTTP server，钉住会话归属、
  跨会话聚合顺序、字段白名单（内部 `callId` / `step` 不外泄）、ETag 304、冷进程 404。
- **升级提示写进 release notes**：`lib/ledger.js` 源码字节变化 → 引擎指纹变化 → 旧缓存整批作废，
  升级后第一次打开会有一次停顿（本机 82 会话约 4.5 秒），之后 `via` 随缓存落盘，无额外成本。

### Performance

> 来源：2026-12-04 实测报告 §4 的三条优化建议。全部按「先测量、后改动」落地，数字都是本机真实台账
> （83 个有文档的会话 / 3 172 行 / 1 561 133 B）实测出来的，不是估算。

- **§4.1 `scope=current` 不再全量列举会话**：报告实测该请求 346 ms 里 `listSessions()` 占 **339 ms（98%）**，
  而它要回答的只是「这一个会话」。现在两条独立措施：
  1. `recordForCurrent()` 直接从日志索引合成那一条记录，**完全不碰会话目录**——id 未知且磁盘上没有日志、
     或日志索引不可用时返回 null 并回落到列表，所以不会凭空造出一个不存在的会话；
  2. `listSessionsShared()` 把列表按 `SESSION_LIST_TTL_MS`（5 s）共享，面板 8 s 一次的静默轮询因此
     每轮最多走一次目录；`force=1` / `timing=1` 显式绕过（刷新不能被它要替换的那份列表回答）。
  列表缓存进 `CACHE_GRAPH.sessions`（`clearedBy: ["log"]`），与其余 9 个缓存同一套失效图管。
  `listedSessions` 在没读列表时为 `null`（诚实回答，客户端不渲染该字段）。
- **§4.2 行载荷瘦身 −35.1% 原始 / −27.6% gzip**：`slimFile()` 不再下发 `name` / `rel` / `sessionId`，
  这三个都能派生——`name` 是路径末段，`rel` 是相对会话 `cwd` 的路径，`sessionId` 就是外层会话对象的 id。
  客户端新增 `hydrateSessions()`（`80-core`），在 sessions memo 里跑一次（不是每次渲染），
  且对已带这些字段的旧载荷幂等，所以老宿主仍然可用。
  **`category` 刻意保留**：它由约 200 条分类表 + 整文件名表 + 点文件规则决定，在客户端重写一遍
  就是第二个真源——而「chip 到底筛什么」正是这个项目反复在修的缺陷类。
  报告估计砍 25–35%，实测 3 172 行：原始 1 561 133 → 1 013 360 B（−35.1%），gzip 119 216 → 86 329 B（−27.6%）。
- **§4.3 响应体只编码一次**：报告建议「大响应强制 gzip」，但实测发现真正的成本不在协商分支，而在
  **每次快照命中都重新编码**——8 s 轮询命中 `snapshotCache` 时仍要 `JSON.stringify` 一遍 1.4 MB
  （4.3 ms）再 gzip 一遍（4.0 ms）。改成用 `WeakMap` 以 payload 对象为键缓存 `{ plain, gzip }`：
  命中返回的是**同一个对象**，所以查得到；新折叠是新对象，自然落空且旧条目随对象被回收。
  编码是键的一部分，所以不带 `Accept-Encoding` 的客户端永远拿不到 gzip 响应体。
  没有采用「强制 gzip」：非浏览器客户端未必带该头，语义上仍要保留回落，收益只剩一个分支。



- **发布门禁 A12 与实际契约脱钩（P0）**：`tools/acceptance-auto.mjs` 的 A12 仍在匹配
  `/筛选：默认简单态/`，而 headless 契约早就改名成「类型选择器：…」，于是 `check:ui` 16/16 全绿、
  `npm run verify` 却在 `acceptance:auto` 变红。`docs-consistency-check` 只校验 A 层**条数**，所以
  「条数对、语义错」可以长期绿灯。现在 A12 指向真实契约，并新增一条反向断言：
  **每个读 headless 输出的 A 项，其正则必须匹配到一个已声明的契约名，且标签与契约有共同主题词**——
  改 UI 契约而不同批改验收项会直接让 `npm test` 变红，不再依赖「谁记得」。
- **Windows 路径大小写不归一（P0，数据正确性）**：台账的 Map 键是路径本身，而 Windows 不区分大小写，
  同一文件的不同写法会裂成多行并污染 `created`（读 `C:\work\Notes.MD` 再写 `c:\work\notes.md`，
  `created` 被判成 `inferred`，「创建·推断」落在老文件上）。真实数据里一个会话就有 5 组只差大小写的
  「不同文件」；而 `/api/file` 的白名单一直是小写比较的，于是**宿主认为是一个文件、台账认为是两个**。
  现在 `resolvePath` 保留原始写作用于展示，去重键改为 `identityKey(path)`（小写），首次出现的写法留在
  `path`、其余进 `aliases`（`slimFile` / 落盘缓存只在非空时携带）。`LEDGER_ENGINE` 4 → 5、
  `LEDGER_VERSION` 4 → 5，旧缓存整批重算。
- **`file:///` URI 解析错误（P1，埋雷）**：旧代码只剥掉 scheme，`file:///C:/a b.md` 得到 `/C:/a b.md`
  后被当成「无盘符根路径」再拼一次 cwd，产出 `C:\C:\a b.md`；现在区分「空 host 的标准形式 /
  非标准 `file://C:/` / 真 UNC 权威段」，`file:///C:/x` → `C:\x`、`file://server/share/x` → `\\server\share\x`。
  真实日志里有 2 076 处 `file:///` 字面量（都在 URL / 输出文本里），目前是隐患不是火灾。
- **`/api/file` 的台账白名单包含启发式猜出的路径（P1，纵深防御）**：放行条件原来是「出现在任一缓存台账里」，
  而 `literal` 通道（占真实行数 29%）只是「这段文本看起来像路径」——`GET /api/file?path=C:\Windows\win.ini`
  实测回了 200 和文件正文。白名单拆成两档（导出的纯函数 `ledgerPathGate()`）：`known`（提到过，供
  「打开方式」）与 `previewable`（有 `dispatch` / `code` 实证才能预览）。literal 行的预览在菜单里置灰并说明
  原因，「用默认程序打开」仍然保留；拒绝文案与「台账外路径」完全一致，不构成探测信号。
  `SECURITY.md` 的防线清单已补上这一条。
- **类型选择器关闭后焦点丢到 `<body>`（P1，可访问性）**：Esc / 「完成」/ 触发器自身三条关闭路径统一走
  `closePicker()`，关闭后 `focus()` 回到 `＋ 添加类型`——WAI-ARIA 要求把焦点还给触发元素，否则键盘用户的
  下一次 Tab 从页面顶部重新开始（380px 窄栏里尤其明显）。
- **`/api/_clienterror` 无请求体上限且接受 GET（P2，内存 DoS）**：GET 现在回 405（这是个只写的诊断接收口），
  累加器加了 64 KB 上限并 `req.destroy()`——`CLIENT_LOG_MAX` 只限制**写盘**，从来不限制**接收**。
- **`config.maxSessions` 没有像另外两个旋钮那样校验（P2）**：`0` 看起来像空台账、`-5` 得到
  `slice(0, -5)` 的 88 个会话、`NaN` 静默清空、`10000` 绕过 300 上限。新增纯函数
  `maxSessionsFromConfig()`（整数 1..300，非法回落 40），与 `snapshotTtlMs` / `replayConcurrency` 完全同构，
  边界由 `perf-check` 钉住。
- **6 处样式对象同时写 `font: "inherit"` 与 `fontWeight`（P2）**：React dev 会警告「shorthand 与 longhand
  冲突，主题切换时字重可能被复位」。真正想要的是字体族继承，所以改成 `fontFamily: "inherit"`
  （`fontSize` / `lineHeight` 本来就是分开写的）；`theme-check` 新增一条静态扫描禁止再混用。
- **预览解码的两处误判（P2）**：latin1 文本（`café naïve` 这种单字节高位字节）也会被 GB18030「干净地」解出来，
  因为 0xE9 / 0xEF 是合法的 GBK 首字节——旧的「替换字符更少就采用」规则把它变成 `caf� na飗e`；
  现在回退要求该行**所有非 ASCII 字符都是 CJK**（真实 GB18030 行满足，误读的 latin1 永远不满足）。
  另一处是截断在半个三字节 UTF-8 字符处（`E4 BD`）会解成「浣」：不完整尾部的裁剪以前只在调用方已标记
  `truncated` 时执行，而正常文本文件不可能结束在半个序列中间，所以改成无条件裁剪。
- **`check:ui` 清理竞态会把全绿运行报成失败（P2）**：`headless-check` 的 `finally` 直接
  `rmSync(profile)`，而 Windows 在进程退出后仍会短暂持有目录句柄，于是当时**全部**测试项全过、
  随后清理抛 EPERM，异常穿透 `finally` 把退出码改成 1。单跑 `check:ui` 通常赢得竞态，
  `verify`（在 5 个门禁之后才启动浏览器）通常输掉——同一份代码红绿取决于怎么调用。
  现在清理是尽力而为：短暂重试后放弃，且只吞 EPERM / EACCES / EBUSY / ENOTEMPTY，
  清理问题不得被当成 UI 回归上报。
  修完清理后又暴露同一个竞态的第二处：`existsSync(DevToolsActivePort)` 之后紧跟 `readFileSync`
  会撞上浏览器仍在写该文件（EBUSY）。现在以「能完整读出两行」作为轮询条件，不再以「文件存在」为准。
- **「拆开 / 合并」与卡片展开的作用域错误（P1，用户实测反馈）**：两个独立的状态越界问题。
  1. **`splitWrites` 是全局单布尔**：点任意一张卡的「拆开」会让**每一张卡**的分区都拆开——
     更明显的是按钮文字，实测 3 张卡点 1 次、3 个按钮全部变成「合并」，而实际上只有被点的那张
     真的拆开了。会话之间是独立的，所以改成按 `sessionId` 键控（与 `cardOpen` 同构），
     旧版布尔偏好迁移为「未单独设置过的会话的默认值」，升级不会重置读者的选择。
  2. **`cardOpen` 被两个视图共用一张 map**：收起当前会话的卡片后切到「全部会话」，同一个会话的
     卡片会带着收起的旧状态出现（反之亦然）；「全部展开」40 张卡也会回灌到当前会话视图。
     两个视图是不同的浏览上下文、默认值也不同，所以状态改为按 scope 分开（`{current, all}`），
     写入只作用于当前 scope。
  断言：`check:ui` 新增第 19 条契约「拆开/合并与卡片展开按会话/按视图独立，互不影响」——
  点一张卡的拆开，要求**只有这一张**变；收起当前会话，要求全部会话视图**一张都不展开**，
  且切回当前会话仍记得是收起的。
- **「创建 / 修改」合并态冒充「创建」（P1，用户实测反馈）**：合并分区实际是
  「创建 **或** 修改」的并集（`createdAt || writes > 0`），卡片头却用「· 创建 N」计数——
  于是点「拆开」这个纯视图开关，同一个会话的「创建」从 14 变成 12，2 个文件凭空换了归属；
  全局摘要行又用引擎的 `counts.created`，是第三个数字。真实台账 83 个会话里 **42 个**不一致，
  切换开关有 **318 个文件**在界面上换桶。
  修法：把 `isCreatedRow` / `isModifiedRow` / `isWrittenRow` / `writeBreakdown` 上移到 `80-core`，
  卡片头、拆开分区、全局摘要行**共用同一个谓词**；卡片头在两个模式下显示**同一组数字**
  （`使用 N · 创建 C · 修改 M`），合并态多出来的那部分交给分区标题「创建 / 修改」承担；
  摘要行新增「修改」一栏并改用同一份派生数，使「摘要 ≡ 卡片头之和」成为断言。
- **小口径不一致（P2）**：`lib/ledger.js` 注释写「These twelve」而 `EXTENSION_CATEGORIES` 只有 11 个家族
  （已改为 eleven）；`filter.addTitle` 写死「12 类文件」而弹层只列数据里出现的家族（已改为
  「按固定顺序列出当前台账里出现的类型」）；`tools/verify.mjs` 只串 5 个 gate、**没有包含 `npm run check`**
  （全量 `node --check` 因此不在发布链上），现在 `check` 是第 0 步。

### Changed

- **发布纪律：检查器允许「已发布」这个合法终态（第四轮复核 P0-5）**：`docs-consistency-check` 原先要求
  `review-status.md` 必须含「unreleased」、清单必须写「打 v0.7.0」、`acceptance-auto` 必须常驻挂起计时器——
  **把文档改回「已发布」会让 `npm test` 变红**，护栏本身成了发布阻断。现改为两终态状态机：
  `unreleased`（挂起计时 + 责任人 + 清单未全部勾选）或 `released`（当前段标题必须是日期 + `review-status`
  写明已发布 + 清单全部勾选）。反向探针验证：标题改日期而清单留 19 项未勾 → 失败；补齐 → 通过。
- **R4 断言从短语黑名单改为全量扫描（P1-6 / P1-7 / P1-8）**：11-23 只修了机制主段落，11-25 复核又找出
  14 处残留（CHANGELOG 顶部、两条 release note、`review-status` 的「待你拍板」、`harness/README`、
  README 导出段、源码注释）。现在断言对 `currentDocs()` + 当前 CHANGELOG 段 + 关键源码做正则扫描
  （桌面版/desktop 与 `file://` 同行即判），只豁免「不是 / 推翻 / 当时 / 原 / 已作废」等否定语境；
  同时删掉「验收清单必须含 `file:`」的反向旧断言。探针验证：新建一份写旧措辞的 `docs/` 文档会被拦下。
- **数字漂移补上「演进形态」（P1-9）**：`82 → 91` 这类纯数字演进能溜过「数字 + 单位」匹配。
  新增 `statedEvolution()` 与按套件名匹配的 `label N → M` 断言，并修正两处真实漂移
  （`release-v0.8.0` 的 91 → 105、16 → 18；CHANGELOG 的 88 → 105、16 → 18）。
- **npm 包收紧（P1-12）**：`files` 从整个 `docs` 改为显式白名单，78 → **56 个文件**；验收清单、
  `review-status`、采样记录、上架材料不再进包（它们含本机端口 / 进程号 / 绝对路径）。README 指向内部
  文档的链接改为 GitHub 绝对 URL，包内不再断链；新增按 glob 语义核对链接的断言。
- **验收清单解除循环依赖（P0-4）**：装法改为「已发布用 tag/npm；发布前自查用本地路径」，
  并注明本地 `file:` 只在打 tag 前有效，发布收尾加「顺序不可反」。A 层 3 项已按 `acceptance:auto`
  的真实 PASS 勾选（其余 19 项仍空，未发布时不允许全勾）。
- **0.7.0 不单独发版**：CHANGELOG 段标题改为「未单独发版（并入 0.8.0）」，清单只要求打 `v0.8.0`；
  0.6.1 标注「仅 tag，未发 npm」，版本序列不再断层。

- **O06 第八次切片：懒挂载与分块展开移出，`FrameInner` 首次低于 1500 行**：新增 `113-mounting.js`
  （`useCardMounting`）——按视口挂载卡片、跳转后的多趟补齐、以及「展开全部」的 0 ms 定时器分块任务
  （连同两条易被误读的规则：折叠时清空挂载集合、rAF 会被节流所以不用它）。
  `120-frame-inner.js` 1667 → **1470 行**（评审建议 <1500 达标）、`useState` 19 → **14**；
  累计 2239 → 1470（**−34.3%**）/ 35 → 14（**−60%**）；分片 23 个。
- **O06 第七次切片：快照数据层整体移出**：新增 `114-data.js`（`useLedgerData`）——抓取、两套视图缓存、
  `rev` / `channelRev` 跳过规则、静默轮询与「预览关闭后补一次」全部收进一处。
  切片时发现并修掉一个检查器脆弱点：`cache-check` 原来按固定文件 grep，代码一搬家就失败；
  现在它 Follow 代码位置（断言形状而不是路径），并额外断言「第二部分不得回到 FrameInner」。
  `120-frame-inner.js` 1667 → **1595 行**、`useState` 19 → **16**；分片 22 个。
- **O06 第六次切片：类型筛选与三个视图开关进 hook**：新增 `116-filter.js`（`useFilterState`），
  把两级类型筛选、扩展名展开态与「已删除 / 仅推断 / 仅收藏」三个开关及各自的变更函数收进一处；
  「清除筛选」改走 `clearTypes()` + `filters.clearViews()`，不再由五个 setter 各自为政
  （切片后当场发现旧处理器仍引用已删除的 `setTypeFilter`，无头回归的「清除后收起筛选区」断言抓到）。
  `120-frame-inner.js` 1737 → **1667 行**、`useState` 24 → **19**；分片 21 个。
- **O06 第五次切片：三份菜单模型纯函数化**：新增 `121-menus.js`（`menuItemsForFile` /
  `menuItemsForSort` / `menuItemsForSession`），把行菜单、排序菜单、会话卡的条目**顺序**、
  条件项（已删除 / 缺宿主预览 / 缺跳转能力）与 i18n 键解析从 2000 行组件里拿出来，变成可断言的数据。
  `120-frame-inner.js` 1744 → **1737 行**、`useState` 稳定在 24；分片 20 个。
  新增 4 项断言（含「已删除文件不得提供宿主预览」「没有跳转能力时只有两个复制项」「菜单标签不能是裸 key」）。
- **O06 第四次切片：快速查看对话框整体移出**：新增 `119-preview.js`（`usePreviewModal`），把它们的状态、
  三个加载器、焦点陷阱与整个对话框树搬到一处；面板只保留两个决定（行点击走哪条路、轮询是否要暂停）。
  `120-frame-inner.js` 2030 → **1800 行**、`useState` 27 → **24**，分片 19 个。
- **unreleased 挂起有上限与责任人（整改简报 §4 P1-7）**：`npm run acceptance:auto` 现在先打印
  「发布状态：pending N / 45 天（责任人 LuoShanHui）」，超过上限给出警示——「两个版本长期挂着」
  从「要人记得」变成每次都能看见的数字；配一条断言钉住起始日期 / 上限 / 责任人三项都在。
- **验收清单分三层（整改简报 P0）**：A 自动可验（新增 `tools/acceptance-auto.mjs` / `npm run acceptance:auto`，
  跑四个门禁并打印 16 项 PASS/FAIL 表，可据此直接勾选）、B 桌面转发链路复核（唯一涉及安全的手工项，
  产出物 `docs/file-origin-sample.md`：来自真机的请求头形态 + `observed` 取证）、C 人工目视。原来的 33 项混在一张表里，导致
  「已经能自动验的」和「只能真机做的」一起被无限推迟。
- **被拒请求的真实请求头自动落盘（整改简报 3.1 的张力）**：插件把 `originProblem` 拒绝的请求形态写进
  `~/.dsh/doc-ledger-origin-sample.json`（最多 5 条、按形态去重、值截断 200 字符）。
  这样桌面版一次打开就能产出转发链路的证据，**不需要 DevTools，规则本身不动**——
  评审要求「采样前不改规则」，而这次让采样变得可得。`route-check` 新增 2 项钉住去重 / 截断 / 上限 / 端到端落盘。
- **O06 第二、三次切片**：`118-export.js`（五个导出闭包 → 纯函数 `buildExportText` 等）与
  `117-prefs.js`（排序 / 布局偏好 → `useViewPreferences`）。`120-frame-inner.js` 2113 → **2030 行**、
  `useState` 32 → **27**；守卫同步收紧到 27，防止增长曲线反弹。
- **导出形成真实缺陷被切片暴露**：Markdown 表头有「收藏 / 备注」列而行数据没有，每行少一格。
  现在表头与行由同一张列定义驱动，5 项断言钉住两种格式的列数一致。
- **docs-consistency-check 去掉文件枚举（整改简报 3.3）**：`CURRENT_DOCS` 硬编码 10 个文件改为
  `docs/` 目录扫描 + 版本号豁免历史文档（`release-v*` / `acceptance-v*` 非当前版本）。
  实测新建 `docs/probe-tmp.md` 写旧数字会被当场拦下。
- **i18n 动态前缀改为显式 allowlist（整改简报 3.4）**：`t("theme." + theme)` 不再无条件展开成所有同前缀 key，
  而是从 `70-styles.js` 的 `THEME_ORDER` 取值；表外且无字面调用的键判为死 key。实测临时加
  `theme.timeline` 会被拦下。

### Fixed

- **能力探测把健康的宿主报成「没有 logger 服务」**：`logger` 不是 cordis 的 provided service，
  而是 `Context` 构造函数里直接赋的自有属性（`this.logger = new LoggerService(self)`），所以
  `ctx.get("logger")` **永远是 undefined**。插件的探测正是这么写的，于是面板一直显示
  「The host has no logger service: warnings are dropped…」，而实际上日志一直在正常写入。
  修法：探测改读 `ctx.logger` 并检查它是可调用的（LoggerService 是可调用对象，`info` / `warn` /
  `error` / `debug` 在原型上）——这也是插件自己在 `apply` 开头一直用的访问方式，只有探测写错了。
  `route-check` 的假 ctx 同步改成真实形状（logger 是自有属性、`get()` 不返回它），并加断言钉住
  「`ctx.logger` 存在时必须报告可用」；反向验证：把探测改回旧写法 → 失败。
- **「已删除」chip 的数字在「仅推断」开启时说谎**：两个视图开关的判定函数不对称——
  `inferredPasses` 会尊重 `deletedOnly`，但 `deletedPasses` 忽略 `inferredOnly`。于是打开「仅推断」后
  「已删除」chip 仍然报 2，点下去却只出 1 行。现在两者对称：**每个 chip 只忽略自己那一项，
  其余（含兄弟开关）全部生效**。新增 2 项纯函数断言（遍历 7 种组合，断言 chip 数字 == 点下去的行数）
  与 1 项无头 UI 契约，并把 fixture 补了一行「已删除但创建已确认」的行——原来的 fixture 里唯一一行已删除
  行恰好也是推断行，两种实现结果相同，契约测不出来。

### Fixed

- **一个死 UNC 路径会把宿主事件循环冻 20 秒（「加载全部会话」卡顿的真因）**：台账里有一行
  `\\server\share\x.md`（「literal」启发式从某个会话正文里猜出来的路径，不是真文件）。
  `statOf()` 对每一行都同步 `statSync`，而这个路径的 SMB 解析会阻塞**整整 20 049 ms**
  （实测）——Node 单线程，所以整个宿主事件循环被冻住，连面板自己的 HTTP 服务都停摆：
  `GET /doc-ledger/api/all` 看着像卡死，`GET /api/config` 在重放期间也要 2 秒以上。
  现在只对盘符绝对路径做 stat；UNC / 相对 / URL 形状的路径直接给 `exists: null`（未知），
  既不阻塞也不谎报「已删除」。实测量级变化：默认页冷重放 **20.9 s → 0.9 s**，limit=300 全量 **20.3 s → 0.3 s**；
  新增 1 项断言钉住 `isLocalPath` 的形状与 `statOf` 里的守卫顺序。

- **发布口径与真机证据脱节（复核 P0-1）**：`CHANGELOG` 的 0.7.0 / 0.8.0 段落改为「未发布（unreleased）」，
  并写明原因：两份验收清单仍 0 勾选、git 没有 `v0.7.0` / `v0.8.0` tag。`market-submission.md` 增加
  「不要在上架材料里写已完成 / 已发布」与打 tag 前置说明。**这是纪律修复，不是代码修复**——
  复核报告指出「已发布 + 门禁 0/58 + 无 tag」三者并存是本次最严重的问题。
- **数字漂移复发，且防漂移工具自己有盲区（复核 P0-2）**：`docs-consistency-check` 的 key 数断言
  从「README 任意一处出现正确数字即通过」改为「**每一份当前状态文档里的每一处提及都必须等于真源**」，
  扫描范围扩到 `docs/review-status.md`、当前版本的 `docs/acceptance-*.md`、当前版本 release notes、
  `SECURITY.md`、`market-submission.md` 与 `ci.yml`；历史版本段（旧 CHANGELOG、旧验收清单）刻意排除，
  改写它们等于伪造当时验证过什么。另新增两条：「UI 契约条数在所有文档里一致」「验收清单的断言总数
  与 UI 条数来自当前真源（两份文档不得互相打架）」。当次就抓出 4 处真实漂移（README 307 / 验收清单 244+11）。
- **UI 回归仍是 advisory（复核 P1-2）**：`ci.yml` 两个 leg 都去掉 `continue-on-error: true`。
  改为「失败自动重试一次再判」——永久 advisory 会掩盖真回归，而一次 CDP 抖动不该阻断无关改动。
  Windows leg 额外设 `DOC_LEDGER_REQUIRE_UI=1`：那是唯一支持平台，找不到浏览器必须是失败而不是静默跳过。
  并加断言钉住这个形状，防止 advisory 悄悄回退。
- **`/api/file-uses` 缺 rebinding 断言（复核 P1-3）**：`route-check` 新增 3 项——伪造 Host 读
  `file-uses` 被 403 且响应不含操作记录、带 `session` 参数仍被 403（否则 403/200 差异会变成
  会话存在性探针）、外部 Origin / Referer / `Origin: null` 与 `/api/file` 同级被拒。32 → 35 项。
- **`via` 进 `snapshotRev` 改写了评审接受的性能论证（复核 P1-4）**：拆出独立的 `channelRev`。
  `snapshotRev` 回到只哈希计数 / 时间 / 缺失 / 标题，轮询「没变就不重渲染」的契约恢复；
  通道变化单独下发，客户端按 `channelRev` 只补受影响的行（行按文件对象 memoise）。
  `cache-check` 新增 2 项断言钉住这个拆分（`snapshotRev` 不得再出现 `via`、rev 未变时仍要检查通道）。
- **搜索语法口径与实现不一致（复核 P1-5）**：`review-status.md` 改为「实现」而非「文档化」；
  搜索框 placeholder 明示支持的语法；**补齐 `before:` / `after:` 时间范围**（复核指出的唯一语法缺口）：
  支持日 / 月 / 年三种粒度、多个边界组合成区间、非法日期视为「无约束」而不是「无结果」、
  `-after:` 取反；用文件三个时间戳里最近的一次活动判定。断言 6 项 + 无头渲染级 1 条。
- **收藏 / 备注的持久化边界未说明（复核 P2）**：备注输入框现在带一句「按本机绝对路径保存，
  换设备或文件重命名后不会跟着走」。
- **合并卡的行会漏掉会话归属**：`mergeSessions()` 现在给合并行打 `merged: true`，抽屉据此选择
  按路径查询；此前合并行与单会话行无法区分，抽屉只能猜。
- **`withNote()` 会把大写路径的旧备注留在不可达的键上**：写入时统一归一化为小写，
  否则 `noteOf()` 的小写查找永远读不到它，而键还占着位置。

## [0.7.0] - 未单独发版（并入 0.8.0）

**稳定版：只做减法、可信度外显、文档 / 上架一致性与自动化验收，不新增用户可见的「新能力」。**
本轮把评审报告 `dsh-doc-ledger-optimization-review-2026-11-20.md`（内部评审记录）
的 0.7.0 执行清单落地；来源与证据编号（#n / Oxx）写在各条后面。

### Security

- **SECURITY.md 仍描述修复 DNS rebinding 之前的旧模型**：写着「三条防线 / 14 项断言 / /icon 认任意
  `.exe/.ico/.lnk`」，而实现是四道防线 / 32 项（含头缺失矩阵）/ 只认枚举程序。已按实现重写，
  并让 `docs-consistency-check` 从 `route-check` 实际输出派生这个数字（#15、O08④、O10）。
- **`route-check` 补齐请求头矩阵**（O08 P0-3）：只带 Host、`same-site`、`none`、Origin 端口不一致、
  外部 Referer、畸形 Origin、`Origin: null`（本机 `file://` 页面与 sandboxed frame 的形状）各自的行为
  被钉住；桌面版的真实请求头形态当时**未采样**，列入发布门禁前不改规则——该前提后来被 2026-11-23 真机
  实测推翻（桌面是 `dsh-app://app/`，见 0.8.0 Added）。

### Changed

- **删除网格主题，主题只保留信息密度一个维度**（#6、#20）：`THEME_ORDER` 只剩 `card` / `compact`；
  `gridStyles`、`theme.grid` 字典键、进入态（`entered` / `backBar` / `backButton` / `backLabel`）一并删除；
  旧偏好里的 `grid` / `timeline` 会安全回落到卡片。`theme-check` 新增「已下线主题彻底删除」断言。
- **类型筛选增加「简单 / 高级」两态，默认简单**（#4 的低风险子集）：简单态只有一级家族行 +
  「已删除 / 仅推断」两个视图开关 + 行末清除动作；勾家族时扩展名行就地展开；第三行只在高级态出现。
  **任何生效条件都不会隐形**。不动谓词 / 状态对象 / 字典的既有语义。
- **`package.json` 声明 `"os": ["win32"]`**，并把版本 / 兼容区间 / os 作为 `/api/config` 的单一真源（#14、O02、O10）。
- **`/api/config` 从两字段扩展为运行时事实 + 能力探测 + `degraded[]`**：面板据此显示实验性 / 平台 /
  能力缺席提示；工具栏常驻「实验性」标记（悬停显示版本 / 平台 / Node / 兼容区间）。宿主版本号取不到，
  所以不承诺「版本不兼容」检查（#14 的降级结论、§4 #7）。
- **`force=1` 同时清掉 20 秒的 `exists` / size stat 缓存**：右键「重新检查存在状态」立即反映磁盘现状，
  修掉「失效判据不统一」的一个实例（#2、O05 的局部）。
- **[Unreleased] 归位**：此前堆在 Unreleased 下的几十条代码级修复其实都已包含在 v0.6.0 tag 中
  （0.6.1 是纯文档版本），现移入 0.6.0 段落，Unreleased 区不再混放已发布内容（#20）。

### Added

- **覆盖率 / 推断来源可见**（#1 的零成本部分）：摘要行下方常驻一行「本台账基于工具调用推断，
  shell 重定向 / 解压 / 无路径参数的写入可能未收录」；每行标出 `created` 三态
  「创建·确认 / 创建·推断」并悬停解释；新增「仅推断」视图开关（计数与行数共用同一谓词）。
- **数据新鲜度与暂停原因可见**（#18）：摘要行右侧「更新于 X 秒前 / 分钟前」，由响应里早已存在的
  `generatedAt` 驱动，自带计时器、只重渲染那一个 span；自动刷新按钮的提示写明暂停原因
  （手动 / 全部会话 / 弹窗打开 / 面板不可见）；懒挂载卡片给带行数的骨架占位。
- **导出产物带可复现元信息**（#12 的零成本部分）：所有导出格式头部固定三行——生成时间 + 会话范围、
  当前生效筛选条件的自然语言原文、「基于工具调用推断」覆盖说明；CSV / 路径格式用 `#` 注释承载。
- **静态报告定位为离线快照**（#3 / #16）：页头固定「离线快照 · 范围 · 生成时间 · 数据源 · 覆盖说明」+
  「含真实绝对路径，分享前请检查」；报告本身不含打开 / 预览能力。
- **静态报告逐次操作时间轴 + `--uses` 明细导出**（#10 第一期，零引擎改动）：每行可展开 `uses[]`
  的逐次 `read/write/edit/present`（时间 + seq + turn），`node tools/report.mjs --uses ops.json`
  导出同一份数据。
- **无头 UI 回归进 CI**（O07 + #19）：`tools/harness/headless-check.mjs` 用 Node 自带 WebSocket 走
  DevTools 协议驱动真 `client.js`，零 npm 依赖，7 条用户可见契约（筛选不隐形、主题切换、能力缺席降级、
  排序 / 拆分、打开闭环调用次数、双语无裸 key、每卡一个行 Tab 停靠点）。CI 里先 `continue-on-error`
  一个版本，并新增 `windows-latest` leg（O02）。
- **`tools/docs-consistency-check.mjs`**（O10）：断言总数、i18n key 数、CI 矩阵、防线数、版本 / os /
  主题数全部从单一真源派生后与文档比对，并入 `npm test`。

### Fixed

- **排序菜单直接显示裸 i18n key**（`sort.lastUsed` / `sort.path`）：键表本身是对的，菜单渲染点漏了
  `t()`；由新增的无头 UI 回归发现并修复，纯函数测试看不到这类渲染接线错误。
- **README.zh「参考 / 界面」的重复段落与新旧界面并存**：文件图标三级降级整段重复两次、三套主题与
  旧「摘要行下方类型 chip」段落残留、预览分裂按钮连续重复；两版 README 一并清理（#15）。
- **`docs/i18n.md` 数字与事实过时**：159 key / 未接 PluralRules / `setFallback(zh)` → 247 key /
  已接 `Intl.PluralRules` / `setFallback({zh,en})`。
- **`docs/market-submission.md` 停留在 0.3.0**（「仓库满 1 天 ⏳」「14 个文件」「npm 应回 0.3.0」）：
  改为当前版本 + 已完成状态 + 实验性 / 仅 Windows 口径。
- **市场 registry 条目图标是 SVG**（市场拒收）：改用 `docs/icon-512.png`，`registry-check` 补上
  「registry 条目也必须是位图」断言（§4 #6）。
- **`ci.yml` 引用不存在的 `tools/engines-check.mjs`**、两版 README 说「三套 Node」而矩阵是 22/24：
  注释与数字改为实际值，并把「数字必须与 ci.yml 一致」纳入 docs-consistency。
- **源码注释过时**：`index.js` 头注释仍说 PTC 台账为空（实际三通道完整实现）、`lib/ui.js` /
  `lib/ui.client.js` 仍宣称 plugin 轮询模式（该页面已下线，静态报告为唯一用途）。
- **`i18n-check` 的动态前缀展开会把死键标成已引用**：收紧为只展开实际存在的主题 id；动态表改为
  字面量表（暂停原因、新鲜度单位），死键再也藏不住（#20 后半）。

### Tests

- 总断言 187 → 221（新增 docs-consistency 10；route 23 → 32；client 75 → 79；theme 9 → 10；
  registry 3 → 4；report 3 → 4；release notes 17 → 21，随 6 个版本各 4 项 + 1）。
- 新增 `npm run check:ui`（无头 UI，7 条）与 `npm run check:docs`（文档一致性）；
  `npm run check` 覆盖新增脚本的语法。

## [0.6.1] - 2026-11-20（仅打 tag，未发 npm）

文档修正，无代码改动。0.6.1 只打过 git tag `v0.6.1`，**没有发布到 npm**；
0.8.0 发布时 npm 上的 latest 会从 0.6.0 直接跳到 0.8.0，这是已知且刻意接受的选择（补发 0.6.1 收益极低）。0.6.0 发布后核对发现两个 README 描述的还是改版**之前**的界面。

### Fixed

- **两个 README 的类型筛选章节与实现不符**：原文写「点中一个后下方浮出第二行」，实际是三行
  平铺（一级 / 细分 / 已选）。补充了同家族互斥、跨家族并集、两列 grid 对齐、扩展名 8+N 折叠
  四条实际行为。
- **「已删除」的位置描述过时**：原文写「同一行的 chip」，实际排在类型行末尾；并补充它是视图
  开关、开关状态只看自己不看计数（开启但当前类型下无匹配时显示 0 并保持高亮）。
- **「清除筛选」的描述过时**：原文写「chip 右边出现细分隔线」，实际在第三行末尾，且只开
  「已删除」时也会出现——那是唯一能关掉该开关的入口。
- **测试总账与其它数字过时**（两版同步）：总项数 173 → 187；i18n 199 → 201 key；
  cache 12 → 13、client 69 → 75、release-note 13 → 17、report 2 → 3、engine 14 → 16。
- **截图说明**改为描述三行结构。
## [0.6.0] - 2026-11-20

类型筛选从弹出式树重做为三行内联芯片，引擎层修掉三类"静默丢数据"的缺陷。

### Changed

- **类型筛选改为三行内联**：一级类型平铺成一行（可换行、可多选），点一级后在第二行展开
  它的扩展名（同样多选，**可跨家族**），第三行列出已勾选项，每项带 `×` 可单独移除，
  `✕ 清除筛选` 也在这一行。「已删除」作为一个视图开关排在类型行末尾。
  替换掉的是上一个大版本的弹出式树——它把二级藏在一次点击之后，且键盘完全不可操作。
- **两级筛选互斥 + 并集**：同一家族里「全部」与「其中一部分」不能同时勾选（勾「代码」清掉
  `code/*`，勾 `code/java` 取消「代码」），别的家族不受影响；多选结果是**并集**而非交集，
  勾两个一级会同时列出两类文件。三条不变式收在 `typeFilterOf` 一个构造器里。
- **扩展名行有上限**：inline 行没有天然高度上限，一份 polyglot 台账有 43 种扩展名，
  325px 宽下会折成 13 行、占掉面板 44%。现在固定显示 8 个 + `+N` 计数，点开可就地展开、
  可再次收起；**已勾选的扩展名永远置顶**，不会被折叠藏起来。

### Fixed

- **路径拼接导致写入丢失 + 幽灵文档**：`scanLiterals` 只检查了字面量**后面**是否拼接，
  没检查前面，于是 `process.cwd() + "/lib/ledger.js"` 这类右半截被当成独立文档。
  全库 717 条 literal 派生记录里有 55 条解析成非绝对路径，132 条仅由 literal 支撑的行中
  63 条磁盘上根本不存在。补齐对称检查后幽灵行 17 → 0，未误伤任何真实记录。
- **`resolvePath` 压平路径前缀**：UNC 路径丢 `\\`、根路径 `/abs/x.md` 丢分隔符，退化成
  裸文件名 `abs\x.md`——而裸文件名可能恰好命中工作目录里的真实文件，让不相干的文档冒充
  被打开的那个。现在按 UNC / 盘符 / 根路径 / 相对路径四种形状分别处理，各自保留前缀，
  `..` 也不能越过锚点（盘符算 1 段，UNC 的 `host\share` 算 2 段）。
- **`ENGINE_FINGERPRINT` 不覆盖扫描规则**：它只哈希分类表和引擎号，改扫描器不会让缓存失效，
  修完缺陷后用户看到的仍是旧数据。现在把 `lib/ledger.js` 的内容哈希并入指纹，
  "忘记 bump 引擎号"从此不再可能；引擎号同时 bump 到 4。
- **「已删除」计数与行数不一致**：计数按全量 `exists === false` 累加，列表却走筛选条件，
  20 种筛选组合里 18 种不一致（真实台账上芯片恒显示 548，而实际行数 0~210）。
  现在计数与行数共用 `rowPasses` 的同一条件集。
- **开关状态被自己的计数绑住**：`aria-pressed` 和底色原本跟着计数走，于是「已删除」
  在一个不含已删除文件的类型下会显示 0 并看起来像关掉了。现在开关只看自身状态，数字只是
  信息；开启但无匹配时给出说明文案。
- **搜索高亮从不渲染**：`highlight()` 一直是对的，但 `Section` 读的 `props.query` 没有任何
  人传。现在查询词只存在 `conditions` 一个对象里，筛选与高亮共用一个来源——第二条通道被
  彻底删除，而不是补一次传参。
- **高亮在大小写长度变化的字符上错位**：`toLowerCase()` 不保长度（`İ` → `i` + `̇`），
  拿降维后的下标切原串会偏移，`doc-İstanbul-notes.md` 搜 `notes` 会高亮成 `otes.`。
  现在逐码元折叠并保留回映射表。
- **类型面板键盘不可用**（上一版本遗留）：面板内所有行 `tabIndex: -1` 且无 `onKeyDown`，
  键盘用户只能打开、不能选择。改用原生 `<button aria-pressed>` 后 Tab/空格天然可用。

### Tests

- 测试 128 → 139 项。`client-core-check` 53 → 75 项，新增：两级互斥与并集的完整性、
  `countDeleted` 与行数的一致性、折叠上限与收起入口可达性、Unicode 高亮不偏移。
- **两条结构性守卫**，针对"纯函数全绿但功能已死"这类失效：
  1. 被测的每个纯函数必须在 `client.js` 里至少有一个调用点——`extensionChips` 曾有 4 条
     断言全绿却在 UI 里无人调用，重构把它变成了死代码；
  2. 查询词不得存在第二条通道——`props.query` 一旦回来说明通道又分叉了。
- **harness 离线可用**：React 18 UMD 固化到 `tools/harness/vendor/`，无网机器不再白屏。
  它是验证 UI 的唯一手段，而它此前依赖 unpkg 的重定向。
### More 0.6.0 entries (these were mis-filed under [Unreleased])

0.6.0 的 CHANGELOG 当时只写了一部分；下面这些修复 / 新增都已在 v0.6.0 tag 的代码里，0.6.1 又是纯文档
版本，所以「Unreleased」名不副实。0.7.0 整理发布记录时把它们归位到 0.6.0（评审 §15 的待核实项）。


### Fixed

类型面板的一批缺陷，均先实测复现。

- **「无扩展名」选项无法取消勾选**。空串同时表示「没有筛选」和「筛选无扩展名文件」，
  点击时传 `""` 想取消，而 `""` 正是当前要筛选的键，于是状态永远不变。
  现在 `ext === null` 表示「未选」，`ext === ""` 保留为「无扩展名桶」，
  两者不再冲突；持久化时用 `extFilterNoExt` 区分两种空串含义。
- **在未勾选的家族下点扩展名什么也不会发生**：不变式会丢弃没有家族的扩展名，
  所以点击被静默丢弃。现在点扩展名会顺带选中它所属的家族（新增
  `withExtensionInFamily`）——想要 `.yml` 本就意味着想要配置文件。
- **家族行只有背景色、没有勾选标记**，而扩展名行有 ✓；两处视觉语言不一致，
  容易误读（自测时我自己就被误导过）。现在家族行也有 ✓，并保留固定宽度的勾选列以保持对齐。
- **已选扩展名在收起家族后就看不见了**（筛选仍在生效）。面板底部现在固定一行
  「已选扩展名 + 値 + ✕」，展开与否都能看到，也能直接取消。
- **触发按钮把家族名和扩展名连在一起**（显示成 `代码.yml6`）。
  现在是 `代码 · yml 6`，且无扩展名桶会显示为「无扩展名」而不是空白。
- **面板的展开状态在关闭后丢失**：现在由外层保持，重开仍是上次的展开集合。

测试：不变量断言重写以区分 `null` 与 `""`，新增 `withExtensionInFamily`
的四项断言（隐式选中实体、保留其他选择、清除时不选实体）。

### Fixed

两级类型筛选的一批交互缺陷（均先实测复现）。主要根因：`extFilter` 是一个自由状态，
没有任何东西保证它与 `typeSet` 一致——一级分类变化时从不触发清除。

- **取消一级分类后二级筛选仍在生效且完全不可见**：`代码 → java → 取消代码` 后，
  扩展名行消失、没有激活的筛选按钮、清除按钮也不出现，但列表仍只显示 4 个 java 文件。
  现在 `toggleType` 同步清掉 `extFilter`（一级一变，二级重置）。
- **切换一级分类会出现「没有文档记录」的假空态**：`代码 → java → 文档` 后卡片数 0、
  页面写「没有文档记录」，实际是残留的 java 在拦截。同上一条修法一并消除。
- **选了第二个一级分类后二级行就消失**：旧规则要求恰好一个家族，而一级从来允许多选。
  现在二级覆盖所选家族的并集（实测 `全部10 / java4 / md4 / ps1 / py1`）。
- **扩展名计数不跟随搜索**：搜索前 `全部6 / java4`，搜索后仍显示同样数字，
  点下去却只有 1 个。现在计数用与列表相同的谓词（除扩展名自身）。
- **清除按钮的显示条件漏了 `extFilter`**：可以处于“有筛选但无清除入口”的状态。
- **搜索时二级行会闪现闪隐**：旧规则“两种以上扩展名才显示”在缩小搜索后会把行藏掉、
  清空后又回来。现在只要选了家族且调查结果非空就保留该行。
- **二级行缺少从属感**：两行都用同一种样式，窄面板下看起来是两个并列的
  筛选器。现在二级行带左侧竖线与缩进，表达主从关系。

### Fixed

- **网格主题下会话收起后就再也进不去了**（真实反馈）。复现路径：
  全部会话 → 点进会话 → 在展开处点会话名收起 → 返回全部会话 → 再点同一个会话，
  没有任何反应（而点其他会话正常）。
  根因在 `SessionCard` 的 `react.memo` 比较器：它比较了形状相关的属性，却漏了
  **`entered`、`headInert` 与 `onToggleCard`** ——而 `onToggleCard` 正是决定“点击是进入还是收起”的属性。
  React 按 `key` 复用元素，所以离开进入态后那张卡片保留了进入态的处理器，
  比较器又认为“没变”而跳过更新。现在这三个属性与 `index`（`onMount` 闭包了它）
  一并纳入比较。
- **筛选栏的排版位移**（真实反馈）。“全部展开”原本是筛选行的末尾子元素，
  带 `margin-left: auto`；而该行会换行，于是它落到类型标签停下的那一行。实测：窄面板下该行
  从 32px 长到 56px，按钮从第一行掉到第二行，下方所有内容跟着下移。
  现在该控件放在不会换行的统计行右端（统计行改为 flex 且 `nowrap`，
  文本占唯一可伸缩格）；实测选中类型标签与搜索前后，按钮 Y 坐标恒定 138px。

### Fixed

按图逐一核对网格主题后修复的六处，每一处都先实测复现、后回归验证。

- **网格看板会出现巨型卡片**：在卡片主题里展开一张卡再切到网格，
  实测高度 595 / 35 / 35 ——正是这个主题本要避免的那个洞。`cardOpen` 跨主题存活，
  而 `cardProps` 算 `open` 时只看 override 与 scope、不看主题。现在网格看板一律收起。
- **进入态残留，切回来会被自动再次送进会话**：进入 → 切紧凑 → 切回网格，会重新回到
  同一会话。`entered` 只有点返回栏和点同一张卡两处会清，切主题、切 scope、
  关分组都不清，而渲染条件会把它暂时藏起来。
- **同一个功能存在两套条件**（上两条的共同根因）：点击处理要求
  `theme === "grid" && scope !== "current"`，渲染器要求 `theme === "grid" && separate`。
  现在收敛为单一判定 `enteredVisible`，并在它变为假时同步清掉 `entered`。
  顺带修掉：切到「当前会话」后进入卡仍在、返回栏仍写「返回全部会话」。
- **进入后筛选无匹配 → 白页且无提示**：卡片整块消失、返回栏还在、任何提示都没有。
  看板用 `hasVisibleRow` 预筛会话，而进入路径没有这道筛选；现在两者一致，
  空态统一走 `emptyText`（实测显示「没有同时匹配「…」的文档」）。
- **合并卡片的头部是可聚焦的无效控件**：实测 `role=button`、`tabIndex=0`、
  `aria-expanded=true`，但网格下点击什么都不做。现在它渲某成普通元素（无 role、无 tab 停靠点、
  去掉折叠符号），右键会话菜单保留；其余主题与会话卡片不受影响。
- **进入态的顶部统计仍描述整块看板**：只显示 1 个会话时仍写「会话 3 · …」。
  现在改为「本会话 · 使用 …」，并在进入态下不再追加全局的筛选/截断后缀。
- **死代码**：`S.cardOpen` 在三套主题里都是 `null`，`100-sections.js` 仍对它分支——
  已删除的「展开卡跨整行」方案的残留。现在该分支和两处声明都已移除。

### Fixed

- **网格主题下点合并卡片会把整个列表折成 35px 一条**。合并卡片的头部长得
  和别的卡片一样，读者会点它；而它没有会话可以进入，于是触发了就地折叠，
  展开的 22 行全部消失（实测 781px → 35px）。现在网格主题下它的头部是惰性的，
  其余主题仍然可以折叠（实测卡片主题 712px → 36px）。

### Fixed

- **网格主题重要漏洞：合并视图点一下没反应**。合并视图只有一张卡片，它的 id 是
  `__flat__`，而抽屉按 id 到 `sessions` 里找会话——找不到就 `return null`，于是点击
  完全没有反应。现在 `__flat__` 解析为合并后的文件列表本身。
  同时合并卡片的 `onToggleCard` 是被单独覆盖的，它绕过了网格判断，
  现在那个覆盖也走抽屉。
- **抽屉里的行键盘不可达**：行传的是 `index: -1`，而 `FileRow` 对 -1 会完全省略
  `data-row-index`，于是箭头键导航（`focusRow` 查就是这个属性）在抽屉里全部失效、
  每行 `tabindex=-1`。现在抽屉拥有自己的 roving index，与看板互不干扰。

### Fixed

- **DNS rebinding 能让任意网页读到台账、并启动本机程序**：同源校验把 `Origin` 和请求自带的
  `Host` 相比，两项都由攻击者决定，等于没校验。实测（手工 HTTP 报文）：`Host: attacker.test` +
  `Origin: http://attacker.test` 的请求让 `/api/file` 返回了台账文档的完整正文，
  `/icon` 拉起了 PowerShell，`/api/open` 已进到启动分支。现在第一步就要求 `Host` 是回环字面量
  （`127.0.0.1` / `localhost` / `[::1]`），`route-check` 从 14 项扩到 23 项并新增 rebinding 矩阵。
- **分类缓存永不失效**：`LEDGER_ENGINE` 从 0.2.0 起没动过，而 12 族分类表已经重写过一次，
  于是实时台账里仍有 **6.4% 的行（113/1760）贴着旧标签**——`.sql` 在「数据」里、
  `.gitignore` 在「其他」里、`git.exe` 没进「二进制」。现在缓存带 `ENGINE_FINGERPRINT`，
  分类规则一改，旧缓存整体作废；`cache-check` 用 13 个真实扩展名断言规则表与 `lib/ledger.js` 一致。
- **程序扫描的三处计数错误**：同一次 `fs` 调用被记两遍（515 对重复、10 个会话共 150 条多余 use）；
  `"dir/" + name` 被当成文件、**目录以文档形式进台账**（8 行打不开的 `app.asar` / `os-services`）；
  失败的程序调用不回滚（73 次失败仍留下 146 行）。三条都有回归用例。
- **跨会话合并视图的幽灵行**：`Math.min(a || Infinity, b || Infinity)` 两边都缺时得到 `Infinity`，
  而 `Infinity` 是真值，于是「只写过、从未读过」的文件跑进了「使用过」，时间戳渲染成
  `NaN-NaN-NaN NaN:NaN`。本机真实数据 26 条共享路径命中，其中 25 条会以错误身份出现。
- **只展示、没写过的文件被算成「创建」**：38 个 `confirmed` 行里有 14 行 `writes` 是 0。
  现在 `confirmed` 要求同一次会话里真的写过；只展示保留 `presented: 1`、`created: null`。
- **`/api/file` 是路径存在性探针**：先 `stat` 再查白名单，403/404/400 三种回应足以判断任意路径
  是否存在。白名单现在排在 `stat` 前面。`/icon` 也只接受「打开方式」枚举过的程序，
  不再对任意 `.exe` 启动 PowerShell。

### Added

- **`read_image` / `modlens_read_image` 与 IDE 写工具进台账**：前者本机有 164 次真实调用，
  后者（`create_new_file` / `apply_patch` / `rename_refactoring` / `move_file` / 安全删除）
  之前完全不记，通过 IDE 新建的文件在台账里根本不存在。
- **两级类型筛选**：第一行是 12 个语义族（文档 / 表格 / 演示 / 图片 / 代码 / 网页 /
  配置 / 数据 / 音视频 / 压缩 / 二进制 / 其它），点中一个后下方浮出第二行：
  **该族里实际存在的扩展名及其计数**，从实时台账算出。
  为什么不写死语言表：真实台账里 1066 个文件有 607 个（57%）挤在同一个
  `code` 类里，其中 `.java` 占 473 个——点「代码」等于不过滤。而任何写死的语言表都会偏向
  当前项目。现在 47% 都是 `.java` 的台账和 90% 都是 `.md` 的台账都能得到有效细分，
  新扩展名出现也不用改代码。第二级只在该族确实有 ≥ 2 种扩展名时出现，
  超过 8 种折叠为「另 N 种」。
- **分类表重写为 12 个语义族**，并补上两个真实缺口：音视频（mp4/mp3/mov 等，
  之前全落进 other）和二进制（exe/dll/so/jar 等）。`categoryOf` 也修了
  点文件与无扩展名文件：`.gitignore` / `LICENSE` / `Dockerfile` / `CMakeLists.txt` 之前全归
  `other`（真实数据里 72 个），现在按意图归入配置或文档。
- **两支新检查**：`registry-check`（市场条目图标真实存在、awesome 列表要位图）、
  `report-check`（静态报告真的能生成，并验证 `engines` 声明与 zstd 版本一致）。

### Changed

- **筛选条件收敛为单一不可变对象**。同一类 bug 连着两轮：先是扩展名条件
  只加到框架那份谓词、没加到卡片那份；然后即使谓词合一了，每个调用方仍在
  手工拼 `{ deletedOnly, typeSet, extFilter, query }`——下一个维度加进来时，又要逐个调用点去接。
  现在整组条件由 `filterConditions()` 生成一个冻结对象，各层只按引用整体传递，
  `rowPasses` 只从这个对象读取。新增一个维度 = 只改 `80-core`，不需要动任何调用方。
- 新增 `filterIsActive` 与 `filterSignature`：前者判断“是否有筛选”，后者把一组条件归约为
  一个字符串，供记忆化卡片判断是否需要重算。两者都从同一对象派生，
  不再有“每个地方自己数一遍字段”的代码。
- 测试客户端 66 → 69：覆盖条件集的不可变性与默认值、签名对每个维度都敏感
  且家族顺序无关、以及“只接受条件集”的结构性守卫。

### Changed

- **类型筛选改为弹出式树形面板**。工具栏只剩一个「类型 ▾」按钮，
  点开是两级树：家族行带复选框，展开后列出该家族的扩展名。
  弹出面板不占工具栏高度，因此不可能再出现排版位移。
- 为什么换：在真实台账上（2262 个文件）一个扩展名占绝大多数（`.java` 占 46%、
  在其家族内占 81%），常驻的第二行把宽度花在只有 1-3 个文件的 chip 上；
  且九个家族里有五个只有一种扩展名，第二级无东西可选。
  树形面板只在真正有选择的地方才展开子列表。
- 触发按钮始终显示当前筛选（全部类型 / 代码 / 已选 N 类 + 选中的扩展名），
  不会出现“有筛选但看不出来”。面板内行与展开状态在点击时保持打开，
  不必每次重开；点拐角只展开、点文字只勾选。
- 删除两个旧行使用的 11 个 i18n 键（`filter.extLabel` / `filter.allExts` /
  `filter.moreExts*` / `filter.onlyExt*` / `filter.only*`），新增 5 个（`filter.typeTitle` /
  `filter.typePick` / `filter.allTypes` / `filter.nFamilies*` / `filter.noTypes`）；
  `category.*` 与 `theme.*` 已归入 i18n-check 的 DYNAMIC（它们经查表动态访问）。

### Changed

- **两级类型筛选合并为单一状态对象**。此前它们是两个独立的 `useState`，
  两者的关系靠约定维护：每个修改家族选择的路径都得记得清掉扩展名，
  忘记的那一条就留下一个看不见的筛选条件（上一版就是这么出错的）。
  现在合并为 `{ families, ext }`，不变式写在 `typeFilterOf` 里并由所有状态变更统一应用：
  **没有家族时 `ext` 恒为空**。变更家族集合会自动使扩展名失效，不再依赖调用方记得。
- 不变式可单独测试：新增 `typeFilterOf` / `withFamilyToggled` / `withExtensionChosen` /
  `familiesOf` / `typeFilterActive` 五个纯函数与 3 项断言（客户端 61 → 64），
  包括“孤立扩展名不能存在”、“删掉最后一个家族必带走扩展名”。

### Changed

- **网格主题的会话卡头改成蓝色强调**：底色用 accent 的 14%、标题用 accent、
  底边用 accent 的 72%。之前是灰底黑字，看上去像一排标签而不是一个可点的看板。
- **进入会话后，点会话名只收起/展开，不再退回看板**。退出只保留顶部
  `← 返回全部会话` 一个入口——之前两个入口都能退，读者想收起一下反而被踢出去了。
  收起状态由独立的 `enteredOpen` 保存，与看板的 `cardOpen` 不冲突，
  每次进入都从展开开始。

### Fixed

- **网格主题里 `cardTitle` / `cardMeta` 各有两处定义**，同一个对象字面量里后者覆盖前者，
  于是新加的蓝色和 700 字重被静默丢掉（实测标题仍为 `rgb(28,31,35)`）。已删除重复项。

### Changed

- **网格主题：抽屉改为「进入式」**。抽屉会遮挡它本该辅助的看板，这个
  方案被否掉了。现在「全部会话」点一个会话，整个看板换成该会话的全宽卡片，
  顶部一条 `← 返回全部会话`；不遮挡、无空洞、无位移。
  「当前会话」本来就只有一张卡，保持就地展开。

### Fixed

- **网格主题进入不了**：上一版引用了不存在的变量 `styleTheme`（实际叫 `theme`），
  `undefined === "grid"` 恒为 false，于是点击静默失效。`node --check` 抓不到这种错。

### Changed

- **网格主题：点开一个会话改为右侧抽屉**，不再就地展开。
  就地展开在看板里是不成立的：一张卡片长成几倍于邻居的高度，网格无法回填
  旁边的空洞，后面每张卡片都被推下去。试过的三种写法都不行：
  展开卡跨整行（一张突然变宽，看着像布局坏了）、`grid-auto-flow: dense`
  （只有两列时回填不了剩下的空洞）、布尔层展开（高度仍不齐）。
  现在看板一动不动，会话在右侧抽屉里列出文件（实测看板三张卡高度始终 35px）。
  抽屉用 `bgBase` 做表面（而不是面板自己的 `bg`，否则在着色的网格主题里会溶在一起），
  并带一层半透明蒙层。其余两套主题仍然就地展开。

### Changed

- **网格主题行内元素错位**：只绑定了列、没绑定行，会话徽章被自动放置到隐式的
  第二行并溢出 30px 的行框（实测文件名 y=-6、徽章 y=+25，同一个盒子里两行内容）。
  现在每个单元格都显式写了 `gridRow: "1"`。
- **「已删除」标记没有固定列**，带它的行会把文件名和计数整体右移一列，
  于是一半行看起来是错位的。现在钉在第 4 列。
- **网格主题：关掉「区分会话」后卡片挤在左侧一条**。合并视图是**一张**
  卡片装下所有会话，而 `repeat(auto-fill, minmax(230px, 1fr))` 给每张卡片分配了
  一个 230px 的列，于是那张卡片占了左边一条、右边全空。
  改成 `auto-fit`：空轨道会折叠，单卡片自动铺满整行（实测 485px），
  多卡片仍然并排成看板（实测 245px × 2 列）。
- **网格主题行高 50px → 31px**：宽卡片里两行布局的第二行只装了计数和时间，
  大片空白。现在改成单行：`图标 | 会话徽章 | 文件名 | 已删除 | 读写·大小 | 时间`，
  一屏能看 15 个文件而不是 6 个。


- **三套主题**：保留 `card`（默认）与 `compact`，新增结构完全不同的 `grid`（卡片平铺成看板）。
  下拉列表的顺序由 `THEME_ORDER` 统一提供，不再在两个文件里各写一份。
- **`engines` 提到 `>=22.15`**：`tools/report.mjs` 用的是 `zlib.zstdDecompressSync`，它在 22.15
  才有，而 CI 从没跑过 report，所以这个不一致一直没被发现。CI 现在会跑它。
- **回放成本已量化，子线程方案被否掉**：16.7 MB 的会话一次回放 446–1800 ms，其中插件自己的折叠只有
  17 ms，其余全是宿主 `readSession` 解码日志。把折叠挪进 `worker_threads` 实现过、实测后撤回——
  21 391 个事件的数组有 54 MB，结构化克隆一次 451 ms，改成子线程会让每次回放慢约 25 倍。
  真正有效的手段是**不要重复回放**（闭合会话的 `size:mtime` 精确戳 + 活跃会话的重放下限），这两条已经在了。
- **npm 包带上整个 `docs/`**：之前只列了两张 overview 截图，README 其余 7 张在发布包里是死链。


## [0.5.0] - 2026-11-11

### Added

- **文件图标三级降级 A > B > C**：文件行前的小色块换成真实图标。
  **A** 是 DSH 自己的 `FileTypeIcon`（`@deepseek-ai/dsh-client-ui-primitives` 导出，用 `require`
  探测，和 20-assets.js 加载 tab 插画同一套机会式写法）。实测 DSH 0.2.2-rc.1 里该包在构建期被内联、
  未注册为 client 模块，所以这一档通常落空——但探测零成本，将来宿主一旦暴露就自动生效。
  **B** 是 Windows 真实的关联图标：宿主新增 `GET /doc-ledger/fileicon?ext=<ext>`，用 shell32 的
  `SHGetFileInfo` 按扩展名提取，缓存在 `~/.dsh/doc-ledger-fileicons/`（一个 `.md` 提取一次）。
  插件进程拿不到 Electron 的 `app.getFileIcon`（`process.versions.electron` 为 undefined，也没有
  `electron` 模块），这是等效替代。实测已能取到 IntelliJ 的 Java 图标、JSON 大括号、Markdown 的 M。
  **C** 是自绘徽标（扩展名前几位 + 类型色），永远可用，同时兼任 B 的加载占位与 404 兜底。
  踩坑两处：`Add-Type -TypeDefinition` 必须显式 `-ReferencedAssemblies System.Drawing`，
  且 here-string 脚本必须用真实换行拼接——用 `"; "` 拼成一行会让 `@'...'@` 编译失败，而且不留痕迹。
- **四套可切换的视觉主题**：`compact`（原版，默认）/ `airy`（留白分层）/ `table`（表格化对齐）/
  `card`（浮起卡片 + 阴影）。工具栏新增「主题」按钮循环切换，选择写入 `localStorage`。
  `70-styles.js` 从一张常量表重构成 `buildStyles(theme)` 工厂，58 个 key / ~330 处引用不变，
  颜色全部改用宿主主题 token（`--dsw-alias-*`），深浅色都跟随。memo 组件通过 `useStyles()`
  订阅主题，切换时不再需要刷新。
- **行内信息减负 + 三档视觉层级**：每行只显示**一个**时间戳，由所在分区决定（使用过→最近使用、
  修改→更新时间、创建→创建时间），不再重复打印「创建 + 修改」两个几乎相同的时刻。文件名加粗
  为主色（锚点）、路径与读写计数降为 11px 弱灰（背景）、时间固定 72px 右对齐成一列（等宽数字）。
  修掉了面板底部长期存在的横向滚动条，行高从「有的 1 行有的 2 行」统一为 23px。
- **两套完整截图**：英文 README 用 `docs/en-*.png`（7 张，`?locale=en` 实拍），中文 README 用
  `docs/zh-*.png`（7 张）；`screenshots.json` 同时列出 14 张。
- `tools/readme-check.mjs` 再加两条（共 9 项）：两版引用的图片必须真实存在、
  英文版只用 `en-*`、中文版不用 `en-*` —— 改名忘了改引用会立刻被 CI 抓到。

### Added

- **行内显示文件大小**：读写计数后面接 `· 4.2 KB`。大小来自宿主的 `statOf()`——它原先就为
  `exists` 做过一次 `statSync`，现在同一个 stat 顺带返回 `size`，所以**没有新增任何 IO**。
  大小属于「磁盘当前状态」而不是日志，因此和 `exists` 一样按 20 秒 TTL 缓存、不进 ledger 缓存：
  文件长大不会产生新事件，缓存住的大小一写入就是错的。已删除的文件不给大小（没有真实值可报）。
  宽度上它并进 `io` 那格而不是新开一列：380px 面板的行宽预算已经很紧，"读2/写1 · 4.2 KB"
  是同一个事实。

### Changed

- **四套主题按真实设计系统重做**，不再是「同一张表换几个数值」。参考是读过的两个实现：
  shadcn/ui 的 `globals.css`（一个 `--radius` 展开成五档；所有半透明值用 `oklab` 混合，
  这样 6% 的淡底在白底和近黑底上看起来一样浓）和 VS Code 的 `explorerviewlet.css`
  （密集行固定 22px 且 `line-height` 等于行高、`flex-wrap: nowrap`、`min-width: 0` +
  省略号——这三点才是一张窄表能读的原因）。据此：
  - **紧凑**：VS Code 密度，22px 行、发丝分隔线、无装饰；
  - **留白**：去掉所有分隔线，靠留白分组，字号加大一档、靠字重承担层级；
  - **表格**：等宽文件名 + 斑马纹 + 数字右对齐的等宽数字，分区标题大写加字距；
  - **卡片**：浮起的面板，卡片头部有 3px 强调色竖条 + 阴影 + 大圆角 + 浅灰底。

### Changed

- **去掉时间轴主题**，只留卡片（默认）、紧凑、网格三套。
- **网格主题重做行布局**：之前每行是一段 flex 换行布局，图标会被
  `flex: 1 1 100%` 的文件名挤到单独一行，于是每行占三行高（实测 64px）、
  一张卡片只能放六个文件。现在改成 CSS Grid 两行：
  `图标 | [会话徽章] 文件名 | 已删除` / `… | 读写·大小 | 时间`，实测 50px。
- **网格主题现在能看出文件属于哪个会话**：不勾选「区分会话」时，所有会话的文件
  混在一张卡片里，而网格主题又删了路径列，会话标签只剩 10px 挤在
  文件名和计数之间——一堵看不出来历的名字。现在徽章提到行首、带底色，
  沿着一列往下扫就能分群。

### Fixed

- **单独打开一个会话显示「本会话还没有文档记录」**，而同一个会话在「全部会话」里
  列出 15 个文件。原因：`scope=current` 也走了页面切片 `normalizeRecords(listed, limit)`，
  而 `listSessions()` 的顺序和界面的 createdAt 排序不同——真实案例排在 63 个会话的第 35 位，
  默认 limit 是 40，但它前面有 6 个空会话被丢弃，于是它被挤出了切片，
  `scope=current` 在一个不再包含它的数组里筛选。
  修法：先从**全量**列表里挑出目标会话，再对结果分页；分页只对「全部会话」有意义。
  `normalizeRecords` 也提到模块级并导出，新增回归断言守着「非正数 limit = 不切片」。

### Fixed

- **搜会话 ID 搜不到东西**：从会话菜单复制一个会话 ID，粘进搜索框搜不出任何结果。
  两处都缺：宿主的 `slimFile` 没有把 `sessionId` 放进每行，客户端的 `matches()`
  也从来没把它算进 haystack。现在每行都带着 ID，且带不带 `session-`
  前缀都能命中（粘帖时两种写法都可能）。真实案例：
  `session-c1a01f6e-a6ac-42e4-b4d3-3ef4146664bc` 本身数据完全正常（15 个文件、全部存在），
  只是搜不到。
- **时间轴主题的圆点和文件图标重叠**：实测两者间距 -4px（也就是叠在一起），
  看起来像一抹污渍而不是时间轴。沟槽从 26px 加宽到 34px，分三段：竖线 @12px、
  圆点 @9px（7px 宽，正好覆盖竖线）、图标 @34px，间距从 -4px 变为 +9px。
  圆点也改成按文件类型着色，一串时间轴读起来是彩色事件而不是一排同色点。
- **网格主题恶性退化为单列**：`minmax(300px)` 和 `270px` 在 520px 侧栏里都只能放一列，
  看起来就是“多了一点修饰的列表”。算一下就知道：520 - 20(padding) - 10(gap) = 490，
  490 ÷ 2 = 245，所以下限必须 ≤ 245 才能两列。改为 230px，实测卡片 245px × 2 列。
  代价是宽度不够时文件名会截断——这是物理限制，已确认接受。

### Fixed

- **客户端诊断通道整条是死的**：`report()` 以 `window.__DOC_LEDGER_DEBUG__ === true` 为前提，
  但整个代码库没有任何地方设置这个全局，因此 17 处 `report()` 调用全部静默返回，宿主日志
  从 11-04 起就没再更新，把 `config.debug` 设成 true 也没用。
  现在宿主新增 `GET /api/config` 暴露 `{ debug, maxSessions }`，客户端在 `applyInner` 最前面
  读取并设置标志。因为 config 是异步拿的，早期报告（`eval`、`apply: enter`、`tab-ok` 这些
  恰恰最有用）会先进入 pending 队列，拿到答案后要么补发（debug 开）要么丢弃（debug 关）。
  修完立刻可用，日志确认了 `apply: tab-ok`、`host-preview:yes`、`session-nav:yes`。
- **上一轮对 A 档的判断是错的**，这里更正：`@deepseek-ai/dsh-client-ui-primitives` 不是
  「构建期内联、插件取不到」，而是**平台 seed 表里的十个模块之一**。模块系统的 require 是
  `if (this.seed.has(spec)) return this.seed.get(spec)`，seed 表由 `function YZ()` 返回，
  里面明确列着 `"@deepseek-ai/dsh-client-ui-primitives": FU`，且 DSH 自己的打包代码直接读
  `_deepseek_ai_dsh_client_ui_primitives.FileTypeIcon`（具名导出、名字未压缩）。
  真机日志已验证 `tier-A: ok`，也就是说文件图标**现在走的就是 DSH 自己那一套**，
  视觉与其他界面完全一致；B 档（shell32 系统图标）只在 A 缺位时才会渲染。
- **FileGlyph 的条件 hook 顺序**：A 命中时提前 return，而 `useState` 原先在那之后，
  两次渲染之间 hook 数量会变（React 会拒绝）。现在所有 hook 都在分支之前无条件调用。

### Fixed

- **未支持语言的兜底**：宿主的 fallback 链终点是英文，所以日/韩/俄等没有字典的语言会显示
  **英文**。此前 `t()` 一律退回中文、复数规则仍按用户所选语言算，会出现「英文句子 +
  中文/日文复数形态」的不一致（如 `1 files`）。现在 `setFallback({ zh, en })` 同时接两份
  字典，`pluralLocale()` 把 zh 以外的语言都按 en 选复数；`readActiveLocale` 读不到宿主
  语言时也返回 en，不再谎报中文。
- 英文界面里三处中文全角标点：分区标题的 `（{count}）`、预览信息行与提示行的 `　·　` 分隔符。
  前两处改成字典项 `section.titleWithCount` / `ui.sep`（中文全角、英文半角）。

### Added

- `docs/release-v0.4.0.md` / `.en.md`：本版 Release 正文双语版；
  `tools/release-notes-check.mjs`（并入 `npm test`）断言每个 release note 都有英文孪生、
  两版 `##` / `###` 数量一致、配图 URL 钉在同一 tag、英文版无中文残留。
- **`npm test` 现共 101 项**：引擎 7 + 解码 10 + 路由/安全 14 + 缓存 8 + 客户端 43
  + i18n 179 个 key 的完整性 + 双语 README 一致性 10 + Release notes 一致性 9。
  `readme-check` 新增一条：两版 README 声明的总数必须一致，且分项相加必须等于该总数。

## [0.4.0] - 2026-11-10

### Added

- **已发布到 npm**：`dsh-doc-ledger@0.3.0`（<https://www.npmjs.com/package/dsh-doc-ledger>），
  装法与 GitHub tag 等价，少一次 clone；README 补了 npm 徽章与 `"dsh-doc-ledger": "0.3.0"` 写法。

### Changed

- 准备 npm 分发：去掉 `private`、`files` 增补 `CHANGELOG.md` / `SECURITY.md` / `docs/overview.png` / `docs/i18n.md`，
  加 `publishConfig.access = public`（代码与 0.3.0 一致，只影响打包内容）。
- **C-3 第一层：客户端源码分片**。`client.js` 拆成 `src/client/*.js` 14 个按职责命名的片段，
  `tools/build-client.mjs` 按固定顺序确定性拼接回产物（SHA256 与原文件一致，零新依赖、无打包器）。
  新增 `npm run build:client` / `npm run check:client`，CI 多一步「产物未漂移」门禁。
- **新增 32 项客户端纯函数回归**（`tools/client-core-check.mjs`，用 `node:vm` 求值真实源码片段）：
  分词 AND、排序、跨会话合并、格式化、高亮区间合并、`dsh-resource://` 地址。
  `npm test` 现共 **71 项断言**。
- 多语言现状与完整补齐路线写入 `docs/i18n-plan.md`；`tools/i18n-extract.mjs` 自动生成
  `docs/i18n-strings.md`（209 处中文串 / 165 条唯一，含首次出现位置）。
- **界面完整双语（zh / en）**：面板全部文案收敛进 `src/client/10-locale.js` 的字典
  （159 个 key，zh/en 一一对应），渲染处统一走 `t("key", params)`；组合句改成整句 +
  `{占位符}`，不依赖宿主是否支持插值。新增 `src/client/05-runtime.js`（`t` 兜底 +
  `setTranslator`）——`apply()` 之前回退中文、绝不显示裸 key。
- 求值期常量表（`CATEGORY_LABEL`、排序键数组）改存 **key** 而非中文，渲染时经 `t()` 解析，
  避免语言切换后中文被冻死。
- 新增 `tools/i18n-check.mjs`（在 `npm test` 与 CI 中）：zh/en 键集合一致、无空值/TODO、
  所有 `t()` 引用有 key、字典无死条目、占位符集合一致。
- `tools/harness/` 支持 `?locale=zh`（默认）/ `?locale=en`，用真实字典渲染，便于双语验收。
- **复数支持**：`t()` 接入 `Intl.PluralRules`，按数字参数选 `<key>_one` / `<key>_other`；
  英文得到 `1 file` / `2 files`，中文两种形态同值、行为不变。多计数句（"filtered N files / M
  sessions"）拆成两个可独立复数的片段，避免一个 count 只驱动一处形态。
- **README 全量双语**：`README.md`（英文，默认）与 `README.zh.md`（中文）互相链接；
  新增 `tools/readme-check.mjs` 断言两版小节数量一致、语言互链、英文版无中文残留、都引用当前版本号。
- **「踩过的坑」按统一骨架重写**（两版一致，4 个三级小节：宿主 API 契约 / 运行时与平台 /
  前端渲染 / 缓存测试其它），每条按**现象 → 根因 → 修法**组织；`readme-check` 增加两条：
  四小节在两版中的位置必须一致、两版所有内部锚点必须能解析。
- **英文界面截图** `docs/en-overview.png`（`?locale=en`），已加入 `screenshots.json`。
- 求值期常量表 `CATEGORY_LABEL`、排序键数组改存 key（见上），未知分类回退到本地化的「其他 / Other」。

## [0.3.0] - 2026-11-09

### Added

- `tools/route-check.mjs`：宿主路由与安全回归（14 项，真 HTTP server 打到真实 handler），
  并入 `npm test` 与 CI。
- `tools/harness/`：可提交的 UI 验证工具（真 `client.js` + 假 cordis ctx + 合成台账），
  `npm run harness` 起本地页，fixture 覆盖多词搜索 / 已删除 / 子代理会话 / roving tabindex。
- `tools/cache-check.mjs`：缓存决策回归（8 项：精确 stamp / TTL 回退 / 闭包限制），
  `ledgerReusable()` 从 `replay()` 里提出来导出，便于脱离宿主测试。
- 「全部折叠」时清空已挂载卡片集合，下次展开只挂视口附近，减少一次性重建的行数。
- **live 会话重放下限**（`LIVE_REPLAY_FLOOR_MS = 15 s`）：静默轮询在 15 秒内直接复用上一次折叠结果，
  `force=1`（刷新按钮）与 `timing=1` 仍然全量重放。
- **搜索支持多词 AND**：空格分隔的每个词都必须命中，各词独立高亮、重叠区间合并；无结果文案同时列出所有词。
- **子代理血缘跳转**：会话 payload 新增 `parentSessionId`，卡片菜单多出「跳到父会话 / 跳到子会话：<标题>」。
- **行列表用 roving tabindex**：每张卡只有一行可 Tab 到，卡内 ↑/↓/Home/End 移动（40 卡展开从 400+ 停靠点降到 40）。
- 快速查看弹窗底部路径可点击复制。
- `.github/ISSUE_TEMPLATE/bug.yml`：问题模板要求填 DSH 版本、平台与 `timings`。
- `SECURITY.md`、`.editorconfig`、`.github/dependabot.yml`（自动升级 Actions 版本）。
- `docs/plugin-registry-entry.json` + `docs/market-submission.md`：插件市场索引的提交素材与步骤。

### Changed

- README 顶部加徽章、英文摘要、首屏截图与「30 秒上手」；安装步骤改为 `github:` 托管依赖。
- `package.json` 补 `author` / `repository` / `homepage` / `bugs`；`check` 覆盖全部 9 个源文件。
- `LICENSE` 版权人改为 LuoShanHui。
- 新增 `.gitattributes`：`* text=auto eol=lf`，二进制不入行尾转换。

### Fixed

- 窄窗口（<640 px）下快速查看弹窗的分裂按钮只保留程序图标，文件名不再被挤成三四个字。
- roving tabindex 只统计真正渲染出来的行：此前第一段折叠时整张卡没有可 Tab 的行，方向键也会跳错行。

### Dependencies

- `actions/checkout` 4 → 7、`actions/setup-node` 4 → 7（dependabot）。

## [0.2.0] - 2026-11-06

首个公开版本。

### Added

- **引擎**：从 DSH 会话事件折叠每个会话的文档台账，三条写入通道（`write`/`edit` 工具、PTC 程序内
  `fs.writeFileSync`、绝对路径字面量），失败调用回滚，工作目录随 `working_directory` 切换。
- **面板**：右侧 Sidebar tab；当前会话 / 全部会话两种视图；类型 chip + 「已删除」筛选；
  `✕ 清除筛选`；搜索（防抖 150 ms、命中高亮）；每分区独立排序；拆分「创建 / 修改」；
  每行建/改时间；懒挂载 +「全部展开」分片提交；导出 Markdown / CSV / 路径 / 摘要；
  8 秒静默轮询（`rev` 不变时零重渲染）；偏好写 `localStorage`。
- **预览**：默认交给宿主文档预览（`sidebarRight.openResource`，8 种渲染器）；
  `Shift+回车` 走自带弹窗（BOM / UTF-8 / 按行 GB18030 解码、200 KB 上限、截断与解码提示、ETag 304）。
- **打开与定位**：注册表枚举该扩展名全部关联程序 + 真实图标（PowerShell 批量抽取、磁盘缓存、
  LRU）；`explorer.exe /select` 定位并把窗口提到前台；系统「打开方式」对话框。
- **会话导航**：右键会话卡片复制名称 / ID，或跳转到该会话（`uiWorkspace.openSession`，
  可选依赖，缺失时自动隐藏该项）。
- **静态报告**：`node tools/report.mjs` 生成自包含 `report.html`。
- **安全**：同源校验（`Sec-Fetch-Site` / `Origin` / `Referer`）、台账路径白名单、启动程序 POST-only。
- **测试**：`npm test` —— 引擎 7 项 + 解码 10 项。

### Notes

- 仅在 Windows、DSH `>=0.2.0-rc.1 <0.3.0-0` 上验证；依赖宿主内部 API，宿主改接口时需要跟进。
