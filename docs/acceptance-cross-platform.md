# dsh-doc-ledger 跨平台扩展验收记录（0.9.2 已发布）

> **状态（2026-12-18）：跨平台扩展已随 `0.9.2` 发布（npm `latest = 0.9.2`、`v0.9.2` tag，分支已合并到 `main`）；0.9.3 为文档口径补丁版（`latest = 0.9.3`）。** 0.9.2 修改版已在本机 DSH Desktop `0.3.0-rc.3` 安装态实跑通过（文档台账打开、当前会话/全部会话/刷新正常，缓存 v6 `dialect=win32`），见 `docs/acceptance-0.9.2.md`；真实安装态 macOS/Linux 宿主验收仍未完成。 仓库自动门禁与真实 runner 上的原生 POSIX 文件系统分支已通过：Windows 本机 `npm.cmd test` exit 0；GitHub Actions run `50218247700`（commit `a8b7bd0`）8/8 jobs 通过。**真实安装态 macOS Apple Silicon/Linux 宿主、Finder/TCC、默认 APFS 真卷、SSH 隧道端到端与旧 DSH 0.2.x 宿主尚未验收。** 本文只归档实际实现、已取得的本地与 CI 证据、独立审查结论和未执行清单；纯 Node CI 或本机测试不等于真实安装态宿主验收。

## 1. 范围与结论

| 目标平台 | 形态 | 当前可核验的状态 |
|---|---|---|
| Windows x64 | Desktop，保留 | 实现已提交；Windows 本机自动门禁与真实 Edge 驱动的无头 UI harness 通过；GitHub Actions `check-windows` Node 22/24 通过并保留 `DOC_LEDGER_REQUIRE_UI=1` 硬门禁；t7 第二次独立复验 PASS。 |
| macOS Apple Silicon（arm64） | Desktop | 自动套件、注入/假宿主与客户端门控测试通过；GitHub Actions `check-macos-arm64` 在 `macos-15` arm64 runner 上 Node 22/24 通过，实际执行原生 POSIX 路由与文件系统测试；**真实安装态 macOS 宿主/Finder/TCC/默认 APFS 真卷尚未验收**。 |
| Linux x64 | Web/CLI（本机回环或 SSH 隧道） | 注入 Linux 路由用例通过；GitHub Actions `check` 在 `ubuntu-latest`（Linux x86_64）上 Node 22/24 通过并实际执行原生 POSIX 测试；**真实安装态 Linux 宿主与 SSH 端到端尚未验收**。 |
| Linux arm64 | Web/CLI（本机回环或 SSH 隧道） | 注入 Linux 路由用例通过；GitHub Actions `check-linux-arm64` 在 `ubuntu-24.04-arm`（Linux aarch64）上 Node 22/24 通过并实际执行原生 POSIX 测试；**真实安装态 Linux arm64 宿主与 SSH 端到端尚未验收**。 |

不在正式支持清单：macOS Intel、Windows ARM64、Linux 桌面 GUI、鸿蒙，以及大小写敏感 APFS 卷。未知平台 fail-fast；`dsh.bundle.platforms` 与 `package.json` 的 `os` 仅列 `win32`/`darwin`/`linux`。代码与契约以 [跨平台实现契约](cross-platform-contract.md) 为准。

## 2. 四项用户决策的验收映射

| 决策 | 已实现并可核验的边界 | 尚未验证的部分 |
|---|---|---|
| 1. Linux 仅本机回环或 SSH 隧道 | 不新增 trusted-host、环境变量、CLI 开关或远程浏览器放行；既有 Host/Origin/Referer/Sec-Fetch-Site 防护保留。本机 `route-check` 61 项与 `route-platform-check` 的注入 Linux 外部 Host/Origin 拒绝、匹配回环 Origin 通过均实际执行；CI 的 Linux x64/arm64 runner 执行了原生 POSIX 分支（不涉及新增远程放行）。 | 真实安装态 Linux Web/CLI、用户 SSH 本地/远程端口转发后的浏览器端到端同源/回环行为未验。 |
| 2. 继续兼容 DSH 0.2.x 并保留 Win32 fallback | `engines.dsh` 仍为 `>=0.2.0-rc.1`（无上界）；`desktopFiles` 是可选的宿主服务，不加入必需注入；服务缺失/不可用按能力降级，core 读取/统计/预览仍可用。Win32 既有 Explorer/registry/PowerShell fallback 只在 win32 使用；macOS/Linux 委托宿主或只读降级。本机 `compat-check` 6 项通过并报告 installed `0.3.0-rc.3`，host adapter/图标白名单有自动用例；Windows CI 两腿保留 Win32 回归。 | 未在真实旧 DSH 0.2.x 宿主上运行（尤其旧 POSIX 宿主），只保留旧 Win32 路径与 core 的既有兼容承诺和自动/假宿主证据；未对 rc.3 逐包 diff，也没有真实安装态新平台验收。 |
| 3. 接受 choose 与真实文件图标缺口 | macOS/Linux 不提供 choose 原生对话框，POSIX `/api/open` 的 choose 固定 501 `UNSUPPORTED_CAPABILITY`；无后端或 `canOpen=false` 时降级，不伪造命令。POSIX `/icon`、`/fileicon` 恒 204 `no-store`；宿主应用图标只接受有界、规范 PNG data URL，文件图形仅用客户端 Tier C 分类图形或隐藏，不冒充系统按扩展名文件图标。 | 未在真实 macOS/Linux 宿主验证 Finder/宿主应用枚举、应用图标真实 PNG、取消/拒绝通知及 TCC 权限；Windows 本机 Edge harness 不是这些平台的原生验收。 |
| 4. macOS 使用默认不区分大小写 APFS 的等价语义 | win32 保持既有不区分大小写；darwin 对路径身份做大小写折叠与 Unicode 规范化（NFC/NFD 等价）；linux 保留原始大小写身份；缓存按 `dialect`/`identityVersion=1` 隔离，ledger 缓存 version 6。本机 `path-dialect-check` 12 项、`client-core-check` 120 项及冷缓存 `scope=current` 用例覆盖；CI 的 macOS arm64 与 Linux x64/arm64 runner 已用内核语义 `fs.realpathSync.native` 执行原生 POSIX symlink+`..`/allowlist/realpath 测试。 | 未在真实默认 APFS 卷上验证大小写变体/Unicode 等价、symlink 与真实安装态 POSIX `/api/file` 授权；大小写敏感 APFS 明确非目标/已知限制。 |

实现落点包括 `lib/path-dialect.js`、`lib/dsh-home.js`、`lib/desktop-files.js`、`lib/ledger.js`、`lib/path-policy.js`、`lib/exists-cache.js`、`lib/session-log.js`、`lib/origin-sample.js`、`lib/host-compat.js`、`lib/runtime-config.js`、`index.js` 的运行时/路由接线、`src/client/` 的能力门控与 `client.js` 生成物、客户端/报告/跨平台测试与 CI 配置。该清单是实施盘点，不表示每个平台路径已在真实安装态宿主执行。

## 3. 独立审查与修复证据

- **t7 外部独立复验：** reviewer 对 t7 的第二次只读复验为 **PASS**：R1–R9 全部关闭，无未解决 blocker/high，新增 findings 0，复验未改文件。首轮结论曾为 **FAIL / needs_revision**（R1 high、R2–R4 medium、R5–R9 low）。
- **R1/R2/R5：** t12 更正已列/未列 symlink 的预期，扩展原生 POSIX 的 `/api/open`、`/api/openwith`、`/api/file` symlink + `..` 真实文件系统分支，以及 hosted desktopFiles 的 deferred/abort/499/晚到 200 抑制用例。后者的注入用例在本机执行；原生 POSIX 文件系统分支在 Windows 本机显式 `skip`，在 GitHub Actions 的 Linux/macOS runner 上实际执行通过。
- **R3/R6：** t10 恢复 win32 的旧 `extOf` 语义并重写 allowlist/realpath 授权注释；t11 同步客户端 `80-core.js` 并重建 `client.js`。win32 保留旧无界扩展名处理，POSIX 仅接受限长 ASCII 扩展名且不拆反斜杠；扩展名不参与路径身份。
- **R4：** t14 让 `tools/report.mjs` 复用 `dshHome()`，空/无效 `DSH_HOME` 与未设置一致，显式 `--root` 仍优先；`report-check` 10 项包含回归。
- **R7/R8/R9：** t13 同步双语 README 的 HTTP/缓存/计数与显式 skip，t12 在 Linux x64 CI job 加入 `uname` 架构 fail-closed 断言；t8 同步最终状态与证据。详细逐项去向见 [评审状态](review-status.md)。
- **真机 CI 后续修复（native realpath）：** 首轮 POSIX CI 暴露 Node 的 JS `fs.realpathSync` 会先按词法 `path.resolve` 折叠 symlink 后的 `..`，授权结果与内核实际打开路径不一致。commit `345e9c6` 将 `index.js` 的四处 POSIX 授权解析与测试期望改用 `fs.realpathSync.native`，`tools/route-platform-check.mjs` 增加 `rawReal !== decoyReal` 与目标一致性断言；commit `a8b7bd0` 同步行数与路线图。
- **delta 独立只读审查：** `posix-delta-reviewer` 审查 `345e9c6`+`a8b7bd0` 结论 **PASS**，无 blocker/high/medium；1 条 low（正向 secondary 目标只在 `/api/file` 覆盖，`/api/open` 与 `/api/openwith` 共享 `verifyPosixDesktopTarget` 且 rawEscape 三路由均覆盖，非阻断）与 1 条 nit（`index.js` 注释缩进、`docs/roadmap.md` 审查日期仍写 12-17，数字本身正确；路线图日期随后在文档同步中改为 12-18）。审查只读，未改仓库。

## 4. 实跑证据

### 4.1 GitHub Actions 真机 CI（2026-12-18，run 50218247700，commit `a8b7bd0`）

工作流 `ci.yml` 在真实 runner 上运行纯 Node 套件（无 package install），四类 runner × Node 22/24 共 8 个 job 全部成功。

| job / runner | 结果与日志观察 |
|---|---|
| `check` / `ubuntu-latest`（Linux x86_64） | Node 22/24 success；首步断言 `runner=Linux x86_64` 通过；`ok - 11 route platform checks`（原生 POSIX 分支无 skip）；`ok - 23 headless UI checks`。 |
| `check-windows` / `windows-latest`（Windows x64） | Node 22/24 success；唯一 `DOC_LEDGER_REQUIRE_UI=1` 硬门禁；`ok - 11 route platform checks (10 executed, 1 skipped on this host)`；`ok - 23 headless UI checks`。 |
| `check-linux-arm64` / `ubuntu-24.04-arm`（Linux aarch64） | Node 22/24 success；断言 `runner=Linux aarch64` 通过；`ok - 11 route platform checks`（原生 POSIX 分支无 skip）；无 Chrome/Edge 时无头 UI 显式跳过。 |
| `check-macos-arm64` / `macos-15`（Darwin arm64） | Node 22/24 success；断言 `Darwin arm64` 且非 Rosetta 通过；`ok - 11 route platform checks`（原生 POSIX 分支无 skip）；`ok - 23 headless UI checks`。 |

原生 POSIX 分支覆盖：已列 symlink 本身允许且宿主/响应收到真实解析路径；symlink + `..` 导致原始 realpath 指向未列出目标时 `/api/open`、`/api/openwith`、`/api/file` 均 403 且不泄漏目标；未列出 symlink 不能借已列目标获准；真实目标已列时 `/api/file` 可预览；`canOpen=false` 503、取消 499、无 desktop 503；deferred 宿主延迟成功/挂起取消/路由释放/客户端断开与晚到 200 抑制。

> CI 为纯 Node 自动套件，不安装/不运行真实 DSH 宿主；它验证真实 Linux/macOS 文件系统上的 POSIX 逻辑与仓库回归，不等于真实安装态宿主验收。

### 4.2 Windows 本机最终集成（2026-12-17，Node v24.22.1，DSH 0.3.0-rc.3）

PowerShell 执行策略阻止 `npm.ps1`，以下使用 `npm.cmd`。

| 命令 | 实际结果 |
|---|---|
| `npm.cmd test` | **exit 0**。完整运行 22 支检查，声明计数合计 **433 项** = 412 项实际通过 + **1 项 native POSIX 显式跳过** + 20 项 docs-consistency 检查，即本机实际 **432 项通过、1 项跳过**，不是 433 项全部执行通过。 |
| `node tools/route-platform-check.mjs`（在 `npm.cmd test` 中实际运行） | **exit 0**；`ok - 11 route platform checks (10 executed, 1 skipped on this host)`。注入的 darwin/linux 路由/能力、冷缓存和 deferred 宿主用例执行；唯一 skip 是需要真实 macOS/Linux 文件系统的原生 POSIX 分支（CI run 50218247700 已在真实 runner 执行）。 |
| `node tools/report-check.mjs`（在 `npm.cmd test` 中实际运行） | **exit 0**；`ok - 10 report checks`，含 R4 的空 `DSH_HOME` 回退与 `--root` 优先。 |
| `npx.cmd --no-install yaml-lint .github/workflows/ci.yml` | **exit 0**；CI YAML 本地语法解析通过，不是运行证据。 |
| `npm.cmd run check` | **exit 0**；运行时、客户端、lib 与工具脚本的 `node --check` 语法链通过。 |
| `npm.cmd run check:client` | **exit 0**；输出 `client.js up to date (302942 bytes, 24 fragments; 535538 bytes before minify)`。 |
| `npm.cmd run check:docs` | **exit 0**；`ok - 20 docs consistency checks`。 |
| `npm.cmd run pack:smoke` | **exit 0**；`ok - pack smoke`，`48 files, 1716721 packed / 2368828 unpacked`，runtime import 与 route registration 成功。仅本地打包冒烟，未 publish。 |
| `npm.cmd run acceptance:auto` | **exit 0**；现有 A 层 **19 项全部 PASS**，A6 无头 UI 回归为 23 条契约。脚本仍报告 `released 0.9.1` 是既有版本/发布状态，不表示未发布跨平台扩展已发布。 |
| `npm.cmd run check:ui` | **exit 0**；Windows 本机使用真实 Edge（`msedge.exe`）驱动 `http://127.0.0.1:8897`，`ok - 23 headless UI checks`。不是 macOS/Linux 桌面或原生文件对话框验证。 |
| `git diff --check` | **exit 0**；无空白错误或冲突标记。 |

说明：现有 `acceptance:auto` 的 B/C 层是已发布版本的归档人工证据；本轮没有把自动门禁绿灯改写为新的真机 B/C 验收。

## 5. 提交与交付面

分支 `feat/cross-platform-macos-linux` 已推送；0.9.2 已把版本从 `0.9.1` 升到 `0.9.2` 并于 2026-12-18 发布（合并到 `main`、`v0.9.2` tag、npm `0.9.2`）；0.9.3 为文档口径补丁版。`b3d7639..a8b7bd0` 共 56 个文件变更（+4613/−1202），其中 `34abf90` 为跨平台实现（55 文件，+4520/−1154），其后 7 个提交为 POSIX CI fixture 适配与诊断、native realpath 修复和行数文档同步：`ac1cbde`、`53efa83`、`7377c10`、`6b1f675`、`0ecd164`、`345e9c6`、`a8b7bd0`。本轮文档同步随后续提交进入同一分支。团队运行目录 `.agent-teams/` 是协作元数据，未纳入产品提交与交付。

- **运行时与包：** `index.js`、生成的 `client.js`、`package.json`；既有 `lib/` 模块及 `src/client/` 分片；新增 `lib/desktop-files.js`、`lib/dsh-home.js`、`lib/path-dialect.js`。`package.json` 版本从 `0.9.1` 升到 `0.9.2`（已发布；0.9.3 为文档补丁），声明 `os` 与 `dsh.bundle.platforms` 为三平台，并接入现有测试/检查脚本。
- **工具、测试与客户端构建：** 新增 `tools/path-dialect-check.mjs`、`tools/route-platform-check.mjs`；更新缓存/客户端/兼容/文档一致性/报告/路由/结构预算/打包冒烟等检查与无头 harness。
- **CI：** `.github/workflows/ci.yml` 四个 job、Node 22/24 matrix、架构断言、UI 回归与现有脚本接线；run `50218247700` 8/8 通过。
- **文档与元数据：** README×2、SECURITY、CHANGELOG、路线图、兼容性/评审状态/i18n/市场候选/registry/awesome、0.9.1 验收说明、[跨平台实现契约](cross-platform-contract.md) 与本验收记录。

## 6. 未执行／未验证清单

1. **真实安装态 macOS Apple Silicon：** 真实 arm64 宿主安装与运行插件、Web/Desktop 宿主能力探测、`desktopFiles` 应用枚举/open/reveal/openWith、select 其他应用缺口、宿主应用真实 PNG、权限拒绝/取消/通知、TCC；默认大小写不敏感 APFS 真卷上的大小写与 NFC/NFD 等价路径、symlink 与真实安装态 POSIX allowlist/realpath；真实浏览器 UI 回归。均未执行（CI run 50218247700 已在真实 macOS arm64 文件系统上通过纯 Node 原生 POSIX 测试，但不安装宿主）。
2. **真实安装态 Linux x64 与 arm64：** 真实 Web/CLI 宿主安装与运行；只读/降级、缺宿主 `desktopFiles` 的能力行为；本机回环与用户自行 SSH 隧道后的端到端 Host/Origin 边界；真实安装态浏览器 UI 回归。CI 已在真实 Linux x64/arm64 runner 上通过纯 Node 套件与原生 POSIX 文件系统测试；Linux arm64 的无头 UI 因缺少 Chromium 显式跳过，仍非安装态验收。
3. **旧 DSH 0.2.x 宿主：** Windows 旧宿主上的 core 与既有 Win32 路径、macOS/Linux 旧宿主无 `desktopFiles` 时的只读降级未做真机回归；没有逐包 diff。本机实际安装运行的是 0.3.0-rc.3。
4. **GitHub Actions 的覆盖边界：** run `50218247700` 已在四类 runner、Node 22/24 上 8/8 通过，但所有 job 都只跑纯 Node 套件，不安装 DSH 宿主、不启动真实桌面会话或系统文件对话框；Windows 两腿的浏览器硬门禁与 Linux x64/macOS 的无头 UI 是既有插件 UI harness，不是新平台原生桌面验收。
5. **已知限制／非目标：** case-sensitive APFS 非目标；无 choose 系统对话框、无按扩展名真实系统文件图标是已接受缺口，不应当作未来自动修复项。

## 7. 发布与后续

本轮完成的是跨平台实现、独立审查、真机 CI 自动门禁与本机集成；分支已合并到 `main` 并发布 `0.9.2`（`v0.9.2` tag、npm `0.9.2`）；0.9.3 为文档口径补丁版。未向 awesome 列表提交 PR。若后续进入发布流程，应先在实际安装态 macOS Apple Silicon、Linux x64/arm64 和旧 DSH 0.2.x 环境执行上节清单，再由发布负责人按原发布门禁决策；本轮不授予任何未验证平台的“已验收/已发布”状态。
