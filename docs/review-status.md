# 评审落地状态（0.7.0 / 0.8.0 / 0.8.2 / 0.8.3 / 0.9.0 / 0.9.1 / 0.9.2 / 0.9.3）

> 对应内部评审记录 `dsh-doc-ledger-optimization-review-2026-11-20.md` 的 §14 执行顺序。
> 本文件只记录「做到哪、怎么验、还剩什么」，事实以代码与 `npm test` 为准。

## 0.9.3（已发布 2026-12-18）

0.9.3 是 0.9.2 的文档口径补丁版：功能代码与 0.9.2 完全一致。`dsh-doc-ledger@0.9.2` 于 2026-12-18 发布到 npm（`latest = 0.9.2`，gitHead `3c0e84599500df1d8c2100bd327aa24f890dd71a`），但 0.9.2 发布包内 README / CHANGELOG 仍是发布候选口径（写「尚未发布」），npm registry 的 `readme` 字段被判 stale；npm 元数据不能原地修改，按 `release-gate` 指引前滚发布 0.9.3，把文档切到 released 终态并更新跨平台一致性断言与计数。

| 落地项 | 落点 | 验证 |
|---|---|---|
| 版本与文档终态 | `package.json` 0.9.2 → `0.9.3`；README×2、SECURITY、CHANGELOG、market-submission、registry/awesome 描述改为已发布口径；新增 `docs/release-v0.9.3.md` / `.en.md` 与 `docs/acceptance-0.9.3.md` | `npm run check:docs` 20 项；`release-gate` 六份文档同为 `released` |
| 跨平台一致性断言 | `tools/docs-consistency-check.mjs` 改为「实验性 + 三平台支持 + 保留 Windows x64」，禁止活跃文档自称 Unreleased（历史段落保留） | `docs-consistency` 20 项；`readme-check` 11 项；`release-notes-check` 53 项（13 版本） |
| 门禁与发布核验 | `npm test` 合计 **441 项 / 22 支**（Windows 本机实际通过 440 项，1 项原生 POSIX 显式跳过）；`npm run check`、`check:client`、`check:ui`（23 条）、`pack:smoke`、`acceptance:auto`（A 层 19 项）均通过 | 干净副本与工作区复跑；`node tools/release-gate.mjs` 对外部真值 PASS |
| 发布动作（2026-12-18） | `main` 合并 `feat/cross-platform-macos-linux` 并推送；`v0.9.2`、`v0.9.3` tag 推送；npm `0.9.2`、`0.9.3` 发布；GitHub Release `v0.9.2` / `v0.9.3` 创建 | `npm view dsh-doc-ledger version` = `0.9.3`；`docs/plugin-registry-entry.json` 追加 0.9.2 / 0.9.3 真实 commit 与时间戳 |

验证（2026-12-18 发布后工作区）：`npm test` **441 项 / 22 支**（Windows 本机实际通过 440 项，1 项原生 POSIX 显式跳过），`npm run check:ui` **23 条**无头契约，`npm run check:client` 逐字节一致，`npm run check:docs` **20 项**通过，`npm run check` 语法链通过。发布收尾记录见 `docs/acceptance-0.9.3.md`。

## 0.9.2（已发布 2026-12-18）

0.9.2 把 0.9.1 之后的跨平台扩展纳入正式发布：`package.json` 从 `0.9.1` 升到 **`0.9.2`**，改动提交在分支 `feat/cross-platform-macos-linux` 并合并到 `main`；2026-12-18 发布到 npm（`latest = 0.9.2`，gitHead `3c0e84599500df1d8c2100bd327aa24f890dd71a`）并打 `v0.9.2` tag。下方表格保留 0.9.2 发布候选时的验证记录。

| 落地项 | 落点 | 验证 |
|---|---|---|
| 跨平台目标矩阵 | `package.json` 的 `os` 与 `dsh.bundle.platforms` 均为 `win32` / `darwin` / `linux`；新增 macOS Apple Silicon Desktop 与 Linux x64/arm64 Web/CLI（Linux 仅回环或 SSH 隧道） | `docs-consistency` 断言两处声明一致；`compat-check` 6 项（installed `0.3.0-rc.3`） |
| 路径方言与授权 | `lib/path-dialect.js`（三方言、macOS 折叠 + Unicode 规范化、Linux 区分大小写）；POSIX allowlist + `fs.realpathSync.native` 内核语义授权 | `path-dialect-check` 12 项、`route-platform-check` 11 项（本机 10 executed + 1 native POSIX skipped；CI run 50218247700 在 Linux/macOS runner 执行全部 11 项） |
| POSIX 能力委托与降级 | 新增 `lib/desktop-files.js`；`desktopFiles` 可选，缺席时只读降级 `backend: none`；`choose` 501；POSIX `/icon`、`/fileicon` 204 no-store | `route-check` 61 项、`client-core-check` 120 项、`report-check` 10 项 |
| 数据与缓存 | 新增 `lib/dsh-home.js`；非空 `DSH_HOME` 生效；ledger/exists 缓存 schema v6 按方言与 identityVersion 隔离 | `cache-check` 20 项；本机运行态缓存实测 `version=6`、`dialect=win32`、`identityVersion=1` |
| 客户端与文档 | 客户端按 `runtime.capabilities` / `desktop` 门控；i18n 425 keys；新增跨平台契约、验收记录与 0.9.2 release notes | `check:client` 逐字节一致（302942 字节/24 分片）、`check:ui` 23 条无头契约、`readme-check` 11 项、`release-notes-check` 49 项、`docs-consistency` 20 项 |
| 0.9.2 本机安装与实跑 | DSH Desktop `0.3.0-rc.3`（Windows，Node v24.22.1）加载工作区修改版 | 文档台账面板打开、当前会话（10 条）/全部会话（110 个会话）切换、刷新正常；客户端日志 `data: all ok sessions=110 partial=false`；无新增客户端错误 |

验证（2026-12-18 工作区，0.9.2 发布候选时；当时合计 **437** 项、**22** 支，Windows 本机实际通过 436 项，1 项原生 POSIX 显式跳过），`npm run check:ui` **23 条**无头契约，`npm run check:client` 逐字节一致，`npm run check:docs` **20 项**通过，`npm run check` 语法链通过，`node tools/compat-check.mjs` 6/6。发布动作尚未执行：本版**尚未发布**到 GitHub Release 与 npm，验收清单见 `docs/acceptance-0.9.2.md`。

## 跨平台扩展（0.9.2 发布候选 · 已提交并推送分支 `feat/cross-platform-macos-linux`；未合并、未发布；以下为 0.9.2 发布前的归档记录）

> 交接与修复归档 · 2026-12-17；2026-12-18 增补分支提交、GitHub Actions 真机 CI 与 native realpath 修复。本段记录当前未发布扩展；以下各版本小节保留史实。t7 独立审查首轮为 **FAIL / needs_revision**；修复由 t10/t11/t12/t14/t15 及文档 owner 落地后，reviewer 对 t7 的第二次独立只读复验结论为 **PASS**：R1–R9 全部关闭，无未解决 blocker/high，新增 findings 0（复验未改文件）。t8 最终集成在 Windows 本机完成文档/验收归档与本地门禁重跑，证据见 [跨平台验收记录](acceptance-cross-platform.md)；这不代替真机/CI 验收，也不表示跨平台版本已发布。随后扩展提交并推送分支 `feat/cross-platform-macos-linux`，GitHub Actions run `50218247700`（commit `a8b7bd0`）8/8 jobs 通过；真实安装态宿主验收仍未运行。

- **四项用户决策：** Linux Web/CLI 仅本机回环或 SSH 隧道，不新增 trusted-host 或远程浏览器放行；保持 DSH `>=0.2.0-rc.1` 兼容，`desktopFiles` 可选且缺能力只降级原生动作，Win32 fallback 只在 win32；接受无 choose 对话框、无真实按扩展名文件图标；macOS 按默认大小写不敏感 APFS 做等价身份（大小写折叠 + Unicode 规范化），Linux 保持大小写敏感。
- **正式目标矩阵：** Windows x64 Desktop（保留）；macOS Apple Silicon Desktop；Linux x64/arm64 Web/CLI。macOS Intel、Windows ARM64、Linux 桌面 GUI、鸿蒙不在正式支持清单；未知平台 fail-fast。
- **契约：** 冻结范围、接口、风险和验收矩阵见 [跨平台契约](cross-platform-contract.md)。其编号正文是 t1 历史冻结稿，顶部及 §13.2 记录实施后的修订；以用户四项决策和实际代码/最终验收为准。
- **实现落地（t2/t3/t4 报告，后经 t7 审查及 t10/t11/t12/t14 修复）：** `lib/` 新增/接线路径方言与本机 DSH_HOME、exists 缓存 v6 方言隔离、记录头正确性、可选 desktopFiles 委托、POSIX 静态图标 204；客户端按 runtime capabilities 门控菜单/预览与宿主应用图标/Tier C 回退，i18n 增补跨平台文案。未修改既有 Windows backend 安全边界。文档仅记录报告与可核验的基线，不替代独立审查或真机验证。
- **兼容基线更新（本机实跑）：** 本机实际安装并运行 DSH 0.3.0-rc.3；t6 已更新 MUST_SUPPORT / VERIFIED_AGAINST 并处理旧 os fixture，文档 owner 本轮实跑 `node tools/compat-check.mjs` 得 `ok - 6 compat checks`（输出 installed 0.3.0-rc.3）。rc.1/rc.2 的已验证史实仍见 [兼容性说明](compatibility-0.3.0.md)；本轮没有逐包 diff，也没有旧 DSH 0.2.x 或 POSIX 真机验证。
- **结构预算复核（2026-12-17，lead 裁决）：** `tools/structure-check.mjs` 的 reviewed ceilings 调整为 `index.js` 3100→3600 行（`apply()` 2600→3100）、`src/client/80-core.js` 1250→1450 行；`120-frame-inner.js` 与 `lib/ledger.js` 不变。原因是本轮新增 POSIX 桌面路由/能力探测与方言身份路径处理，生产代码实际增长到 `index.js` 3505 行（`apply()` 2966）、`80-core.js` 1385 行；本轮不做大拆分，调整后仍通过结构门禁；t7 复核认为明示抬限可接受，t15 已按当前实测同步路线图与文档，t8 最终集成重跑结构门禁通过，并已由第二次独立复验关闭。后续若继续增长应优先拆模块而非再抬上限。
- **最终本机实跑（2026-12-17，t8 集成，Windows，Node v24.22.1）：** `npm.cmd test` **exit 0**：22 支声明合计 433 项，其中 412 项实际通过 + 1 项原生 POSIX 显式跳过 + 20 项 docs-consistency 检查，即本机实际 432 项通过、1 项跳过，**不是 433 项全部实际执行通过**。其中 `route-platform-check` 输出 `ok - 11 route platform checks (10 executed, 1 skipped on this host)`，原生 POSIX 分支没有执行；`report-check` 得 `ok - 10 report checks`（含 R4 的空 `DSH_HOME` 回退与 `--root` 优先）；`readme-check` 得 `ok - 11 README parity checks`；`docs-consistency-check` 得 `ok - 20 docs consistency checks`。额外的 t8 集成门禁结果、命令与限制见 [跨平台验收记录](acceptance-cross-platform.md)。`npm.ps1` 受本机执行策略阻止，因此用 `npm.cmd`。
- **GitHub Actions 真机实跑与后续修复（2026-12-18）：** 分支 `feat/cross-platform-macos-linux` 已提交并推送（`34abf90` 跨平台实现，`ac1cbde`/`53efa83`/`7377c10`/`6b1f675`/`0ecd164` 为 POSIX CI fixture 适配与诊断，`345e9c6` 为 native realpath 修复，`a8b7bd0` 为行数文档同步），未合并、未打 tag、未发布。首轮真机 CI 暴露 Node 的 JS `fs.realpathSync` 会先按词法 `path.resolve` 折叠 symlink 后的 `..`，与内核打开路径不一致；`345e9c6` 将 POSIX 授权和测试期望改用 `fs.realpathSync.native`，并补 `rawReal !== decoyReal` / 目标一致性诊断断言。最终 GitHub Actions **run `50218247700`（commit `a8b7bd0`）8/8 jobs 全部通过**：`check`（Linux x64，`ubuntu-latest`）、`check-windows`（Windows x64，唯一 `DOC_LEDGER_REQUIRE_UI=1` 硬门禁）、`check-linux-arm64`（`ubuntu-24.04-arm`）、`check-macos-arm64`（`macos-15`），各 Node 22/24。日志观察到 Linux x64/arm64 与 macOS arm64 均实际执行全部 11 项 route-platform checks（原生 POSIX symlink+`..`/allowlist/realpath），`route-platform` 无 skip；Linux arm64 无 Chrome/Edge 时无头 UI 显式跳过，Linux x64 与 macOS arm64 通过 23 条无头 UI 契约，Windows 通过 23 条无头 UI 硬门禁。CI 只跑纯 Node、不安装 DSH 宿主，不等于真实安装态宿主验收。独立只读 delta 审查（`posix-delta-reviewer`，未改仓库）对 `345e9c6`+`a8b7bd0` 结论 **PASS**：无 blocker/high/medium；仅 1 条 low（正向 secondary 目标只在 `/api/file` 覆盖，`/api/open`/`/api/openwith` 共享 `verifyPosixDesktopTarget` 且 rawEscape 三路由均覆盖，非阻断）与 1 条 nit（`index.js` 注释缩进、`docs/roadmap.md` 审查日期仍写 12-17，数字本身正确；路线图日期随后在文档同步中改为 12-18）。
- **独立复验结论、t8 与外部验收：** reviewer 的 t7 第二次复验为 PASS，R1–R9 已关闭，无未解决 blocker/high、新增 findings 0；这是对不同实现尝试的独立只读结论，不是文档 owner 自评。t8 最终集成已完成本地文档归档与上述门禁重跑；仍未验证真实安装态 macOS Apple Silicon 上的应用打开/reveal/openWith、宿主应用图标、权限拒绝/取消、默认 APFS 真卷等价与符号链接；Linux x64/arm64 Web 与真实安装态宿主、SSH 隧道的回环/origin 边界、headless 降级仍未验证；旧 DSH 0.2.x 宿主上的 core 与降级尤其旧 POSIX 没有验证。CI 四 job 已在 GitHub Actions run `50218247700` 实际运行并 8/8 通过（见上一条），但只覆盖纯 Node 自动套件与真实 runner 文件系统上的原生 POSIX 分支，不安装/不运行真实 DSH 宿主。未执行的真实安装态验收项保持未验证。

### t7 审查发现与修复归档（首轮 FAIL → 独立复验 PASS）

t7 首轮独立只读审查总体为 **FAIL / needs_revision**，直接阻断项是 high R1。审查认可安全主体没有新增命令注入，也没有放宽 trusted-host 或 origin；但 R1/R2 使原生 POSIX 验证不成立，R3/R4 触及 Windows 兼容与报告根一致性。修复后 reviewer 的第二次独立只读复验结论为 **PASS**：R1–R9 全部关闭，无未解决 blocker/high，新增 findings 0。以下保留首轮发现、修复去向与本机证据；独立复验不等于平台外验：

| 项 | 级别 | t7 发现 | 修复归档与复验结论 |
|---|---|---|---|
| R1 | high | 原生 POSIX fixture 把已列入 allowlist 的 `linkOutside` 当作应拒绝的 symlink；实现按契约允许“已列出的 symlink 本身”，所以该用例首次真 POSIX CI 会红。 | t12 更正用例：未列入的 symlink 指向已列目标才拒绝；已列 symlink 本身按契约允许，并验证宿主收到 realpath。原生实 FS 分支在 Windows 显式跳过；GitHub Actions run `50218247700` 的 Linux x64/arm64 与 macOS arm64 runner 已实际执行通过，真实安装态宿主仍待验收。 |
| R2 | medium | 仅测 `dir/../outsider.txt` 的词法归一，未覆盖真正 symlink + `..` 令原始 realpath 与词法 realpath 不同；仓库原无真实 POSIX `/api/file` realpath 授权测试。 | t12 增加原生文件系统分支，覆盖 `/api/open`、`/api/openwith`、`/api/file` 的 symlink + `..` 拒绝、合法真实目标以及不借已列目标授权；Windows skip。真机 CI 首轮进一步发现 JS `realpathSync` 与内核语义不一致，`345e9c6` 改用 `fs.realpathSync.native`，run `50218247700` 的 Linux x64/arm64 与 macOS arm64 runner 已实际执行通过；真实安装态宿主仍待验收。 |
| R3 | medium | POSIX 的 1–16 位 ASCII 扩展名校验被套到 win32，收紧旧行为，长扩展名与非 ASCII 扩展名受影响。 | t10 在 `lib/path-dialect.js` 恢复 win32 旧 `extOf` 语义；t11 同步 `src/client/80-core.js` 并重建 `client.js`。win32 按混合分隔符取基名、最后一个点之后原样 `toLowerCase`，无字符或长度限制；POSIX 保留 1–16 位 ASCII 校验。t12 增回归，本机 `path-dialect-check` 12 项、`client-core-check` 120 项通过；t7 复验关闭。 |
| R4 | medium | `tools/report.mjs` 用 `??` 把 `DSH_HOME=''` 当显式根，扫描 cwd 相对目录，与插件 `dshHome()` 规则不一致。 | t14 改 `tools/report.mjs` 复用 `lib/dsh-home.js` 的 `dshHome()`；空或无效环境变量回退，显式 `--root` 仍优先。本机 `report-check` 10 项通过，含 `DSH_HOME=''` 等价未设置与 `--root` 优先级。 |
| R5 | low | 可选 desktopFiles 只测立即成功或立即取消，未测延迟成功、宿主 promise 挂起期间取消及最终 HTTP 状态和 signal 传递。 | t12 增 deferred fake，覆盖等待宿主、路由释放或客户端断开时 abort signal、499 以及抑制晚到 200。本机 `route-platform-check` 的 10 项实际执行通过，原生 POSIX 1 项显式 skip；run `50218247700` 的 POSIX runner 执行全部 11 项。 |
| R6 | low | `index.js` 注释称已列 symlink 指向未列目标仍拒绝，与实现和契约相反，会误导测试作者。 | t10 按词法 realpath、原始 realpath 与 allowlist identity 的真实授权规则重写注释；逻辑未改。此项是源码注释修正，经独立复验关闭。 |
| R7 | low | README HTTP 表仍是旧 `/api/config` 形状，缺 dialect、desktop、新 capabilities/degraded；缓存段仍称单一 ledger 文件，未说明 darwin/linux 独立缓存和 DSH_HOME。 | 文档 owner 同步双语 README 的 `/api/open`、`/api/openwith`、`/icon`、`/fileicon`、`/api/config` 形状、POSIX `204 no-store`/`choose` 501 等降级，以及 DSH_HOME 下三方言缓存 v6。`readme-check` 11 项与 `docs-consistency-check` 20 项通过。 |
| R8 | low | README 仍宣称旧断言总数与旧 route-platform 计数，且未披露该套件含 1 个在 Windows 显式跳过的原生 POSIX 用例。 | 文档 owner 将两版 README 同步为 22 支声明合计 433 项；逐支数组更新 route-platform 11（10 executed、1 skipped）、client-core 120、report 10；正文明确 432 项在本机通过、1 项跳过，不是全部实际执行。两版 README 与文档门禁通过。 |
| R9 | low | Linux x64 CI job 缺显式 `uname -m` 架构断言；Linux arm64 与 macOS 已有。 | t12 在 `.github/workflows/ci.yml` 的 `ubuntu-latest` job 首步增加 `uname -s = Linux` 与 `uname -m = x86_64` 的 fail-closed 断言，与其他 CI job 一致。GitHub Actions run `50218247700` 的 Linux x64 runner 日志已观察 `runner=Linux x86_64` 且断言通过；Linux arm64 与 macOS 架构断言同样通过。 |

## 0.9.1（已发布 2026-12-15）

0.9.1 是 0.9.0 的补丁版：修复 0.3.0-rc.2 实机暴露的冷启动误报与子代理标题回落，并把复核结论固化进门禁。

| 落地项 | 落点 | 验证 |
|---|---|---|
| 冷启动服务晚到不误报降级 | `src/client/50-host.js` 去掉 `hostSidebar` / `workspaceNav` 缓存，改为按需 `hostService()`；`130-apply.js` 的 `host-preview` 实时探测 + `ctx.inject(["sidebarRight"])` 到达补记 | `check:ui` 的 `?capability=late` 契约（第 23 条）；`compat-check` 延迟服务用例；换回旧 `client.js` 变异会精确打出「宿主没有 openResource」横幅 |
| 快捷键命令不再读未 inject 的 `sidebarRight` | `130-apply.js` 的 `run` 改为 `hostService(hostCtx, "sidebarRight").openTab(KIND)` + 错误上报 | `compat-check` 延迟服务用例调用 `run()`，`openTab` 收到 `"doc-ledger"` |
| 子代理会话标题 | `lib/ledger.js` 捕获 `subagent/descriptor.label` + `displayTitleOf()`；`index.js` 用于 payload 与磁盘缓存 | `ledger-scan-check` 新用例；本机 59 个子代理会话核验 59/59 有标题（DSH 标题仍优先） |
| 兼容性复核与运行版本门禁 | `docs/compatibility-0.3.0.md` §七；`compat-check` 的 `MUST_SUPPORT` / `VERIFIED_AGAINST` 升到 `0.3.0-rc.2`，本机安装版本与 `VERIFIED_AGAINST` 不一致即红 | `compat-check` 6 条；`docs-consistency` 20 条 |

验证（2026-12-15 当时的工作区，历史记录）：`npm test` 当时合计 **402 条断言，20 支检查**，`npm run check:ui` **23 条**无头契约，
`npm run check:client` 逐字节一致（24 分片），`npm run check:structure` 四项预算通过。
该版已发布到 GitHub 与 npm（`v0.9.1` tag + npm `latest = 0.9.1`），验收清单见 `docs/acceptance-0.9.1.md`。

**2026-12-15 复核（DSH 0.3.0-rc.2）**：rc.2 未改到本插件使用的任一接口（逐包 diff 仅 CUA 相关）；
0.3.0-rc.2 实机暴露的「宿主没有 openResource」横幅是 0.9.0 引入的冷启动竞态（`sidebarRight` 在 apply 时被一次性缓存），
rc.1 上已存在。修法：可选探测与 `hostPreviewOpen()` / `jumpToSession()` 改为每次从 `hostCtx` 现查，
快捷键不再读取未 inject 的 `sidebarRight`；`compat-check` 增补「服务晚到」与运行版本门禁，
`check:ui` 增补 `?capability=late` 冷启动契约（无头契约 22 → 23）。详见 `docs/compatibility-0.3.0.md` §七。
同日另修：Agent Teams 子代理会话没有 DSH `session/title`（首条消息是 `agent-message`，标题服务不生成），
面板原先回落为裸 sessionId；现按 `subagent/descriptor` 的 `label` 作标题回落并持久化进 ledger 缓存。

## 0.9.0（已发布 2026-12-14）

0.9.0 处理 2026-12-14 DSH 从 0.2.2-rc.5 升到 0.3.0-rc.1 后「插件整块消失」的事故，并把兼容性判据
从版本号换成运行时探测：

| 落地项 | 落点 | 验证 |
|---|---|---|
| 版本范围不再封顶 | `package.json` 的 `engines.dsh` / `dsh.compatibility.dsh` 均为 `>=0.2.0-rc.1` | `compat-check` 断言未来版本（`0.3.0` / `0.4.0-rc.1` / `1.0.0` / `2.7.3`）一律被接受 |
| 宿主接口探测与适配 | `lib/host-compat.js`（`HOST_SURFACES` / `probeHostCompatibility` / `hostSessions` / `hostWebServer` / `registerRouteCompat`） | `compat-check` 三种假宿主 verdict + 宿主拒绝 `auth` 时自动退回；`/api/config` 的 `host.verdict` / `host.surfaces` / `routeAdaptation` |
| 路由准入安全修复 | `lib/request-security.js` 的 `ROUTE_AUTH = "required"` 取代按 cookie 名字放行的 `routeAuthPolicy` | `route-check` 两条准入断言；伪造 `dsh-auth-*` / `dsh-desktop-session=` 实测回 401（旧实现回 200） |
| 客户端能力降级 | `src/client/50-host.js` 的 `CLIENT_SURFACES`；`130-apply.js` 的 `exports.inject = []` + 逐能力 `ctx.inject` | `compat-check` 真实求值：缺全部必需服务时 `apply()` 不抛错、不注册插槽；变异测试改回非空 `inject` 会红 |
| 客户端单点声明 | `CLIENT_SURFACES` 驱动 `hostPreviewReady()` / `canJumpToSession()` 与降级横幅 | `compat-check` 断言横幅不得回退到 `=== false` 自判；`client-core-check` 断言声明与访问器都有调用点 |

验证（0.9.0 当时的工作区，历史记录）：`npm test` 当时 20 支检查、合计 398 条断言，`npm run check:ui` **23 条**无头契约，
`npm run check:client` 逐字节一致（24 分片），`npm run check:structure` 四项预算通过。
该版已发布到 GitHub 与 npm（`v0.9.0` tag + npm `latest = 0.9.0`），验收清单见 `docs/acceptance-0.9.0.md`。

## 0.8.3（已发布 2026-12-10）

0.8.3 处理 2026-12-09 复盘列出的八项改进：发布事实与门禁、客户端请求竞态、
后端模块拆分、实时日志增量回放、shell 写入识别、窄屏 / 辅助功能回归、结构预算，
以及 npm README / GitHub Release 的真实性检查。该版已发布到 GitHub 与 npm。

验证以 `docs/acceptance-0.8.3.md` 为准；发布前必须由用户确认版本与发布动作。

验证（0.8.3 当时的工作区，历史记录）：`npm test` 当时 20 支检查、合计 393 条断言，`npm run check:ui` **22 条**无头契约，
`npm run check:client` 逐字节一致（24 分片），`npm run check:structure` 四项预算通过。

## 0.8.2（承接版 + 三条 P3 收口 · 已发布 2026-12-09）

0.8.2 是**承接版**：`v0.8.0` tag 落后 HEAD 六个提交，0.8.0 段里写的 12-04 / 12-06 改动没有进已发布的
0.8.0 产物，随本版发布；同时在 `/api/config` 补一个配置契约探测字段，并把预览证据改为
fail-closed。发布包同时收敛为运行时 + 报告 CLI。`engines` 未改，发布动作仍待剩余 C 项验收。

| 项 | 落点 | 验证 |
|---|---|---|
| T9-F2 短命节点不再登记 | `90-widgets.js` 新增 `ringOnEphemeral()`（不写 `HOVER_NODES`）；菜单项与预览下拉共 4 处改用它 | `client-core-check` 114 项；25 轮开关菜单的 Set 规模由 T4 实测 |
| T9-F4 拆「保留搜索词」与「全部重置」 | `120-frame-inner.js` 新增 `clearFiltersKeepQuery()`；条件条 chip 只清类型 / 视图，0 行空态按钮清 query 与草稿并换「全部重置」文案 | `i18n-check` 当时计数为 420（364 referenced），该发布版本的字典基线；真实点击行为由 T4 取证 |
| T9R2-1 零数据 / 加载态不画死态行 | `barNoTypes` 守卫 → `display:none`，节点仍在树里 | `check:ui` 当时十九条无头契约；三态 `display` 读数由 T4 取证 |
| 预览证据 fail-closed | `/api/file` 只允许 `dispatch` / `code`；ledger 无证据时输出 `unknown`；菜单不再提供确定 403 的预览入口 | `file-uses-check` 纯门禁 + `route-check` 真实 `/api/file` fixture + `client-core-check` 菜单用例 |
| `/api/config` 契约探测 | `index.js` 加载期定格 `CONFIG_CONTRACT`，载荷新增 `configContract` 三态 | 同一 `/api/config` 检查块断言三态与 `Config["~standard"]` 默认值 / 未知键 / 非法输入；本机实跑取值 `standard` |
| 兼容层承接 | `withStandardSchema()` / `standardConfigValidator()` 同时兼容 Schemastery 与 Standard Schema | `route-check` 直接调用 Standard Schema validate，并覆盖冻结元数据副本路径 |
| npm 包收敛 | `files` 只保留运行时 / 报告 CLI / 必要文档；开发检查与 harness 不进包 | `npm run pack:smoke` 从真实 tarball 安装并验证导入、路由与产物字节 |

验证（0.8.2 当时）：`npm test` **三百四十五项 / 十五支**，`npm run check:ui` **十九条**无头契约，
`npm run check:client` 逐字节一致；`docs/acceptance-0.8.2.md` 的 **A 层六项与 B 层已勾选**，
`npm run pack:smoke` 通过；C 层已实跑挂载 / 数据 / 语言 / 主题 / 筛选 / 焦点环 / 能力缺失降级，
发布状态已切到 released（2026-12-09 打 tag + npm publish，`latest = 0.8.2`）。

> **状态口径**：0.8.2 已发布（`v0.8.2` tag + npm `latest = 0.8.2`，2026-12-09）；
> 0.8.0 已于 2026-12-02 发布，但 tag 落后于后续修复，实际内容由 0.8.2 承接。
> 详见 `CHANGELOG.md` 顶部、`docs/release-v0.8.2.md` 与 `docs/acceptance-0.8.2.md`。

## 0.7.0（稳定版 · 并入 0.8.0，未单独发版）

按评审 ①–⑥ 执行：O10 / #15 / #20 前半（文档一致性）、O07 + #19（无头 UI 回归进 CI）、
#3 / #9 / #16 / #18 / #2（纯展示层）、#6 + #20 后半（删网格主题）、O08 真机头采样清单 + O02 的
`os` 声明 + #14 真机门禁 + #17 降级、#4 的「默认简单态」低风险子集。

验证（0.7.0 当时）：`npm test` 当时是 221 项断言、13 支检查 + 当时那七条无头契约 + `docs/acceptance-0.7.0.md` 真机清单（**0 项勾选**）。
详见 `docs/release-v0.7.0.md` 与 `CHANGELOG.md` 的 0.7.0 段落。

## 0.8.0（差异化版 · 已发布 2026-12-02）

| 评审项 | 落点 | 验证 |
|---|---|---|
| ⑦ O01 能力层 | `HOST_CAPABILITIES` 声明表 → `/api/config` 的 `capabilities` / `degraded` | `route-check` 32 项里的能力断言 |
| ⑦ O11 报告统一数据入口 | `lib/session-log.js` 是宿主落盘格式的唯一绑定；`buildReport()` 补 header 播种 | `report-check` 的 O11 对拍 2 项 |
| ⑧ #4 完整减法 / #7 / #5 | 0.7.0 已做简单/高级两态与条件条；本版**实现** `parseQuery` 搜索语法（`ext:` / `type:` / `session:` / `-` 否定），并补 `favouriteOnly` 维度 | `client-core-check` + 无头回归 |
| ⑨ #1 的 via 外显 | `finalize()` 聚合文件级 `via`，进 `slimFile` / `ledgerForDisk` / 快照指纹 | `ledger-scan-check` 16 项 + 无头回归 |
| ⑨ #10 /api/file-uses | 按需路由（会话作用域 / 路径聚合两种形态）+ 操作记录抽屉；rebinding 断言与 `/api/file` 同级 | `file-uses-check` 14 项 + `route-check` 35 项 + 无头回归 |
| ⑨ #11 跨会话归属 | 路径聚合按会话分组；合并行打 `merged: true` | 同上 |
| ⑨ #12 导出闭环 | 下载为文件（Blob + `<a download>`，失败回落剪贴板）+ 导出带收藏/备注列 | 无头回归的导出下载场景 |
| ⑨ #13 收藏 / 备注 | 行菜单收藏 + 备注，`localStorage` 按绝对路径；行标记 + 筛选 chip + 条件条 | `client-core-check` 6 项 + 无头回归 |
| ⑩ O05 缓存失效依赖图 | `CACHE_GRAPH` + 单一 `invalidate(reason)` 入口 | `cache-check` 18 项（含 3 条不变式 + rev / channelRev 拆分） |
| O06 状态机（可行内核 + 第一次切片） | `deriveViewState()` 收敛派生视图状态；`115-overlays.js` 移出抽屉 / 收藏 / 备注（`useState` 35 → 32） | `client-core-check` 3 组组合断言 + 1 条切片守卫 |

验证（0.8.0 当时）：`npm test` **三百四十五项 / 十五支**，`npm run check:ui` **十九条**无头契约，
`npm run check:client` 逐字节一致；`docs/acceptance-0.8.0.md` 真机清单**0 项勾选**。

运行时性能优化（2026-11-30）：已完成产品裁决，**有条件放行**，见
`deliverables/software-company/qa-perf-regression-2026-11-30.md` §10；验收结论仍为 `IS_PASS: NO`
（3 条【验收】FAIL 如实保留，未恒真化）——放行是**产品决策覆盖验收结论，不是验收转绿**，
不改变本条的已发布口径。

> **状态口径**：本段记录的是 0.8.0 当时的状态；`v0.8.0` 后来打了 tag（落后 HEAD 六个提交，
> npm 也已发布 0.8.0）。0.8.2 已于 2026-12-09 打 tag 并发布，当前终态见顶部状态说明。
> 详见 `CHANGELOG.md` 顶部与 `docs/acceptance-0.8.2.md`。

## 落地复核（2026-11-23）的整改

复核报告 `dsh-doc-ledger-implementation-review-2026-11-23.md`（内部记录）的结论是
「实现度远超预期，但发布纪律没跟上，且数字漂移与状态膨胀两类根因换了位置复发」。本轮逐条处理：

| 复核项 | 处理 |
|---|---|
| P0-1 发布门禁形同虚设 | **采用路径 2**：`CHANGELOG` 的 0.7.0 / 0.8.0 段落改为「未发布（unreleased）」并写明原因；`market-submission.md` 明确「验收清单未勾选、无 tag 前不得写已完成」；`review-status.md` 两版状态同步。真机验收仍需人工完成，本轮不做假勾选 |
| P0-2 数字漂移 + 工具盲区 | 断言从「任意一处正确即通过」改为「**每一处提及都必须等于真源**」，扫描范围扩到 review-status / 当前验收清单 / 当前 release notes / SECURITY / market / ci.yml；历史版本段刻意排除。新增「UI 契约条数」「验收清单与 review-status 的断言总数同源」两条断言。当次抓出并修掉 4 处真实漂移 |
| P0-C UI 回归转硬门禁 | 两个 leg 去掉 `continue-on-error`，改为「失败自动重试一次再判」；Windows leg 设 `DOC_LEDGER_REQUIRE_UI=1`（唯一支持平台，找不到浏览器必须失败）。并加断言防止 advisory 悄悄回退 |
| P1-1 状态机膨胀 | 做第一次切片：`115-overlays.js` 移出抽屉 / 收藏 / 备注，`FrameInner` 2239 → 2110 行、`useState` 35 → 32；新增结构守卫禁止回迁 |
| P1-3 新接口安全断言缺口 | `route-check` 补 3 项针对 `/api/file-uses` 的 rebinding / Origin / Referer 断言（32 → 35） |
| P1-4 `via` 污染 `snapshotRev` | 拆出独立 `channelRev`：`snapshotRev` 回到只哈希计数类字段，轮询 0 重渲染契约恢复；客户端按 `channelRev` 只补受影响的行。2 项断言钉住拆分 |
| P1-5 搜索语法口径 | 更正为「已实现」；placeholder 明示语法；补齐 `before:` / `after:`（日 / 月 / 年粒度、区间组合、非法日期不误伤、`-after:` 取反），6 项纯函数 + 1 条无头断言 |
| P2 备注持久化边界 | 备注输入框带一句「按本机绝对路径保存，换设备 / 文件重命名后不迁移」 |

**仍未做（需人工 / 真机）**：验收清单的 25 + 33 项勾选与 `v0.7.0` / `v0.8.0` tag（P0-A 路径 1 的前置）；
O06 的 `useReducer` 全量重切；O05 的落盘介质收敛与 manifest。

## 桌面版支持（方案 B′，2026-11-23 第二轮实测后落地）

真机只读验证（DSH Desktop 0.8.0 打包版，运行态插件 0.5.0）推翻了此前的前提：

| 项 | 此前假设 | 真机事实 |
|---|---|---|
| 页面来源 | `file://` | **`dsh-app://app/`**（宿主私有 scheme：standard+secure+cors+fetch+codeCache） |
| 请求路径 | 浏览器跨源 `fetch` 到回环 | 不出浏览器网络栈：主进程 `forwardWebRequest` 用 Node `fetch` 转发，剥离 host/origin/cookie/sec-fetch-site 并注入 `dsh-auth-token` |
| 是否需要 nonce / CORS / 绝对 BASE | 需要 | **都不需要**（原方案 B 的 150–200 行前提全部落空） |
| 桌面版是否可用 | 「装了没数据」 | **一直可用**（`client.log` 有 `all ok sessions=59`、`href: dsh-app://app/`） |

据此实现的方案 B′（§5 的六项改动全部落地）：

1. `originProblem` 增加 `isHostProtocolUrl` 精确白名单（`dsh-app://app` 放行；`evil` / `:8080` / `null` 仍拒）；
2. `/api/config` 增加 `observed`（host / origin / referer / sec-fetch-site / hasAuthCookie）；
3. `debug: true` 下首个通过请求落一条 `PASS` 样本（解「健康桌面永远没有证据」的 R3）；
4. `route-check` 37 → **46**（9 项桌面断言）；
5. 15 处「桌面版 = `file://`」文档措辞纠正 + 一条一致性断言（R4）；
6. 验收 B 层从「采样 `Origin: null`」改为「验证转发链路」。

本机复测（运行态插件 0.5.0）：`Origin: dsh-app://app` → 403、`Referer: dsh-app://app/` → 403、
仅带 `dsh-auth-token` cookie → 200。前两条正是 R1/R2 要消除的风险，方案 B′ 把前两条改为 200 并保留第三条语义。
证据与 0.8.0 复验步骤见 `docs/file-origin-sample.md`。

## 第四轮复核（2026-11-25）的落地情况

对照 `dsh-doc-ledger-release-readiness-review-2026-11-25.md`（内部记录）的 §5 阶段 0 清单：

| 复核项 | 处理 | 验证方式 |
|---|---|---|
| **P0-5 检查器把「未发布」写成永久硬断言，改文档会让 `npm test` 变红** | 改成**两终态状态机**：`unreleased`（须有挂起计时 + 责任人 + 清单未全部勾选）或 `released`（当前段标题必须是日期 + `review-status` 写明已发布 + 清单全部勾选）；同时删掉「必须打 `v0.7.0`」的硬编码 | 反向探针：标题改成日期而清单留 19 项未勾 → **失败**（「已发布后清单必须全部勾选，未勾 19 项」）；补齐后 → **通过** |
| **P1-6 / P1-7 R4 残留 14 处 + CHANGELOG 自相矛盾** | CHANGELOG 顶部状态、两条 release note、`review-status` 的「待你拍板」、`tools/harness/README`、README 导出段、`120-frame-inner.js` 与 `index.js` 注释全部改为 `dsh-app://app/` 口径；CHANGELOG 的「15 处全部改正」改为如实说明「11-23 改主段落，11-25 又找出 14 处」 | 见下一行的扫描断言 |
| **P1-8 R4 断言只查 4 条短语黑名单** | 改为对 `currentDocs()` + 当前 CHANGELOG 段 + `index.js` / `120-frame-inner.js` / `harness/README` 做**正则扫描**（桌面版|desktop 与 file:// 同行，仅豁免「不是 / 推翻 / 当时 / 原 / 已作废」等否定语境）；删掉要求清单必含 `file:` 的反向旧断言 | 反向探针：新建 `docs/probe-r4.md` 写旧措辞 → **失败**；在 CHANGELOG 当前段插一行旧措辞 → **失败** |
| **P1-9 数字漂移换形态复发（82 → 91 溜过 `statedNumbers`）** | 新增 `statedEvolution()`（匹配 N → M 单位，取目标值 M）与一条按**套件名**匹配的 label N → M 断言；修正 `release-v0.8.0` 的 91 → 105、16 → 18，CHANGELOG 的 88 → 105、16 → 18 | 反向探针：当时把 CHANGELOG 的客户端纯函数计数由 82 篡改为 91（当时的目标值是 115）→ **失败** |
| **P1-10 英文 README 仍说 advisory** | 英文版两处改为 hard gate，并把断言扩到**两版 README 的措辞**（不只读 `ci.yml`） | `npm test` |
| **P0-4 验收清单循环依赖** | 装法改为两段：已发布用 tag/npm；**发布前自查**用本地路径（并注明这是唯一允许 `file:` 的场景），发布收尾加「顺序不可反」说明 | 文档自述 + `npm test` |
| **P1-12 npm 包 78 个文件、含内部文档与本机路径** | `files` 从整个 `docs` 改为显式白名单（保留 i18n 文档、图标、16 张截图；排除验收清单 / review-status / 采样记录 / 上架材料 / i18n-plan）；README 里指向内部文档的链接改为 GitHub 绝对 URL，包内不再断链 | `npm pack --dry-run`：78 → **56 文件**；新增断言按 glob 语义核对 README 链接的每个 `docs/` 资源都在白名单里（反向探针：加一条指向 `docs/review-status.md` 的相对链接 → **失败**） |
| **P1-13 B 层措辞 / 8 条 vs 9 条** | 统一为 **9 条**桌面断言；B 层第 4 项改为「没有真实流量留下的 `Origin: null` 拒绝记录」，并说明 `Referer: dsh-app://app/` 自 0.8.0 起已放行 | `npm test` |
| **P2-15 版本序列断层** | CHANGELOG 0.7.0 段标题改为「未单独发版（并入 0.8.0）」；0.6.1 标注「仅 tag，未发 npm」；清单只要求打 `v0.8.0` | `npm test` |
| **P2-14 `deliverables/` 归属** | 仍保留追踪（内部记录，不进 npm 包），文档里对它的引用改为不带路径的内部记录名，避免公开仓库出现指向私目录的断链 | 待你拍板是否改 .gitignore（一行命令见「产物归属」段） |

**仍未做（需要你或真机）**：B 层刷新后目视、C 层 11 项目视、`v0.8.0` tag、`npm publish`、0.6.1 是否补发。

### 一条命令复核全部自动门禁

```bash
npm run verify
```

`verify` 严格串行执行 `npm test` → `check:client` → `check:ui` → `acceptance:auto` → `check:docs`，
并通过 `DOC_LEDGER_UI_PORT` 把两个会占用 UI 端口的步骤分到 8897 / 8898（并行会撞 `EADDRINUSE` 假红）。

预期（当时）：`npm test` **三百四十五项 / 十五支**、`check:ui` **十九条**、`check:client` 逐字节一致（二十三分片）、
`acceptance:auto` A 层 **16 项 PASS** 并打印 `发布状态：pending N / 45 天`。
任何一项非零退出都不要继续后面的发布步骤。

## 产物归属（`deliverables/`）

三份评审 / 复核文档在 `deliverables/software-company/` 下并已进 git（`4643f67` / `76db9b2` 起）。
`package.json` 的 `files` 白名单不含 `deliverables`，所以**不会进 npm 包**，只随源码仓库分发。
若不想让它们随仓库分发，执行 `git rm -r --cached deliverables` 并加一行 `.gitignore` 即可；
在那之前它们是「本轮改动的依据文件」，建议保留。

## 第三轮整改（2026-11-23 整改核实简报）

简报 §3 的 5 条问题，本轮逐条处理（代码侧可做的全部完成）：

| 简报项 | 处理 | 验证 |
|---|---|---|
| 3.1 P0 真机验收 0/58 + 桌面链路采样 | 验收清单改 **A/B/C 三层**：A 层 `npm run acceptance:auto` 输出 16 项 PASS 表可直接勾；B 层单列为唯一安全门禁，产出物模板 `docs/file-origin-sample.md` 已建；插件把被 `originProblem` 拒绝的请求头自动写进 `~/.dsh/doc-ledger-origin-sample.json`（去重 / 截断 / 上限），桌面版一次尝试即可产出证据，**规则未改** | `acceptance:auto` 16 项 PASS；route-check 37 项（含 2 项采样断言）；docs-consistency 断言三层结构与产出物存在 |
| 3.2 P1 状态机总量净增 | 第三次切片 `117-prefs.js`（`useViewPreferences`）；连同上轮 overlays、本轮 export：`FrameInner` 2239 → **2030 行**、`useState` 35 → **27**，守卫同步收紧 | 结构守卫禁止三类状态回迁 |
| 3.3 P1 检查器文件集合是硬编码白名单 | `CURRENT_DOCS` 枚举 → `docs/` 目录扫描 + 按版本号豁免历史文档 | 实测新建一个未被豁免的 `docs/` 文档写旧数字会被拦下（当时用 `probe-tmp.md` 验证，验证后删除） |
| 3.4 P2 i18n 动态前缀让死 key 检测失效 | 无条件展开 → 显式 `DYNAMIC_PREFIX`（theme id 从 `THEME_ORDER` 派生），表外无字面调用即判死键 | 实测临时加 `theme.timeline` 被拦下 |
| 3.5 提示 `deliverables/` 已进 git | 保留追踪（不进 npm 包），并在本文件写明一行取消追踪的方法 | — |

**后续状态**：C 层剩余焦点环与能力缺失降级检查已在 0.8.2 发布前完成；`v0.8.2` 已打 tag
并发布到 npm。
**原「桌面版 `file://` 支持范围」的待拍板项已由真机实测关闭**：桌面版是宿主私有协议 `dsh-app://app/`，
链路本来就通；规则对 `dsh-app://app` 精确放行、对 `Origin: null` 仍拒绝（本机 `file://` 页面到不了回环）。
仍待拍板：**0.8.0 是否发 npm**（0.6.1 / 0.7.0 未发 npm 的处理见第四轮复核 §4.3）。

### 状态机现状（诚实口径）

早期八次切片曾把 `120-frame-inner.js` 降到约 1470 行，但后续能力继续进入这个文件，当前实际已超过
2000 行，旧的「<1500 已达标」说法不再成立。现在不再手写容易漂移的行数，而由
`npm run check:structure` 从源码派生行数、`useState` 数与 `apply()` 长度，并按评审后的预算阻止继续膨胀。
状态仍分散在八个单一职责 hook（113-mounting / 114-data / 115-overlays / 116-filter /
117-prefs / 119-preview 等），下一步应继续把组件树拆出去，而不是再抄一组手写数字。

**但别误读成「状态总量下降了」**：全仓库面板侧 `useState` 合计仍是 **35 个**（只比上一轮的 36 少 1），
因为 0.8.0 新增的抽屉 / 收藏 / 备注 / 搜索 / 下载这些能力本身的 state 还在。真正变化的是**形状**：
`FrameInner` 当前有 10 个 `useState`；可跨 tab 恢复的交互状态改由有界内存 hook 保存，
每个 hook 仍只回答一个问题，八组「禁止回迁」守卫防止增长反弹。
这正是复核报告说的「从不可控变成可分批偿还」——下一步若还要降总量，得靠 `useReducer` 合并
（例如把 116-filter 的 5 个开关 + 117-prefs 的 5 个偏好并成一个 reducer），那是独立的一步。

## 明确未做（附原因）

| 项 | 状态 | 原因 |
|---|---|---|
| **O05 的 A 方案全量**（落盘介质收敛到单一目录 + manifest、`dependsOn` 驱动自动传播） | 只做声明化 + 不变式 | 评审自己标为「性能回归风险最高」，要求先用 `?timing=1` 与真机数字对拍；本版没有真机基线，动热路径等于盲改 |
| **O06 的 A 方案全量**（`useReducer` + 全量重切 3-4 分片） | 已做 `deriveViewState` + **八次切片**：115-overlays（抽屉 / 收藏备注）、118-export（导出纯函数）、117-prefs（排序 / 布局偏好）、119-preview（快速查看对话框）、121-menus（三份菜单模型纯函数化）、116-filter（类型筛选 + 三个视图开关）、114-data（快照数据层 / 轮询）、113-mounting（懒挂载 + 分块展开）| 当前 `120-frame-inner.js` 仍超过 2000 行，但 `FrameInner` 已降到 10 个 `useState`，八组禁止回迁守卫保留。`useReducer` 与剩余组件树拆分仍未完成，`check:structure` 先防止回涨 |
| **#4 完整 IA 减法**（删第二 / 三行 UI、删同家族互斥规则） | 0.7.0 已做「默认简单态」子集 | 完整减法要重做状态机（依赖 O06 全量），且评审要求「先减法后重切」；与稳定版目标冲突时优先不引入新缺陷 |
| **#13 批量多选**（Shift / Ctrl + 批量动作） | 只做收藏 / 备注 | 与 roving tabindex 焦点模型冲突，a11y 回归面大；评审明确降到 P2 |
| **O11 的 A 方案全量**（删 `lib/ui.*` 第二套渲染，报告只吃 `/api/all` 快照） | 只做数据入口收敛 | 删第二套渲染会失去「完全离线、不依赖插件已安装」的能力，评审给的取舍是倾向 A 但需产品确认；本版先把宿主格式绑定收敛到一处 |
| **#8 预览分流**（按类型前置分流到宿主预览 + 续读） | 未做 | 依赖真机验证宿主对 image / pdf 的解码策略；桌面版链路本身已采样（`dsh-app://app/`），但**宿主预览的解码能力**仍未验 |
| **O02 完整跨平台** | 只做 `os` 声明 + 降级 | 平台专属 API（`reg.exe` / `SHGetFileInfo` / `explorer.exe`）没有跨平台等价物，需宿主配合 |
| **O12 静态报告 i18n / 主题统一** | 未做 | 评审定为 P2「搭 O06 的车」，而 O06 全量未做 |
| **O09 / O04 / #17 的完整版** | 未做 | 评审列为「可暂缓」或技术上不成立（#17 的宿主版本读取点不存在） |
