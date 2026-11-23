# 桌面版支持：真机验证报告 + 方案 B 详细设计

> 日期：2026-11-23 17:30｜机器：本机（Windows，DSH Desktop 0.8.0 打包版 2026-11-18 构建，正在运行）
> 性质：真机只读验证 + 设计。**未修改项目源码、未改动真机插件、未落任何配置**。
> 结论一句话：**桌面版一直在正常工作，它不是 `file://`，而是宿主私有协议 `dsh-app://app/`；原方案 B（nonce 注入 + CORS + 绝对 BASE）的前提不成立，应替换为「宿主协议精确白名单 + 观测字段 + 断言」的轻量方案 B′（约 40 行，零宿主改动）。**

---

## 0. 结论摘要

| 项 | 上一轮判断（基于 README） | 真机实测 | 影响 |
|---|---|---|---|
| 桌面版页面来源 | `file://` 载入前端 | **`dsh-app://app/`**（Electron 私有 scheme，注册为 standard + secure + cors + fetch + codeCache） | 前提错误 |
| 请求走哪条路 | 浏览器 `fetch` 跨源打 `http://127.0.0.1` | **不出浏览器网络栈**：`protocol.handle("dsh-app")` 拦截 → 主进程 Node `fetch` 转发到回环后端 | 无 CORS / 无 mixed-content / 无 PNA |
| `BASE = "/doc-ledger"` 相对路径 | 会解析成 `file:///doc-ledger/...`，打不到服务 | 解析成 `dsh-app://app/doc-ledger/...` → 被协议处理器转发 → 正确到达 | **不需要绝对化** |
| 是否需要 nonce 注入 | 需要（因为 `Origin: null` 不可信） | 不需要：宿主 `forwardWebRequest` 已注入 `dsh-auth-token` cookie，且剥离了 origin | 省掉最大不确定项 |
| 桌面版当前是否可用 | 「装了也没有数据」 | **可用**：客户端日志 `all ok sessions=59`，台账 15:54 仍在落盘，实测 API 200/35 sessions | 结论反转 |
| 真实残留风险 | `Origin: null` 被 403 | `Origin: null` **不会出现在桌面版链路**；真正会撞上的是 `Referer: dsh-app://app/` 与「宿主若停止剥离 origin」 | 风险点换了 |

**一句话**：桌面版支持不是「从 0 到 1 的攻坚」，而是「**把已经工作的机制写对，并给它加上不会被未来版本打断的保护**」。

---

## 1. 真机验证：九项证据

### 1.1 renderer 命令行（硬证据）

```
DeepSeek Harness.exe --type=renderer ... --user-data-dir="...\@deepseek-ai/dsh-desktop"
  --standard-schemes=dsh-app --secure-schemes=dsh-app --cors-schemes=dsh-app
  --fetch-schemes=dsh-app --streaming-schemes=dsh-app --code-cache-schemes=dsh-app
  --app-path="...\resources\app.asar" --enable-sandbox ...
```

`dsh-app` 同时注册为 standard / secure / cors / fetch / codeCache —— 这是一个**一等公民协议**，不是 `file://`。

### 1.2 宿主协议注册（app.asar 源码）

```js
protocol.registerSchemesAsPrivileged([{
  scheme: "dsh-app",
  privileges: { standard: true, secure: true, supportFetchAPI: true,
                corsEnabled: true, stream: true, codeCache: true }
}]);
```

### 1.3 协议处理器：非静态路径一律转发到回环后端

```js
protocol.handle("dsh-app", (request) => {
  const url = new URL(request.url);
  if (url.hostname === "shell") return serveWebDocument(...);
  if (url.hostname === "app") {
    if (url.pathname === "/" || url.pathname === "/index.html" ||
        url.pathname.startsWith("/assets/") ||
        ["/favicon.svg", "/manifest.webmanifest"].includes(url.pathname))
      return serveWebDocument(request, join(resources.dsh, "node_modules",
        "@deepseek-ai", "dsh-web-frontend", "dist"));
    if (backend.host === void 0 || hostUrl === void 0 || hostCookie === void 0)
      return Promise.resolve(new Response(null, { status: 503 }));
    return forwardWebRequest(request, hostUrl, hostCookie);   // ← 关键
  }
  return Promise.resolve(new Response(null, { status: 404 }));
});
```

### 1.4 转发层：校验 origin → 剥离四个头 → 注入宿主 cookie

```js
async function forwardWebRequest(request, host, cookie) {
  const source = new URL(request.url);
  const origin = request.headers.get("origin");
  if (origin !== null && origin !== "dsh-app://app")
    return new Response(null, { status: 403 });          // 宿主自己先挡一道
  const target = new URL(host);
  target.pathname = source.pathname;
  target.search = source.search;
  const headers = new Headers(request.headers);
  for (const name of ["host", "origin", "cookie", "sec-fetch-site"])
    headers.delete(name);                                 // ← 全剥掉
  headers.set("cookie", cookie);                          // ← 宿主签发的 dsh-auth-*
  return fetch(target, { method: request.method, headers,
                         body: request.body, signal: request.signal,
                         duplex: "half", redirect: "manual" });
}
```

**注意两点**：
- `host`（含端口）被删掉后，Node `fetch` 会按 target 自动重建为 `127.0.0.1:<port>` → 插件的 `isLoopbackHost()` 通过；
- `origin` / `sec-fetch-site` 被删掉 → 插件的 Fetch Metadata 与 Origin 检查**看不到它们**；
- **`referer` 不在删除列表里** —— 这是唯一可能漏到插件的浏览器头（见 §4 风险 R1）。

### 1.5 响应对 renderer 的剥离

```js
const WITHHELD_RESPONSE_HEADERS = ["set-cookie","content-encoding","content-length",
  "transfer-encoding","connection","keep-alive","te","trailer","upgrade",
  "proxy-authenticate","proxy-authorization"];
```

`set-cookie` 被拦下 → 页面拿不到宿主的认证 cookie。**这正是原方案 B 想自己实现的 nonce 语义，宿主已经做了。**

### 1.6 真实 API 实测（模拟转发后的头集合）

```
$ curl -H "Host: 127.0.0.1:63406" -H "Cookie: dsh-auth-token=probe" \
       -H "Sec-Fetch-Mode: cors" -H "Sec-Fetch-Dest: empty" \
       "http://127.0.0.1:63406/doc-ledger/api/all?scope=current"
→ {"ok":true,...}  sessions=35  files=11  truncated=true  rev=c376d18ce894
```

端口 63406 的 OwningProcess 是 **17132 = DSH Desktop Host 主进程**（`--expose-internals .../dsh-desktop-host/lib/index.js`）。插件就挂在它的 webServer 上。

### 1.7 Origin 矩阵实测（当前规则）

| 请求形态 | 结果 |
|---|---|
| 无 Origin / 无 Sec-Fetch-Site（宿主转发后的真实形态） | **200** |
| `Origin: null` | 403 |
| `Origin: http://127.0.0.1:63406` | 200 |
| `Origin: dsh-app://app` | **403** ← 若宿主停止剥离 origin，桌面版立刻全挂 |
| `Referer: dsh-app://app/` | **403** ← 若浏览器把 Referer 带过来，同样全挂 |
| `Referer: http://127.0.0.1:63406/` | 200 |
| `Origin: https://evil.example` | 403 |

### 1.8 真实浏览器从 `file://` 发起 → 请求根本没到服务端

用本机 Edge（headless）打开一个 `file://` 页面，页内 `fetch("http://127.0.0.1:63406/doc-ledger/api/config")`：

```
PLAIN-GET ERROR TypeError: Failed to fetch
CUSTOM-GET ERROR TypeError: Failed to fetch
POST      ERROR TypeError: Failed to fetch
```

且 `~/.dsh/doc-ledger-origin-sample.json`（插件的「被拒请求采样」文件）**无任何新增** → 说明请求连服务端都没碰到，被浏览器网络层（CORS / PNA / secure-context）先拦了。

**这条实测顺带证明了一件事**：`Origin: null` 在真实浏览器里连不上回环服务，所以「放行 `Origin: null`」没有任何收益，只有风险。

### 1.9 真机运行态证据：桌面版一直在工作

`~/.dsh/doc-ledger-client.log` 尾部（旧版本，11-13）：

```json
{"step":"data","detail":"all ok sessions=59 partial=false rev=d19f9ab5863b","href":"dsh-app://app/"}
```

`href` 明确是 `dsh-app://app/`，且 `all ok`。另外 `~/.dsh/doc-ledger-ledgers.json.gz` 与 `doc-ledger-titles.json` 的 mtime 是 **15:54**（今天）→ 插件在当前运行的桌面版里持续落盘。

---

## 2. 真实链路图

```mermaid
flowchart LR
  subgraph R["renderer（dsh-app://app/，standard+secure+cors）"]
    A["客户端 bundle<br/>BASE = &quot;/doc-ledger&quot;"] -->|"fetch(&quot;/doc-ledger/api/all&quot;)"| B["dsh-app://app/doc-ledger/api/all"]
  end

  subgraph M["Electron 主进程"]
    B --> C{"protocol.handle(&quot;dsh-app&quot;)"}
    C -->|"静态资源 /assets/*、/"| D["serveWebDocument<br/>(dist 目录)"]
    C -->|"其余路径"| E["forwardWebRequest"]
    E --> F{"Origin ∈ {缺失, dsh-app://app}?"}
    F -->|"否"| G["403（宿主先挡）"]
    F -->|"是"| H["剥离 host / origin /<br/>cookie / sec-fetch-site<br/>设置 dsh-auth-token"]
  end

  subgraph H2["回环 HTTP 后端（插件 index.js，端口 63406）"]
    H -->|"Node fetch"| I["originProblem()"]
    I -->|"Host 回环 ✓<br/>无 Origin ✓ 无 Site ✓<br/>Referer 若为 dsh-app → ✗ 403"| J["/api/all 200"]
  end

  J -->|"响应：剥 set-cookie / content-encoding …"| A
```

**要点**：插件的四道防线对桌面版的作用被宿主改写了——`Host` 由 Node fetch 重建（必为回环），`Origin` / `Sec-Fetch-Site` 被删除（检查跳过），只剩 **`Referer`** 是唯一可能漏进来的判据，而这恰好是当前规则会拒的形状。

---

## 3. 原方案 B 的三块基石为何全部落空

| 原方案 B 的假设 | 真机事实 | 结论 |
|---|---|---|
| 桌面版是 `file://`，opaque origin 会造成 `Origin: null`，且本机任意恶意 html 也是 `null`，无法区分 → 必须走非 HTTP 渠道发凭证 | 页面是 `dsh-app://app/`；恶意本机 html 仍是 `file://`（`null`）；`dsh-app://app` 只有 DSH 自己的 renderer 能产生 | 不需要 nonce，**用私有协议 origin 精确白名单**即可区分 |
| 相对 `BASE` 在 `file://` 下解析成 `file:///doc-ledger`，必须绝对化 | 在 `dsh-app://app/` 下解析成 `dsh-app://app/doc-ledger/...`，被协议处理器转发 | **不改 BASE** |
| 跨源请求需要 `Access-Control-Allow-Origin` + preflight | 请求由主进程 Node fetch 发出，完全不经 Chromium 的 CORS 栈 | **不加 CORS 头** |
| 凭证要走 bundle 注入（宿主 boot 清单能否携带自定义数据未核实） | `forwardWebRequest` 已注入 `dsh-auth-token` cookie，且响应剥离 `set-cookie` | **零宿主改动** |

**所以原方案 B 的 150–200 行、1–2 天、含一个外部不确定点，全部不需要。**

---

## 4. 真正需要解决的四个残留风险

| 编号 | 风险 | 证据 | 后果 |
|---|---|---|---|
| **R1** | `Referer: dsh-app://app/` 被转发到插件 → 403 | §1.4（`referer` 不在删除列表）+ §1.7 实测 403 | 若某版浏览器/Electron 开始发送 Referer，桌面版**整体失效**；当前未发生，但无断言保护 |
| **R2** | 宿主若停止剥离 `origin`（或改协议处理器）→ 插件收到 `Origin: dsh-app://app` → 403 | §1.7 实测 403 | 同上，且属于「宿主升级即挂」的脆弱耦合 |
| **R3** | 采样机制只记录**被拒**请求，桌面版正常时永远采不到证据 | `recordOriginSample` 仅在 `blocked !== ""` 时调用 | 「桌面版是否被误挡」这个问题**结构上无法用现有工具回答**，B 层门禁卡死 |
| **R4** | 文档把机制写错（`file://`），会误导后续所有维护与验收 | README.zh:564 / 726、README.md:676 / 811、SECURITY.md:20 / 43、两份 acceptance、file-origin-sample.md、route-check 注释、acceptance-auto 注释 | 每次改动都可能「修错东西」；这也是上一轮我判断失误的直接原因 |

R1 / R2 是**真正的工程问题**，R3 是**工具缺口**，R4 是**认知债**。

---

## 5. 方案 B′ 详细设计

### 5.1 目标与非目标

**目标**
1. 桌面版在**当前和未来**宿主版本下都不被误挡（R1 / R2）；
2. 「桌面版是否被挡」这个问题**可被工具回答**（R3）；
3. 文档与验收口径与真机一致（R4）。

**非目标**
- 不改客户端 `BASE`、不加 CORS 头、不引入 nonce（已验证不需要）；
- 不改宿主（app.asar 不可改，也不该改）；
- 不把 `Origin: null` 加白名单（§1.8 已证明无收益、有风险）。

### 5.2 改动一：`originProblem` 增加宿主协议精确白名单（核心，+12 行）

在 `index.js` 的 `originProblem` 之前加两个纯函数，并在两处判断前插入：

```js
/**
 * Host-owned privileged schemes. `dsh-app://app` is registered by the Desktop
 * shell as standard+secure+cors (see its `registerSchemesAsPrivileged`), so:
 *  - a normal web page cannot forge it (the browser sets Origin itself);
 *  - a local `file://` page stays `null` and never becomes this value;
 *  - only DSH's own renderer can produce it.
 * Exact literals only — no prefix matching, no wildcard, no ports.
 */
function isHostProtocolUrl(value) {
  if (typeof value !== "string" || value === "") return false;
  try {
    const url = new URL(value);
    return url.protocol === "dsh-app:" && url.host === "app";
  } catch {
    return false;
  }
}

function originProblem(req) {
  const headers = req?.headers ?? {};
  const host = String(headers.host ?? "");
  if (!isLoopbackHost(host)) return "Host: " + (host === "" ? "(missing)" : host);

  const site = String(headers["sec-fetch-site"] ?? "").toLowerCase();
  if (site === "cross-site" || site === "same-site") return "Sec-Fetch-Site: " + site;

  const origin = headers.origin;
  if (typeof origin === "string" && origin !== "") {
    if (origin === "null") return "Origin: null";            // ← 保持拒绝，先于白名单
    if (!isHostProtocolUrl(origin)) {                       // ← 新增
      try {
        if (new URL(origin).host !== host) return "Origin: " + origin;
      } catch {
        return "Origin: unparsable";
      }
    }
  }

  const referer = headers.referer;
  if (typeof referer === "string" && referer !== "") {
    if (!isHostProtocolUrl(referer)) {                      // ← 新增
      try {
        if (new URL(referer).host !== host) return "Referer: " + referer;
      } catch {
        return "Referer: unparsable";
      }
    }
  }
  return "";
}
```

改动后的完整行为矩阵（**这就是方案 B′ 的契约**）：

| Host | Sec-Fetch-Site | Origin | Referer | 结果 | 说明 |
|---|---|---|---|---|---|
| 回环 | — | — | — | 200 | 宿主转发常态 / 非浏览器客户端 |
| 回环 | — | `dsh-app://app` | — | **200** | 桌面版（宿主未剥离 origin 时） |
| 回环 | — | — | `dsh-app://app/` | **200** | 桌面版（带 Referer 时） |
| 回环 | — | — | `dsh-app://app/index.html` | **200** | 桌面版（带完整路径） |
| 回环 | — | `null` | — | 403 | 本机恶意 html / sandboxed iframe |
| 回环 | — | `dsh-app://evil` | — | 403 | 主机混淆 |
| 回环 | — | `dsh-app://app:8080` | — | 403 | 端口混淆 |
| 回环 | `cross-site` | — | — | 403 | 普通网页 |
| 回环 | — | `http://evil.example` | — | 403 | 跨站 |
| 非回环 | — | — | — | 403 | DNS rebinding |

**安全论证（为什么放行 `dsh-app://app` 安全，而放行 `null` 不安全）**

1. `Origin` / `Referer` 是**浏览器强制设置**的 forbidden header，网页 JS 无法指定。普通 `http(s)` 页面永远造不出 `dsh-app://app`。
2. 本机 `file://` 页面是 opaque origin，其 Origin 为 `null` 或不发送，**无法变成** `dsh-app://app`。
3. `dsh-app` 是宿主在 `registerSchemesAsPrivileged` 里注册的私有 scheme，只有 DSH renderer 加载的页面才有这个 origin。
4. 本机任意进程（`curl` / node）可以伪造任意头 —— 但本机进程在威胁模型里**本来就完全受信**（它能直接读文件、起进程），加不加这条都改变不了它。
5. **纵深**：宿主 `forwardWebRequest` 已经先做了一遍 `origin ∈ {缺失, dsh-app://app}` 的校验；插件这层白名单是「宿主行为变化」的兜底，不是替代。
6. 与 `null` 的对比：放行 `null` 会把所有 sandboxed iframe、`data:`、`file://` 页面一起纳入，这才是真正的攻击面扩大。

### 5.3 改动二：`/api/config` 增加 `observed` 观测字段（+10 行，解 R3）

```js
// 在 handleConfig 里
observed: {
  host: String(req.headers.host ?? ""),
  hasOrigin: req.headers.origin !== undefined,
  origin: req.headers.origin ?? null,
  hasReferer: req.headers.referer !== undefined,
  referer: req.headers.referer ?? null,
  secFetchSite: req.headers["sec-fetch-site"] ?? null,
  hasAuthCookie: /\bdsh-auth-[^=]+=/.test(String(req.headers.cookie ?? ""))
}
```

客户端已有的启动日志会把 `/api/config` 结果打进 `~/.dsh/doc-ledger-client.log`（`step: "session"` 之后），**真机打开一次面板就能看到真实头形态**，不需要 DevTools、不需要抓包。

这是**替代原方案 B「nonce 采样」的正确做法**：不是去造凭证，而是**让插件自报它看到了什么**。

### 5.4 改动三：采样文件补「通过样本」（+14 行，解 R3）

在 `recordOriginSample` 旁增加 `recordPassSample`，只在 `config.debug === true` 时、对 `/api/config` 记录一次：

```js
let passRecorded = false;
// 在 originProblem 通过后、分发到 /api/config 前：
if (!passRecorded && config.debug === true && url.pathname === base + "/api/config") {
  passRecorded = true;
  recordOriginSample(req, "PASS（首个通过请求）", { seen: originSampleSeen, keep: true });
}
```

这样真机上：
- 被挡 → 文件里有 `reason: "Origin: null"` 之类的样本；
- 正常 → 文件里有 `reason: "PASS（首个通过请求）"` 的样本。

**两种情况都有证据**，B 层门禁不会再卡死。

### 5.5 改动四：`route-check` 补 7 条断言（+~50 行，守 R1 / R2）

| 新断言 | 期望 |
|---|---|
| `Origin: dsh-app://app` 放行 200 | 桌面版（origin 未被剥离时） |
| `Referer: dsh-app://app/` 放行 200 | 桌面版（带 Referer） |
| `Referer: dsh-app://app/index.html` 放行 200 | 桌面版（带完整路径） |
| `Origin: dsh-app://evil` 仍 403 | 防主机混淆 |
| `Origin: dsh-app://app:8080` 仍 403 | 防端口混淆 |
| `Origin: null` 仍 403 | 回归保护 |
| 桌面版组合：无 Origin + 无 Site + `Referer: dsh-app://app/` + `Cookie: dsh-auth-*` → 200 | 端到端形态 |

断言总数 37 → 44；`docs-consistency-check` 会自动跟随（它从 route-check 输出派生）。

### 5.6 改动五：文档纠错清单（精确到行，解 R4）

| 文件:行 | 现状 | 改为 |
|---|---|---|
| `README.zh.md:564` | 「桌面版用 `file://` 加载前端」 | 「桌面版用 `dsh-app://app/` 私有协议加载前端；`/doc-ledger/*` 请求由宿主 `protocol.handle` 的 `forwardWebRequest` 转发到回环端口，转发时剥离 `host`/`origin`/`cookie`/`sec-fetch-site` 并注入 `dsh-auth-token`」 |
| `README.zh.md:726-727` | 「桌面版（`file://` 载入）… 未采样前不改规则」 | 改为「已验证」+ 实测头表；删 `file://` 措辞 |
| `README.zh.md:161` | 「`Origin: null` 一律 403」 | 补一句「宿主私有协议 `dsh-app://app` 是唯一例外（精确匹配）」 |
| `README.zh.md:256` | 「桌面版 `file://` 若拒绝下载」 | 改 `dsh-app://` |
| `README.zh.md:694`、`:719` | 断言清单未含 `dsh-app` | 补入 |
| `README.md:191 / 313 / 676 / 811-812` | 同 `README.zh` 对应处 | 同步英文 |
| `SECURITY.md:19-20` | 「请求完全不带这些头时按非浏览器客户端放行（这是 `file://` 桌面版仍需真机采样的原因）」 | 改为「宿主转发层会剥离这四个头，因此桌面版看起来就是『非浏览器客户端』；插件对 `dsh-app://app` 另做精确白名单」 |
| `SECURITY.md:43` | 「桌面版 `file://` 的请求头形态尚未采样」 | 改为已采样 + 结论 |
| `docs/file-origin-sample.md` | 全文「`file://` 采样」 | 重写为「桌面版链路验证记录」，填实测表 |
| `docs/acceptance-0.7.0.md:22-29` | 「桌面版 `file://` 请求头采样」 | 改为「桌面版链路验证」（见 §5.7） |
| `docs/acceptance-0.8.0.md:23-33` | 同上 | 同上 |
| `docs/review-status.md:75` | 「待你拍板：桌面版 `file://` 是否在支持范围内」 | 关闭该项，写明结论 |
| `tools/route-check.mjs:246-249 / 294-295 / 313-314` | 注释里的 `file://` | 改 `dsh-app://` |
| `tools/acceptance-auto.mjs:9 / 104` | 「desktop `file://` headers」 | 改 `dsh-app` |

### 5.7 改动六：验收 B 层重写（从「采样 `Origin: null`」改为「验证转发链路」）

```markdown
## B 层 · 桌面版链路验证（原「file:// 采样」已作废：桌面版不是 file://）

- [ ] 在桌面版打开「文档台账」tab，确认有数据（不是空态 / 不是「刷新失败」）
- [ ] 读 `~/.dsh/doc-ledger-client.log` 最新一条 `step:"data"`，应为 `all ok sessions=N`，`href` 为 `dsh-app://app/`
- [ ] 读 `GET /doc-ledger/api/config` 的 `observed` 字段，记录 host / origin / referer / sec-fetch-site / hasAuthCookie
- [ ] 确认 `~/.dsh/doc-ledger-origin-sample.json` 无 `Origin: null` / `Referer: dsh-app://…` 的拒绝记录
- [ ] 把上表填进 `docs/file-origin-sample.md`
- [ ] `npm test` 中新增的 7 条 dsh-app 断言全绿
```

---

## 6. 工程量

| 改动 | 文件 | 行数 | 风险 |
|---|---|---|---|
| 宿主协议白名单 | `index.js` | +12 | 低（纯放行分支，前置 `Origin: null` 仍拒） |
| `observed` 观测字段 | `index.js` | +10 | 低（只读头，不改判定） |
| 通过样本记录 | `index.js` | +14 | 低（仅 `debug:true`、一次性） |
| route-check 7 条断言 | `tools/route-check.mjs` | +50 | 低 |
| 文档纠错 | 8 个文件 / ~15 处 | — | 极低 |
| 验收 B 层重写 | 3 个文件 | — | 极低 |
| 真机复验 | — | 10 分钟 | — |
| **合计** | | **~86 行 + 文档** | **约 0.5 个工作日** |

**对比原方案 B**：150–200 行 + 1–2 天 + 一个「宿主 boot 清单能否携带自定义数据」的外部不确定点 + 改客户端 BASE + 加 CORS + 可能踩 preflight。

**关键差异**：方案 B′ **零宿主改动、零客户端改动、零协议改动**，只动插件服务端的判定分支与文档。

---

## 7. 使用方式（支持后的真实体验）

**用户视角**
1. 装插件（`dsh plugin --profile desktop add <path>` + `cordis.patch.yml` insert，与现在相同）；
2. 打开右侧 Sidebar 的「文档台账」tab；
3. 看到当前会话用过的文档，可筛选 / 排序 / 预览 / 导出 —— **与 Web GUI 完全一致**，不需要任何额外开关。

**链路视角**
```
dsh-app://app/ 页面
  └─ fetch("/doc-ledger/api/all")
       └─ dsh-app://app/doc-ledger/api/all
            └─ protocol.handle("dsh-app") → forwardWebRequest
                 ├─ 校验 Origin ∈ {缺失, dsh-app://app}
                 ├─ 剥离 host / origin / cookie / sec-fetch-site
                 ├─ 注入 dsh-auth-token
                 └─ Node fetch → http://127.0.0.1:<port>/doc-ledger/api/all
                      └─ originProblem()（四道防线 + dsh-app 白名单）
                           └─ 200 JSON
                                └─ 响应剥 set-cookie / content-encoding …
```

**开发/调试视角**
- `GET /doc-ledger/api/config` → 看 `observed` 字段，一眼知道桌面版实际发了什么头；
- `~/.dsh/doc-ledger-client.log` → 看客户端侧 `step` 序列；
- `~/.dsh/doc-ledger-origin-sample.json` → 看被拒请求（或首个通过请求）的真实头；
- `npm test` 的 44 条 route-check 断言 → 回归保护。

---

## 8. 验收清单（可勾选）

- [ ] `Origin: dsh-app://app` → 200
- [ ] `Referer: dsh-app://app/` → 200
- [ ] `Origin: dsh-app://evil` → 403
- [ ] `Origin: dsh-app://app:8080` → 403
- [ ] `Origin: null` → 403（回归）
- [ ] 宿主转发形态（无 Origin/Site + dsh-auth cookie）→ 200
- [ ] 真机桌面版打开面板出数据，`client.log` 有 `all ok`
- [ ] `api/config.observed` 记录到真实头
- [ ] `docs/file-origin-sample.md` 填实测表
- [ ] 14 处文档措辞改完，`npm run check:docs` 绿
- [ ] `npm test` 全绿（route-check 44 项）
- [ ] `git tag v0.7.0 / v0.8.0`（发布门禁其余项走完后）

---

## 9. 附：本次验证的原始命令与输出

```bash
# 1) 进程与 scheme
Get-CimInstance Win32_Process -Filter "Name='DeepSeek Harness.exe'" | % { $_.CommandLine }
# → --standard-schemes=dsh-app --secure-schemes=dsh-app --cors-schemes=dsh-app ...

# 2) 宿主协议实现（asar 内定位）
node /tmp/asar-scan2.mjs   # protocol.handle / forwardWebRequest / registerSchemesAsPrivileged

# 3) 端口归属
netstat -ano | grep ":63406" | grep LISTENING
# → 127.0.0.1:63406  0.0.0.0:0  LISTENING  17132   (= DSH Desktop Host 主进程)

# 4) 模拟宿主转发后的头 → 真实数据
curl -H "Host: 127.0.0.1:63406" -H "Cookie: dsh-auth-token=probe" \
     -H "Sec-Fetch-Mode: cors" -H "Sec-Fetch-Dest: empty" \
     "http://127.0.0.1:63406/doc-ledger/api/all?scope=current"
# → ok=true sessions=35 files=11 truncated=true

# 5) Origin 矩阵
for o in "(none)" "null" "dsh-app://app" "file://" "https://evil.example"; do ... done
# → 200 / 403 / 403 / 403 / 403

# 6) 真实浏览器 file:// → 回环（Edge headless）
msedge --headless=new --dump-dom file:///.../dsh-probe.html
# → 三个 fetch 全部 "TypeError: Failed to fetch"，采样文件无新增

# 7) 客户端诊断日志
tail -c 1200 ~/.dsh/doc-ledger-client.log
# → {"step":"data","detail":"all ok sessions=59","href":"dsh-app://app/"}
```

**真机环境**：DSH Desktop 0.8.0 打包版（2026-11-18 构建，`app.asar` 209,083,008 字节），Windows；运行态插件 **0.5.0**（`~/.dsh/profiles/desktop/node_modules/dsh-doc-ledger`，2026-11-20 18:35），工作区 0.8.0 —— 即「真机验证的是 0.5.0 链路」，0.8.0 装上后需按 §8 复验一次。

---

## 10. 一句话收口

**桌面版不需要「攻坚支持」，它已经能用；需要的是把机制写对、给它加一条私有协议白名单、并让工具能证明它没被挡。** 原方案 B 的 150–200 行与 1–2 天可以收进方案 B′ 的 86 行、半天，且不依赖任何宿主配合。
