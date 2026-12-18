# 安全说明

## 这个插件会做什么

`dsh-doc-ledger` 是 DSH 的本地插件：宿主半侧在**回环端口**上注册一组 `/doc-ledger/*` 路由
（读会话日志、读预览文件、读单个文件的逐次操作记录、启动本机程序、抽程序图标），客户端半侧在右侧 Sidebar 渲染一个面板。
它不联网、不上报、不写用户目录以外的文件（缓存为本机派生物；非空 `DSH_HOME` 时位于 `$DSH_HOME/doc-ledger-*`，否则沿用宿主目录下的旧路径）。

## 跨平台边界（0.9.2 发布候选 · Unreleased，历史 Windows 发行说明的补充）

> 0.9.2 发布候选把支持扩展到 Windows x64 Desktop、macOS Apple Silicon Desktop、Linux x64/arm64 Web/CLI；`package.json` 已升到 `0.9.2`，改动在分支 `feat/cross-platform-macos-linux`，尚未发布（tag / npm / GitHub Release 未执行）。GitHub Actions run `50218247700`（commit `a8b7bd0`）8/8 jobs 通过，真实 Linux x64/arm64 与 macOS arm64 runner 执行了原生 POSIX 分支；真实安装态宿主桌面/Finder/TCC/默认 APFS 真卷/SSH 端到端/旧 DSH 0.2.x 验收尚未运行。历史条目保留原文。

- **访问边界不变：** 只允许宿主回环与既有同源规则；Linux 只服务本机回环或用户自行建立并终结于回环的 SSH 隧道。新增平台不引入远程浏览器信任列表、`trusted-host`、代理转发或放宽 `Origin: null`。
- **原生动作不是任意命令执行：** macOS/Linux 仅当可选宿主服务 `desktopFiles` 存在且报告可用时，委托有界的打开、reveal、以指定已列举应用打开；应用 ID/图标来自宿主，不拼接 shell 命令、不读取注册表。服务缺失/拒绝/取消明确降级或报错，不切换到 Win32 fallback。`choose` 在非 Windows 不支持（501）；POSIX `/icon`、`/fileicon` 恒为 204 `no-store`，不触碰文件或 PowerShell。客户端菜单按运行时能力门控，原生调用仍由宿主侧服务校验，前端隐藏不是安全边界。
- **文件授权：** Windows 保留大小写不敏感身份；macOS 按默认大小写不敏感 APFS 的折叠与 Unicode 规范化等价处理（大小写敏感卷不在目标内）；Linux 区分大小写。仅当前台账允许列表中的已解析目标可读；POSIX 路径方言、`file://` 解码和词法 `..` 归一后仍须通过 `realpath` 授权，符号链接不可逃出允许列表。POSIX 授权必须使用内核解析语义（Node 的 `fs.realpathSync.native`）；JS `fs.realpathSync` 会先按词法折叠 `..`，与内核打开路径可能不同，不能作为授权依据。缓存 schema v6 按平台方言/身份隔离，不得复用旧身份派生数据；不新增远程端点，也不因扩展名把任意路径加入允许列表。
- **数据本地性：** 跨平台改造不改变既有不上报模型；静态报告仍是离线快照，可能包含本机绝对路径，分享前按原安全说明脱敏。


## 威胁模型

回环端口不等于安全：浏览器里任何网页都能向 `http://127.0.0.1:<port>/doc-ledger/api/...` 发请求。
所以宿主侧按顺序只认下面**四道防线**（与 README「安全模型」同一份清单）：

1. **Host 必须是回环字面量**（`127.0.0.1` / `localhost` / `[::1]`）。这是 DNS rebinding 的主防线：
   把 `Origin` 和请求自带的 `Host` 相比毫无意义，攻击页面把自己的域名解析到 `127.0.0.1` 后，
   两项都由它决定。修复前实测过 rebinding 页面用 `/api/file` 读到台账文档的完整正文、
   用 `/icon` 拉起 PowerShell；**当时**这次修复把 `route-check` 从 14 项扩到 23 项（现在是 61 项，见下方）。
2. **同源校验**：`Sec-Fetch-Site` 是 `cross-site`/`same-site`、`Origin`/`Referer` 指向别的站点、
   `Origin: null`、或 `Origin` 端口与 `Host` 不一致的请求一律 403。请求完全不带这些头时按
   「非浏览器客户端」放行——桌面版正是这个形态：宿主 `forwardWebRequest` 会剥掉 `host` / `origin` /
   `cookie` / `sec-fetch-site` 再转发（实测 2026-11-23，见 `docs/file-origin-sample.md`）。
   另外宿主私有协议 `dsh-app://app`（桌面 renderer 的 origin）做**精确白名单**：只认 `protocol === "dsh-app:"`
   且 `host === "app"` 这一个字面量，`dsh-app://evil` / `dsh-app://app:8080` 仍 403。
3. **只认台账里的文件，且不暴露「路径是否存在」**：`/api/file`、`/api/open`、`/api/openwith` 只接受
   当前缓存台账中出现过的文件，`C:\Windows\win.ini` 这类 Windows 例子返回 403；POSIX 同样按各自方言与真实路径授权。先 stat 会让路由变成
   「路径是否存在」的探针（403 不在台账 / 404 不存在 / 400 是目录），所以白名单必须先行。
   **预览（`/api/file`）用的是更窄的一档白名单**（2026-12-04 第三方实测后的收紧）：台账里约 29% 的行来自
   `literal` 通道，那只是「这段程序 / 会话文本看起来像路径」的启发式猜测，不是实证；此前放行条件仅为
   「出现在任一缓存台账里」，于是 `GET /api/file?path=C:\Windows\win.ini` 实测回了 **200 和文件正文**。
   现在只有 `dispatch`（真实工具调用）或 `code`（程序文本里真的把该路径喂给了 fs / 工具调用）的行可预览；
   `literal`、缺失通道与 `unknown` 行保留 `/api/open` / `/api/openwith`（启动程序是用户动作，不是读文件），
   面板不再提供只会返回 403 的预览入口。两档都做小写归一（Windows 语义）；台账内但未验证与台账外路径
   各有明确说明，但都不会暴露台账外路径是否存在。
   判定是导出的纯函数 `ledgerPathGate()`，由 `file-uses-check` 与 `route-check` 各钉一道。
   **UNC / 网络路径单独设防（P1-01）**：台账里合法的 `\\host\share\x.md` 在 `/api/file`（含每个
   `offset` 续读段）与 `/api/open` 入口先经 `isLocalPath()`；不能同步 stat 的路径统一回
   `400 { ok:false, code:"UNVERIFIED_PATH", error:"…未验证…" }`，不再触发 20 秒 SMB 超时冻住宿主。
   `/fileicon` 也只接受台账中真实出现过的扩展名（`ledgerExtensions()`），并把 PowerShell 提取
   限制为每批最多 8 个、批次串行，避免任意同源请求反复拉起进程。
   `/api/file-uses` 更严格一层：它没有「不在台账」这条独立分支，而是**要求该路径出现在所请求会话
   自己的台账里**——`knownPaths` 是全会话合集，仅靠它会让 session=A 查到只被 B 动过的文件历史；
   会话作用域下两种「不知道」（路径不存在 / 不属于该会话）返回同一个 403，按路径查询在冷进程里
   返回 404，两者都不泄漏单个路径的存在性。
   `/icon` 只接受**「打开方式」真正枚举出来的程序**（用扩展名注册表结果校验），不是任意 `.exe`：
   提取图标会启动 PowerShell 进程。
4. **启动程序必须是 POST**：`/api/open` 拒绝 GET，`<img src=...>`、链接、预取都不能把程序拉起来。
   客户端诊断口 `/api/_clienterror` 同样只收 POST（它是个只写的接收口），且请求体在**接收侧**就封顶
   64 KB（超限直接 `destroy()`）；`CLIENT_LOG_MAX` 只限制写盘，从来不限制接收，此前是无上限累加。

插件路由**不经过** GUI 的登录态（宿主只保护 `/`），上面四道就是它自己的全部防线。

## 这些防线由什么守着

`tools/route-check.mjs` 用 **61 项断言**在 CI 里守着它们：回环 Host、rebinding 矩阵、同源 /
Fetch Metadata / Origin / Referer 的「头缺失与畸形」矩阵、白名单先于 stat、不暴露路径存在性、
POST-only、400/404/405，以及 `/api/config` 只报告进程真正能证明的能力。

> 这一数字与防线清单由 `tools/docs-consistency-check.mjs` 从 `route-check` 的实际输出派生并校验，
> 不再靠人工同步；若断言数变了而本文没变，`npm test` 会直接失败。

**桌面版链路已采样（2026-11-23）**：桌面版不是 `file://`，而是宿主私有协议 `dsh-app://app/`；
请求由 Electron 主进程转发到回环端口，转发时剥掉四个头并注入 `dsh-auth-token`，因此插件的四道防线
在桌面版上表现为「Host 回环 + 无 Origin / 无 Site」的正常放行。`Origin: null` 仍然拒绝：本机
`file://` 页面实测连不上回环（三种 fetch 全部在浏览器网络层失败），放行它只会扩大攻击面。
逐项证据见 `docs/file-origin-sample.md`。

## 报告漏洞

请**不要**开公开 Issue。用 GitHub 的私密通道：
<https://github.com/LuoShanHui/dsh-doc-ledger/security/advisories/new>
（若仓库设置里尚未启用 Security Advisories，请先在 Settings → Code security 打开。）

报告走的是仓库里的自定义表单 [`.github/VULNERABILITY_REPORT.yml`](.github/VULNERABILITY_REPORT.yml)：
表单会要求填插件版本、DSH 版本、Windows 版本、复现步骤（≥100 字）和影响面，直接进私密公告。
预计 7 天内答复。
