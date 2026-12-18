# dsh-doc-ledger 跨平台扩展验收记录（Unreleased）

> **状态（2026-12-17）：未发布工作树；Windows 本机自动门禁通过、独立复验 PASS；macOS/Linux 真机与新增 CI job 尚未验证。** 包版本仍为已发布的 `0.9.1`，本轮没有升版、提交、打 tag 或发布。本文只归档实际实现、已取得的本机证据、独立复验结论和未执行清单；不把本机测试或配置存在写成真机/CI 验收通过。

## 1. 范围与结论

| 目标平台 | 形态 | 本轮可核验的状态 |
|---|---|---|
| Windows x64 | Desktop，保留 | 实现在工作树；Windows 本机执行自动门禁、真实 Edge 驱动的插件 UI harness，reviewer 对 t7 的第二次独立只读复验 PASS。 |
| macOS Apple Silicon（arm64） | Desktop | 实现、注入/假宿主与客户端门控测试、契约和 CI 配置已落地；**未在真实 Apple Silicon/APFS 上运行验收**。 |
| Linux x64 | Web/CLI（本机或 SSH 隧道） | 同上；注入 Linux 路由用例在本机执行，原生 POSIX 分支在 Windows 显式跳过；**未在真实 Linux 运行验收**。 |
| Linux arm64 | Web/CLI（本机或 SSH 隧道） | 同上；**未在真实 Linux arm64 运行验收**。 |

不在正式支持清单：macOS Intel、Windows ARM64、Linux 桌面 GUI、鸿蒙，以及大小写敏感 APFS 卷。未知平台 fail-fast；`dsh.bundle.platforms` 与 `package.json` 的 `os` 仅列 `win32`/`darwin`/`linux`。代码与契约以 [跨平台实现契约](cross-platform-contract.md) 为准。

## 2. 四项用户决策的验收映射

| 决策 | 已实现并可核验的边界 | 尚未验证的部分 |
|---|---|---|
| 1. Linux 仅本机回环或 SSH 隧道 | 不新增 trusted-host、环境变量、CLI 开关或远程浏览器放行；既有 Host/Origin/Referer/Sec-Fetch-Site 防护保留。本机 `route-check` 61 项与 `route-platform-check` 的注入 Linux 外部 Host/Origin 拒绝、匹配回环 Origin 通过均实际执行。 | 真实 Linux Web/CLI、SSH 本地/远程端口转发后的浏览器端到端同源/回环行为未验。 |
| 2. 继续兼容 DSH 0.2.x 并保留 Win32 fallback | `engines.dsh` 仍为 `>=0.2.0-rc.1`（无上界）；`desktopFiles` 是可选的宿主服务，不加入必需注入；服务缺失/不可用按能力降级，core 读取/统计/预览仍可用。Win32 既有 Explorer/registry/PowerShell fallback 只在 win32 使用；macOS/Linux 委托宿主或只读降级。本机 `compat-check` 6 项通过并报告 installed `0.3.0-rc.3`，host adapter/图标白名单有自动用例。 | 未在真实旧 DSH 0.2.x 宿主上运行（尤其旧 POSIX 宿主），只保留旧 Win32 路径与 core 的既有兼容承诺和自动/假宿主证据；未对 rc.3 逐包 diff，也没有新增平台真机验收。 |
| 3. 接受 choose 与真实文件图标缺口 | macOS/Linux 不提供 choose 原生对话框，POSIX `/api/open` 的 choose 固定 501 `UNSUPPORTED_CAPABILITY`；无后端或 `canOpen=false` 时降级，不伪造命令。POSIX `/icon`、`/fileicon` 恒 204 `no-store`；宿主应用图标只接受有界、规范 PNG data URL，文件图形仅用客户端 Tier C 分类图形或隐藏，不冒充系统按扩展名文件图标。 | 未在真实 macOS/Linux 宿主验证 Finder/宿主应用枚举、应用图标真实 PNG、取消/拒绝通知及 TCC 权限；Windows 本机 Edge harness 不是这些平台的原生验收。 |
| 4. macOS 使用默认不区分大小写 APFS 的等价语义 | win32 保持既有不区分大小写；darwin 对路径身份做大小写折叠与 Unicode 规范化（NFC/NFD 等价）；linux 保留原始大小写身份；缓存按 `dialect`/`identityVersion=1` 隔离，ledger 缓存 version 6。本机 `path-dialect-check` 12 项、`client-core-check` 120 项及冷缓存 `scope=current` 用例覆盖。 | 未在真实默认 APFS 卷上验证大小写变体/Unicode 等价、symlink、真实 POSIX `/api/file` allowlist 与 realpath 授权；大小写敏感 APFS 明确非目标/已知限制。 |

实现落点包括 `lib/path-dialect.js`、`lib/dsh-home.js`、`lib/desktop-files.js`、`lib/ledger.js`、`lib/path-policy.js`、`lib/exists-cache.js`、`lib/session-log.js`、`lib/origin-sample.js`、`lib/host-compat.js`、`lib/runtime-config.js`、`index.js` 的运行时/路由接线、`src/client/` 的能力门控与 `client.js` 生成物、客户端/报告/跨平台测试与 CI 配置。该清单是实施盘点，不表示每个平台路径已在真机执行。

## 3. 独立审查与修复证据

- **外部独立复验结论：** reviewer 对 t7 的第二次只读复验为 **PASS**：R1–R9 全部关闭，无未解决 blocker/high，新增 findings 0，复验未改文件。首轮结论曾为 **FAIL / needs_revision**（R1 high、R2–R4 medium、R5–R9 low）；文档 owner 的集成记录不是自我批准实现。
- **R1/R2/R5：** t12 更正 was-listed/未列出 symlink 的预期，扩展原生 POSIX 的 `/api/open`、`/api/openwith`、`/api/file` symlink + `..` 真实文件系统分支，以及 hosted desktopFiles 的 deferred/abort/499/晚到 200 抑制用例。后者的注入用例在本机执行；原生 POSIX 文件系统分支在 Windows 仍明确 `skip`。
- **R3/R6：** t10 恢复 win32 的旧 `extOf` 语义并重写 allowlist/realpath 授权注释；t11 同步客户端 `80-core.js` 并重建 `client.js`。win32 保留旧无界扩展名处理，POSIX 仅接受限长 ASCII 扩展名且不拆反斜杠；扩展名不参与路径身份。
- **R4：** t14 让 `tools/report.mjs` 复用 `dshHome()`，空/无效 `DSH_HOME` 与未设置一致，显式 `--root` 仍优先；`report-check` 10 项包含回归。
- **R7/R8/R9：** t13 同步双语 README 的 HTTP/缓存/计数与显式 skip，t12 在 Linux x64 CI job 加入 `uname` 架构 fail-closed 断言；t8 同步最终状态与证据。详细逐项去向见 [评审状态](review-status.md)。

## 4. t8 最终集成实际执行证据

环境：Windows 本机，Node **v24.22.1**，现有宿主安装版本 DSH **0.3.0-rc.3**。PowerShell 执行策略阻止 `npm.ps1`，以下使用 `npm.cmd`。

| 命令 | 实际结果 |
|---|---|
| `npm.cmd test` | **exit 0**。完整运行 22 支检查，声明计数合计 **433 项** = 412 项实际通过 + **1 项 native POSIX 显式跳过** + 20 项 docs-consistency 检查，即本机实际 **432 项通过、1 项跳过**，不是 433 项全部执行通过。 |
| `node tools/route-platform-check.mjs`（在 `npm.cmd test` 中实际运行） | **exit 0**；`ok - 11 route platform checks (10 executed, 1 skipped on this host)`。注入的 darwin/linux 路由/能力、冷缓存和 deferred 宿主用例执行；唯一 skip 是需要真实 macOS/Linux 宿主的原生 POSIX 分支。 |
| `node tools/report-check.mjs`（在 `npm.cmd test` 中实际运行） | **exit 0**；`ok - 10 report checks`，含 R4 的空 `DSH_HOME` 回退与 `--root` 优先。 |
| `npx.cmd --no-install yaml-lint .github/workflows/ci.yml` | **exit 0**；CI YAML 本地语法解析通过。仅验证配置语法，不是 GitHub Actions 运行证据。 |
| `npm.cmd run check` | **exit 0**；运行时、客户端、lib 与工具脚本的 `node --check` 语法链通过。 |
| `npm.cmd run check:client` | **exit 0**；输出 `client.js up to date (302942 bytes, 24 fragments; 535538 bytes before minify)`。 |
| `npm.cmd run check:docs` | **exit 0**；`ok - 20 docs consistency checks`。 |
| `npm.cmd run pack:smoke` | **exit 0**；`ok - pack smoke`，`48 files, 1716721 packed / 2368828 unpacked`，runtime import 与 route registration 成功。仅本地打包冒烟，未 publish。 |
| `npm.cmd run acceptance:auto` | **exit 0**；现有 A 层 **19 项全部 PASS**，A6 无头 UI 回归为 23 条契约。脚本仍报告 `released 0.9.1` 是既有版本/发布状态，不表示未发布跨平台工作树已发布。 |
| `npm.cmd run check:ui` | **exit 0**；Windows 本机使用真实 Edge（`msedge.exe`）驱动 `http://127.0.0.1:8897`，`ok - 23 headless UI checks`。这是既有插件 UI harness 的本机回归，不是 macOS/Linux 桌面或原生文件对话框验证。 |
| `git diff --check` | **exit 0**；无空白错误或冲突标记。 |

说明：现有 `acceptance:auto` 的 B/C 层是已发布版本的归档人工证据；本轮没有把自动门禁绿灯改写为新的真机 B/C 验收。

## 5. 工作树交付面盘点（集成时）

版本保持 `0.9.1`；产品工作树共 **55 个文件** = 48 个已跟踪修改 + 7 个新增产品文件。团队运行目录 `.agent-teams/` 是协作元数据，不计入产品交付，未修改团队状态文件。

- **运行时与包（25 个文件）：** 已跟踪 22 个（`index.js`、生成的 `client.js`、`package.json`；9 个既有 `lib/` 文件及 `src/client/` 的 10 个分片）；新增 `lib/desktop-files.js`、`lib/dsh-home.js`、`lib/path-dialect.js`。`package.json` 版本不变，声明 `os` 与 `dsh.bundle.platforms` 为三平台，并接入现有测试/检查脚本。
- **工具、测试与客户端构建（14 个文件）：** 已跟踪 12 个（cache/client-core/compat/docs-consistency/file-uses/harness headless-check/harness server/pack-smoke/report-check/report/route-check/structure 检查工具）；新增 `tools/path-dialect-check.mjs`、`tools/route-platform-check.mjs`。
- **CI（1 个文件）：** `.github/workflows/ci.yml` 的四个 job 与 Node 22/24 matrix、架构断言、UI 回归与现有脚本接线。
- **文档与元数据（15 个文件）：** 已跟踪 13 个（README×2、SECURITY、CHANGELOG、路线图、兼容性/评审状态/i18n/市场候选/registry/awesome 与 0.9.1 发布验收说明等）；新增 [跨平台实现契约](cross-platform-contract.md) 与本验收记录。

## 6. 未执行／未验证的外部验收清单

1. **macOS Apple Silicon 真机：** 真实 arm64 宿主安装与运行插件、Web/Desktop 宿主能力探测、`desktopFiles` 的应用枚举/open/reveal/openWith、select 其他应用缺口、宿主应用真实 PNG、权限拒绝/取消/通知、TCC；默认大小写不敏感 APFS 真卷上的大小写与 NFC/NFD 等价路径、symlink 与真实 POSIX allowlist/realpath；真实浏览器 UI 回归。均未执行。
2. **Linux x64 与 arm64 真机：** 真实 Web/CLI 安装与运行；只读/降级、缺宿主 `desktopFiles` 的能力行为；本机回环与用户自行 SSH 隧道后的端到端 Host/Origin 边界；原生 POSIX 真实文件系统测试分支；可用浏览器下的 UI 回归。均未执行；本机 Windows 上的注入/声明/skip 不能替代。
3. **旧 DSH 0.2.x 宿主：** Windows 旧宿主上的 core 与既有 Win32 路径、macOS/Linux 旧宿主无 `desktopFiles` 时的只读降级未做真机回归；没有逐包 diff。本机实际安装运行的是 0.3.0-rc.3。
4. **GitHub Actions：** `.github/workflows/ci.yml` 配置 `ubuntu-latest`、`windows-latest`、`ubuntu-24.04-arm`、`macos-15` 四个 job，各自 Node 22/24；仅本地 YAML 解析/配置检查，**没有触发或观察实际运行结果**。Linux x64/arm64 与 macOS job 含真实架构 `uname`/Rosetta 检查，但 runner 可用性、依赖、浏览器和实际通过未验证；Linux/macOS 的 UI 步骤在新腿按配置可因无 Chromium 跳过，不能把配置写成硬验收绿灯。
5. **已知限制／非目标：** case-sensitive APFS 非目标；无 choose 系统对话框、无按扩展名真实系统文件图标是已接受缺口，不应当作未来自动修复项。

## 7. 发布与后续

本记录完成的是 t8 的本地最终集成、文档归档与门禁重跑。没有 commit/push/tag/publish，没有升版本，也没有发布市场条目。若后续进入发布流程，应先在实际 macOS Apple Silicon、Linux x64/arm64 和旧 DSH 0.2.x 环境执行上节清单、观察真实 CI，再由发布负责人按原发布门禁决策；本轮不授予任何未验证平台的“已验收/已发布”状态。
