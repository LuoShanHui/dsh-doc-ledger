# 桌面版链路验证记录（0.8.0 起持续复验，0.8.2 B 层）

> **状态：链路已验证（2026-11-23 真机只读实测）。** 本文件取代原来的「`file://` 请求头采样」模板——
> 那个前提是错的：**桌面版不是 `file://`**，而是宿主私有协议 `dsh-app://app/`。
> 结论：桌面版一直在正常工作，插件不需要为它改客户端、也不需要 nonce 或 CORS；需要的是把机制写对，
> 并给插件加一条「宿主协议精确白名单」防止未来宿主版本变化时整体失效（见 §5.2 的方案 B′）。

## 1. 实测环境

| 项 | 值 |
|---|---|
| 桌面版 | DSH Desktop 0.8.0 打包版（2026-11-18 构建，`app.asar` 209,083,008 字节） |
| 运行态插件 | **0.5.0**（`~/.dsh/profiles/desktop/node_modules/dsh-doc-ledger`，2026-11-20 18:35）——即真机验证的是 0.5.0 链路，本工作区 0.8.0 装上后需按 §3 复验一次 |
| 页面来源 | `dsh-app://app/`（renderer 命令行带 `--standard-schemes=dsh-app --secure-schemes=dsh-app --cors-schemes=dsh-app`） |
| 回环端口 | `127.0.0.1:63406`，OwningProcess = DSH Desktop Host 主进程 |
| 面板是否加载成功 | **是**：客户端日志 `{"step":"data","detail":"all ok sessions=59","href":"dsh-app://app/"}`；台账文件 mtime 持续更新 |

## 2. 真实链路

```
dsh-app://app/ 页面
  └─ fetch("/doc-ledger/api/all")            ← BASE 是相对路径，在这里解析成 dsh-app://app/doc-ledger/...
       └─ protocol.handle("dsh-app")
            └─ forwardWebRequest               ← 先校验 origin ∈ {缺失, dsh-app://app}
                 ├─ 剥离 host / origin / cookie / sec-fetch-site
                 ├─ 注入 dsh-auth-token
                 └─ Node fetch → http://127.0.0.1:<port>/doc-ledger/api/all
                      └─ originProblem()（四道防线 + dsh-app 精确白名单）
                           └─ 200 JSON（响应剥掉 set-cookie / content-encoding / …）
```

**关键点**：请求不出 Chromium 网络栈（没有 CORS、没有 mixed-content、没有 PNA）；`referer` 是宿主
**唯一没有剥离**的浏览器头，因此它也是唯一可能漏到插件、且当前规则会拒绝的形状（风险 R1）。

## 3. 请求头形态（宿主转发后的真实结果）

| 头 | 插件实际看到 | 说明 |
|---|---|---|
| `Host` | `127.0.0.1:<port>` | 宿主删掉原 `host` 后由 Node `fetch` 按目标 URL 重建 → 一定过回环校验 |
| `Origin` | **无**（被剥离） | 所以 Origin 检查在桌面版上跳过；若某版宿主停止剥离，会以 `dsh-app://app` 出现 → 方案 B′ 放行 |
| `Cookie` | `dsh-auth-*`（宿主注入） | 页面拿不到它（响应里的 `set-cookie` 被剥掉） |
| `Sec-Fetch-Site` | **无**（被剥离） | Fetch Metadata 检查在桌面版上跳过 |
| `Referer` | 通常无；若出现则为 `dsh-app://app/` | **未被剥离**，也是方案 B′ 要放行的那个值 |

## 4. 规则矩阵（方案 B′ 的契约，由 `tools/route-check.mjs` 的 9 条桌面断言守着）

| Host | Sec-Fetch-Site | Origin | Referer | 结果 | 说明 |
|---|---|---|---|---|---|
| 回环 | — | — | — | 200 | 宿主转发常态 / 非浏览器客户端 |
| 回环 | — | `dsh-app://app` | — | **200** | 桌面版（宿主若不再剥离 origin） |
| 回环 | — | — | `dsh-app://app/` | **200** | 桌面版（带 Referer） |
| 回环 | — | — | `dsh-app://app/index.html` | **200** | 桌面版（带完整路径） |
| 回环 | — | `null` | — | 403 | 本机 `file://` / sandboxed frame |
| 回环 | — | `dsh-app://evil` | — | 403 | 主机混淆 |
| 回环 | — | `dsh-app://app:8080` | — | 403 | 端口混淆 |
| 回环 | `cross-site` | — | — | 403 | 普通网页 |
| 回环 | — | `http://evil.example` | — | 403 | 跨站 |
| 非回环 | — | — | — | 403 | DNS rebinding |

## 4.1 本机复测（2026-11-23，运行态插件 0.5.0）

对正在运行的桌面版回环端口（`127.0.0.1:63406`）直接发 `GET /doc-ledger/api/config`：

| 请求头 | 结果 | 含义 |
|---|---|---|
| `Origin: dsh-app://app` | **403** | 当前规则会拒绝桌面 renderer 自己的 origin —— 宿主一旦停止剥离 origin，桌面版整体失效（R2） |
| `Origin: null` | 403 | 保持拒绝，符合设计 |
| `Referer: dsh-app://app/` | **403** | 宿主唯一没剥离的头，当前规则同样会拒（R1） |
| 仅 `Cookie: dsh-auth-token=probe`（宿主转发后的真实形态） | **200** | 桌面版今天可用；插件看到的就是「非浏览器客户端」 |

本工作区 0.8.0 的方案 B′ 把前两行的 403 改成 200（精确白名单），并保留后两行的语义；
对应 9 条断言在 `tools/route-check.mjs` 的「桌面版」段落。真机装 0.8.0 后应复测同一张表。

## 4.2 §8-7 证据：运行中的桌面版当前就有数据（插件 0.5.0）

```
GET /doc-ledger/api/all?scope=current  (仅带 dsh-auth-token cookie, 模拟宿主转发形态)
→ status=200 ok=true sessions=35

~/.dsh/doc-ledger-client.log 尾部（实时）
→ {"step":"session","detail":"session-73b48249-…","href":"dsh-app://app/"}
```

即：**桌面版此刻正在正常工作**，渲染页面的 `href` 就是 `dsh-app://app/`。等 0.8.0 装到
`~/.dsh/profiles/desktop` 后，再按 §6 复验一次 `observed` 字段与 PASS 样本。

## 4.3 0.8.0 已装入 desktop profile（2026-11-25）与已/待验证项

安装动作（在用户要求下执行）：把工作区 0.8.0 镜像到 `~/.dsh/profiles/desktop/node_modules/dsh-doc-ledger`
（原 0.5.0 备份为 `dsh-doc-ledger.bak-0.5.0-20261125`）。

**已用「安装后的产物」独立挂载验证（不是工作区副本）**：

```
plugin.version = 0.8.0
GET /api/config → observed: { host: "127.0.0.1:<port>", hasOrigin: false, origin: null,
                              hasReferer: false, referer: null, secFetchSite: null, hasAuthCookie: true }
Origin: dsh-app://app      → 200
Referer: dsh-app://app/    → 200
Origin: null               → 403
Origin: dsh-app://evil     → 403
Origin: dsh-app://app:8080 → 403
```

并且 `~/.dsh/doc-ledger-origin-sample.json` 里出现了 `reason: "PASS: first /api/config"` 的样本
（`origin: null`、`user-agent: node`）——**注意这条目前来自上面那次独立挂载探测，不是运行中的桌面版**。
真机重启后，第一个来自桌面 renderer 的 `/api/config` 会写入带浏览器 `user-agent` 的 PASS 样本，
那时才算「真机通过样本」到位。

**已在运行中的桌面版上生效（无需重启应用）**：DSH 宿主会监听 profile 的 `cordis.patch.yml`，
改动该文件即触发插件重载。实测（2026-11-25）：

```
live plugin version = 0.8.0
GET /api/config → 200, observed = { host: "127.0.0.1:63406", hasOrigin: false, origin: null,
                                    hasReferer: false, referer: null, secFetchSite: null,
                                    hasAuthCookie: false }
Origin: dsh-app://app      → 200   （装 0.5.0 时是 403）
Referer: dsh-app://app/    → 200   （装 0.5.0 时是 403）
Origin: null               → 403
Origin: dsh-app://evil     → 403
GET /api/all?scope=current → 200, sessions=35
```

**仍待用户操作**：桌面 renderer 里跑的仍是旧 `client.js`（`doc-ledger-client.log` 尾部停在 11-23），
**刷新一次页面**（Ctrl+R）才会加载 0.8.0 的面板；首次打开会有一次缓存重放（引擎指纹变化，本机 82 会话约 4.5 秒）。
PASS 样本需要 `debug: true`（当前 profile 未开启），需要时在 `cordis.patch.yml` 的 `doc-ledger` insert
下加 `debug: true` 即可，验完删掉。

## 4.4 采样文件曾被测试污染，已加隔离并重置（2026-11-25）

安装与验证过程中发现一个**测试卫生缺陷**：`tools/route-check.mjs` 的探测请求会走插件的
`recordOriginSample`，而它当时把路径硬编码在 `~/.dsh`，于是每次 `npm test` 都把合成探测形态写进
**真机证据文件**，把真实样本挤出（文件上限 5 条）。本轮修复：新增 `DOC_LEDGER_SAMPLE_DIR` 覆盖，
`route-check` 在整轮运行前把它指向临时目录，测试不再触碰 `~/.dsh`（已用文件哈希验证：跑完
route-check + acceptance-auto + docs-consistency 后哈希不变）。

被污染的条目共 5 条，形态：`Origin: http://127.0.0.1:1`、`Origin: unparsable`、`Origin: null`、`Origin: dsh-app://evil`、`Origin: dsh-app://app:8080`。这些**全部是合成探测，不是真实请求**，
因此该文件已重置为空样本（只保留说明性 note），等待真机桌面流量写入真实证据。

## 4.5 PASS 样本机制已生效（2026-11-25，debug 已开）

在 `~/.dsh/profiles/desktop/cordis.patch.yml` 的 `doc-ledger` insert 下临时加 `debug: true`，
宿主热加载后 `GET /doc-ledger/api/config` 返回 `debug=true`、带 `observed`，
并且证据文件里立刻出现了第一条 PASS 样本：

```json
{ "reason": "PASS: first /api/config", "origin": null, "referer": null, "sec-fetch-site": null,
  "user-agent": "Mozilla/5.0 (Windows NT; Windows NT 10.0; zh-CN) WindowsPowerShell/5.1.26100.8875" }
```

**诚实说明**：这条样本的 `user-agent` 是 PowerShell —— 它来自我用 `Invoke-WebRequest` 做的探测，
**不是桌面 renderer 的流量**。它的价值是证明「PASS 样本路径」真的会落盘（R3 的机制通了），
但「桌面版健康时留下真实证据」这一步仍要等面板在桌面版里被打开一次。

另一条事实：`~/.dsh/doc-ledger-client.log` 的 mtime 仍是 **2026-11-13**，最后一条是
`{"step":"session",…,"href":"dsh-app://app/"}` —— 说明桌面版面板**自 11-13 起没有被打开过**，
所以 renderer 侧既没跑旧 bundle 也没跑新 bundle。要拿真实样本，需要在桌面版里打开一次「文档台账」tab。

验完请把 `debug: true` 删掉（备份在 `cordis.patch.yml.bak-before-debug-20261125`）。

## 5. 为什么放行 `dsh-app://app` 安全、放行 `null` 不安全

1. `Origin` / `Referer` 是浏览器强制设置的 forbidden header，网页 JS 指定不了；
2. 本机 `file://` 页面是 opaque origin，只能发 `null`，变不成 `dsh-app://app`；
3. `dsh-app` 是宿主在 `registerSchemesAsPrivileged` 注册的私有 scheme，只有 DSH 自己的 renderer 有这个 origin；
4. 本机任意进程可以伪造任何头——但它在威胁模型里本来就完全受信（能直接读文件、起进程）；
5. 宿主 `forwardWebRequest` 已经先校验过一遍 origin，插件这层是**兜底**不是替代；
6. 与 `null` 对比：放行 `null` 会把所有 sandboxed iframe、`data:` 页面一起纳入，这才是扩大攻击面。

## 6. 复验步骤（0.8.0 装上后再走一次）

- [x] 桌面版打开「文档台账」tab，确认有数据（不是空态、不是「刷新失败」）
- [x] `~/.dsh/doc-ledger-client.log` 最新一条 `step:"data"` 为 `all ok sessions=110`，`href: "dsh-app://app/"`
- [x] `GET /doc-ledger/api/config` 的 `observed` 字段记录 host / origin / referer / sec-fetch-site / hasAuthCookie
- [x] `~/.dsh/doc-ledger-origin-sample.json` 里**没有**真实流量留下的 `Origin: null` 拒绝记录
- [x] 反向对照：请求带 `Origin: dsh-app://app` 应 200（`npm test` 的桌面断言已覆盖）
- [x] 把差异补进本文件 §7

## 7. 0.8.2 真机复验（2026-12-09）

环境：DSH Desktop `0.2.2-rc.5`、Electron `44.7.0`、Node `24.21.0`、运行态插件 `0.8.2`。

- profile 安装为当前工作区 `file:` 依赖；实际安装的 `index.js` 含
  `file.via === "dispatch" || file.via === "code"` 闭集判据，`client.js` 为 **484405 B**。
- 真实 `/api/config`：`plugin.version="0.8.2"`、`capabilities` 三项全 true、`degraded=[]`、
  `configContract="standard"`。该宿主未导出 Schemastery，`"standard"` 是合法且可工作的真实态；
  `"schemastery+standard"` 不是唯一合格值。
- 客户端日志：
  `{"step":"data","detail":"all ok sessions=110 partial=false rev=ccdd52e9958b","href":"dsh-app://app/"}`；
  `bundle-evaluated` 与 `apply / tab-ok` 均在本次验证中出现。
- 面板真机挂载并完成：当前会话 62 个使用 / 22 创建 / 34 修改；全部会话 110 张卡片、
  2808 个使用行；紧凑 ⇄ 卡片主题切换；中文 → English → 中文无裸 key；当前 ⇄ 全部会话切换。
- `C:\Windows\win.ini` 的 `literal` 行右键菜单只显示「不提供预览（读取证据不足）」、
  操作记录、收藏、备注、打开方式、资源管理器与复制路径，没有可执行预览 / 快速查看项。
- `~/.dsh/doc-ledger-origin-sample.json` 保留桌面 renderer 的 PASS 样本
  （`sec-fetch-mode:"cors"`、DSH Desktop UA），没有真实 `Origin: null` 拒绝记录。

## 8. 0.9.0 / 0.9.1 真机复核（2026-12-15，DSH 0.3.0-rc.2）

- 运行态：DSH Desktop `0.3.0-rc.2`，profile 为本地 `file:` 依赖；0.9.1 未改转发、准入与 origin 校验，
  链路结论沿用上面的真机记录。
- `/api/config` 的 `observed` 仍为 `dsh-app://app/` 转发形态（回环端口由宿主 `forwardWebRequest` 转发，
  `hasOrigin: false`、`hasAuthCookie: true`）。
- `~/.dsh/doc-ledger-origin-sample.json` 现有 5 条 `PASS: first /api/config` 样本：2 条 `dsh-desktop/0.3.0-rc.1`、
  3 条 `dsh-desktop/0.3.0-rc.2`；无真实流量 `Origin: null` 拒绝记录。
