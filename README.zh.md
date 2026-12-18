# dsh-doc-ledger

[![ci](https://github.com/LuoShanHui/dsh-doc-ledger/actions/workflows/ci.yml/badge.svg)](https://github.com/LuoShanHui/dsh-doc-ledger/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/dsh-doc-ledger.svg)](https://www.npmjs.com/package/dsh-doc-ledger)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[English](README.md) · **中文**

**每个会话一份文档台账**：这个会话用过哪些文档、创建 / 修改了哪些，带时间排序、类型分组、搜索、跨会话汇总，以及两种预览入口。 支持 Windows x64 Desktop、macOS Apple Silicon Desktop，以及 Linux x64/arm64 的 Web/CLI；界面中英文。跨平台支持已随 **0.9.2（2026-12-18）** 发布，并由 **0.9.3**（仅文档口径修复）承接。

![overview](docs/zh-overview.png)

<details>
<summary><b>目录</b></summary>

- [平台与兼容性](#平台与兼容性)
- [快速上手（四步）](#快速上手四步)
- [它做什么](#它做什么)
- [截图](#截图)
- [安装（插件形态）](#安装插件形态)
- [安全模型](#安全模型)
- [已知限制](#已知限制)
- [参考](#参考)
  - [数据模型](#数据模型)
  - [界面](#界面)
  - [预览：默认交给 DSH 自己的文档预览](#预览默认交给-dsh-自己的文档预览)
  - [预览的编码处理](#预览的编码处理只作用于快速查看弹窗)
  - [打开文件的实现](#打开文件的实现)
  - [打开方式：列出所有关联程序](#打开方式列出所有关联程序)
  - [真实程序图标](#真实程序图标)
  - [排序菜单](#排序菜单)
  - [刷新不打断阅读](#刷新不打断阅读)
  - [路由](#路由)
  - [请求与缓存](#请求与缓存性能)
- [踩过的坑](#踩过的坑)
- [已验证 / 未验证](#已验证--未验证)
- [PTC 预设会话怎么记](#ptc-预设会话怎么记)
- [当前会话怎么定位](#当前会话怎么定位)
- [文件](#文件)

</details>

## 平台与兼容性

> **交付范围（0.9.2 已发布，由 0.9.3 承接）：** 跨平台工作已于 2026-12-18 随 `0.9.2` 发布（npm `dsh-doc-ledger@0.9.2`，`latest = 0.9.2`，已合并到 `main`）；`0.9.3` 是仅修复发布包内发布口径的文档补丁版。自动套件已在本机 Windows 以及 GitHub Actions 的 Linux x64、Linux arm64、macOS arm64 runner 通过（run `50218247700`）；macOS/Linux 真实安装态宿主验收尚未运行，仍是待验项。真实安装态验收与自动/fake-host 证据不能互相替代。

| 平台 | 形态 | 状态 | 原生动作与图标 |
|---|---|---|---|
| Windows x64（`win32`） | DSH Desktop | 正式支持，保留既有后端 | 既有 `explorer`/Shell/registry fallback、`choose`、可搜索程序列表与真实图标 |
| macOS Apple Silicon（`darwin`） | DSH Desktop | 正式支持目标；自动套件已在真实 `macos-15` arm64 runner 通过（Node 22/24，含原生 POSIX 检查）；真实安装态 Finder/TCC/APFS 验收待完成 | 可选宿主 `desktopFiles`：打开、reveal、打开方式；宿主提供时显示应用图标；无 choose 对话框、无按扩展名的文件图标 |
| Linux x64 / arm64（`linux`） | Web/CLI，仅本机回环或 SSH 隧道 | 正式支持目标；自动套件已在真实 `ubuntu-latest` 与 `ubuntu-24.04-arm` runner 通过（Node 22/24，含原生 POSIX 检查）；真实安装态宿主与 SSH 隧道验收待完成 | 同样委托可选 `desktopFiles`；无可用宿主服务时为只读降级，不伪造原生动作 |

**不在正式支持清单：** macOS Intel、Windows ARM64、Linux 桌面 GUI、鸿蒙。未知平台 fail-fast，不承诺降级可用。Linux Web/CLI 不等于提供 Linux 桌面 GUI 或远程访问服务。

**Linux 访问边界：** 只支持本机回环（`127.0.0.1` / `localhost` / `::1`），或用户自行建立、终结到回环的 SSH 隧道。不新增 `trusted-host` 配置、环境变量、CLI 开关或远程浏览器放行；原有 origin 与 loopback 校验保留。安装插件不会让远程浏览器主机名自动成为可信来源。

**DSH 兼容与降级：** DSH `0.2.x` 保留既有 Windows 路径以及读取、统计、预览等 core 行为；`desktopFiles` 是可选宿主服务，绝不加入必需 Cordis 注入。服务缺失或不可用、`canOpen() !== true`、旧 POSIX 宿主均只降级原生动作，不使台账主体失效。Win32 fallback 只在 `win32` 使用，不搬到 POSIX。已在本机安装的 rc.3 上执行本检出文档/兼容门禁和 fake-host 测试；未逐包 diff rc.3，也未在真实旧 0.2.x POSIX 宿主验证。

**运行时能力形状：** 读取 `GET /doc-ledger/api/config` 的 `runtime.platform`、`runtime.dialect`、`runtime.node`、`runtime.electron`、`capabilities`、`desktop`、`degraded`。`capabilities.desktopFiles` 只表示宿主方法可用；动作权威始终是 `desktop.available` 与 `desktop.actions/icons`。Windows 报 `backend: win32`。macOS/Linux 服务可用时报 `desktopFiles`、`open/reveal/openWith: true`、`choose: false`，应用图标 `host`、文件图标 `none`；否则报 `backend: none`、所有动作 false、图标 `none` 并列出降级码。客户端菜单、图标与预览动作按这些能力门控，不只凭版本或平台猜测。

**接受的原生缺口：** macOS/Linux 不提供选择其他应用对话框（`choose` 不支持，API 返回 `501 UNSUPPORTED_CAPABILITY`），不伪造选择器、explorer 或注册表 fallback。没有宿主提供的真实应用图像时，应用图标采用本插件 Tier C 绘制或隐藏；文档绝不伪造按扩展名的系统图标。POSIX 的 `/icon`、`/fileicon` 恒为 `204 no-store`，不读取文件、不调用 PowerShell。走 `desktopFiles` 时，服务缺失或不能打开返回 `503 DESKTOP_UNAVAILABLE`，动作失败 `502 DESKTOP_ACTION_FAILED`，取消 `499 DESKTOP_CANCELLED`；成功返回 `backend: desktopFiles`，不编造 shell 命令。成功只表示宿主接受了动作，不证明桌面窗口可见变化。宿主应用图标只接受经白名单校验的有界 PNG data URL；坏图或缺失时回退字母徽标。

**路径与数据：** Windows 保持既有大小写不敏感身份与 fallback；Linux 路径及收藏/备注键区分大小写；macOS 按默认大小写不敏感 APFS 做大小写折叠与 Unicode 规范化，大小写敏感 APFS 卷不是目标。POSIX 使用 `/`，支持严格的本机 `file://` 与相对 cwd 的路径及词法 `..` 归一；反斜杠是合法文件名字符，进入文件 URL 时用百分号编码。词法规范化不替代 `realpath`：`/api/file` 对当前 allowlist 下的真实目标授权，拒绝未列出的 symlink 逃逸；POSIX 授权以内核语义经 `fs.realpathSync.native` 解析真实路径（JS 的 `realpathSync` 会先词法折叠 `..` 再解析 symlink，与内核打开语义不一致，不用于授权），原生 POSIX 的 symlink + `..` 回归已在 Linux x64/arm64 与 macOS arm64 CI runner 执行。非空 `DSH_HOME` 用于插件状态和独立报告输入，不再硬编码 `~/.dsh`。缓存是本机派生物；schema v6 包含方言与身份版本，不混用旧缓存或跨方言缓存。既有用户数据格式保持可读，Windows 行为与测试须持续通过。

**静态报告与测试：** 静态报告仍是冻结的离线“取数据 + 套模板”快照，不移植原生打开动作，也不因平台而启用原生能力，其测试以显式 `--platform` 注入覆盖三方言。自动测试以三方言纯函数/注入 fixture、API 能力矩阵与客户端门控为主。GitHub Actions run `50218247700`（commit `a8b7bd0`）在四类 runner × Node 22/24 上 8/8 job 通过：Linux x64、Linux arm64、macOS arm64 执行了原生 POSIX 文件系统路由检查，Windows job 保留 Win32 回归与必需浏览器门禁。CI 只跑纯 Node 自动套件，不安装或运行真实 DSH 宿主；真实安装态 macOS/Linux、Finder/TCC、默认 APFS 真卷、SSH 隧道端到端与旧 DSH 0.2.x 验收仍未验证。当前确证命令与仍待真机验收的清单见[已验证 / 未验证](#已验证--未验证)。

## 快速上手（四步）

这一节是四步手工安装（改依赖 → pnpm 安装 → 加 patch → 刷新），不是「下载即用」；只想先看效果可以不装插件，直接生成下面的静态报告。

```jsonc
// ~/.dsh/profiles/<profile>/package.json
"dependencies": {
  "dsh-doc-ledger": "github:LuoShanHui/dsh-doc-ledger#v0.9.3"
}
```

> **发布状态：** `0.9.3` 已发布（2026-12-18，`v0.9.3` tag + npm `latest = 0.9.3`），是 `0.9.2`（`v0.9.2` tag + npm `0.9.2`，首个带跨平台支持的正式版）的文档口径补丁。
> npm 包只带运行时和静态报告 CLI；`npm test`、harness 与构建检查属于源码仓库工具。

1. 加上面这行依赖（`#v0.9.3` 固定版本；想跟最新开发版就写 `github:LuoShanHui/dsh-doc-ledger`）。
   也可以换成 npm 的 `"dsh-doc-ledger": "0.9.3"`；
2. 用运行时自带的 pnpm 安装，复用已有 store（完整命令见下文「安装（插件形态）」）；
3. 在 `cordis.patch.yml` 末尾 insert 一行 `doc-ledger`（同样在那一节），刷新页面 → 右侧栏出现「文档台账」。
要求：DSH `>=0.2.0-rc.1`（**不设上界**：升级后若宿主缺少本插件调用的接口，会在运行时报告缺哪个接口，而不是按版本号整包拒绝）、Node `>=22.15`，且属于声明的平台。安装前请读[平台与兼容性](#平台与兼容性)。装不上或想改代码时看「安装（插件形态）」里的本地目录方式，行为边界看「已知限制」。

> 实验性：依赖宿主内部 API（`sessionQuery`、`webServer` 前缀路由、bundle patch 注入）。支持范围为 DSH `>=0.2.0-rc.1`；本机实际安装宿主为 `0.3.0-rc.3`，文档基线为 `VERIFIED_AGAINST = 0.3.0-rc.3`，历史完整复核到 rc.2。兼容性门禁现在 6/6 通过，记录的是该文档基线下的本机安装态门禁、Windows 回归与 fake-host 证据。GitHub Actions run `50218247700` 已在真实 Linux x64、Linux arm64、macOS arm64 runner 上跑通仓库套件（8/8 job），但这些 job 不安装 DSH 宿主；真实安装态 macOS/Linux 宿主验收、Finder/TCC、默认 APFS 真卷、SSH 隧道端到端与旧 DSH 0.2.x 宿主仍未验证，不构成真实安装态验收证据。宿主改接口时这个插件需要跟着改。
> 安装验收清单 [`docs/acceptance-0.9.3.md`](https://github.com/LuoShanHui/dsh-doc-ledger/blob/main/docs/acceptance-0.9.3.md) 是 0.9.3 的发布门禁；[`docs/acceptance-0.9.2.md`](https://github.com/LuoShanHui/dsh-doc-ledger/blob/main/docs/acceptance-0.9.2.md) 记录 0.9.2 跨平台验收；[`docs/acceptance-0.9.1.md`](https://github.com/LuoShanHui/dsh-doc-ledger/blob/main/docs/acceptance-0.9.1.md) 是 0.9.1 的历史发布门禁。
> 评审逐项落地情况与当前跨平台交接（做了什么、怎么验、明确未验什么）见 [`docs/review-status.md`](https://github.com/LuoShanHui/dsh-doc-ledger/blob/main/docs/review-status.md)。
> DSH 0.3.0 兼容性说明（宿主改了什么、版本范围为何调整、§八 rc.3 基线更新）见 [`docs/compatibility-0.3.0.md`](https://github.com/LuoShanHui/dsh-doc-ledger/blob/main/docs/compatibility-0.3.0.md)。
> 冻结的跨平台契约、实现清单与外部验证缺口见 [`docs/cross-platform-contract.md`](https://github.com/LuoShanHui/dsh-doc-ledger/blob/main/docs/cross-platform-contract.md)。

## 它做什么

| 形态 | 入口 | 说明 |
|---|---|---|
| 插件（会话内 tab） | 右侧 Sidebar 新增「文档台账」tab | 由 host 半侧提供页面路由，客户端半侧只负责挂载 tab；当前会话每 8 秒**静默**刷新一次（不显示加载态、不重建列表），快速查看打开时暂停 |
| 静态报告（离线归档快照） | `node tools/report.mjs --limit 40 [--uses ops.json]` | 生成自包含 `report.html`，双击即可看、不需要安装插件。页头固定写「离线快照 · 会话范围 · 生成时间 · 数据源 · 覆盖说明」，不含打开 / 预览能力，并提示「含真实绝对路径，分享前请检查」。`--uses` 额外导出逐次操作明细 JSON。 |

一句话：打开这个 tab，就能看到本会话摸过的全部文档，分成**使用过**与**创建 / 修改**，可按类型筛选、多词 AND 搜索、每个分区独立排序，预览默认交给宿主的文档预览，也可以用自带的快速查看弹窗。

**两形态分工**：插件面板是日常查看 / 操作；静态报告是离线归档快照（导出、交接、给没装插件的人看）。不再追求把右键菜单 / 打开方式 / 图标 / 拆分视图移植到报告里——0.7.0 起把它明确定位为「取数据 + 套模板」的冻结形态。

## 截图

| 文件 | 内容 |
|---|---|
| `docs/zh-overview.png` | 全部会话：摘要行、类型 chip、展开后的「使用过 / 创建 / 修改」 |
| `docs/zh-current.png` | 当前会话视图（只折叠当前会话，打开面板不用等全量重放） |
| `docs/zh-preview.png` | 快速查看弹窗：文件信息行、截断/解码提示、正文、完整路径、Esc 关闭 |
| `docs/zh-menu.png` | 右键菜单：「在侧边栏预览」/「快速查看」在前，「打开方式」列出为扩展名注册的程序（带真实图标） |
| `docs/zh-filter.png` | 类型筛选生效：类型行上是已生效的 token（`代码 ▸ java 3`），弹层里是家族 / 扩展名两级钻取，选中的 chip 变蓝 |
| `docs/zh-session.png` | 会话卡片右键菜单：复制会话名称 / 会话 ID、跳转到这个会话 |
| `docs/zh-sort.png` | 分区排序菜单：每个分区独立排序、再点一次切方向 |
| `docs/en-overview.png` | **英文界面**（`?locale=en`）：同一份代码、同一份数据，只换语言 |
| `docs/zh-compact.png` | **紧凑主题**（与默认「卡片」对照）：同一份数据、更高的信息密度 |
| `docs/zh-dark.png` | **暗色**：跟随宿主明暗标记，卡片 / 边框 / 文字一起换色 |

主图是默认的「卡片」主题；`zh-compact.png` 与 `zh-dark.png` 是同一份数据的两个对照，英文版同名 `en-*`。
全部截图由 `tools/harness/capture-screenshots.mjs` 从本地 harness（真实 `client.js` + 合成台账）生成。

截图里的工作区（`C:\work\demo-workspace`）、文档名和程序列表都是示例数据，
不是任何人的真实项目。

## 安装（插件形态）

**profile 是一个 pnpm 工程**（`~/.dsh/profiles/<profile>` 下有 `package.json` / `pnpm-lock.yaml` /
`pnpm-workspace.yaml`），DeepSeek Harness 启动时会跑 install，**把没写进 `package.json` 依赖的目录直接清掉**。
所以不要把包直接 `cp` 进 `node_modules/`：下次启动它会消失。

1. 在 `~/.dsh/profiles/<profile>/package.json` 的 `dependencies` 里加一行 GitHub 托管依赖
（pnpm 会直接拉仓库，**不需要先 clone**；`#v0.9.3` 固定版本，省掉 tag 就跟开发版）：

   ```json
   "dsh-doc-ledger": "github:LuoShanHui/dsh-doc-ledger#v0.9.3"
   ```

   想改代码或内网环境，就改成指向本地目录：

   ```json
   "dsh-doc-ledger": "file:<path>/dsh-doc-ledger"
   ```

   也可以走 npm（`https://www.npmjs.com/package/dsh-doc-ledger`，与 GitHub tag 同一份代码，
   少了 clone 仓库这一步；内网或镜像源上可能还没同步）：

   ```json
   "dsh-doc-ledger": "0.9.3"
   ```

2. 用运行时自带的 pnpm 安装（`<runtime>` 换成你的运行时目录；**复用已有的 store**，
   否则 pnpm 会提示要清空整个 `node_modules`）：

   ```powershell
   node <runtime>/dependencies/pnpm/bin/pnpm.mjs install `
     --config.store-dir=<pnpm-store> `
     --config.confirmModulesPurge=false
   ```

3. 在 `~/.dsh/profiles/<profile>/cordis.patch.yml` 末尾加：

   ```yaml
   # dsh-doc-ledger: per-session document ledger sidebar tab
   - insert:
       - id: doc-ledger
         name: dsh-doc-ledger
         config:
           maxSessions: 40
           debug: false
   ```

4. 刷新页面（客户端 bundle 需要重新注入），右侧 Sidebar 出现「文档台账」。

验证：

- `GET /doc-ledger/api/all?scope=all` 返回 200 且有 `sessions[]`；
- `GET /doc-ledger/api/all?scope=current&session=<id>&timing=1` 返回 200，`data.timings.total` 通常在 20 ms 内；
- 右侧 Sidebar 出现「文档台账」tab，能看到当前会话的清单。

卸载：从 `package.json` 删掉那条依赖 → `pnpm install`（同样的参数）→ 删掉 `cordis.patch.yml` 里的 insert 行。

**换到别的 profile**：同样的三步，把 `desktop` 换成目标 profile 名即可。

## 安全模型

插件挂在宿主提供的回环端口上（`127.0.0.1`），但回环不等于安全：用户浏览的任何网页都能向
`http://127.0.0.1:<port>/doc-ledger/api/...` 发请求。所以宿主侧按顺序只认下面四条：

1. **Host 必须是回环字面量**（`127.0.0.1` / `localhost` / `[::1]`）。这是 DNS rebinding 的防线。
   把 `Origin` 和请求自带的 `Host` 相比毫无意义——攻击页面把自己的域名解析到 `127.0.0.1` 后，
   发出的 `Host: attacker.test` 与 `Origin: http://attacker.test` 是相等的，两项都由攻击者决定。
   加上这一条之前实测过：rebinding 页面拿 `/api/file` 读到了台账里文档的完整正文，
   拿 `/icon` 拉起了 PowerShell。
2. **同源校验**：`Sec-Fetch-Site` 是 `cross-site`/`same-site`、`Origin`/`Referer` 指向别的站点、
   或 `Origin: null` 的请求一律 403。
3. **只认台账里的路径，且在任何 `stat` 之前**：`/api/file`、`/api/open`、`/api/openwith` 只接受当前缓存
   台账中出现过的文件，`C:\Windows\win.ini` 这类路径返回 403。白名单必须排在 `stat` 前面：
   先 stat 会让这条路由变成「路径是否存在」的探针（403 不在台账 / 404 不存在 / 400 是目录）。
   **预览用的是更窄的一档白名单**：台账里约 29% 的行来自 `literal` 通道，那只是「这段文本看起来像路径」的
   猜测，不是实证。旧规则仅要求「出现在任一缓存台账里」，于是 `GET /api/file?path=C:\Windows\win.ini`
   实测回了 200 和文件正文；现在只有 `dispatch`（真实工具调用）或 `code`（程序文本里真的把该路径喂给了
   fs / 工具调用）的行可预览。`literal`、缺失来源和 `unknown` 行保留 `/api/open` / `/api/openwith`
   （启动程序是用户动作，不是读文件），面板不再提供只会失败的预览入口。两档都按 Windows 语义做
   大小写归一；台账内但未验证与台账外路径各有明确说明，但都不会暴露台账外路径是否存在。
   `/icon` 只接受「打开方式」真正枚举出来的程序——提取图标会启动 PowerShell 进程。
4. **启动程序必须是 POST**：`/api/open` 拒绝 GET，`<img src=...>`、链接、预取都不能把程序拉起来。
   客户端诊断口 `/api/_clienterror` 同理只收 POST（它是个只写的接收口），且请求体在**接收侧**封顶 64 KB
   ——`CLIENT_LOG_MAX` 从来只限制写盘，不限制接收。

插件路由**不经过** GUI 的登录态（宿主只保护 `/`），上面四条就是它自己的全部防线。
`tools/route-check.mjs` 用 61 项断言（含 rebinding 矩阵、「请求头缺失 / 畸形」矩阵、UNC 路由防护与分页续读）在 CI 里守着它们；
断言数由 `tools/docs-consistency-check.mjs` 从实际输出派生，摆在这里的数字不可能再单独漂移。

## 已知限制

- **会话目录布局是隐式契约**：指纹来自 `$DSH_HOME/sessions/<项目>/<会话 id>/session.v4.jsonl.zstd`（未设置时为 `~/.dsh/...`）。
  找不到这个结构（换 `DSH_HOME`、运行时改布局）就自动退回到原来的 TTL 失效，功能不受影响，只是慢一点。
- **卡片懒挂载**：离视口很远的卡片只有标题，行要等滚动/聚焦上来才构建。
  拖滚动条瞬移时，会先看到几帧标题、随后补齐；这是用「按需构建」换 43 张卡全展开的首帧。
- **台账是推断出来的，不是完整记录**：字面量 shell 重定向与常见 PowerShell 写入现在会记入程序文本通道；
  动态变量目标、解压，以及没有路径参数的写入仍可能未收录。面板摘要行下方有一条常驻的覆盖说明，
  导出产物头部也带同一句；「仅推断」筛选可以只看推断行。
- **`exists` 有 20 秒缓存**：逐路径抖动 TTL 曾试过，但**实测无效已回退**——真实 ~16 s 折叠节奏下
  峰值始终是 2 051 次，反而让 10 次静默轮询的 `statSync` 总数从 4 102 涨到 5 608。刚在磁盘上删掉的
  文件，最长要等一个 stat TTL 加一个快照 TTL 才显示成「已删除」（缺省约 24 s）；
  `config.snapshotTtlMs`（0–30 000 ms，缺省 9 000）可以缩短这个窗口，`force=1` / `timing=1` 立即生效。
  想让删除感知恢复到优化前的速度，在 `cordis.patch.yml` 的 `insert.config` 下加 `snapshotTtlMs: 0`
  （关闭快照复用；QA 实测窗口从 24 s 回到 16 s，代价是放弃本轮省下的 CPU 与 `statSync`）。
  右键菜单里的「重新检查存在状态」会发 `force=1`，**同时清掉这层 stat 缓存**并立即重查
  （0.7.0 修的一致性问题）。
- **界面双语（zh / en）**：`locale` 字典覆盖面板全部文案（425 个 key），跟随宿主的界面语言；数据本身
  （会话标题、文件名、路径、程序名）按原样显示、不翻译。实现与校验见 [`docs/i18n.md`](docs/i18n.md)。
- **shell 产生的文件是推断创建**：PTC 程序里能直接看出的 `git diff > x.diff`、`Set-Content -Path x.md`
  会记为程序文本写；目标在 shell 变量里、由解压生成或完全不经过路径参数时仍可能漏记。
- **整文件写入即视为创建**：如果某个程序不读就直接覆盖一个已存在的文件（PTC 的 `fs.writeFileSync` 允许），
  这个文件会被记成该会话「创建」。本机用「文件出生时间早于会话开始」反查过全部 64 个会话，
  0 例误报（能被 `stat` 到的文件都对得上）。
- **只展示、没写过，不算创建**：`created: "confirmed"` 现在要求同一会话里有写入。本机原先报出的 38 个
  confirmed 行里有 14 行的 `writes` 是 0——那只是会话读过并交给用户的文档，不是它创建的。
  这些行仍然保留 `presented: 1`，但没有创建时间。
- **混编文件按行猜编码**：GB18030 与 UTF-8 在字节层面并不总是能区分，逐行取「替换字符更少」的那种是启发式——
  一个 UTF-8 文件里若恰好有一行只剩单个坏字节，那一行可能被读成看起来正常、实际不对的汉字；
  真正解不出的字节会如实标在提示行里，需要绝对准确时用「打开」交给编辑器。
- **「快速查看」每段最多读 200 KB**：避免把几百兆文件一次读进内存；宿主已支持 `offset`/`limit` 分段续读（契约 v1.1 的 `nextOffset`/`truncated`，每段都重过安全门），面板按实现提供续读动作；原文视图仍靠「侧边栏」或「打开」。
  弹窗顶部写明「原文视图 · 非宿主渲染 · 最多 200 KB」——它和宿主渲染视图是两个入口，行为差异不再靠猜。
- **宿主文档预览依赖 `openResource`**：没有这个方法的 DSH 版本会自动退回弹窗；宿主预览自己的解码策略没有在本仓库里验证，
  所以 GB18030 之类的文件想读准原文时仍建议用「快速查看」。

## 参考

下面都是实现细节：数据怎么算出来、界面每一块怎么行为、以及一些有意思的取舍。改代码时读它，装插件时不用。

### 数据模型

从会话日志折叠出每个文件的记录：

```
{ path, rel, name, ext, category,
  reads, writes, presented,
  firstUsedAt, lastUsedAt,      // 使用时间历史
  createdAt, updatedAt,          // 创建 / 更新时间
  created: "confirmed" | "inferred" | null,
  via: "dispatch" | "code" | "literal" | "unknown",   // 行级取「最不确定」的证据
  uses: [{ kind, op, time, seq, turn }] }   // 逐次时间轴，按需经 /api/file-uses 下发
```

- **使用过**：`read` 类工具调用（含 `mcp__*__read_file`），每次调用都留时间戳，所以能给出「首次 / 最近 / 次数」和逐次时间轴。
- **创建 / 修改**：`write`、`edit` 调用，以及 IDE 的写工具（`apply_patch`、`create_new_file`、
  `rename_refactoring`、`move_file`、`refactor_safe_delete`）。`created` 是三态：
  - `confirmed` — **写过**并且走了 `present` 工具显式交付（事件 `deliverables/presented` 带路径）。
    只展示、没写过的路径不算创建：它保留 `presented: 1`、`created: null`；
  - `inferred` — 首次写入前没有任何读取。默认观察策略要求覆盖前先读，所以「未读先写」在实践中约等于新建；
  - `null` — 只修改，不算创建。
- **读取包含图片**：`read`、`read_file`、`read_image`、`modlens_read_image` 以及 MCP/IDE 的读工具；
  而 `stat`、`exists`、`readdir` 的目标是容器不是文档，不记账。
- **失败调用**回滚：`tool/result` 带 `isError` 的调用会从台账里剔除，不会把报错算成「使用过」。
  失败的 `run_code` 会按调用 id 把它那段程序产生的所有行一并回滚，而不是只回滚一个路径。
- **工作目录**：初始取会话 header 的 `cwd`，随成功的 `working_directory` 调用切换，相对路径按当时的 cwd 归一化。
- **预览证据**：只有 `dispatch` 与 `code` 行可经 `/api/file` 读取；`literal`、缺失和 `unknown`
  仍可用于打开方式 / 定位，但不会被当成文件真的被读过 / 写过的证明。

插件形态的 React 面板是**唯一在维护的 UI**；静态报告只在导出时用 `lib/ui.js` 拼一份自包含 HTML。
旧的 `/doc-ledger/ui` 页面已下线（第二套 UI 没有打开方式、图标和拆分视图，重复维护没有收益）。

HTTP 响应会按 `slimFile()` 瘦身：`uses[]` 一项就占原响应的 30%，所以列表接口不下发逐次记录；
落盘缓存 `ledgerForDisk()` 也刻意丢掉 `uses`（冷启动需要回放才能重建）。0.8.0 起这部分有了出口：

- **`via`（数据通道）**已进 `finalize()`：文件级取该文件所有 use 里**最不确定**的那一档
  （`literal` > `code` > `dispatch`；没有证据时为 `unknown`），并随 `slimFile` /
  `ledgerForDisk` 一起下发和落盘。只有 `dispatch` / `code` 可预览，其余行在面板里不提供预览入口。
- **`uses[]`（逐次时间轴）** 走按需接口 `GET /api/file-uses?path=&session=`：列表接口不再回灌全量、
  落盘缓存也不需要它；打开某行的「操作记录」抽屉时才回放**那一个**会话的日志（并短时缓存），
  请求带独立 ETag（不是快照的 `rev`——`rev` 刻意不含 uses，精确记录替换启发式记录时它不会变）。
  不带 `session` 时按路径聚合所有**常驻**台账，给出「哪些会话动过这个文件」——合并视图的行用它做归属。
- **静态报告不受此限**：它自己折叠日志，0.7.0 起就能把 `uses[]` 渲染成逐次操作列表，并用 `--uses` 导出明细。

`exists` / `bytes` 则按请求时 `stat`，不烘进缓存。

### 界面

- **当前会话**：创建/修改 + 使用过两个清单。
- **全部会话**：默认开启「区分会话」（每个会话一张卡片，卡片内再分创建/使用）；关掉则合并成两个跨会话清单，每行带会话标签。
- **收藏 / 备注**：行菜单可收藏（★）与写一句备注，都存在本机 `localStorage`（按绝对路径，
  不进台账、不进缓存），刷新 / 切换会话 / 重启后仍在；行上出现 ★ 与「备注」标记，筛选行多一个
  「收藏」计数与「仅收藏」视图，生效条件条与导出头部同步显示。
- **导出为文件**：导出菜单另有「下载为 Markdown / CSV 文件」（Blob + `<a download>`），内容与头部跟复制一致；
  桌面版（`dsh-app://app/`）若拒绝下载，会回落到剪贴板并明确提示，不会静默失败。导出多一列「收藏 / 备注」（#12 / #13）。
- **操作记录抽屉**：行菜单里的「操作记录」按时间列出这个文件在本会话的每一次读 / 写 / 改 / 删除 / 交付，
  带时间、轮次与 `seq`；标题旁的按钮可切换成「跨会话」，此时按会话分组并标出会话名（合并视图的行默认就是这个视角）。
  Esc 关闭，抽屉不挡列表，且`uses` 变了不影响列表轮询的 `rev`（抽屉自带 ETag）。
- **文件图标三级降级**：每行显示真实图标，按 A → B → C 取。**A** 是 DSH 自己的 `FileTypeIcon`，
  从平台 seed 表经 `require("@deepseek-ai/dsh-client-ui-primitives")` 拿到——这个包是每个客户端
  bundle 都能按名字 require 的十个模块之一，所以图标和 DSH 其他地方画的完全一致。真机已验证生效。
  **B** 是 Windows 真实的关联图标，由宿主按扩展名用 shell32 的 `SHGetFileInfo` 提取：插件进程拿不到
  `app.getFileIcon`，这是等效替代。只在 A 缺位时才渲染，也是宿主哪天不再 seed 该包时的第二档。
  **C** 是自绘徽标（扩展名前几位 + 类型色），永远可用，且垫在 B 的图片下面，同时兼任加载占位与
  404 兜底。Windows 上按扩展名缓存在 `$DSH_HOME/doc-ledger-fileicons/`（未设置时为 `~/.dsh/...`），一个 `.md` 提取一次就覆盖整本台账；macOS/Linux 使用下文的本机宿主路径，不提取按扩展名的系统图标。
- **两套视觉主题**（信息密度一个维度）：下拉列表可选，差别在**结构**而非配色——
  **卡片**（默认：浅灰底上的白卡片，每张左侧 3px 强调色竖条）、
  **紧凑**（VS Code 密度：22px 行高 + 发丝分隔线）。
  当前生效的那套打勾，选择跨刷新记住；旧版本存下的 `grid` / `timeline` 偏好会安全回落到「卡片」。
  明暗跟随 DSH 自己的标记（不是操作系统的），颜色从宿主 token 表读取，所以自定义 DSH 主题也能延续过来。
  网格主题已在 0.7.0 下线：它的缺陷密度最高（0.6 期间 12+ 条修复、白页、无效可聚焦控件），
  而「信息密度」并不需要第三套结构（评审 §7.2）。
- **类型筛选（token + 弹层钻取，没有「简单 / 高级」这种模式）**：常驻区**只有一行**——
  已生效的类型是行上的 **token**（例如 `代码 ▸ java` 带计数，行末可 `×` 单独移除），
  没有筛选时这一行只有一个 **`＋ 添加类型`** 入口。全部家族与扩展名都在**弹层**里选：
  点入口打开弹层 → 列出当前台账里出现的家族 → 点一个家族钻进去看它的扩展名（可就地改选
  「整个家族」）→ 「‹ 返回所有类型」回到上一层。二级是**算出来的**，不是写死的：一份 47% 都是
  `.java` 的台账和一份 90% 都是 `.md` 的台账都能得到有效细分，没有出现的家族不会占位置。
  弹层是**悬浮的、不占版面**：打开时列表不会被推动（这也是 0.8.0 把常驻区从两行 102px 降到一行
  36px 的办法）。弹层里有「搜索类型或扩展名」输入框，Esc 或「完成」关闭，关闭后焦点回到
  `＋ 添加类型`（键盘用户的下一次 Tab 从这里继续，不会跳回页面顶部）。
  **同家族的一级与二级互斥**：选「代码」会清掉 `code/*`，选 `code/java` 会取消「代码」；别的家族不受影响。
  多选是**并集**：选两个家族会同时列出两类文件，不是交集。
- **只看已删除**：**排在类型行末尾**的「已删除 N」chip 只留磁盘上已经不存在的文件（本机实测 123 行 / 23 个会话），
  和类型、搜索可以叠加。这个开关是临时的，不写进偏好。
  它是**视图开关**而非类型，所以开关状态只看它自己、不看计数：开启后即使当前类型下没有已删除文件
  （计数显示 0），它也保持高亮并给出说明文案，不会看起来像自己关掉了。
  计数与它打开的列表共用同一套筛选条件——20 种筛选组合实测逐一相符（改前有 18 种对不上）。
- **仅推断**：和「已删除」并排的第二个视图开关，只留引擎按启发式推断出来的行（`created: inferred`）。
  它同样只看自己的开关状态、计数走同一套条件集（`countInferred` 与 `rowPasses` 共用一个谓词），
  开启却没有匹配时给说明文案，不会看起来像自己关掉了。
- **清除筛选**：在**类型行末**出现 `✕ 清除筛选`；只要类型 / 已删除 / 仅推断任一条件生效就出现
  （包括「只开了已删除、没选任何类型」这种情况）。它是**文字动作**而不是胶囊按钮，鼠标和键盘都有反馈；
  点一下复位类型与两个视图开关，搜索框里的词保留（标题里写明了这点）。
  右侧的「▾ 全部展开 / ▴ 全部折叠」用同一套动作样式，靠右对齐。
- **筛选反馈**：一旦有搜索 / 类型 / 已删除 / 仅推断任一条件，摘要行后面追加「筛选后 X 个文件 / Y 个会话」，
  不再出现「筛出 25 行、摘要还写着 43 个会话」的割裂。
- **覆盖说明常驻**：摘要行下方固定一行小字，说明字面量 shell 写入可识别，而动态目标 / 解压 /
  无路径参数的写入仍可能未收录——可信度是这类工具的前提，不能只写在 README 里（评审 #1 的 P0 部分）。
- **点击行**：默认交给 DSH 自己的「文档预览」在右侧栏打开（Markdown 渲染、图片、PDF、Office、表格、语法高亮都由宿主负责，
  见下一节）；`Shift+回车` 或菜单里的「快速查看」则是本篇自己的弹窗。
  两条入口的差别不再靠猜：右键菜单两项带副标题（「在宿主文档预览里渲染」/「在插件弹窗里看原文」），
  弹窗顶部也写明「原文视图 · 非宿主渲染 · 最多 200 KB」。

- **会话卡片**：点标题折叠或展开整张卡；「全部会话」默认全部收起，「当前会话」默认展开。
  卡片底部右侧「全部展开 / 全部折叠」一键处理所有卡片（43 张卡从 43 次点击变成 1 次）。
- **会话卡片右键菜单**：在「全部会话」里分不清两张卡时，右键卡片标题（不是行）就能
  「复制会话名称」/「复制会话 ID」，分隔线下面是「跳转到这个会话」。
  分隔线下面还有**子代理血缘**：payload 带 `parentSessionId`，子会话卡片多一项「跳到父会话：<标题>」，
  父会话卡片则列出已加载的子会话「跳到子会话：<标题>」（最多 5 个）。
  跳转调的是宿主自己的 `uiWorkspace.openSession(sessionId)`（语义就是「选中该会话并把对话显示出来」），
  所以点完左侧对话区直接切过去、右边栏保持不动；这个服务是**可选注入**（`ctx.inject(["uiWorkspace"], …)`），
  老版本 DSH 没有它时菜单里只有两条复制项，不会报错。
- **创建来源可见**：每行按引擎的 `created` 三态标出「创建·确认」（写过并作为交付物呈现）或
  「创建·推断」（首次接触就是整文件写入、此前没读过），悬停解释判定规则。三态数据本来就在
  `slimFile()` 里，0.7.0 只是把它渲染出来；数据通道 `via` 自 0.8.0 起也在响应里，程序文本扫描 / 路径猜测出来的行会带标记。
- **能力降级可见**：`/api/config` 会报告插件版本、平台、Node、能力探测与 `degraded[]`；
  非 Windows 平台、缺 `sessionQuery` / `openResource` / `uiWorkspace` 时，面板顶部出现一条明确的降级说明，
  不再表现为「菜单少一项」「列表是空的」这种沉默故障。工具栏常驻「实验性」标记，悬停显示版本 / 平台 / 兼容区间。
- **懒挂载**：只有滚动到附近（或获得焦点、被点开）的卡片才真的构建行节点，其余卡片只渲染标题；
  「全部折叠」时会把已挂载集合清空——折叠态本来就不建行，清空零成本，下次展开只挂视口附近那几张；
  43 张卡全展开时首帧从 204 ms / 8356 个节点降到 79 ms / 4172 个，随着滚动补齐，滚回去不会塌陷；
  未挂载的卡片会给一段带行数的骨架占位（「… N 行（滚动到附近时构建）」），不再是几帧空白。
- **两个分区**：「使用过」和「创建 / 修改」各自可折叠，标题前的 ▾ 或 ▸ 就是状态。
- **每行时间**：`建 11-03 14:20 · 改 11-04 09:12`，创建时间与修改时间同时显示，不再靠排序猜；
  不是今年的时间会带上年份（`2025-11-04 10:33`）。
- **已删除标记**：磁盘上已经不在的文件那行会变暗、行首标「已删除」，悬停提示「文件已不存在；存在状态有
  20 秒缓存，删除后最多 20 秒才显示，可用右键菜单的「重新检查存在状态」立即刷新」，
  预览仍可读到历史内容（读不到就提示原因）。`rev` 指纹里带了「已删除数量」和标题，
  所以文件在磁盘上消失后，**静默轮询也会把标记刷出来**（旧版 rev 只看事件计数，删了文件也不刷新）。
- **排序**：每个分区标题右侧有自己的排序按钮，点开是菜单；**再点一次同一个按钮就收起**，
  点菜单里当前项则切换升/降序（↑/↓）。
  - 使用过：最近使用 / 首次使用 / 读取次数 / 存在状态 / 类型 / 路径
  - 创建：创建时间 / 更新时间 / 写入次数 / 存在状态 / 类型 / 路径
  - 修改：更新时间 / 创建时间 / 写入次数 / 存在状态 / 类型 / 路径
  - 「存在状态 ↑」= 还在的文件在前，「↓」= 已删除的在前
- **拆开「创建 / 修改」**：分区标题右侧的「拆开」把合并分区拆成两个独立分区，各自有折叠和排序：
  - 「创建（n）」= 本会话**新建**的文件（引擎的 `created` 判定，`present` 展示算确认，只写不读算推断）；
  - 「修改（仅改动）（m）」= 本会话**只改没建**的文件（`writes > 0 && created === null`），
    不会和创建列表重复；卡片标题同步显示 `使用 u · 创建 n · 修改 m`；
  - 拆开状态下「创建」分区标题上有「合并」，点回去恢复原来的合并清单（含所有写过的文件）。
- **区分会话**：开 = 按会话分组成卡片；关 = 合并成一张清单，按路径去重，每行标出所属会话。
- **搜索**：过滤文件名、相对路径、绝对路径、类型、会话标题以及**会话 ID**（粘帖时带不带
  `session-` 前缀都行）；输入防抖 150 ms，Ctrl/⌘+K 聚焦。空格分隔多个词时要求**全部命中**（AND），每个词各自高亮、重叠区间合并；无结果时提示同时列出所有词。
  输入框自己的草稿状态是局部的，敲一个字只重渲染输入框，不重排 900 多行清单。
  **字段前缀**：`ext:md`（扩展名，前导点可省）、`type:code`（类型家族）、`session:<id>`（会话）
  把那个词限定到某个字段；同字段的多个前缀是**并集**（`ext:md ext:txt`），跨字段与自由词仍是 AND；
  前缀前加 `-` 是排除（`-ext:md`、`-draft`）。认不出的前缀（例如 `C:\work\a.md` 这种路径）
  原样当自由词，所以粘贴 Windows 路径仍然可搜。
- **长分区**：一个分区超过 100 行时先显示 100 行，底部「显示更多（还有 N 行）」每次再加 100 行——
  旧版是直接截断到 400 行且没有任何提示。
- **导出**：工具条「导出」→ 复制 Markdown 表格 / CSV / 全部路径 / 摘要，范围是**当前筛选后的清单**。
  所有导出产物头部固定三行：生成时间 + 会话范围、**当前生效筛选条件的自然语言原文**、
  「基于工具调用推断」的覆盖说明。CSV / 路径格式用 `#` 注释行承载这三行（评审 #12 的零成本部分）。
- **键盘**：每张卡只有 **1 个 Tab 停靠点**（roving tabindex：只有当前行 `tabIndex=0`，其余 -1），
  卡内用 ↑/↓ 逐行移动、Home/End 跳到首末行，所以 40 张卡全展开也只是 40 次 Tab 而不是 400+；
  Enter 在宿主文档预览里打开，Shift+回车快速查看，Shift+F10 打开行菜单，Esc 依次收起下拉 → 菜单 → 弹窗；
  卡片标题、分区标题、类型 chip 都是真 `<button>`（可 Tab、可 Enter/空格）；排序菜单里 ↑/↓/Home/End 移动、
  Enter 选中、Esc 关闭并把焦点还给触发它的 chip；预览弹窗是 `role="dialog" aria-modal="true"`，
  打开时焦点进入弹窗、Tab 在弹窗内循环、关闭后焦点回到原来那行；toast 是 `role="status" aria-live="polite"`。
- **底部提示条**：一种形状、两种语气——复制 / 刷新 / 已在资源管理器定位是青绿色 `✓`，失败是红色 `!`；
  点一下可立刻关闭，否则 4 秒自动消失（老版本所有提示都是同一条深红底，成功的复制看起来像报错）。
- **状态记忆**：三种排序、拆分开关、区分会话开关、类型过滤、会话条数上限写进 `localStorage`（键前缀 `dsh.docLedger.v1.`），刷新和重开面板都不丢。
- **截断提示**：超过 `maxSessions`（默认 40）时，摘要行会写「仅最近 40 个会话，共 49」，右侧多一个
  「加载更早的会话」按钮，点一次把上限提高 40 并重新拉取，直到全部会话都在。
- **自动刷新**：默认开，每 8 秒一次。刷新是**静默**的——保留当前清单和滚动位置，不出现「加载中…」；
  返回的数据 `rev` 与当前一致时**完全不重渲染**（实测轮询期间 0 次 DOM 变更）。
  **一个例外**：数据通道（`via`）有自己的 `channelRev` 指纹——某行的精确记录替换了启发式记录时，
  只有受影响的行会重绘，`rev` 本身不变，所以「没变就不重渲染」的契约仍然成立。
  下列情况自动暂停：快速查看打开中、面板不可见（`document.hidden`）、切到「全部会话」、手动关闭开关
  （`自动刷新` ⇄ `已暂停`，状态记忆）；**按钮提示会写明当前暂停原因**（手动 / 全部会话 / 弹窗打开 / 面板不可见）。
  摘要行右侧还有一个自带计时器的「更新于 X 秒前 / 分钟前」——它只重渲染自己那一个 span，
  轮询不变化时仍然 0 次列表 DOM 变更，但「数据有多新」第一次变得可见。
  弹窗关闭后会补一次静默刷新。
- **离线提示**：后台刷新失败时摘要行下方出现「刷新失败：<原因>　点击重试」，清单保持上次成功的数据不清空。
- **文件行右键菜单**：在侧边栏预览（宿主文档预览）/ 快速查看（本篇弹窗）/ 打开方式（列出本机注册的程序，真图标 + 默认标记）/ 选择其他程序… / 在资源管理器中显示 / 复制完整路径；已删除的行额外给「重新检查存在状态」，且不再给死掉的预览项。
- **快速查看弹窗**：右上角是「默认程序 + ▾」分裂按钮，`▾` 里可换程序、走系统「打开方式」对话框或定位文件；
  旁边的「侧边栏」把当前文件交给宿主的文档预览（见下一节）；底部的完整路径点一下就复制。
  顶部固定一行「原文视图 · 非宿主渲染 · 最多 200 KB」，与宿主的渲染视图明确区分。
  标题下多一行文件信息（大小 · 行数 · 解码方式 · 创建/修改时间 · 读/写次数）；超过 200 KB 或有解不出的字节时，
  正文上方多一条黄色提示行（老版本是把 `… 已截断` 直接拼进正文，容易连同内容一起复制走）。
  「刷新」重读当前文件并保持滚动位置。

### 预览：默认交给 DSH 自己的「文档预览」

DSH 的右侧栏本身就有一个文档预览 tab（`@deepseek-ai/dsh-client-ui-sidebar-documentpreview`），
它按**资源地址**打开文件，并分发给 8 个渲染实现：`text` / `markdown` / `html` / `image` / `pdf` / `office` / `excel` / `code`。
所以本插件不再自己实现图片和 Markdown 渲染，点击行直接把地址交给宿主：

```js
// dsh-resource://file/session/<sessionId>/<path>：反斜杠归一化成 /，每个片段 component-encode，
// `:` 保持字面量，Windows 盘符读起来还是 C:/…
ctx.sidebarRight.openResource(address);
```

三条边界都是刻意留的：

- **没有 `openResource` 的旧版 DSH**：`typeof` 探测失败就退回本插件自己的弹窗，不报错；
- **已删除的文件**：宿主预览读不到字节，直接走弹窗（弹窗能说清「文件已不存在：<路径>」），菜单里也不出现死按钮；
- **想看原文而不是渲染结果**：`Shift+回车` 或菜单里的「快速查看」打开弹窗，它带着本插件自己的解码器（见下一节）。

### 预览的编码处理（只作用于「快速查看」弹窗）

台账记的是「一个会话摸过的所有东西」，编码天然是混的：UTF-8 源码、老项目导出的 GB18030 SQL、
PowerShell 重定向写出的 UTF-16LE、UTF-8 文件里混进几行 GBK 的配置。早期版本一律按 UTF-8 解码，
在这台机器的真实台账里，3 个 GB18030 `.sql` 预览出来是 4845 / 6315 / 4022 个字面 `�`。

现在按顺序尝试（`lib/preview-text.js`，纯函数，有单测）：

1. BOM 优先：`EF BB BF` → UTF-8，`FF FE` / `FE FF` → UTF-16LE / BE，BOM 不进入正文；
2. 整体 UTF-8 能解通就直接用（绝大多数文件走这条）；
3. 否则按 `\n` 切行，每行分别用 UTF-8 和 GB18030 解，取替换字符更少的那种，行与行互不牵连；
4. 200 KB 处被切断的多字节字符先按 UTF-8 序列长度削掉尾巴再判定，避免「半个汉字」把整段末尾误判成 GBK。

同一个真实文件的结果：`4845 → 0`、`6315 → 0`、`497 → 29`、`271 → 26`、`425 → 2`。剩下的解不出字节如实计入
`replacements`，提示行写「N 个字符无法解码」，不假装成功；小 ICU 的 Node 没有 `gb18030` 解码器时自动退回 UTF-8。

### 打开文件的实现

宿主进程的 PATH 可能是被清理过的（`cmd.exe`、`explorer.exe` 用裸名会 ENOENT），而且 spawn 的错误事件是异步的。
早期版本 `spawn` 后立刻回 200，错误被吞掉，界面上就是「点了没反应」。现在：

- 一律用绝对路径启动：`%WINDIR%\explorer.exe`；
- 等 `spawn` 事件确认后才回 200，`error` 事件回 500 并带原因；
- 文件不存在回 404「文件已不存在：<path>」，面板底部红色 toast 显示（失败是红色 `!`，成功是青绿色 `✓`）；
- 定位文件用单个参数 `/select,<path>`，打开文件用 `explorer.exe <path>`（走 ShellExecute，即系统默认关联）。

接口：

- `GET /doc-ledger/api/apps` → `{apps:[{id,label}]}`，本机探测到的可用打开程序；
- `POST /doc-ledger/api/open?mode=open|reveal&path=<绝对路径>[&app=<id>]`（GET 回 405，避免跨站 `<img>` 顺手拉起程序）；
- 图标复用宿主自带的 `/open-in-app/icon/<id>`。

### 打开方式：列出所有关联程序

菜单里不再有单独的「用系统默认程序打开」——直接列出**这台机器为这个扩展名注册过的全部程序**，
默认的那个后面标「（默认）」。数据全部来自注册表，不猜：

1. `HKCU\...\Explorer\FileExts\.<ext>\UserChoice` 的 `ProgId` → 默认项；
2. `HKCU\Software\Classes\.<ext>\OpenWithProgids` 和 `HKCR\.<ext>\OpenWithProgids` 的**值名** →
   其余 ProgId（注意这两个键里名字是以「值」的形式存在，不是子键）；
3. `HKCU\...\Explorer\FileExts\.<ext>\OpenWithList` 的每个值 → 既可能是 ProgId
   （如 `WorkBuddy.WorkBuddy`）也可能是 exe 名（如 `Code.exe`）；
4. ProgId 经 `HKCR\<ProgId>\shell\open\command` 拿命令行，再取第一个可执行文件；
   exe 名经 `HKCR\Applications\<exe>\shell\open\command` 或 App Paths 解析成完整路径；
5. 去重（按 exe 小写路径）、丢掉不存在的文件、按 `UserChoice` 标记默认。

以 `.md` 为例，本机枚举结果：`VS Code（默认）` / `WorkBuddy` / `IntelliJ IDEA`。
结果按扩展名缓存 60 秒。

预览弹窗右上角是一个**分裂按钮**，和宿主自带的「打开方式」外观一致：

预览弹窗右上角是一个**分裂按钮**，和宿主自带的「打开方式」外观一致：

```
[ 图标  用 VS Code 打开 ] [▾]     [关闭]
```

- 左半边：显示默认程序的真图标 + 「用 <默认程序> 打开」，点击即用默认程序打开；
- 右半边 `▾`：下拉列出这个扩展名注册的全部程序（真图标 + 名称 + 「（默认）」），
  下面还有「选择其他程序…」和「在资源管理器中显示」；
- 下拉在弹窗内部用 `position: absolute` 定位，靠右对齐；弹窗容器改成 `overflow: visible`，
  短文件预览时菜单也不会被裁掉。

「选择其他程序…」仍然调用 `rundll32 shell32.dll,OpenAs_RunDLL <path>`，
也就是 Windows 原生「打开方式」对话框，可以现场挑任意已安装程序。

**安全**：`/api/open?mode=open&app=<exe>` 里的 exe 必须出现在该扩展名的枚举结果里，
否则返回 400「这个程序没有为 .md 注册打开方式」；`path` 还必须是台账里出现过的文件，否则 403。
加上「只接受 POST」和同源校验，这个本地路由没法被网页当成任意程序启动器。

### 真实程序图标

在 Windows 上，旧后端列表里的图标是**从 exe 里抽出来的真图标**（和资源管理器里看到的一样），不是首字母色块：

- 宿主新增 `GET /doc-ledger/icon?path=<exe>`，用 .NET 的
  `[System.Drawing.Icon]::ExtractAssociatedIcon` 抽出 32×32 图标并保存成 PNG；
- 缓存目录 `$DSH_HOME/doc-ledger-icons/`（未设置时为 `~/.dsh/...`），文件名是 `sha1(exe + mtime)`，
  程序升级后图标会自动刷新；进程内还有一层 Map 缓存，第二次请求约 10ms；
- 抽不出来（或文件不存在）返回 404，客户端退回首字母色块，不会出现破图。

Windows 上 `/api/openwith` 的每一项都带 `icon` 字段，客户端直接用 `<img>` 加载。

在 macOS 和 Linux 上，宿主的 `desktopFiles` 服务提供应用名称、ID 与可选的 PNG data URL 图标；`lib/desktop-files.js` 只接受有大小上界的规范 base64 PNG data URL。面板绘制这些宿主应用图标，文件图形使用自绘的 Tier C 徽标或隐藏；它不伪造按扩展名的真实文件图标。`GET /icon` 与 `GET /fileicon` 在这些平台直接返回 **204 `cache-control: no-store`**，不读路径、不启动 PowerShell。没有可用宿主服务时，原生动作与图标均不可用（`desktop.available: false`、`backend: "none"`），显示能力提示而不是模拟桌面。

### 排序菜单

菜单用 `position: absolute` 定位在面板内部（不是 fixed），并按面板实际尺寸做水平收窄、
垂直翻转与滚动，所以窄侧栏里不会再被裁掉；两个分区各自绑定自己的 target，
「创建 / 修改」的排序不会再弹出「使用过」的菜单。


### 刷新不打断阅读

早期版本每次轮询都先把状态置成 `loading`，渲染函数随之 early-return，于是**预览弹窗和列表被卸载**，
`<pre>` 重新挂载后滚动位置回到顶部——看起来就是「自动刷新影响了预览」。现在三层保证：

1. 轮询一律 `silent`：拿到新数据才替换 `payload`，中间不出现加载态；
2. 预览打开期间**完全不轮询**（`previewRef`）；关闭时补一次静默刷新，所以不会漏更新；
3. 预览弹窗由 `renderModal()` 在数据分支**之外**渲染，即使真的进了 `loading`/`error` 分支也不会被卸载。

实测：预览打开后滚动到 260 px，等 10 秒（本该触发轮询）→ 同一 DOM 节点、`scrollTop` 仍是 260、0 次加载态闪烁、
0 次请求；关闭预览 → 恰好 1 次静默刷新。列表滚动位置在轮询中同样保持不变。

### 路由

| 路径 | 返回 |
|---|---|
| `GET /doc-ledger/api/all?scope=current&session=<id>` | 只回这个会话：`{ ok, data: { generatedAt, rev, channelRev, statRev, warnings[], currentSessionId, sessions[], partial, totalSessions, truncated, maxSessions } }`；契约 v1.1 的 `warnings[{sessionId,reason}]` 记录真实回放失败，`statRev` 只反映行尾文件大小，与 `rev` 解耦 |
| `GET /doc-ledger/api/all?scope=all[&limit=120]` | 全部会话（默认 40 条）；`limit` 提高条数上限（≤300），`force=1` 绕过 9 秒快照缓存（TTL + 数据版本），`timing=1` 附带分段耗时 |
| `GET /doc-ledger/api/file?path=[&offset=&limit=]` | `{ ok, data:{ text, bytes, shown, truncated, nextOffset?, lines, encoding, replacements, mtime } }`；缺参数 400，不在台账里 403，UNC / 网络路径 400 `UNVERIFIED_PATH`，文件不存在 404，读取失败 500；每段最多 200 KB，仍有内容时置 `truncated` 并给 `nextOffset`（最后一省略），每段都重新过台账白名单 / literal 行排除 / `isLocalPath`；有 `ETag`，未改动时回 304 |
| `GET /doc-ledger/api/openwith?path=` | `{ ok, data: { ext, apps, default } }`；先校验台账 allowlist 与真实目标。Windows 保留旧程序条目；POSIX 把宿主 `desktopFiles.applications({ path })` 适配为 `{id, exe, label, isDefault, icon?}`（有合法宿主 PNG 时才带 `icon`），不走 Windows 图标提取；不在台账里 403 |
| `POST /doc-ledger/api/open?mode=open\|reveal\|choose&path=[&app=]` | Windows：旧启动 / 定位后端，`app` 必须在该扩展名枚举结果里。POSIX：授权后委托宿主 `desktopFiles.open`；`choose` 能力为 false，校验目标后返回 **501** `UNSUPPORTED_CAPABILITY`；服务缺失或不可用返回 **503** `DESKTOP_UNAVAILABLE`；只有宿主 `{opened:true}` 才是 HTTP 200 成功，否则 **502** `DESKTOP_ACTION_FAILED` 或用户取消 **499** `DESKTOP_CANCELLED`。`app` 必须是刚为该真实目标枚举出的应用（否则 400 `APPLICATION_NOT_LISTED`）。GET 一律 405，不在台账里 403 |
| `GET /doc-ledger/icon?path=<exe>` | Windows：该程序的真实 32×32 PNG 图标（缓存在 `$DSH_HOME/doc-ledger-icons/`，未设置时为 `~/.dsh/...`，只接受枚举过的程序）。macOS/Linux：恒 **204 `no-store`**，不读 `path`、不启动任何进程 |
| `GET /doc-ledger/fileicon?ext=<ext>` | Windows：台账中出现过的扩展名的真实 shell 关联图标；缺/非法 `ext` 为 400，提取失败为 404。macOS/Linux：恒 **204 `no-store`**，不读路径或扩展名，不声称提供按扩展名的真实文件图标 |
| `GET /doc-ledger/api/config` | `{ ok, data: { debug, maxSessions, replayConcurrency, snapshotTtlMs, observed:{host,hasOrigin,origin,hasReferer,referer,secFetchSite,hasAuthCookie}, plugin:{version,hostBuild}, runtime:{platform,dialect,node,electron}, compatibility:{dsh,os}, host:{verdict,surfaces,admission}, routeAuth, routeAdaptation, desktop, configContract, capabilities:{sessionQuery,webServer,logger,desktopFiles}, degraded[] } }`；都是宿主 `{ ok, data }` 里的 `data`。`runtime.dialect` 为 `win32` / `darwin` / `linux`；`capabilities.desktopFiles` 只表示可选服务方法存在，原生动作是否可用看 `desktop.available`、`desktop.actions`、`desktop.icons`。macOS/Linux 的 `desktop.actions.choose` 恒 false、`desktop.icons.file` 为 `none`，应用图标为 `host` 或 `none`。`degraded` 的 `{code,detail}` 仅说明支持平台内缺少可选能力，不是未知平台降级承诺。`observed` 是这条请求真正带来的头（无请求构造载荷时为 `null`）；`configContract` 三态为 `schemastery+standard` / `standard` / `none`。宿主版本号没有 API 可取，所以不谎报版本检查 |

所有路由先过同源校验（见「安全模型」），跨站请求直接 403。

调试口 `/api/_debug`、`/api/_clientlog` 已删除；`/api/_clienterror` 只在配置 `debug: true` 时落盘，
且日志超过 1 MB 会轮转成 `.1`。

数据由 `ctx.sessionQuery` 提供：`listSessions()` 排序、`readSession(id)` 回放、`readTitleSnapshots(ids)` 取标题。没有 `sessionQuery` 的 profile 会返回空数据并在响应里带 `warning`。

### 请求与缓存（性能）

实测（34 个会话 / 1105 个文件，本机真实数据）原本每次 `/api/all` 要 **1.4–5.4 s / 613 KB**，打开面板和轮询都付这个钱。现在：

| 手段 | 效果 |
|---|---|
| `?scope=current&session=` 只算该会话 | 613 KB → 19 KB，1.7 s → 15 ms |
| `slimFile()` 去掉客户端不读的字段（`uses` 占 30%） | 全量 613 KB → 355 KB |
| gzip（`accept-encoding` 时） | 19 KB → 2 KB；全量 31 KB |
| 9 秒快照缓存（TTL + 数据版本；刷新带 `force=1`） | 覆盖一个 8 s 静默轮询周期，但真实重放 / 改标题会立刻让缓存失效；重复请求 ≈ 0 成本（实测全量重建 289 ms → 命中 15 ms） |
| 标题缓存：落盘 + 滑动 TTL + 后台单飞刷新 | 全量快照里 1264 ms 的 `readTitleSnapshots` 降到 **1 ms**（缓存文件 `$DSH_HOME/doc-ledger-titles.json`，未设置时为 `~/.dsh/...`） |
| **日志 `size+mtime` 指纹**做失效判据（`$DSH_HOME/sessions/<项目>/<id>/session.v4.jsonl.zstd`，未设置时为 `~/.dsh/...`） | 关掉的会话日志不会再变，**缓存永久有效**：空闲 5 分钟后第一次全量 8363 ms → **17 ms**（只重放真的变了的会话）；扫描 50 个日志的代价 2.46 ms |
| **每个会话的台账落盘**（`$DSH_HOME` 下按方言隔离：Windows `doc-ledger-ledgers.json.gz`、macOS `doc-ledger-ledgers-darwin.json.gz`、Linux `doc-ledger-ledgers-linux.json.gz`；历史样本 43 KB / 43 会话，按指纹复用） | 进程重启后第一次全量 **8.3 s（全重放）/ 5.4 s（磁盘快照）→ 0.9 s**，而且拿到的是**当前**数据；旧的「磁盘快照先给旧数据」整条路径已删除（33 KB 快照文件不再生成） |
| 台账写入去重 | 没有重放过任何会话就不重写 43 KB 文件（gzip 4.6 ms + 写盘） |
| `rev` 指纹 + 客户端跳过 | 轮询拿到同一个 `rev` 就**不 setState**：实测 17 秒内 2 次请求、**0 次 DOM 变更**（旧版每 8 秒重渲染 900+ 行） |
| 输入草稿放进 `SearchBox` 内部 | 敲一个键的同步开销 25–32 ms → **0.5–1.1 ms**，列表只在停止输入 150 ms 后重排一次（约 12 ms / 951 行） |
| `React.memo` 行 + 卡片 + 稳定回调（`useHandlers`） | 排序、折叠、拆分只重渲染真正变化的子树 |
| **「全部展开」按 8 张一批分任务**（`setTimeout(0)`，不是 rAF） | 40 个会话一次展开：**2 个 85 ms 长任务（共 170 ms 阻塞）→ 5 个短任务、总计 78 ms、无 >50 ms 任务**，首批 16 张在 10–30 ms 内出现；「全部折叠」仍然是一次同步更新（行消失，本来就只有几毫秒）；展开过程中按钮同时变成「全部折叠」，点一下就中断 |
| 图标批量提取：一次 PowerShell 处理 N 个程序 | 6 个图标 1288 ms → **255 ms**（少 80%）；图标目录 30 天自动清理，内存缓存上限 300 条 LRU |
| 预览 / 图标带 `ETag` + `cache-control: no-cache` | 带 `If-None-Match` 的请求回 **304**（几百字节头，不重传正文）；图标换程序后不会因浏览器缓存而变旧 |
| Windows `openwith` 结果落盘（`$DSH_HOME/doc-ledger-openwith.json`，按扩展名，10 分钟 TTL；POSIX 使用宿主 `desktopFiles.applications`） | 重启后第一次右键 **184 ms → 70 ms**，第二次 9 ms |
| 客户端「滚动窗口」挂载卡片行 | 43 张卡全展开：首帧 204 ms → **79 ms**，DOM 8356 → **4172** 个节点；整卡收起时只有 194 个节点 |
| `reg.exe` / PowerShell 改 `execFile` + 单飞 + 图标预取 | 宿主不再被同步子进程冻住（原来开一次菜单 ≈ 0.8 s 全阻塞） |

冷启动后第一次全量请求只重放**指纹变了**的会话（通常就是正在用的这个），本机实测 0.9 s；
之后都在 15–300 ms 级。`exists` 不再烘进台账缓存：它在生成响应时按文件 `stat`（统一 20 s TTL，
20 µs/文件，容量满时按批 LRU 淘汰而不是整表清空），所以「已删除」标记反映磁盘现状（实测
1008 / 122）。「整表同时过期 → 一次 2 051 次同步 stat」的尖峰**仍存在**：逐路径抖动 TTL 经实测
无法在真实 16 s 折叠节奏下压低该峰值，反而增加总 stat 次数，故已回退（见 fix-log）。0.7.0 补齐了
失效判据的一处不一致：`force=1` 现在**同时清空这层 stat 缓存**，所以右键「重新检查存在状态」
不会再拿到旧的 stat 结果。

## 踩过的坑

### 把「宿主自带的东西」当成「可注入的服务」

cordis 里 `ctx.logger` 和 `ctx.get("logger")` 是**两件不同的事**：`logger` 是 `Context` 构造函数里直接赋的
自有属性（`this.logger = new LoggerService(self)`），不是通过 `ctx.provide()` 注册的 service，所以
`ctx.get("logger")` 永远返回 `undefined`。插件的能力探测用了后者，于是**健康的桌面版一直被报成**
「The host has no logger service: warnings are dropped instead of being written to the log」。

教训：`ctx.get(name)` 只查 provided-service 存储；宿主内置的（logger / reflect / registry / events）
要直接按属性读。判断一个可调用服务是否存在时，别只看 `!== undefined`，要检查它有没有要用的方法。

### 一个死 UNC 路径能把整个宿主冻 20 秒

台账里出现了一行 `\\server\share\x.md` —— 它是从某个会话正文里用「literal」启发式**猜**出来的路径，
机器上根本没有这台服务器。旧实现给每一行都同步 `statSync` 求大小与存在性，而这个路径的 SMB 解析
会阻塞**整整 20 049 ms**（实测）。Node 是单线程，所以宿主的事件循环一起冻住：面板自己的 HTTP 服务也停摆，
「加载全部会话」看起来像卡死，`/api/config` 在重放期间也要 2 秒以上。

**修法**：只对盘符绝对路径（`C:\…` / `D:/…`）做同步 stat；UNC、相对路径、URL 形状一律给
`exists: null`（未知），既不阻塞也不谎报「已删除」。实测：默认页冷重放 **20.9 s → 0.9 s**，
limit=300 全量 **20.3 s → 0.3 s**。教训是「同步 IO 的耗时不能按本地磁盘假设」——一个猜出来的路径就够拖垮全进程。

每条按**现象 → 根因 → 修法**写；长篇复现步骤留在正文对应小节，这里用链接指过去。

### 宿主 API 契约

- **`listSessions()` 返回嵌套记录，不是扁平对象。** 现象：读 `record.id` / `record.cwd` 拿到 `undefined`。
  根因：形状是 `{ header: { id, createdAt, cwd, agentPreset }, live, persisted }`。修法：一律经 `header` 读。
- **实时会话可能根本没有 header 事件。** 现象：相对路径拼不出来，`/api/file` 回 ENOENT。
  根因：header 事件被折叠进 `data`，且可能不在事件流里。修法：`buildLedger` 接受 `options.header`，
  由调用方从会话列表播种。
- **`readTitleSnapshots()` 的值有两种形态。** 现象：标题渲染成 `[object Object]`。
  根因：返回 `[{ status, value: { session, title } }]`，而 `title` 可能是字符串也可能是快照对象。修法：两种都认。
- **桌面版用 `dsh-app://app/` 私有协议加载前端**（不是 `file://`）。2026-11-23 真机实测：renderer 命令行带 `--standard-schemes=dsh-app`，宿主把 `/doc-ledger/*` 交给 `protocol.handle("dsh-app")` 的 `forwardWebRequest`，用主进程 Node `fetch` 转发到回环端口，转发时**剥离 `host`/`origin`/`cookie`/`sec-fetch-site`、注入 `dsh-auth-token`**。所以桌面版请求在插件看来就是「非浏览器客户端」，而 `referer` 是唯一没被剥离的头。
  根因：桌面壳不提供那些路由。修法：客户端 bundle 靠刷新后由 boot 清单注入，要在页面里验证，不要靠 HTTP。

### 运行时与平台

- **`windowsHide: true` 会把刚启动的窗口藏起来（重要）。**

  「在资源管理器中显示」和「用默认程序打开」都曾经看起来「点了没反应」，根因是同一个：

  ```js
  spawn(explorer, ["/select,", path], { windowsHide: true })   // ← 致命的一行
  ```

  `windowsHide: true` 在 Windows 上会设置 `STARTUPINFO.wShowWindow = SW_HIDE`，
  于是 **explorer.exe 把新窗口创建成隐藏的**，GUI 程序（VS Code、IDEA 等）也一样。
  进程正常启动、退出码正常、API 返回 200，但屏幕上什么都没有。

  验证方法（窗口是否真的可见，不是数窗口数量）：

  ```powershell
  # 统计 CabinetWClass 顶层窗口里可见/隐藏的数量
  [W]::EnumWindows(...) + [W]::IsWindowVisible($h)
  ```

  修复前：`visible=2 hidden=15`；把 `windowsHide` 去掉后每点一次 reveal，
  `visible` 加一、`hidden` 不变。

  **结论：凡是用户应该看得见的启动，都不能传 `windowsHide`。**
  只有那段用 PowerShell 把资源管理器提到前台的辅助进程仍然隐藏（否则会闪一个黑框）。

  顺带说明：`explorer.exe /select,<path>` 每次都会**新开一个窗口**，不会复用已有窗口。

- **`ELECTRON_RUN_AS_NODE` 会被 GUI 程序继承（更隐蔽）。**

  修好 `windowsHide` 之后还剩一个只在「关掉程序再点一次」时出现的怪现象：
  第一次点 VS Code 能弹出窗口，关掉后再点就毫无反应。

  根因是宿主自己就是 Electron，它的进程环境里带着：

  ```
  ELECTRON_RUN_AS_NODE=1
  ```

  被 `spawn` 继承后，**任何 Electron 应用（VS Code、Cursor……）都会以纯 Node 模式启动**：
  `Code.exe 某文档.md` 被当成 `node 某文档.md` 去执行，78 毫秒后报
  `SyntaxError: Invalid or unexpected token` 退出，窗口永远不会出现。同时它也不写
  `%APPDATA%\Code\logs`，所以从外部看就是「点了没反应」。

  复现（宿主环境里直接跑）：

  ```text
  Code.exe file.md → stderr: file.md:1  SyntaxError: Invalid or unexpected token → exit 1
  ```

  修复：启动 GUI 程序时传一份剥掉 Electron 开关的环境：

  ```js
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (/^ELECTRON_/i.test(key)) continue;
    env[key] = value;
  }
  spawn(command, args, { detached: true, stdio: "ignore", windowsHide: false, env });
  ```

  验证：同一个 exe、同一个文件，去掉该变量后窗口标题立刻变成
  `file.md - Visual Studio Code`；关掉再点，第二次、第三次都能正常拉起。

  > 注意：IntelliJ IDEA 这类原生程序不受该变量影响；它已经在运行时，新的
  > `idea64.exe` 会把文件转交给已有实例然后退出（窗口标题会变成该文件），
  > 这是 JetBrains 的正常单实例行为，不是启动失败。


### 前端渲染

- **`maxHeight` 的 flex 列会挤压小行。** 现象：预览弹窗里 11px 的信息行 / 提示行被压到 12px、字被裁掉一半，
  看起来像被正文盖住。根因：高度缺口会分摊给**所有**子项，小行跟着缩，而该吸收收缩的正文没吸满。
  修法：非正文行 `flex: 0 0 auto` + 显式 `lineHeight`，正文 `flex: 1 1 auto; minHeight: 0`。
  实测 520×320 下信息行 / 提示行 / 脚注仍是 27 / 27 / 29 px，无裁切。
- **非合成页里 `requestAnimationFrame` 被节流到 ~1 秒**（实测 594/1000/1000 ms）。现象：分片展开看起来是卡住的。
  修法：分片用 `setTimeout(…, 0)`；用 rAF 会让「全部展开」显得坏掉。
- **roving 索引只能数真正渲染出来的行。** 现象：折叠第一个分区后整张卡没有可 Tab 的行，方向键跳到错误的行。
  根因：索引在所有分区上编号，而折叠分区根本不建 DOM。修法：只给已渲染且展开的行编号。
- **排序菜单直接显示了裸 key（0.7.0 由无头回归发现）。** 现象：菜单项写着 `sort.lastUsed` / `sort.path`。
  根因：`USED_KEYS` 表里存的是 i18n key，分区标题用 `labelOf()` 翻译过，菜单项却把 `key.label` 原样传了进去；
  纯函数断言只证明表是对的，看不到渲染点漏了 `t()`。修法：菜单项也走 `t()`，并把「无裸 key」加入
  `npm run check:ui` 的双语断言。

### 缓存、测试与其它

- **轮询 live 会话曾经会重放整个日志。** 现象：忙的会话每 8 秒一次 CPU 尖峰。
  根因：每流一个 token 都会改 `size:mtime` 指纹，精确 stamp 缓存永不命中。修法：静默轮询加 15 秒重放下限
  （`force=1` 与 `timing=1` 仍全量重放）。实测 290 KB 日志：真实重放 `replay` 26–42 ms、wall 51–67 ms ——
  性能分析里那个 ~1 s 是 32 个会话冷启动重放，不是单次轮询。
- **过时的断言会掩盖真实的行为变化。** 现象：测试通过了，但它描述的行为已经不是代码的行为。
  根因：i18n 改造后 `categoryLabel("unknown")` 返回本地化的「其他」而不是回显原始分类，旧断言仍因错误原因通过。
  修法：让断言写成新的契约。
- **字典不能在求值期就被固化。** 现象：切换语言后分类名和排序标签仍是中文。
  根因：`CATEGORY_LABEL` 和排序键表在工厂求值时就建好了，早于 `apply()` 安装翻译器。
  修法：这些表存 key，渲染时经 `t()` 解析。
- **文档校验只查「两版互相对齐」，不查「文档对齐代码」（0.7.0 补）。** 现象：0.6.1 号称纯文档修正，
  但 `SECURITY.md` 还写着修复 rebinding **之前**的「三条防线 / 14 项断言」，README 还写着「三套 Node」。
  根因：`readme-check` 的断言全是中英两版之间的结构对齐，没有一条读代码 / 配置。修法：新增
  `tools/docs-consistency-check.mjs`，把断言总数、i18n key 数、CI 矩阵、防线数、版本 / os / 主题数
  全部从单一真源派生后比对；数字改一处漏一处，`npm test` 会直接失败。

## 已验证 / 未验证

**当前 0.9.3 门禁证据（2026-12-18）：** Windows 本机（Node v24.22.1，DSH `0.3.0-rc.3`）`npm test` 跑全二十二支脚本：共声明 **441 项**，其中本机实际通过 **440 项**，另有 **1 项原生 POSIX 契约在 `route-platform-check` 显式跳过**，不能算作已执行或通过；该脚本实际输出 `ok - 11 route platform checks (10 executed, 1 skipped on this host)`。当前各支数字含 client-core 120、report 10、docs-consistency 20、release-notes 53，i18n 为 425 keys / 369 referenced。GitHub Actions run `50218247700`（commit `a8b7bd0`）的 Windows 两腿（Node 22/24）通过并保留必需浏览器门禁；同轮 Linux x64（`ubuntu-latest`，x86_64）、Linux arm64（`ubuntu-24.04-arm`，aarch64）与 macOS Apple Silicon（`macos-15`，arm64）job 完整执行全部 11 项 route-platform checks，包括原生 POSIX 的 symlink + `..`、allowlist 与 `realpath` 回归（`ok - 11 route platform checks`），8/8 job 全部通过。Linux arm64 因无 Chrome/Edge 报告显式无头 UI 跳过；Linux x64 与 macOS arm64 运行 23 条无头 UI 契约。这些 job 只跑纯 Node、不安装真实 DSH 宿主，因此真实安装态 macOS/Linux 桌面宿主/Finder/TCC、默认 APFS 真卷等价、SSH 隧道端到端与旧 DSH 0.2.x 宿主仍未验证。

以下为较早的本机测量（Windows，DSH `0.3.0-rc.1` 等当时环境）：

- 引擎在 22 个 `standard` 预设的历史会话上跑通，最大单会话 3897 事件 / 63 个文件 / 241 ms；
- host 半侧路由：`/api/all`（两种 scope、force、timing）、`/icon`、`/api/file` 的 400/404、404 分支；
- client 半侧的模块契约用假 `require` + 假 `ctx` 跑通：字典、tab 类型、两个 slot、快捷键都注册成功；
- 客户端 bundle 用真实数据在本地 harness 里挂载验证：预览弹窗的分裂按钮、下拉程序列表、右键菜单显示真实程序图标；
- 交互回归：排序按钮二次点击收起、拆分/合并、Esc 关闭预览、Ctrl+K 聚焦、行键盘操作、导出复制（CSV 11 200 字符）、
  首选项刷新后保留、搜索无结果提示、全部会话 42 张卡片（`limit=300` 时）；
- 本轮性能 / 可访问性回归（全部在本机真实数据上量过）：
  - 日志指纹生效：空闲 >5 分钟后全量 8363 ms → 17 ms；重启后首次全量 908 ms（旧版 5.4 s 快照 / 8.3 s 全重放）；
  - 台账落盘 43 KB，未重放时不重写（观察文件 mtime 不变）；旧的 `doc-ledger-snapshot.json.gz` 不再更新；
  - 轮询 17 秒：2 次请求、0 次 DOM 变更；搜索输入同步开销 0.5–1.1 ms（25–32 ms）；
  - 类型 chip 过滤 61 行 → 7 行并还原；搜索高亮 52 处 `<mark>`；「显示更多」37 → 27 行（+10）；
  - 「已删除」chip 123 行 / 23 个会话，摘要显示「筛选后 123 个文件 / 23 个会话」，「清除筛选」一次复位；
  - 「全部展开 / 全部折叠」1320 行 ⇄ 43 行，首帧 79 ms、4172 个节点（全量渲染要 8356 个）；
  - 删掉一个被记录的文件后（20 s 的 `exists` 缓存过期）`rev` 变化、静默轮询把「已删除」标出来；
  - 带 `If-None-Match` 的第二次预览回 304（curl 实测）；`openwith` 重启后 70 ms（旧版 184 ms）、第二次 9 ms；
  - 「加载更早的会话」34 → 42 张卡片、上限写入 `localStorage`；
  - 「已删除」标记 113 个文件命中（`exists=false`），行变暗 + 提示；
  - 键盘：Tab 到 chip、菜单首项自动聚焦、↑/↓ 移动、Esc 关闭且焦点回到 chip；弹窗 Tab 循环、Esc 关闭后焦点回到原行；
  - 图标批量提取 6 个 1288 ms → 255 ms；图标目录按 30 天清理（造了一个 40 天前的文件验证被删）；
  - 安全回归（直接打宿主端口，不经浏览器）：同源 `/api/all` 200；`Sec-Fetch-Site: cross-site`、
    外部 `Origin`、`Origin: null` 全部 403；不在台账里的 `C:\Windows\win.ini` 对 `/api/file` /
    `/api/open` / `/api/openwith` 都是 403；`/api/open` GET → 405、POST 到已删除的台账文件 → 404
    （说明过了同源与白名单、只差文件本身）；浏览器里的 `POST` 启动链路与提示语（「已在资源管理器中定位」）
    用 fetch 拦截确认请求方法为 `POST`。
  - 会话右键菜单（harness 里假的 `uiWorkspace.openSession`）：菜单项依次是
    `复制会话名称 / 复制会话 ID / 跳转到这个会话`；复制落到剪贴板的是 `修复缓存穿透告警` 和 `session-e5f6`；
    点跳转 → `openSession("session-c3d4")` 恰好 1 次、toast「已切换到「修复缓存穿透告警」」；
    把 `uiWorkspace` 换成没有 `openSession` 的对象后，菜单只剩两条复制项、跳转项消失、调用 0 次。
  - 宿主导航对接（harness 里用假的 `ctx.sidebarRight` 断言，不依赖真实窗口）：
    点行 → `openResource` 恰好 1 次且地址是 `dsh-resource://file/session/session-demo/C:/work/demo-workspace/docs/2026-11-06-%E8%AE%A2...md`、
    弹窗不打开；`Shift+回车` → 弹窗打开、`openResource` 0 次；弹窗里的「侧边栏」→ 1 次调用且弹窗关闭；
    已删除的行 → 弹窗（`文件已不存在：…`）、0 次调用、菜单里没有「在侧边栏预览」；
    `openResource` 缺席时（模拟旧版 DSH）→ 弹窗、0 次调用、按钮里没有「侧边栏」。

0.7.0 / 0.8.0 新增的自动化验证（不依赖真机）：

- **无头 UI 回归**（`npm run check:ui`，23 条）：类型选择器（token / 弹层钻取 / 清除入口）无隐形筛选、主题只剩两项且切换不丢行、
  能力缺席时降级提示可见且预览回落弹窗、**冷启动服务晚到时不误报降级且仍走宿主预览**、排序菜单 6 项与拆分视图、点行恰好 1 次 `openResource` /
  Shift+回车只开弹窗、英文无裸 key、每张卡只有一个行 Tab 停靠点、数据通道标记、
  语法示例点击后回填搜索框且点 × 仍清空、全部会话提示可见且 scope 跨挂载记忆、
  操作记录抽屉的两种作用域、收藏 → 标记 → chip → 条件条闭环；CI 里是硬门禁（advisory 观察期已结束）。
- **操作记录路由回归**（`tools/file-uses-check.mjs`，16 项）：真实 handler + 真实 HTTP server，
  钉住会话归属校验、跨会话聚合顺序、逐次字段白名单、ETag 304 与冷进程 404。
- **文档一致性**（`tools/docs-consistency-check.mjs`）：断言总数由实际运行各支脚本派生，README 的
  逐支拆分数必须与之逐项相等；i18n key 数、CI 矩阵、防线数、主题数同理。
- **路由头缺失 / 畸形矩阵**（`route-check` 61 项）：只带 Host、`same-site`、`none`、Origin 端口不一致、
  外部 Referer、畸形 Origin、`Origin: null` 各自的行为被显式钉住。
- **静态报告时间轴 / 操作明细**：`report.mjs` 的每一行可展开逐次操作，`--uses` 导出 JSON（`report-check` 覆盖）。
- **force=1 清 stat 缓存**：右键「重新检查存在状态」立即反映磁盘现状。

未验证（0.9.3 发布门禁，逐项清单见 [`docs/acceptance-0.9.3.md`](https://github.com/LuoShanHui/dsh-doc-ledger/blob/main/docs/acceptance-0.9.3.md)）：

- 真实 Cordis 运行时下的 slot props 与 iframe 挂载（无头回归用的是假 ctx + 真 `client.js`）；
- 桌面版面板 UI 的加载：**链路本身已验证**（页面是 `dsh-app://app/`，宿主把 `/doc-ledger/*` 转发到回环端口，
  插件对该私有协议精确放行——见 `docs/file-origin-sample.md`），但 renderer 刷新后加载新 `client.js` 的
  一次真机目视还没做；
- Linux / macOS 真机原生集成（0.9.1 时启动与图标代码只支持 Windows；0.9.2 跨平台工作仍缺真机验收，不宣称原生能力等价）；
- 超大台账（单会话上万文件）。

## PTC 预设会话怎么记

PTC 会话的日志里没有逐个 `read`/`write` 的 `tool/call`，只有一段段 `run_code` 程序文本，所以台账靠三条通道：

1. **`tool/ptc-dispatch` 事件**（首选，精确）：运行时把程序里每次 `tools.xxx` 调用的真实参数都记下来了，带 `isError`。命中就读参数里的 `file_path`，失败的回滚掉。
2. **程序文本里的工具调用**：扫 `tools.read({file_path: "..."})` 这类字面量调用。
3. **程序文本里的绝对路径字面量**（兜底，近似）：扫 `"C:\\a\\b\\X.java"` 这类字符串，按上下文（`writeFileSync` 之类）判读/写，并把 `.dsh` 这种点目录排除掉。
   只对**真的被打开**的路径记账：交给 `stat`/`exists`/`readdir` 的是容器（目录、`app.asar` 这类包），
   `"dir/" + name` 是目录前缀，两者都不再变成「文档」——之前它们会以打不开的文件夹形式进台账。

三条都有 `via` 标记（`dispatch` / `code` / `literal`）。同一个文件如果后续被 `dispatch` 精确记录，早先的启发式记录会被替换掉，不重复计数。
另外两条计数规则：同一次 fs 调用只记一次（扫描器曾经把它记两遍），程序抛错时按调用 id 把它产生的行全部回滚。

文本扫描这一层有两处曾经读错、现已修好（`tools/ledger-scan-check.mjs` 是它们的回归用例）：

1. **路径先绑到变量，再交给写调用**——最常见的新建写法：
   ```js
   const target = "src/main/java/com/example/demo/OrderDraft.java";
   fs.writeFileSync(target, content, "utf8");
   ```
   旧扫描只认 `fs.writeFileSync("字面量")` 和「绝对路径字面量」，于是这个文件只被后来的 `read` 记了一笔，
   台账里就成了「只用过、没创建」。现在会收集 `const/let/var x = "…"` 的路径绑定，
   再把 `fs.writeFileSync(x)`、`fs.readFile(x)`、`tools.read/edit({ file_path: x })` 里的变量解析成真实路径。
2. **参数窗口越界**——旧扫描从调用处往后切 800 字符找 `file_path:`，会命中**下一个**调用的参数。
   实测把 `tools.grep({ path: "." })` 的 `"."` 算到了上一个 `tools.edit` 头上，
   于是仓库根目录变成了一个「文档」。现在按括号配对截取每个调用自己的参数区间。

另外，「创建」的判定也修了：以前要求这个文件**从头到尾没被读过**才算创建，所以「写完再读回来核对」
这种再正常不过的流程会让新文件掉进「修改」。现在的规则是**第一次接触**决定：

- 第一次接触是整文件写入（`write` / `fs.writeFileSync`）且此前没读过 → `inferred`（创建）；
- 第一次接触是 `edit`（改不存在的文件没有意义）或先读过再写 → `null`（修改）；
- 有 `deliverables/presented` → `confirmed`（创建）。

**现在能记到的**：shell 重定向里能直接读出的目标，以及 `Set-Content` / `Add-Content` / `Out-File` /
`Export-Csv` / `Tee-Object` 等常见 PowerShell 写入参数。

**仍然记不到的**：目标藏在 shell 变量、命令替换里，或由 `unzip` / `Expand-Archive` 之类批量展开产生，
以及完全不经过路径参数的读写。这条是运行时边界，除非 PTC 运行时把 fs 也代理出来。

## 当前会话怎么定位

面板用 slot 的标准 prop `sessionId`（slot 组件的 props 里直接就有），以 `?session=` 传给宿主；宿主把它回显到 `currentSessionId` 并且**即使这个会话还没有任何文档也会保留它**，面板会显式显示「本会话还没有文档记录」，而不是偷偷换成别的会话。

## 文件

```
index.js             host 插件：路由、快照与缓存、注册表枚举、图标抽取
client.js            客户端插件：Sidebar tab（由 src/client/*.js 拼接生成，勿直接编辑）
src/client/*.js      客户端源码分片（24 个，按职责切分；改这里再 npm run build:client）
lib/ledger.js        引擎：事件折叠 -> 文件台账（纯函数，无依赖）
lib/runtime-config.js 配置 schema、默认值 / 钳制与包元数据
lib/request-security.js 回环 Host、Origin / Referer 与宿主私有协议判定
lib/path-policy.js   本地路径、查询参数、扩展名与摘要指纹的纯函数
lib/origin-sample.js 桌面链路请求头采样（有界、去重、可测试）
lib/ui.js            仅静态报告用：把数据拼成自包含 HTML
lib/ui.css           仅静态报告用
lib/ui.client.js     仅静态报告用：浏览器端清单/排序/搜索
lib/preview-text.js  预览解码：BOM / UTF-8 / 按行 GB18030 回退（纯函数，无依赖）
lib/session-log.js   宿主落盘日志格式的唯一绑定（zstd 多帧、projcache 元数据、会话目录遍历）；
                     由 tools/report.mjs 与 O11 对拍断言共用
tools/build-client.mjs      确定性拼接 src/client/*.js -> client.js（--check 校验产物未漂移）
tools/pack-smoke.mjs        从真实 npm tarball 安装到临时消费者，核对运行时 / 报告内容与产物字节
tools/i18n-check.mjs        i18n 完整性回归：键集合 / 引用 / 占位符 / 复数覆盖
tools/i18n-extract.mjs      抽取残留的硬编码中文串，生成 docs/i18n-strings.md
tools/report.mjs     静态报告生成器（复用同一引擎）
tools/ledger-scan-check.mjs    引擎回归：22 项（16 个 PTC 场景 + file:// URI 解析 + 按平台方言的路径同一性 + shell 写入）
tools/preview-decode-check.mjs 解码回归：13 个编码场景（含 latin1 误判与半个 UTF-8 尾部的鬼影汉字）
tools/harness/                  UI 验证工具：真 client.js + 假 ctx + 合成台账（npm run harness）
tools/route-check.mjs          宿主路由与安全回归：61 项（回环 Host、rebinding 矩阵、请求头缺失 / 畸形矩阵、同源 403、台账白名单先于 stat、POST-only、400/404/405、/api/config 事实）
tools/path-dialect-check.mjs    路径方言回归：12 项（win32/darwin/linux 解析、本机 file://、路径身份、allowlist/cache 隔离、DSH_HOME）
tools/route-platform-check.mjs  路由平台契约回归：11 项（Windows 本机执行 10 项，另有 1 项原生 POSIX 跳过）（runtime 能力、desktopFiles 降级、origin/loopback 与按平台门控的 HTTP 形状）
tools/file-uses-check.mjs      操作记录路由回归：16 项（会话归属校验、跨会话聚合、逐次字段白名单、ETag 304、非常驻会话 404、预览白名单的 literal 边界）
tools/cache-check.mjs          缓存决策 + 引擎指纹 + 分页保护 + 失效依赖图（O05）+ rev / channelRev 拆分 + 网络路径 stat 守卫：20 项
tools/perf-check.mjs           运行时性能不变量：stat TTL / LRU、快照 TTL + 数据版本、memo 依赖、并发与页大小钳制、会话列表复用、响应体单次编码、行载荷瘦身、切 tab 双快照不克隆：8 项
tools/verify.mjs                单一串行验证门禁（npm run verify）：把 check:ui / acceptance:auto 分到 8897 / 8898 两个 DOC_LEDGER_UI_PORT
tools/release-gate.mjs         显式发布状态门禁（npm run release:gate）：tag / npm / GitHub Release / npm README / 仓库 README 对账；--self-test 进入 npm test
tools/structure-check.mjs      结构预算：派生主文件行数、useState 数与 apply() 长度
tools/client-manifest.mjs    客户端分片清单：client.js 由哪些文件组成的唯一真源（构建、i18n 检查与漂移断言都读它）
tools/js-tokenizer.mjs        零依赖 JS 词法器：区分代码 / 字符串 / 模板串 / 正则 / 注释 —— 压缩等价证明的基础
tools/client-minify.mjs       客户端压缩器：只去注释与缩进，绝不合并行
tools/roadmap-check.mjs       路线图层门禁：方向数、证据锚点、三档齐备、「不做」段、当前态数字与任务集非空（14 项）
tools/compat-check.mjs        DSH 版本范围门禁：范围覆盖所有必须支持的版本、两处声明一致、活跃文档不再声明旧范围（6 项）
tools/client-minify-check.mjs 客户端压缩等价证明：产物与分片拼接的令牌流相同 ⇒ 压缩只改了注释与空白（5 项）
tools/client-core-check.mjs    客户端纯函数回归：120 项（分词 AND、排序、合并、缺失时间戳、格式化、高亮、复数、语言快照、分区决策、图标地址、资源地址、筛选状态、仅推断计数、新鲜度、有界 UI 内存、死代码守卫、跨平台客户端助手）
tools/theme-check.mjs          主题工厂回归：15 项（两套主题、已下线主题的彻底删除、key 集合一致、两两可区分、宿主 token、N1 / N3 / N4 与 color-mix 兜底）
tools/row-time-check.mjs       行时间回归：6 项（每行一个时间戳，按分区选择；文件大小后缀）
tools/readme-check.mjs         双语 README 一致性：小节、互链、锚点、图片存在性、语言前缀、npm files 覆盖
tools/acceptance-auto.mjs     发布门禁 A 层：跑四个门禁并打印可勾选的 PASS 表（npm run acceptance:auto）
tools/docs-consistency-check.mjs 文档 ↔ 代码一致性：断言总数、i18n key 数、CI 矩阵、防线数、版本 / os / 主题数全部从单一真源派生
tools/harness/headless-check.mjs 无头 UI 回归：23 条用户可见契约（含冷启动服务晚到、请求竞态、切 tab 恢复与响应式 / 辅助功能）
tools/release-notes-check.mjs  Release notes 一致性：英文孪生、结构、配图钉 tag
tools/registry-check.mjs       市场条目：图标路径真实存在、awesome 列表要位图
tools/report-check.mjs         静态报告生成 + 显式路径方言的载荷校验 + zstd 增量尾读 / engines 契约 + O11 对拍：10 项
```

**门禁总数**：441（`npm test` 二十二支检查的声明数之和；Windows 本机实际通过 440 项、另有 1 项原生 POSIX 跳过）

`npm test` 依次跑二十二支检查（引擎 22 + 解码 13 + 路由/安全 61 + 路径方言 12 + 路由平台契约 11 + 操作记录 16 + 缓存 20 + 性能 8 + 客户端纯函数 120 + 主题 15 + 行时间 6 + i18n 1 + 双语 README 一致性 11 + Release notes 一致性 53 + 市场条目 4 + 报告 10 + 发布门禁自测 9 + 结构预算 4 + 压缩等价证明 5 + 路线图体检 14 + 兼容性 6 + 文档一致性 20 = **441 项**，无外部依赖）。CI 使用真实 runner 标签配置四个 job：`ubuntu-latest`（Linux x64）、`windows-latest`（Windows x64）、`ubuntu-24.04-arm`（Linux arm64）与 `macos-15`（macOS Apple Silicon arm64），均为 **两套 Node（22 / 24）**。i18n 这一支是一整个用例，覆盖 425 个 key。
CI 还会执行 `npm run check:client`（提交产物与源码逐字节一致）和 `npm run check:ui`（无头 UI 回归，一次重试）：Windows job 通过 `DOC_LEDGER_REQUIRE_UI=1` 要求真实浏览器；POSIX job 在 Chromium 不可用时可以报告 harness 的显式跳过。GitHub Actions run `50218247700`（commit `a8b7bd0`）已通过全部 8 个 job；它运行纯 Node 套件、不安装 DSH 宿主，真实安装态宿主验收仍待完成。

`npm run verify` 是本地的**单一验证门禁**：严格按 `npm run check`（全量 `node --check` 语法扫描）→
`npm test` → `npm run check:client` → `npm run check:ui` → `npm run acceptance:auto` → `npm run check:docs`
串行执行，任何一步失败就停下、不跑后续。**必须串行**：
`check:ui` 占用 `127.0.0.1:8897`，而 `acceptance:auto` 内部还会 spawn 自己的无头回归，并行会撞出
`EADDRINUSE` 的假红；作为第二道防线，verify 通过 `DOC_LEDGER_UI_PORT` 给两者分配 8897 / 8898，
`acceptance:auto` 内部的无头回归也默认走 8898。详见 `tools/verify.mjs`。

面板本身的 UI 变更用 `npm run harness` 在浏览器里看：它会用真实的 `client.js` + 假 cordis 上下文 + 合成台账起一个本地页，
fixture 里故意放了「多词搜索只该命中一个文件」「已删除文件」「子代理会话」这些场景，用法见 `tools/harness/README.md`。

引擎不依赖任何 `@deepseek-ai/*` 包，host 与 client 都只用 Node 内置模块和 `ctx` 服务；客户端 bundle 是手写的，
**分片只是为了可读性与可测性**：宿主只加载一个 `factory` 闭包（`require` 仅注入 react），所以源码按固定顺序拼接成单个
`client.js`，不引入打包器。界面文案全部走 `t("key")`，字典与校验方式见 `docs/i18n.md`。
