# dsh-doc-ledger 跨平台实现契约（t1 冻结稿）

> 状态：**冻结契约 + 实现、独立复验 PASS、真机 CI 通过与本机最终集成记录；真实安装态宿主验收未完成**。日期：2026-12-17，2026-12-18 增补真机 CI 与 native realpath 修复。§1–§12 保留 t1 目标/保留契约，实施后裁决与历史报告见 §13，独立复验、修复、本机证据与 GitHub Actions 实跑见 §14 和 [跨平台验收记录](acceptance-cross-platform.md)。当前安装宿主为 **0.3.0-rc.3**；`tools/compat-check.mjs` 的 `VERIFIED_AGAINST = 0.3.0-rc.3`，t5 时曾因常量未同步而失败（历史），t6 已同步、t8 最终重跑 `ok - 6 compat checks`。扩展已提交并推送分支 `feat/cross-platform-macos-linux`；GitHub Actions run `50218247700`（commit `a8b7bd0`）8/8 jobs 通过，Linux x64/arm64 与 macOS arm64 runner 实际执行原生 POSIX 分支。该 CI 只跑纯 Node 自动套件，不安装/运行真实 DSH 宿主；真实安装态 macOS/Linux 宿主、Finder/TCC、默认 APFS 真卷、SSH 端到端与旧 DSH 0.2.x 宿主仍未验收。版本已升到 0.9.2 发布候选（`package.json` 为 `0.9.2`，尚未发布：tag / npm publish / GitHub Release 未执行），分支 `feat/cross-platform-macos-linux` 已提交推送、未合并。

## 1. 用户决策与不可回退边界

1. **Linux 仅本机或 SSH 隧道。** Linux Web/CLI 只接受本机回环访问；需要从另一台机器使用时由用户自己建立 SSH 本地/远程端口转发，使它在本机仍表现为回环。不增加 `trusted-host` 配置、环境变量、CLI 开关或远程浏览器放行分支。
2. **保留旧 DSH 与 Windows。** `engines.dsh` 的 0.2.x 兼容范围不缩小；`desktopFiles` 是可选宿主服务，不能加入必需的 Cordis `inject` 或致命兼容面。宿主旧/缺失时读取、统计、预览等 core 仍可用，桌面原生动作按能力降级。现有 Windows 桌面行为保留为仅 `win32` 可走的旧后端/fallback。
3. **接受两项原生缺口。** macOS 与 Linux 不提供“选择其他应用”的系统对话框，不伪造一个 choose 对话框；没有宿主提供的真实按扩展名文件图标时，使用明确属于本插件的 Tier C 分类图形或隐藏图标，不把自绘图形冒充系统图标。
4. **macOS 路径身份按默认大小写不敏感 APFS。** 路径等价使用确定的大小写折叠加 Unicode 规范化；Linux 严格区分大小写；Windows 延续既有的不区分大小写身份规则。大小写敏感的 APFS 卷不在正式目标内（见 §10）。

不扩大上述决策：不新增远程访问、不删减 Windows 现有 choose/真实图标、不改变数据/安全边界。任何地方需要取舍时，安全默认是“拒绝原生动作并降级”，core 的只读能力仍尽力工作。

## 2. 正式平台矩阵

| 平台组合 | 运行形态 | 状态 | 原生动作来源 | 真实文件图标 |
|---|---|---|---|---|
| Windows x64 | Desktop | 正式支持，保留 | 现有 `win32` 实现（`explorer`/Shell/registry fallback） | 现有 Shell 图标 |
| macOS Apple Silicon（arm64） | Desktop | 新增正式支持 | 宿主可选 `desktopFiles`（Finder/宿主应用列表） | 无按扩展名真实图标；宿主应用图标或 Tier C/隐藏 |
| Linux x64 | Web/CLI（插件在 DSH Host 内运行） | 新增正式支持 | 宿主可选 `desktopFiles` | 同上 |
| Linux arm64 | Web/CLI（同上） | 新增正式支持 | 宿主可选 `desktopFiles` | 同上 |

非正式目标、不得写成支持：macOS Intel（x64）、Windows ARM64、独立 Electron 桌面 GUI 形态的 Linux 应用、鸿蒙。Linux 的“Web/CLI”指浏览器前端或 CLI 报告消费同一个 Linux Host 插件，不是把 Linux 列入桌面应用发行矩阵。浏览器前端本身也不是新增支持平台：仍只在 DSH Desktop 或本机 DSH Web/CLI 所服务的页面中运行。最低 Node.js 保持 `>=22.15`；依赖版本门槛不因新平台降低。

## 3. 路径方言与纯函数边界

### 3.1 方言值和注入

- 方言仅三个值：`win32`、`darwin`、`linux`，等于对应 Node Host 的 `process.platform`。运行入口用真实宿主值；不得用浏览器/导航器 UA、路径长得像什么、或“非 win32 就当 Linux”来猜测。**不在正式平台的 Host（例如 `freebsd`）不支持、fail-fast**：`dsh.bundle.platforms` 是安装前第一道拦截；`lib/path-dialect.js` 的 `dialectOf` / 显式方言解析对不支持值抛 `TypeError`，`index.js` 装配时解析 Host 方言即拒绝加载。不得把未知平台回落到 win32、POSIX 或作任何台账语义承诺。
- 新增无副作用模块 `lib/path-dialect.js`（或等价职责的独立模块）承载规则，`lib/ledger.js` 使用它。纯函数以最后一个显式 `platform` 参数或 options 的 `platform` 接收方言；省略时只允许运行时入口默认 `process.platform`。显式传入未知值时抛 `TypeError`/返回拒绝，不能静默退回 win32。
- `lib/ledger.js` 的 `buildLedger(events, options)` / `createLedger(header, options)` 接受 `platform`，一次折叠全程只用一个方言；`resolvePath`、`identityKey`、`relativeTo`、`extOf`、`baseName`、`categoryOf`、`scanProgram`（及其字面量扫描）同样可注入。`createExistsCache(options)`、`statRevOf`、`ledgerPathGate` 等价 gate 工厂及文件用途匹配器必须携带同一个 `platform`/方言。
- 运行时只用 Host 方言；不允许 HTTP 参数或日志头部把服务切到另一方言。独立静态报告是唯一显式方言例外（§8）。

### 3.2 分隔符、绝对路径、扩展名

- **Windows：** 保持现状。接受盘符绝对路径 `C:/...`、`C:\...`，两者在解析中统一为 `\`；盘符规范为大写；相对路径以绝对 `cwd` 补全；保留现有 `.`/`..`、UNC、驱动器根和拒绝非本地路径行为。不得借跨平台重构把 Windows 路径交给 `node:path.posix`。
- **macOS/Linux：** 只有 `/` 是分隔符，`\` 是普通文件名字符，不能被改写成 `/` 或当作目录边界。POSIX 绝对路径以 `/` 开头；相对路径只相对记录提供的绝对 POSIX `cwd` 解析，绝不以 Host 进程 cwd、`homedir()` 或猜测的工作区补锚点。`cwd` 缺失/非绝对时，相对项记为不可解析并跳过，不能生成假绝对路径。
- POSIX 词法规范化：压缩重复 `/`；消去 `.`；`..` 向上一段、到根为止；非根去掉尾随 `/`；不对普通路径做 percent-decode，不改写大小写/Unicode 拼写。保留第一个见到的展示拼写及别名，不因身份等价覆盖它们。
- `file://`（macOS/Linux）：只接受本机文件 URL，即空 authority 的 `file:///abs...` 或 `file://localhost/abs...`。其余 authority（例如 `file://server/share`）是远程/不支持，显式拒绝，不能转成 `\\server\share` 或 `//server/share`。严格按 UTF-8 百分号解码，拒无效编码、解码后 NUL、编码的 `/`、query/fragment；`file:///C:/x` 在 POSIX 是 `/C:/x` 这个普通绝对路径，不是盘符。Windows 保持既有本地 `file://` 兼容规则，远程 file URL/UNC 仍在 allowlist 前拒绝。
- 基名只由该方言的分隔符决定（`baseName`：win32 取最后一个 `/` 或 `\` 后的段，darwin/linux 只取最后一个 `/` 后的段）。`extOf` 取基名最后一个点后的内容，`dot <= 0`（无点/前导点文件）或末尾就是该点（含 `..`、尾点）则返回空串；扩展名提取本身不规范化路径。**win32 保持历史宽松语义**：最后点后可任意长度、任意字符，取原串 `toLowerCase()`，不受 1–16 或 ASCII 名单限制。**darwin/linux**：仅当最后点后的内容匹配 `^[A-Za-z0-9_+-]{1,16}$` 才保留并 `toLowerCase()`，否则返回空串。扩展名只是显示/分类/查询提示，三方言中都不决定文件身份；其大小写/字符差异不得反向改变路径、allowlist 或收藏/备注键。POSIX 文件名中的 `\`、空格、Unicode、换行不得被替换或吞掉。
- `relativeTo` 使用同一方言的分隔符、根和身份规则，输出显示相对路径；不能相对时保留绝对路径。macOS 折叠可能改变字符串长度，不能把折叠串的索引切到原串，应按路径段确定公共前缀再切原串。

### 3.3 路径身份（唯一等价规则）

`identityKey(canonicalAbsolutePath, platform)` 只接受已经按 §3.2 规范化的绝对路径：

- `win32`：保持现有 `String(path).toLowerCase()` 结果；不额外做 Unicode 规范化，以免改变已有 Windows 记录/注释和大小写语义。
- `linux`：原样精确字符串；不折叠大小写，不做 NFC/NFD 归一，不忽略尾随空格或点，不跟随符号链接来求等价。`Notes.md`、`notes.md`、NFC/NFD 两种文件名可以是不同台账行。
- `darwin`：按默认不区分大小写且规范等价的 APFS 目标，使用确定函数：

```js
function darwinIdentityKey(canonicalAbsolutePath) {
  return String(canonicalAbsolutePath ?? "")
    .normalize("NFD").toUpperCase().normalize("NFD")
    .toLowerCase().normalize("NFD");
}
```

  这是 locale-independent 的展开大小写折叠近似（如 `A`/`a`、`É` 的 NFC/NFD、`ß`/`SS` 折叠到同键），键最终为 NFD；不是仅仅 `toLowerCase()`。它只用于**身份/缓存键/查找**，永远不作为传给文件系统、`fs.stat`、宿主或打开 API 的真实路径。展示、读取、打开使用原拼写或经 `realpath` 的实际路径。这是插件可复现的等价关系，不宣称复刻某个 macOS 版本 APFS 内核的全部内部归一细节。
- 未知平台（如 `freebsd`）：不是第四种方言，不在支持范围；`dialectOf` / 身份函数及运行时装配对非 `win32|darwin|linux` fail-fast（`TypeError`），不计算身份、不承诺降级、不做小写或 Unicode 合并。宿主应用市场应已先由 `dsh.bundle.platforms` 拦截；插件内对不可达未知/降级分支的残留仅视为防御性死代码，不是能力承诺或验收项。
- 所有路径映射都按键统一：台账 `touchFile` 合并与别名、`ledgerPathGate`/`isKnownPath`/`isPreviewablePath`、预取/文件用途的 `wanted`、`residentSessionIds`、用途缓存、TTL 存在缓存、统计版本 `statRevOf`、客户端注释键。禁止残留针对 POSIX 的 `.toLowerCase()` 文件身份比较。搜索框文本过滤不区分大小写是 UI 搜索，不是身份规则，保持不变。

### 3.4 相对路径、`..` 与实际解析

- 以事件的 `cd`（无则记录 `cwd`）作为当时锚点解析相对路径；解析后绝对词法路径作为身份。所有段的 `..` 都是词法处理，用于稳定记录/展示同一路径拼写。
- 词法折叠不能替代内核解析含 symlink 的 `..`。对外执行读取/预览/打开时，用**未经词法折叠的原始绝对候选**做 `realpath`，并按下述授权规则，再只操作验证过的真实路径。

### 3.5 symlink、realpath 与 allowlist（安全边界）

1. origin/loopback 检查最先执行；随后输入必须能解析为绝对本地路径，并在台账 allowlist 中有身份匹配。未知/仅大小写相似但 Linux 身份不同的路径仍是 403；不存在是 404。
2. 对已有目标求 `realpath`（Windows 解析 junction，macOS/Linux 解析 symlink），要求成功、绝对、本地方言合法且为普通文件（reveal 可针对已列出的文件/受支持目录情形）。POSIX 授权解析必须取得内核语义：Node 中经 `fs.realpathSync.native` 解析；JS `fs.realpathSync` 会先做词法 `..` 折叠，与内核实际打开路径可能不同，不用于授权。FIFO、socket、设备、目录内容读取不得进入预览/普通打开。解析后的路径若落向 Windows UNC/远程 file URL 一律拒绝；POSIX 上操作系统正常挂载可见的绝对路径按本地文件系统处理。
3. 授权令牌是**身份**不是字符串前缀：`C` 为请求的词法规范化候选，`Rraw` 为原候选的 realpath，`Rc` 为 `C` 的 realpath。若 `identity(Rraw)==identity(Rc)`（含大小写/规范别名和列出的 symlink 自身），允许 `C` 已列入 allowlist；若二者不同（例如 symlink 后的 `..` 产生不同目标），仅当 `identity(Rraw)` 本身也已在 allowlist 中才允许。未列出的 symlink 路径不能因为其目标已列出而自动成为已知；反向也不能借已列出的普通路径通过 symlink+`..` 指向未列出的目标。
4. 实际传给 `fs`/宿主桌面的路径使用已验证的实际路径（`Rraw`），台账展示仍保存词法展示路径与 aliases。不能把 `realpath` 结果回写覆盖原有大小写/别名。宿主 `desktopFiles` 自己还会再次验证 Host path；插件不绕过它。
5. 校验到使用之间同用户替换 symlink 的竞态无法由纯字符串消除：尽量缩短窗口、在操作前解析后使用解析结果；宿主服务是最后校验边界。不得为此递归遍历或自动打开目录内容。Windows 旧 fallback 同样在启动外部程序前过这一步；不新增 shell 字符串拼接。

## 4. 请求与网络边界（所有平台保留）

- `lib/request-security.js` 的 Host 协议白名单只保留现有 `dsh-app://app`（Desktop 页面）；`isLoopbackHost` 只认现有回环形式（`127.0.0.1`、`localhost`、`[::1]`/等价规范化）。新增任何监听地址、`trusted`、`allowedHosts`、`DOC_LEDGER_ALLOW_REMOTE`、代理头信任或放行 `Sec-Fetch-Site: cross-site/same-site`/`Origin: null`/不匹配 Origin/Referer 都不在本契约内。
- SSH 使用方式是文档化的外部隧道：例如 `ssh -N -L <LOCAL_PORT>:127.0.0.1:<REMOTE_PORT> <HOST>`，再让浏览器访问本机转发的回环地址。插件不配置/启动 sshd、不认证隧道、不信 `X-Forwarded-*`；转发到达 Host 的 Host/Origin 仍须通过现有同源/回环校验。若隧道改写主机名导致校验拒绝，这是预期边界，不增加放行例外。
- `/api/config`、`/api/file`、`/api/file-uses`、`/api/open`、`/api/openwith`、`/icon`、`/fileicon` 全在 `/doc-ledger` 下先过 `originProblem`。`routeAuth` 仍 `required` 和现有宿主兼容重试逻辑不变。新增平台不得绕开 origin 去单独挂路由或直接暴露宿主 RPC。
- Linux 的远端 IP 直连不是正式场景，不能因为请求来自内网而允许；macOS 也不加远程放行。Windows 既有边界不变。

## 5. 可选桌面能力与动作契约

### 5.1 接入方式

宿主 `desktopFiles`（可选服务）是 `@deepseek-ai/dsh-api-workspace-files` 暴露的能力；实际可用性以运行中宿主为准，不能假设 DSH 0.2.x 有它。只能经现有 `ctx.get`/安全 `serviceOf` 探测，不把 `desktopFiles` 加进必需注入、不把其缺失列为 fatal `HOST_SURFACES`。探测与服务调用失败（`canOpen` 抛错、方法不完整、取消）都收敛为不可用原因，不使插件加载失败或影响 `/api/all`、`/api/file`、`/api/config`。

适配层放独立模块（如 `lib/desktop-files.js`），只通过宿主公开接口：`canOpen()`、`desktop()`（若需要 manager 信息）、`applications({path}, signal)`、`open({path, action?: 'reveal', application?}, signal)`。不调用宿主私有函数、不直接读宿主注册表/SQLite、不自行 `open`/`xdg-open`/`gio`/`osascript`。每次请求带可取消 `AbortSignal`，客户端断开/插件卸载取消在途调用。

### 5.2 后端选择（冻结，不留二义）

- `win32`：现有 Windows Shell/registry/`explorer`/`rundll32` 实现继续作为权威后端；仅在 `process.platform === 'win32'` 分支可达。DSH 0.3 即使同时提供 `desktopFiles`，Windows 也不切后端，避免改变已支持的 choose、应用列表字段和 fallback 行为。其它平台绝不可能进入该分支。
- `darwin` / `linux`：仅当可选 `desktopFiles` 存在、方法齐全且 `canOpen()` 为真时用宿主适配器；没有则 `backend:'none'`。不生成任何 `win32` 命令、不尝试替代 launcher。`applications` 返回空是合法“无可用应用”，不伪造条目。
- Win32 fallback 不是新的通用 POSIX fallback，不把 `rundll32`、注册表程序、`explorer.exe` 参数或 PowerShell 提取器泛化给 macOS/Linux。

### 5.3 `/api/config` 运行时能力字段

保留现有 `{ok:true,data:{...}}` 和已有字段（`debug,maxSessions,replayConcurrency,snapshotTtlMs,observed,plugin,runtime,compatibility,host,routeAuth,routeAdaptation,configContract,capabilities,degraded`）及其含义。新增/规范如下，字段名冻结：

```json
{
  "runtime": { "platform": "darwin", "dialect": "darwin", "node": "v22.x", "electron": null },
  "capabilities": { "sessionQuery": true, "webServer": true, "logger": true, "desktopFiles": true },
  "desktop": {
    "backend": "desktopFiles",
    "available": true,
    "actions": { "open": true, "reveal": true, "choose": false, "openWith": true },
    "icons": { "app": "host", "file": "none" }
  }
}
```

- `runtime.platform` 仍是原始 `process.platform`；`runtime.dialect` 是正式方言（正式平台两者相等）。`capabilities.desktopFiles` 是布尔探测结果：服务存在且接口可用，并不单独保证 `canOpen()`；旧宿主缺键视为 `false`。既有 `sessionQuery/webServer/logger` 不为新平台改名。`compatibility.os` 应报真实 manifest 列表，不能再是仅 `win32`。
- `desktop.backend`: `win32`（Windows 旧后端，`available:true`，四动作均沿用现有能力；`icons.app/file` 为 `win32`）或 `desktopFiles`（新平台且 `canOpen` 真）或 `none`。Windows 即使可选服务缺失也是 `win32` 而非 `none`。
- `desktopFiles` 可用时：`actions={open:true,reveal:true,choose:false,openWith:true}`；`icons={app:'host',file:'none'}`。`openWith:true` 表示可询问宿主应用列表并提交选择，不保证列表非空或窗口一定出现；`icons.app:'host'` 表示条目可能带宿主 PNG 图标，不保证每个应用都有。`choose` 在 mac/Linux 恒 false，不存在假装支持的分支。
- mac/Linux 无可用服务：`backend:'none',available:false,actions` 四键全 false，`icons.app/file:'none'`。core 能力（配置、台账、预览、静态文件用途等）照常；不因没有桌面服务拒绝加载。
- `degraded` 保留现有结构 `{code,detail}`：受支持平台不再仅因非 win32 推旧 `platform` “Windows-only”项。mac/Linux 的 `desktopFiles` 缺失/探测失败或 `canOpen=false` 可追加 `desktopFiles`/`desktopUnavailable` 明确降级原因；Windows 有 fallback 时不因该可选服务缺失告警。**降级只针对正式三平台内部缺失可选能力**；未知平台在装配时 fail-fast，不进入能力降级承诺。`index.js` 中不可达的未知平台/degraded 分支仅可留作防御性死代码，不列验收项；对应测试应断言未知平台抛错，而不是断言 degraded。宿主 `host.problems`、`routeAdaptation` 不删。
- `desktop` 缺失（例如 `/api/config` 获取失败或旧服务返回）时客户端按最保守 `backend:'none'`：隐藏原生动作、不假设 win32、不请求文件扩展名图标。

## 6. 持久化、缓存与数据兼容

### 6.1 `DSH_HOME` 单一根

- 新增/统一的 `dshHome()`：非空且规范化后有效的 `process.env.DSH_HOME` 优先；否则 `join(homedir(), '.dsh')`。env 是 Host 文件系统路径，用 Host 原生规则解析，不从台账/请求派生。空 env 按未设处理。
- 插件内会话日志根、标题缓存、ledger 缓存默认位置、openwith 注册表缓存、icon/fileicon 缓存、client.log、origin sample 默认路径都从这一根派生；`tools/report.mjs` 已支持的 `--root`/`DSH_HOME` 与插件一致。显式调试覆盖 `DOC_LEDGER_CACHE_FILE`（ledger 缓存）与 `DOC_LEDGER_SAMPLE_DIR`（origin 采样）保留原优先级；`DOC_LEDGER_CACHE_FILE` 仍只改缓存，不改日志根。
- **Windows 兼容：** 未设置 `DSH_HOME` 时，默认目录仍是 `~/.dsh`，原缓存文件名/数据可被读取或可重建；读取失败不删除用户会话日志。设置了 `DSH_HOME` 时不再偷偷写回 `~/.dsh`，也不自动复制/清空旧根（旧数据可能属于别的 profile）；文档说明新根和可选手工迁移。

### 6.2 ledger 缓存版本/方言隔离

- ledger 缓存是日志派生的缓存，不是唯一数据源。目标 envelope：`{version, engine, dialect, identityVersion, savedAt, entries:{...}}`。`LEDGER_VERSION` 从 5 升到内部 schema 6（不是 package 发布版本）；`identityVersion=1`（任何路径身份算法改动必须递增）；`dialect` 为 §3.1 值。`engine` 继续绑定规则及 ledger 源码指纹，并包含/配合方言字段。
- `loadLedgerCache` 必须同时精确匹配当前 `version`、`engine`、`dialect`、`identityVersion`。旧 v5 无方言、跨 OS、算法版本不同的文件一律视为 miss，从本机会话日志重建，不能把旧 entries 或 `knownPaths/usesCache/snapshot` 混入；不把 miss 当空台账永久写回“无文件”。重建后原子落盘。只读旧数据不得解释为另一方言路径。
- 默认文件名：Windows 继续 `doc-ledger-ledgers.json.gz`；macOS/Linux 使用随方言区分的默认文件（如 `doc-ledger-ledgers-darwin.json.gz`、`doc-ledger-ledgers-linux.json.gz`）。`DOC_LEDGER_CACHE_FILE` 显式覆盖只有一个路径时也由 header 方言隔离；跨方言共用显式文件会互相 miss/重建，不能合并条目，文档标注不支持并发共用。内存中的 ledger、knownPaths、usesCache、snapshot、exists 也随方言重新建立。
- 存在缓存保持 `TTL=20000ms`、`MAX=4000`、非本地结果不可作为可用存在、失败不抛给请求；键改为 `(dialect, identityKey(canonicalPath))`，值为该路径 stat 的实际 exists/bytes。macOS 大小写/规范等价变体共享条目；Linux 不共享；Windows 继续合并大小写，不新增 Unicode 归一。别名不改变返回的展示路径。
- Windows 旧 ledger v5 缓存可丢弃重建，用户会话日志、设置、原注释数据不被此迁移删除。标题缓存按 session id、非路径身份，可保留；内容若含路径，仍只能按当前方言解释。

## 7. HTTP 接口兼容形状

共同前提：保持 `/doc-ledger` 前缀、现有 JSON envelope、GET/HEAD/方法限制、ETag/304 语义及 origin 规则。下列“不变”表示字段/状态/行为保留；新增字段只能追加，不重命名已有字段。

### 7.1 `/api/open`

- **Windows：** 保持现有 `mode=open|reveal|choose`、默认程序/指定 `app`、缺失文件时的现有 fallback、成功 `{ok:true,data:{mode,path,app,label,command}}` 和现有错误状态。`app` 只可是 Windows 后端当前为该目标枚举/认可的 ID。
- **macOS/Linux：** 只接受 `mode=open`（缺省）或 `reveal`；`choose` 直接 `501`，JSON `{ok:false,code:'UNSUPPORTED_CAPABILITY',error}`，不查注册表、不调用任何对话框。无可用后端 `503` `{ok:false,code:'DESKTOP_UNAVAILABLE',error}`（origin 检查仍最先，未授权路径不能借能力探测泄漏）。有效路径仍须 §3.5 allowlist/realpath 校验与存在性检查。
- 原生 `open` 调宿主 `open({path: realPath})`；指定 `application` 必须是该目标刚由宿主 `applications({path})` 返回的条目 ID，原样传回，不拼命令、不猜 ID。`reveal` 调 `open({path: realPath, action:'reveal'})`。取消/失败返回统一 `{ok:false,code:'DESKTOP_ACTION_FAILED'|'DESKTOP_CANCELLED',error}`（HTTP 502/499 等价失败类；不能返回成功）；错误文本经清理，不带宿主堆栈/内部 token。
- 只有宿主 resolve `{opened:true}` 才返回成功：`{ok:true,data:{mode,path:<verified real path>,app:<chosen id|null>,label:<display name|null>,command:null,backend:'desktopFiles'}}`。`command:null` 表示没有启动 shell 命令；不得编造 `open`/`xdg-open` 字符串。宿主接受请求不等于窗口已置前、文件已加载或 Finder 已选中；客户端/toast/文档不得声称这些更强结果。

### 7.2 `/api/openwith`、`/icon`、`/fileicon`

- **`/api/openwith?path=...`**：Windows 原样保留 `{ok:true,data:{ext,apps:[{id,exe,label,progId,isDefault,icon?}],default}}` 及缓存/图标行为。mac/Linux 用宿主 `applications({path})` 适配到同一外层与条目字段：`id`/`exe` 均为宿主原样 opaque 应用 id（`exe` 仅为兼容旧客户端字段，不表示可执行文件路径），`label=name`，`isDefault=Boolean(default)`，`progId` 省略或 `null`。`default` 为列表中的默认项对象或 `null`。服务不可用 `503`，宿主失败 `502`，路径校验同 §3.5。
- 宿主应用图标：仅当条目 `icon` 是经验证的有界 PNG data URL（`data:image/png;base64,...`）时放进兼容字段 `icon`，客户端可直接显示该图；不接受 SVG、远程 URL、脚本 data URL、任意文件路径。缺失/不合规就省略，客户端回退 Tier C 或隐藏，不请求 Windows `/icon?path=`。不得把几个应用合并错（以宿主返回的条目为准，不重新按名称/路径猜）。
- **`/icon`**：Windows 原样保留已知 exe 的 PNG/ETag/304 和拒绝未知路径。macOS/Linux 固定 `204 No Content`、空 body、`Cache-Control: no-store`；不读取 `path` 所指文件、不扫描应用、不返回占位 PNG 冒充真实图标。宿主应用图标走 `/api/openwith` 的 data URL。
- **`/fileicon`**：Windows 原样保留真实 Shell 按扩展名图标。macOS/Linux 固定 `204 No Content`、空 body、`no-store`，不启动 PowerShell/系统图标工具、不把自绘 SVG/PNG 从服务端当真实系统图标返回。Tier C 只存在于客户端 DOM/CSS/SVG。
- 客户端仅在 `icons.app/file` 对应支持时构造这些路径；手动直连的 204 是兼容/降级响应，不是能力声明成功。

### 7.3 `/api/file-uses`

保留成功 `{ok:true,data:{path,scope,groups,truncated,generatedAt}}`、group/uses 形状、最多 8 组、并发上限、ETag/304/no-cache。`wanted`、`residentSessionIds`、cache 与最终文件匹配全部用 §3.3 身份；Linux `a.md` 不能命中仅 `A.md` 的会话，macOS 大小写/规范等价拼写应命中并去重，Windows 既有大小写行为不变。ETag 签名含归一后的会话/用途数据，可另含 dialect/identityVersion；别名请求得到同一逻辑结果，响应 `path` 若回显请求拼写须与已有约定一致且不破坏 304。

### 7.4 `/api/file`、`/api/all` 与 `recordForCurrent`

- `/api/all`、`/api/file` 的现有形状保留；路径门控从 `toLowerCase` 改为方言身份。预览读取使用 §3.5 的真实路径和文件类型检查，不把 POSIX 文件名中的反斜杠当分隔符。
- 修正 `recordForCurrent(preferredId, logs)`：当 session log 索引存在但尚未进入内存/磁盘 ledger 时，必须从该日志的 `session` 头事件（缺失时从同一 DSH_HOME 的 projection metadata）得到 `id,createdAt,cwd,agentPreset` 并形成与完整 `listSessions`→`foldSessions` 相同的记录/头部；不能再返回 `{createdAt:null,cwd:''}` 让 `createLedger(header)` 丢创建时间/工作目录/预设。
- 头部优先级：当前可读日志的 session 事件 → projection 的同字段 → 已有 ledger 缓存字段 → 缺省（`createdAt:null`、`cwd:''`、`agentPreset:null`）；不得用 `Date.now()`、进程 cwd/homedir 编造。缓存过期时日志为准；没有日志且无缓存才 `null`。保留 `scope=current` 不调用 `listSessions()` 的性能不变量和现有函数签名；`tools/perf-check` 对旧错误返回条件的字面 pin 更新为验证新行为，不能删除该性能守卫。
- 加入回归：刚落盘且未缓存的 session 用 `scope=current` / 指定 session 的 file-uses 时，cwd 相对路径、createdAt、agentPreset 与全量折叠及静态报告一致；删除日志/仅缓存场景按既有语义处理。

## 8. 静态报告、客户端门控与注释键

### 8.1 静态报告

- `tools/report.mjs` 从同一 DSH_HOME 根读取日志，继续为纯静态 HTML，无插件 API/native opener。`buildReport(options)` 接受 `platform`；CLI 新增 `--platform win32|darwin|linux`，缺省为 Host `process.platform`（正式平台）。非法值在写任何输出前以非零退出并说明允许值。可在 Linux 上 `--platform win32` 生成 Windows 日志报告，文件路径方言始终是报告参数而非当前机器或日志所在盘。
- `buildLedger` 在该方言下折叠，`rel/name/category/ext/counts/uses` 及 `usesPayload` 同源；数据中携带/platform 传给 `lib/ui.js`/`lib/ui.client.js`，静态页的 `baseOf/dirOf/rel` 只切该方言分隔符，POSIX 文件名中的 `\` 原样显示。输出不得调用 `/api/open`、`/api/openwith`、`/api/file-uses`、`/icon`、`/fileicon` 或宿主桌面服务，不因 Host 有无 desktopFiles 改变。mac/Linux 静态报告不展示失效的“打开方式/定位/选择程序”按钮或真实图标承诺。
- 报告测试为各主要路径形状提供固定日志/投影 fixture 并显式方言；Windows fixture 在 Linux CI 上必须注入 `win32`，不能靠 runner 的默认方言碰巧通过。`--root` 仍可独立于 DSH_HOME；默认值不分裂为两套。

### 8.2 客户端

- 启动/配置到达前保守不启用原生动作；以 `/api/config.data.runtime.dialect`（旧 payload 可从受支持 platform 推得）和 `desktop.actions/icons` 门控。不得保留 `runtime.platform !== 'win32'` 就一定 Windows-only 的硬编码，也不得默认把新平台当 win32。
- `src/client/121-menus.js`：`menuItemsForFile(file,apps,options)` 的 options/上下文接收桌面能力。只有 `actions.openWith` 才出现“打开方式”组；可用但列表空显示 `menu.noApps`（不伪造应用），不可用隐藏该组。每项仅当宿主给出应用对象时生成，选中传该 opaque id。`actions.open` 才生成默认打开；`actions.reveal` 才生成定位；`actions.choose` 才生成“选择其他应用”，mac/Linux 永远不生成。
- `src/client/120-frame-inner.js`、`119-preview.js` 等调用点同步：不可用不发送 `/api/open?mode=choose`，失败只显示错误/降级不重试其它 OS 命令。原生成功 toast 用“已向宿主发送打开/定位请求”等不超出 `{opened:true}` 证据的文案；Windows 保留现状但避免声称窗口已出现。新增/修改 zh/en 两套 locale key（如 `degraded.desktopFiles`、`degraded.desktopUnavailable`、中性 `toast.openRequested/locateRequested`），移除/停用旧 `degraded.platform` 等误导死键并满足 `docs/i18n.md` 的静态和 headless 检查。
- **Tier C**：只由客户端按 category/ext 绘制一个本插件明确的通用矢量/分类字形或选择隐藏，带装饰性语义，不读取真实文件，不声称是 macOS/Linux 扩展名图标。仅有 `icons.file==='win32'` 请求 `/fileicon?ext=`；原生应用条目有验证过的宿主 PNG data URL 才显示真实应用图标，否则 Tier C 或隐藏。Windows 保持现有真实图标和按钮。
- **注释/收藏键（`src/client/80-core.js`）**：`favouriteList/isFavourite/withFavourite/noteOf/withNote` 的 localStorage 键改为同一方言 `identityKey`。win32 继续现行小写键，已有收藏/笔记无需迁移；darwin 用 §3.3 的身份键（NFC/NFD、大小写等价合并，加载旧源键时重归一并去重）；linux 保留精确大小写/Unicode 路径键，不能把两个文件合并。值的显示和路径不改写。旧未正式支持平台留下的任意小写键不属于迁移保证；不拿小写模糊值回灌 Linux。共享纯向量测试固定浏览器版与 Node 版相同输入输出。
- 客户端路径助手 `baseOf/relOf/hydrateSessions`（`80-core.js`）按方言切分、比较路径段身份，优先使用 Host 提供的 `name/rel`；不能继续用 `max(lastIndexOf('\\'), lastIndexOf('/'))` 处理 POSIX 路径。搜索文本小写匹配不变。

## 9. 包声明、CI 与验收策略

- `package.json`: `os` 改为 `["win32","darwin","linux"]`；`dsh.bundle` 保留 `"patch":"./cordis.patch.yml"` 并加 `"platforms":["win32","darwin","linux"]`（DSH 的清单字段是 Node Host 平台名非空列表，不是架构字符串）。不能把 ARM64 macOS/Linux 误写为 unsupported；Windows ARM64、macOS Intel 非正式仅由文档限制，不额外加 `cpu` 造成 macOS Intel 被 npm 看似正式支持。release/structure 检查与 README/manifest 保持一致。实现成员决定正式发布流程，t1 不升版本。
- 保留 Windows CI hard gate；新增真正对应运行平台的 CI job，不能用纯函数模拟替代真机验收：macOS job 必须跑在 Apple Silicon `arm64` runner（如可用 GitHub 的正式 arm64 macOS 标签；job 首步断言 `uname -s=Darwin`、`uname -m=arm64`，不满足即失败，不以 Rosetta/x64 冒充）；Linux x64 job 在 `x64` 真机/runner 断言；Linux arm64 job 在真正 `aarch64` runner/自托管机器断言。Linux x64 的 Node 22/24 保留，至少 Node 22 覆盖三平台。
- 纯函数测试必须在 Windows 本机和 Linux/macOS CI 都可运行：通过显式 `win32/darwin/linux` 注入覆盖全部方言，fixture 不依赖 runner 当前盘符/主目录/真实宿主服务；原生默认方言仅在宿主集成 job 验证。新增平台契约测试文件（如 `tools/path-dialect-check.mjs`）纳入 `scripts.test` 链；更新任何假设“POSIX 也按 Windows 解析/小写”的旧断言，不得删掉 Windows 回归来换绿。
- 可选宿主服务用注入 fake service 测试存在/缺失/`canOpen=false`/抛错/取消/延迟成功/空应用列表/图标不合规，覆盖旧宿主缺服务时插件仍激活；真实宿主集成另列。CI runner 若暂不可用必须保留待办和未验证标记，不能加 `continue-on-error` 或写“已验证”。

## 10. 已知限制、风险与外部验证缺口

- **明确接受：** mac/Linux 无 choose 系统对话框；mac/Linux 无按扩展名真实文件图标。宿主应用列表可能为空，桌面会话不可用或 host 拒绝文件访问（macOS TCC 权限、Linux headless/无桌面）时降级为只读，不绕过宿主权限。
- **macOS 卷：** 正式目标只是默认不区分大小写 APFS 的等价路径；case-sensitive APFS 卷不重新做大小写探测/切换语义，卷的极端 Unicode 版本差异、APFS 固有不报告的特殊等价不保证比 §3.3 函数更宽。错误地把键当真实路径会丢原拼写，已在 §3.3 禁止。
- **Linux：** 大小写/Unicode 字节级区分是契约；网络挂载仍通过 POSIX 路径可见时无法由路径字符串区分远端文件系统，信任挂载与宿主权限。SSH 隧道是外部运维步骤，服务端校验不因隧道默认放松，可能需要用户把浏览器目标设为回环地址。
- **Windows：** 保留既有规则而非完整 NTFS 上静态/规范化语义；真实图标与 choose 仅旧后端可验证，不承诺可在 CI 桌面会话里实际弹出。Win32 fallback 永不在其他平台执行。
- **异步打开证据：** 宿主 `desktopFiles.open` resolve 只证明 Host 接受调用；无法证明 Finder 已选中、应用窗口已置前或文件加载完成。真实窗口行为需要各平台桌面会话人工/主机自动化验证。
- **验证缺口：** 目前仅有 Windows x64 Desktop 工作环境；没有 macOS Apple Silicon 或 Linux 真机执行记录，也未在本轮运行任何测试；已安装 Windows 宿主源码/声明确证可选服务存在，不等于它在 mac/Linux 已运行。CI 新 job、实际消息/应用枚举/取消、通知的 OS 表现、真机 UI 截图/浏览器 headless 是本轮之后实现/测试成员的交付；缺一项只能标“待验证”。

## 11. 受影响文件/函数清单（下游边界）

| 范围 | 位置/符号 | 责任 |
|---|---|---|
| 路径纯规则 | 新增 `lib/path-dialect.js`；`lib/ledger.js` `resolvePath/fromFileUri/identityKey/relativeTo/touchFile/createLedger/buildLedger/extOf/baseName/categoryOf/scanProgram/scanLiterals` | 模型实现；仅注入方言，不访问宿主 |
| allowlist/缓存 | `lib/path-policy.js` `isLocalPath/nonLocalPathProblem/statRevOf/ledgerExtensions`；`lib/exists-cache.js` `createExistsCache/statOf`；`index.js` `ledgerPathGate/isKnownPath/isPreviewablePath/sessionLogIndex` | 模型实现；身份键、TTL、realpath 边界 |
| 宿主能力/桌面适配 | `lib/host-compat.js` `serviceOf/hostWebServer/hostSessions/probeHostCompatibility`（`desktopFiles` 仍可选）；新增 `lib/desktop-files.js`；`index.js` `HOST_CAPABILITIES/desktopBackend/runtimeConfigPayload/handleOpen/handleOpenWith/handleFileUses/handleIcon/handleFileIcon`；Windows 旧分支 `openWithCandidates/loadOpenWithCache/enumerateOpenWith` 等仅 win32 | 模型实现；不修改宿主包 |
| 持久化 | `index.js` `dshHome`（新）、`ledgerCacheFile/loadLedgerCache/saveLedgerCache`（或实际持久化函数）、`LEDGER_VERSION/ENGINE_FINGERPRINT`、titles/openwith/icons/fileicons/client.log/origin sample 根、`cleanObsoleteFiles` | 模型实现；缓存失效安全 |
| 记录头 | `index.js` `recordForCurrent/foldSessions/ledgerForSession/ledgerForDisk/listSessionsShared/normalizeRecords`；`lib/session-log.js` 读取按 DSH_HOME 根 | 模型实现；纠正 fresh log header |
| 静态报告 | `tools/report.mjs` `buildReport/usesPayload/main`；`lib/ui.js`/`lib/ui.client.js` 路径助手和静态门控 | 模型实现；无原生动作 |
| 客户端 | `src/client/00-head.js`、`05-runtime.js`（实际启动文件名按仓库现状）、`80-core.js`、`119-preview.js`、`120-frame-inner.js`、`121-menus.js`、`10-locale.js` 及样式/生成 bundle；`client.js` 生成物由 build-client 更新 | 模型实现；能力门控、图标/文案/注释键 |
| 宿主/清单 | `package.json` `os/engines/dsh.bundle.platforms/files/scripts`；`cordis.patch.yml` 的必需注入不新增 desktopFiles；`.github/workflows/ci.yml` | 模型实现；版本号不动 |
| 测试 | 新增 `tools/path-dialect-check.mjs`、桌面适配/API 注入测试（命名按现有风格）；更新 `tools/{ledger-scan,preview-decode,route,file-uses,cache,perf,client-core,row-time,i18n,registry,compat,report,readme,docs-consistency,...}-check.mjs` 与 headless UI 检查，fixture 显式方言 | 测试成员；Windows 回归保留 |
| 文档 | 本文件；实现完成后更新 `README.md/README.zh.md/SECURITY.md/CHANGELOG.md/docs/i18n.md` 等必要文档与包详情 | 文档成员；只写已实现且本轮验证事实 |

## 12. 验收矩阵（目标；所有“待验证”完成后须有命令/日志证据；t6/t7 填实际运行结果）

> 下表保留 t1 冻结时的目标/计划口径（其中“待执行/未新增、未执行”等是当时状态，不是当前结论）；实际执行结果见 §14 与 [跨平台验收记录](acceptance-cross-platform.md)。

| 验收项 | Windows x64 本机测试 | 纯函数/注入方言（三平台可跑） | CI/真机 |
|---|---|---|---|
| 方言解析、POSIX file://、..、分隔符/扩展名 | 保留并跑原 Windows fixtures | win32 回归 + darwin/linux POSIX fixtures，含反斜杠文件名/Unicode/无效 URL | Linux x64/mac arm64/Linux arm64 job；结果待执行 |
| 身份等价 | Windows 原键不变 | darwin NFC/NFD、大小写/ß 折叠；Linux 大小写/Unicode 区分；win32 旧小写 | API/file-uses/注释纯向量；真机 APFS 行为另验 |
| allowlist/symlink/realpath/预览 | Windows fallback 路径回归 | symlink+`..`、未列出 symlink、目标已列出、悬空、FIFO/目录拒绝、别名不回写 | POSIX 真机 symlink 测试；待执行 |
| origin/loopback/认证 | 原 route/compat 测试通过 | 纯核不允许新增 trusted-host 分支 | Linux/mac 真 Host 同源 200、异站/null/非回环 403；SSH 回环手工验证待执行 |
| desktopFiles 可选/旧宿主 | Windows 保持旧后端，不要求 desktopFiles | fake 服务四法；缺失/抛错/cancel/501/503/502；0.2.x 形状 | 0.2.x 或模拟旧兼容面 Host 与 0.3 宿主分别验证；真宿主待执行 |
| 打开/打开方式/reveal/降级 toast | Windows 旧 open/openwith/icon 实运行回归（实现轮执行） | 宿主返回 `{opened:true}` 才成功，choose false，PNG 白名单，204 路由不读文件 | macOS Finder/应用、Linux 桌面/headless 真机输入验证待执行 |
| runtime capabilities/降级 | Windows `/api/config` | 三种 matrix 断言 desktop backend/actions/icons；无旧 platform-only 降级 | 新平台真实 `/api/config` 待执行 |
| 缓存版本/方言/DSH_HOME | 旧 Windows 默认路径/兼容可视化回归 | v5 缺失方言 miss、跨方言不混、TTL key、所有派生路径 | 真机自定义 DSH_HOME 重启/隔离待执行 |
| recordForCurrent/file-uses | 本机 session 回归 | fresh uncached log header、缓存刷新、Linux 不误合并/mac 合并去重 | Host 0.2.x/0.3 当前 session 集成待执行 |
| 静态 HTML/UI/i18n/注释 | Windows UI headless hard gate、真实图标/按钮保留 | report 显式 --platform 三方言、POSIX 反斜杠、零 native API；locale zh/en 无死键；注释键向量 | 新平台浏览器 UI 实际截图/响应式诊断/Tier C 显示待执行 |
| 包/CI | `npm test`/check:client 等按实现实际命令 | manifest os/platforms/engines 检查；测试链纳入 | 新 job 三 runner 真正通过记录；当前未新增、未执行 |

完成条件：实现成员以本契约交付；测试成员覆盖表中真实可跑项并把未跑项明确交回；文档成员只能在有记录后把对应状态改为已验证。不得用 Windows 跑通推断 macOS/Linux，不得用注入纯函数结果代替真机发布验收。
## 13. t5 裁决与实现落地核对

> 本节是 t1 冻结稿之后的事实补充，不把 §12 的待验证项改成通过。实现事实取自 t2/t3/t4 的完成报告及对当前声明/检查器的只读核对；临时测试不是 t5 亲跑的全平台验收。

### 13.1 captain 裁决：未知平台 fail-fast（t5 纳入）

- 正式支持仍只有 `win32`、`darwin` 与 `linux`。未知平台（例如 `freebsd`）不在支持范围，**fail-fast**：`dialectOf` 或插件运行时装配抛 `TypeError`，且 `dsh.bundle.platforms` 先限制可安装的 Node Host 平台；不得宣传“未知平台降级/尽力工作”。
- §3.1、§3.3、§5.3 已同步：`degraded` 承诺只适用于三个正式平台内缺失可选原生能力。`index.js` 不可达的 unknown/degraded 分支是防御性死代码，记录而不验收。t6 应验证未知平台抛错，不把该分支登记成功能通过。
- t1 其余决定保持不变（Linux 本机/SSH 无 trusted-host 放行、DSH 0.2.x 兼容、`desktopFiles` 可选、Win32 fallback 仅 win32、接受 choose/真实文件图标缺口、默认大小写不敏感 APFS 与 Linux 大小写区分）。

### 13.2 t5 当时记录的契约点（历史实现报告，不是独立审查结论）

- **路径/身份/缓存（t2）：** 已新增 `lib/path-dialect.js` 与 `lib/dsh-home.js`，在 `lib/ledger.js`、`lib/path-policy.js`、`lib/exists-cache.js`、`lib/session-log.js`、`lib/origin-sample.js`、`index.js` 接线。三方言规则、POSIX 本机 `file://`、Linux 原样身份、darwin NFD 展开大小写折叠、POSIX allowlist/realpath、非空 `DSH_HOME` 优先、缓存版本 6 + `dialect` + `identityVersion=1` 均已落地。冷缓存 `scope=current` 的 `recordForCurrent` 已修复。实现成员报告 127 条临时跨平台断言及相关现有检查通过；这些临时脚本已删除，t5 未重跑或复认它们为真机结果。
- **宿主兼容（t3）：** 已新增 `lib/desktop-files.js`，`lib/host-compat.js` 导出 `serviceOf`；`desktopFiles` 仅在宿主存在 `canOpen/applications/open` 时委托，不加入必需 Cordis 注入。`/api/config` 的 `runtime.dialect` 为三方言之一；`capabilities.desktopFiles` 只表示服务方法可用，实际原生可用性看 `desktop.available` 与 `desktop.actions/icons`。报告中的 fake 服务覆盖缺失/`canOpen=false`/抛错/取消/空应用/非法图标；Windows 旧后端保留，POSIX 无服务或不能打开时降级 `backend: none`。旧 DSH 0.2.x 的兼容承诺是保留既有 Win32 路径与 core 可用；POSIX 在无服务旧宿主只读降级，未运行旧宿主真机。
- **客户端（t4）：** 已按 `runtime.capabilities`/`desktop.actions/icons` 门控原生动作、应用选择与图标；mac/Linux 不发送/不提供 `choose`，非 Win32 `/icon`、`/fileicon` 为 `204 no-store`，文件图形仅客户端 Tier C 或隐藏，宿主应用 PNG 经白名单验证。POSIX 路径与收藏/备注键按方言处理；425 个 zh/en i18n keys，`client.js` 为 302942 字节/24 分片。成员报告 `build:client`、`check:client`、`client-core-check`（115）、`i18n-check`、`theme-check`（15）、`row-time-check`（6）、`client-minify-check`（5）、`perf-check`（8）和 185 条独立临时客户端跨平台断言通过；没有真实浏览器/桌面交互验收。
- **包声明（t2）：** `package.json` 的 `os` 与 `dsh.bundle.platforms` 都为 `win32/darwin/linux`；保留 `engines.node >=22.15`、`engines.dsh >=0.2.0-rc.1`、bundle patch 与 `dsh.client.platform: web`。版本在 0.9.2 发布候选中从 `0.9.1` 升到 `0.9.2`（t2 当时仍为 `0.9.1`），文档与实现仍是 **Unreleased**（尚未发布），不改写已发布历史。

### 13.3 t5 当时尚未完成/不得写成已验证（历史快照）

> 以下三项以及当时的 rc.3 验收口径是 t5 当时的状态快照，不是当前状态；后续 t6/t12 的 CI 与门禁更新、t7 审查发现和 t10–t15 修复见 §14。历史陈述不追改为当时已经完成，用户四项决策与不支持平台范围不变。

- **CI（t5 当时）：** t5 时 `.github/workflows/ci.yml` 仍只有 `ubuntu-latest` Node 22/24 与 `windows-latest` Node 22；未新增或运行 macOS Apple Silicon、Linux arm64 真机 job，也未在本轮新增 CI 运行。验收矩阵中的新平台 job 是 t6/发布前待办，不是现有绿灯。
- **测试与文档门禁：** 已有仓库检查仍有旧 Windows-only/旧 os 断言；t5 时 `route-check`、`docs-consistency-check` 与新声明不同步，修正属 t6。不能把本机单跑某支检查解释为完整 `npm test`/`npm run verify` 通过。
- **真机：** 尚未在真实 macOS Apple Silicon、Linux x64、Linux arm64、旧 DSH 0.2.x 宿主上实跑，未验证真实 Finder/宿主应用枚举/取消/通知行为、TCC 权限、POSIX headless/桌面 UI、APFS 真卷等价路径、SSH 隧道浏览器端到端。宿主 0.3.0-rc.3 是本机已安装版本，但不是已有兼容验收记录；已验证记录仍到 0.3.0-rc.2，不擅自扩写为 rc.3 已验收。
- **兼容边界：** 大小写敏感 APFS、macOS Intel、Windows ARM64、Linux 桌面 GUI、鸿蒙均不在正式支持清单；无 choose 对话框与无按扩展名真实文件图标是用户接受的缺口。未知平台没有降级承诺。

## 14. t7 审查后的修复、独立复验与最终集成记录（2026-12-17）

> 本节记录 t7 审查之后的修复与实跑证据。t7 首轮总体结论为 **FAIL / needs_revision**（R1 high、R2–R4 medium、R5–R9 low）；修复后 reviewer 对 t7 的第二次独立只读复验为 **PASS**：R1–R9 全部关闭，无未解决 blocker/high，新增 findings 0。t8 最终集成完成文档/验收归档和 Windows 本机门禁重跑。随后改动提交并推送分支 `feat/cross-platform-macos-linux`；GitHub Actions run `50218247700`（commit `a8b7bd0`）8/8 jobs 通过，`posix-delta-reviewer` 对 native realpath 修复与计数同步提交的独立只读审查为 **PASS**（无 blocker/high/medium）。独立复验 PASS 与纯 Node CI 绿灯不等于真实安装态宿主验收。版本随后在 0.9.2 发布候选中升到 `0.9.2`（尚未发布：tag / npm publish / GitHub Release 未执行），分支未合并。

### 14.1 实现与测试修复（成员报告及本轮实跑）

- **R3 Windows 扩展名兼容：** t10 恢复 `lib/path-dialect.js` 的 win32 旧 `extOf` 语义，t11 同步 `src/client/80-core.js` 并重建 `client.js`。win32 在按 `/` 与反斜杠中最后一个分隔符取基名后，取最后一个点之后的原样子串并 `toLowerCase`，不受 ASCII 字符集或长度限制；前导点文件、末尾点等仍返回空。darwin/linux 只按 `/` 切分，仅接受 `^[A-Za-z0-9_+-]{1,16}$` 后转小写，否则为空。扩展名只服务既有分类/过滤，不参与路径身份；`lib/path-dialect.js` 与客户端助手现在遵守同一三方言规则。
- **R1/R2/R5 原生 POSIX 测试：** t12 更正已列与未列 symlink 的契约预期，并为 `/api/open`、`/api/openwith`、`/api/file` 增加真实文件系统分支，覆盖 symlink + `..` 拒绝、合法真实目标及不借用已列目标授权；desktopFiles 的 deferred fake 覆盖延迟成功、宿主挂起时路由释放或客户端断开触发 abort signal、499 及抑制晚到 200。上述原生分支在 Windows 只显式跳过，不能由本机注入测试推断真 POSIX 已通过。
- **R6 allowlist 注释口径：** t10 按实现重写 `index.js` 注释，明确请求候选先过 allowlist，原始真实路径 `Rraw = realpath(C)`、词法路径的真实路径 `Rc = realpath(lexical(C))`；双方 identity 相等（包括已列出的 symlink 本身）允许，不同或 `Rc` 缺失时必须另有 `Rraw` identity 的 allowlist 依据；宿主与文件系统只接收 `Rraw`。此项只改注释，不弱化既有先校验后调用边界。
- **R4 报告 DSH_HOME：** t14 让 `tools/report.mjs` 复用 `lib/dsh-home.js` 的 `dshHome()`，不再用 `??` 把空串当根；空/无效值与未设置按同一回退，显式 `--root` 优先。`report-check` 新增回归包含 `DSH_HOME=''` 与未设置一致、隔离 HOME 回退、`--root` 优先级。
- **R9 Linux x64 CI 断言：** t12 在 `.github/workflows/ci.yml` 的 `ubuntu-latest` job 首步加入 Linux / x86_64 的 fail-closed `uname` 检查，与 Linux arm64、macOS 真架构断言并列。四个 job 各配置 Node 22/24 matrix；GitHub Actions run `50218247700` 已实际执行这些断言并通过（见 §14.5）。
- **POSIX native realpath（真机 CI 后续修复，2026-12-18）：** 首轮 POSIX CI 暴露 Node 的 JS `fs.realpathSync` 会先按词法 `path.resolve` 折叠 symlink 后的 `..`，与内核实际打开路径不一致。commit `345e9c6` 将 `index.js` 的 `verifyPosixDesktopTarget`（`/api/open`、`/api/openwith`）与 `handleFile`（`/api/file`）共四处 POSIX 授权解析改为 `fs.realpathSync.native`，并在 `tools/route-platform-check.mjs` 用 `nativeRealpathSync` 计算期望、增加 `rawReal !== decoyReal` 与 `rawReal === nativeRealpathSync(secretEscape)` 断言，同时让 `withVirtualPaths` 包装/恢复 `realpathSync` 与 `realpathSync.native`。commit `a8b7bd0` 同步行数与路线图。Windows 分支、allowlist 先行与安全错误语义未改。

### 14.2 文档纠偏（t13）

- **R7 HTTP 与缓存形状：** 中英 README 已把旧 Windows-only 表更新为当前兼容形状：`/api/config.runtime` 含 `platform/dialect/node/electron`，`desktop.actions/icons` 与 `capabilities.degraded` 按平台、宿主服务可用性门控；POSIX `/api/open` 只接受 `open/reveal`，`choose` 固定 501，宿主不可用 503，失败/取消 502/499，仅宿主确认 `opened === true` 才 200；`/api/openwith` 返回宿主 `applications` 白名单适配结果，PNG 图标有界校验；POSIX `/icon` 与 `/fileicon` 恒 204 `no-store`，真实扩展名文件图标和 choose 对话框是已接受缺口，Tier C 仅绘制/隐藏而不伪造原生能力。缓存说明更新为 `DSH_HOME` 下三方言独立 ledger 缓存 v6、标题/图标/应用映射/客户端日志路径及 `DOC_LEDGER_CACHE_FILE` 单文件覆盖警告。
- **R8 数量与跳过披露：** 两版 README 已改为 22 支声明合计 433 项；客户端纯函数 120、route-platform 声明 11、report 10；明确 route-platform 在本机为 10 executed + 1 native POSIX skipped，npm test 的 433 个声明计数含 1 个跳过和 20 个 docs-consistency 检查，实际执行为 432 通过 + 1 跳过，不得写成 433 项全部执行通过。
- **审查归档：** [review-status.md](review-status.md) 的 Unreleased 段和 R1–R9 修复表已记录 t7 首轮 FAIL、修复去向及第二次独立只读复验 PASS（全部关闭、无未解决 blocker/high、新增 findings 0）；历史版本记录保留当时事实，不冒充当前总数。

### 14.3 t8 最终集成实际执行证据（Windows 本机，Node v24.22.1）

| 命令 | 本轮实际结果 |
|---|---|
| `npm.cmd test` | exit 0；运行完整 22 支检查，声明计数合计 433 = 412 项实际通过 + 1 项 native POSIX 显式跳过 + 20 项 docs-consistency 检查，即本机实际 432 项通过、1 项跳过。`route-platform-check` 自己输出 `ok - 11 route platform checks (10 executed, 1 skipped on this host)`；`report-check` 为 `ok - 10 report checks`（含 R4 空 `DSH_HOME` 回退与 `--root` 优先）；`readme-check` 为 `ok - 11 README parity checks`。`npm.ps1` 受本机执行策略限制，使用 `npm.cmd`。 |
| `npm.cmd run check` | exit 0；运行时、客户端、lib 与工具脚本的 `node --check` 语法链全部通过。 |
| `npm.cmd run check:client` | exit 0；`client.js up to date (302942 bytes, 24 fragments; 535538 bytes before minify)`。 |
| `npm.cmd run check:docs` | exit 0；`ok - 20 docs consistency checks`，两版 README、当前 22 支派生总数、i18n 425、市场/registry 与 CI 矩阵口径一致。 |
| `npm.cmd run pack:smoke` | exit 0；`ok - pack smoke`，`48 files, 1716721 packed / 2368828 unpacked`，runtime import 与 route registration 成功。 |
| `npm.cmd run acceptance:auto` | exit 0；现有 A 层 19 项全部 PASS，其中 A6 无头 UI 回归通过 23 条契约；脚本报告的 `released 0.9.1` 是既有包版本/发布门禁状态，不表示本轮跨平台改动已发布。 |
| `npm.cmd run check:ui` | exit 0；Windows 本机 Edge（`msedge.exe`）驱动 `http://127.0.0.1:8897`，`ok - 23 headless UI checks`。 |
| `git diff --check` | exit 0；无空白错误或冲突标记（见最终验收记录）。 |

### 14.4 仍未验证（外部环境）

- **审查与集成状态：** t7 第二次独立只读复验结论为 PASS，R1–R9 全部关闭，无未解决 blocker/high、新增 findings 0；这是独立 reviewer 对不同实现尝试的结论，文档 owner 未自评通过。t8 最终集成已完成本地文档归档、门禁重跑与状态记录；其后改动提交并推送分支 `feat/cross-platform-macos-linux`（未合并、未打 tag、未发布）。`posix-delta-reviewer` 对 `345e9c6`+`a8b7bd0` 的独立只读审查为 PASS（无 blocker/high/medium；1 条 low 与 1 条 nit 见 §14.5）。审查 PASS 不扩写为真实安装态外部平台验收。
- **CI：** GitHub Actions run `50218247700`（commit `a8b7bd0`）四个 job、Node 22/24 共 8/8 全部通过；Linux x64/arm64 与 macOS arm64 runner 的架构断言、原生 POSIX 分支与无头 UI/显式跳过均已观察，见 §14.5。CI 只跑纯 Node 自动套件，不安装 DSH 宿主，不能替代真实安装态宿主验收。
- **真机桌面/文件系统：** 真实安装态 macOS Apple Silicon 宿主 `desktopFiles` 枚举/打开/reveal/取消/拒绝与通知、宿主应用图标真实 PNG、TCC 权限、默认大小写不敏感 APFS 真卷、大小写折叠加 Unicode 规范化的实际文件系统等价、真实安装态宿主中的 POSIX `/api/file` 授权、GDK/文件管理器行为都未执行。route-platform 原生 POSIX 分支在 Windows 本机明确 skip，但已在 GitHub Actions 的真实 Linux x64/arm64 与 macOS arm64 文件系统上执行通过（§14.5）；这不等于真实安装态宿主验收。
- **Linux 与旧宿主：** 真实安装态 Linux x64/arm64 的 Web/CLI 宿主、headless 降级、SSH 隧道本地端口转发后的浏览器同源/回环边界未验证；DSH 0.2.x 旧宿主仅保留既有 Win32 兼容承诺与静态/假宿主证据，未做旧宿主或旧 POSIX 真机验证；没有逐包 diff。rc.3 仅是本机安装运行版本与本地探测基线，不扩大历史验收记录。
- **支持边界：** Linux 仍仅本机回环或 SSH 隧道，不新增 trusted-host 或远程浏览器放行；macOS 大小写敏感 APFS、macOS Intel、Windows ARM64、Linux 桌面 GUI、鸿蒙均非正式目标；未知平台 fail-fast；无 choose 对话框、无按扩展名真实文件图标与 Tier C 图形是接受的原生缺口，不因文档补齐而变成已实现能力。

### 14.5 GitHub Actions 真机 CI 实跑与后续独立审查（2026-12-18）

分支 `feat/cross-platform-macos-linux` 提交并推送后，以 GitHub REST `workflow_dispatch` 触发 CI。**run `50218247700`**（head commit `a8b7bd0`，URL：https://github.com/LuoShanHui/dsh-doc-ledger/actions/runs/50218247700 ）结论 **success**，8/8 jobs 通过：

| job | runner | Node 22/24 | 观察到的关键输出 |
|---|---|---|---|
| `check` | `ubuntu-latest`（Linux x86_64） | success / success | `runner=Linux x86_64`；`ok - 11 route platform checks`（原生 POSIX 分支实际执行，无 skip）；`ok - 23 headless UI checks` |
| `check-windows` | `windows-latest`（Windows x64） | success / success | `ok - 11 route platform checks (10 executed, 1 skipped on this host)`；`ok - 23 headless UI checks`；唯一 `DOC_LEDGER_REQUIRE_UI=1` 硬门禁 |
| `check-linux-arm64` | `ubuntu-24.04-arm`（Linux aarch64） | success / success | `runner=Linux aarch64`；`ok - 11 route platform checks`（原生 POSIX 分支实际执行，无 skip）；无 Chrome/Edge 时无头 UI 显式跳过 |
| `check-macos-arm64` | `macos-15`（Darwin arm64） | success / success | `runner=Darwin arm64` 且非 Rosetta；`ok - 11 route platform checks`（原生 POSIX 分支实际执行，无 skip）；`ok - 23 headless UI checks` |

首轮真机 CI 依次暴露并修复的 POSIX 测试/实现问题（提交记录）：Windows 路径 fixture 需显式注入 `win32`（`ac1cbde`）；回放/持久化 fixture 的 cwd/路径需 host-native（`53efa83`）；fixture 路由 helper 需返回 `headers`（`7377c10`）；假宿主应用字段应对齐 `NativeFileApplication.default`（`6b1f675`）；随后加入 symlink 逃逸诊断（`0ecd164`），定位到 Node JS `fs.realpathSync` 的词法预折叠与内核语义差异，改用 `fs.realpathSync.native`（`345e9c6`）；行数/路线图同步（`a8b7bd0`）。

**delta 独立只读审查（`posix-delta-reviewer`，未改仓库）：PASS。** 核验内容：生产 POSIX 解析仅四处且全部为 `realpathSync.native`，Windows 分支未动；测试能区分 JS 与 native 语义（旧 JS 语义下 `rawEscape` 会指向已列 decoy，secondary 预览会 404）；allowlist 先行、identity 比较、错误脱敏与宿主仅接收 `Rraw` 均未回退；`a8b7bd0` 仅改文档且行数/文档一致。非阻断备注：1 条 low（正向 secondary 目标只在 `/api/file` 覆盖，open/openwith 共享 `verifyPosixDesktopTarget` 且 rawEscape 三路由均覆盖）；1 条 nit（`index.js` 注释缩进、`docs/roadmap.md` 审查日期仍写 12-17，数字正确；路线图日期随后在文档同步中改为 12-18）。

**仍未由 CI 验证：** 真实安装态 macOS/Linux DSH 宿主与桌面会话（Finder/应用枚举/TCC/通知）、默认 APFS 真卷上的等价性、SSH 隧道端到端、旧 DSH 0.2.x 宿主、Linux arm64 浏览器 UI（因无 Chromium 显式跳过），以及 `/api/open`/`/api/openwith` 的正向 secondary 目标路径（仅由共享实现与 `/api/file` 正向用例间接覆盖）。这些保持待验证，不因 8/8 job 通过而改写为已验收。
