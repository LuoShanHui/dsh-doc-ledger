# dsh-doc-ledger 0.9.2 · 已发布

> 发布状态：已发布（2026-12-18）。`v0.9.2` tag 与 npm `dsh-doc-ledger@0.9.2`（`latest = 0.9.2`）已发布，GitHub Release `v0.9.2` 同步创建；首个带跨平台支持的正式版。0.9.3 是随后的文档口径补丁版（修复本发布包内 README / CHANGELOG 仍写未发布的问题），功能代码与 0.9.2 一致。

## 主要改动

### 跨平台支持：Windows + macOS Apple Silicon + Linux Web/CLI

- 保留 Windows x64 Desktop，新增 macOS Apple Silicon Desktop 与 Linux x64/arm64 的 Web/CLI；`package.json` 的 `os` 与 `dsh.bundle.platforms` 均为 `win32` / `darwin` / `linux`。
- 未知平台 fail-fast；macOS Intel、Windows ARM64、Linux 桌面 GUI、鸿蒙不在正式支持清单。
- Linux 只接受本机回环或用户自行建立、终结到回环的 SSH 隧道，不新增 `trusted-host`、环境变量、CLI 开关或远程浏览器放行。

### POSIX 能力委托与降级

- `desktopFiles` 是可选宿主服务：存在且可用时委托打开、reveal、以指定应用打开并读取宿主应用图标；缺席或不可用时只读降级为 `backend: none`，不伪造原生能力。
- macOS/Linux 不提供 `choose` 选择应用对话框（返回 `501 UNSUPPORTED_CAPABILITY`）；POSIX 的 `/icon`、`/fileicon` 恒返回 `204 no-store`，不读取文件、不调用 PowerShell。
- 菜单、图标与预览动作按 `/api/config` 的 `runtime` / `capabilities` / `desktop` 门控；应用图标使用宿主 PNG 或 Tier C 绘制/隐藏。Win32 既有 registry / explorer / Shell fallback 只在 `win32` 使用。

### 路径身份、数据与运行时

- 新增 `lib/path-dialect.js`：`win32` / `darwin` / `linux` 三种方言；POSIX 支持严格本机 `file://` 与相对路径的 `..` 归一、allowlist 与 realpath 授权。
- POSIX 授权使用内核语义的 `fs.realpathSync.native`（JS `fs.realpathSync` 会先按词法折叠 symlink 后的 `..`，与内核打开路径不一致，不用于授权）；符号链接不能逃出 allowlist。
- macOS 按默认大小写不敏感 APFS 做大小写折叠与 Unicode 规范化（大小写敏感卷不在目标内）；Linux 区分大小写；Windows 保持既有大小写不敏感身份。
- 新增 `lib/desktop-files.js`、`lib/dsh-home.js`；非空 `DSH_HOME` 用于插件状态与独立报告输入；exists 缓存与 ledger 缓存 schema v6 按方言/身份隔离，旧用户数据兼容。

### 客户端、构建与文档

- `src/client/` 与重建后的 `client.js` 按运行时能力门控；新增跨平台 i18n 文案（425 keys）。
- 新增 `tools/path-dialect-check.mjs` 与 `tools/route-platform-check.mjs`；报告、缓存、客户端、兼容性、文档一致性与结构预算门禁同步更新。
- 双语 README、SECURITY、CHANGELOG、兼容性说明、跨平台契约、路线图、市场候选与验收记录同步到 0.9.2 口径（发布时由 0.9.3 补齐 released 终态）。

### 门禁与本机验证

- 兼容基线 `MUST_SUPPORT` / `VERIFIED_AGAINST` 升到 `0.3.0-rc.3`；`compat-check` 6 项、`path-dialect-check` 12 项、`route-platform-check` 11 项（Windows 本机 10 executed + 1 native POSIX skipped）。
- GitHub Actions run `50218247700`（commit `a8b7bd0`）在四类 runner × Node 22/24 上 8/8 通过；Linux x64/arm64 与 macOS arm64 runner 执行了原生 POSIX symlink + `..` / allowlist / realpath 回归；CI 为纯 Node 套件，不安装或运行真实 DSH 宿主。
- 本机 Windows（Node v24.22.1，DSH Desktop `0.3.0-rc.3`）已安装并实跑 0.9.2 修改版：文档台账面板正常打开，当前会话（10 条）与全部会话（110 个会话）切换、刷新均正常；客户端日志 `data: all ok sessions=110 partial=false`，缓存落盘为 `version=6`、`dialect=win32`、`identityVersion=1`。
- 独立只读复验：t7 第二次复验 PASS（R1–R9 全部关闭）；`posix-delta-reviewer` 对 native realpath 修复的 delta 审查 PASS。

### 已知边界与尚未验证

- 真实安装态 macOS Apple Silicon / Linux 宿主、Finder / 宿主应用枚举 / TCC、默认 APFS 真卷等价、SSH 隧道端到端与旧 DSH 0.2.x 宿主均未验收；纯 Node CI 绿灯不等于真实安装态宿主验收。
- 大小写敏感 APFS 非目标；无 `choose` 对话框与无真实按扩展名文件图标是已接受缺口。

安装目标版本：`dsh-doc-ledger@0.9.2` / `#v0.9.2`（已发布；最新补丁版为 `0.9.3` / `#v0.9.3`）。
