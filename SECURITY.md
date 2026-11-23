# 安全说明

## 这个插件会做什么

`dsh-doc-ledger` 是 DSH 的本地插件：宿主半侧在**回环端口**上注册一组 `/doc-ledger/*` 路由
（读会话日志、读预览文件、读单个文件的逐次操作记录、启动本机程序、抽程序图标），客户端半侧在右侧 Sidebar 渲染一个面板。
它不联网、不上报、不写用户目录以外的文件（缓存文件只有 `~/.dsh/doc-ledger-*` 几个）。

## 威胁模型

回环端口不等于安全：浏览器里任何网页都能向 `http://127.0.0.1:<port>/doc-ledger/api/...` 发请求。
所以宿主侧按顺序只认下面**四道防线**（与 README「安全模型」同一份清单）：

1. **Host 必须是回环字面量**（`127.0.0.1` / `localhost` / `[::1]`）。这是 DNS rebinding 的主防线：
   把 `Origin` 和请求自带的 `Host` 相比毫无意义，攻击页面把自己的域名解析到 `127.0.0.1` 后，
   两项都由它决定。修复前实测过 rebinding 页面用 `/api/file` 读到台账文档的完整正文、
   用 `/icon` 拉起 PowerShell；**当时**这次修复把 `route-check` 从 14 项扩到 23 项（现在是 35 项，见下方）。
2. **同源校验**：`Sec-Fetch-Site` 是 `cross-site`/`same-site`、`Origin`/`Referer` 指向别的站点、
   `Origin: null`、或 `Origin` 端口与 `Host` 不一致的请求一律 403。请求完全不带这些头时按
   「非浏览器客户端」放行（这是 `file://` 桌面版仍需真机采样的原因，见 README「已验证 / 未验证」）。
3. **只认台账里的文件，且不暴露「路径是否存在」**：`/api/file`、`/api/open`、`/api/openwith` 只接受
   当前缓存台账中出现过的文件，`C:\Windows\win.ini` 这类路径返回 403。先 stat 会让路由变成
   「路径是否存在」的探针（403 不在台账 / 404 不存在 / 400 是目录），所以白名单必须先行。
   `/api/file-uses` 更严格一层：它没有「不在台账」这条独立分支，而是**要求该路径出现在所请求会话
   自己的台账里**——`knownPaths` 是全会话合集，仅靠它会让 session=A 查到只被 B 动过的文件历史；
   会话作用域下两种「不知道」（路径不存在 / 不属于该会话）返回同一个 403，按路径查询在冷进程里
   返回 404，两者都不泄漏单个路径的存在性。
   `/icon` 只接受**「打开方式」真正枚举出来的程序**（用扩展名注册表结果校验），不是任意 `.exe`：
   提取图标会启动 PowerShell 进程。
4. **启动程序必须是 POST**：`/api/open` 拒绝 GET，`<img src=...>`、链接、预取都不能把程序拉起来。

插件路由**不经过** GUI 的登录态（宿主只保护 `/`），上面四道就是它自己的全部防线。

## 这些防线由什么守着

`tools/route-check.mjs` 用 **35 项断言**在 CI 里守着它们：回环 Host、rebinding 矩阵、同源 /
Fetch Metadata / Origin / Referer 的「头缺失与畸形」矩阵、白名单先于 stat、不暴露路径存在性、
POST-only、400/404/405，以及 `/api/config` 只报告进程真正能证明的能力。

> 这一数字与防线清单由 `tools/docs-consistency-check.mjs` 从 `route-check` 的实际输出派生并校验，
> 不再靠人工同步；若断言数变了而本文没变，`npm test` 会直接失败。

**桌面版 `file://` 的请求头形态尚未采样**：当前规则会把 `Origin: null` 拒绝，桌面版可能因此被
误挡（或因为它不带该头而放行）。这是 `docs/acceptance-0.8.0.md` 的发布门禁之一。

## 报告漏洞

请**不要**开公开 Issue。用 GitHub 的私密通道：
<https://github.com/LuoShanHui/dsh-doc-ledger/security/advisories/new>
（若仓库设置里尚未启用 Security Advisories，请先在 Settings → Code security 打开。）

报告走的是仓库里的自定义表单 [`.github/VULNERABILITY_REPORT.yml`](.github/VULNERABILITY_REPORT.yml)：
表单会要求填插件版本、DSH 版本、Windows 版本、复现步骤（≥100 字）和影响面，直接进私密公告。
预计 7 天内答复。
