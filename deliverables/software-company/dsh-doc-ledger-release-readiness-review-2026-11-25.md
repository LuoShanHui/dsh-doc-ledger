# dsh-doc-ledger 第四轮复核：实现状态、遗留问题与发布决策

> 日期：2026-11-25　核查对象：本地 `main` @ `a9f8b59`　性质：实证复核（跑检查器、读源码、查远程），不改动项目源码或配置
> 承接：`dsh-doc-ledger-optimization-review-2026-11-20.md`（初评）、
> `dsh-doc-ledger-implementation-review-2026-11-23.md` + `dsh-doc-ledger-remediation-verification-2026-11-23.md`（复核）、
> `dsh-doc-ledger-desktop-support-design-2026-11-23.md`（方案 B′）

---

## 0. 结论先行

**问：现在是否实现了？** —— 前三轮评审里「代码侧可做的」基本全部落地，且这轮又补了方案 B′、O06 八次切片、0.8.0 装入桌面 profile。
自动断言全绿（`npm test` 293 项 / 14 支、`check:ui` 13 条、`check:client` 逐字节一致、`acceptance:auto` A 层 16 项全 PASS）。

**问：还有哪些问题？** —— 问题已经从「功能没做」整体迁移到「发布纪律与文档一致性」：
53 项真机清单仍是 0 勾选、B 层安全证据差最后一步、无 `v0.7.0`/`v0.8.0` tag、三处文档仍写 unreleased、
**且文档一致性检查器把「未发布」写成了硬断言——真正把文档改回「已发布」会让 `npm test` 变红**。
另外方案 B′ 声称纠正的 15 处 `file://` 措辞只纠正了一部分，CHANGELOG 0.8.0 段顶部与同段正文自相矛盾。

**问：是否现在需要提交远程发布？** —— **不建议现在发布**（不要打 tag / 不要 `npm publish` / 不要发 GitHub Release / 不要提市场 PR）。
但**代码同步 push 本身是安全可行的**：本地领先 29 个提交，远程 `93ca954` 是 HEAD 的祖先，可快进，工作区干净，
CI 的 `actions/checkout@v7` / `setup-node@v7` 在 2026 年是真实存在的版本。

推荐做法是**先用约 30–60 分钟做完「发布前收尾包」，再一次性 push + 打 tag + 发版**。
理由：现在 push 会把「未发布 / 0 项勾选 / 桌面版 `file://` 验收」这类自相矛盾的口径推到公开仓库首页，
而且 `deliverables/` 的 4 份内部评审文档一旦 push 就不可逆。

---

## 1. 本轮核查范围与硬数据

| 项 | 实测值 |
|---|---|
| 本地 HEAD | `a9f8b59` feat: 0.8.0 装入 desktop profile 并已热加载到运行中的桌面版（2026-11-25 10:26 +0800） |
| 远程 `origin/main` | `93ca954c…`，`git merge-base --is-ancestor` 返回 0，本地领先 **29** 个提交，无远程独有提交 |
| 工作区 | `git status --short` 为空（干净） |
| `package.json` | version **0.8.0**，`os: ["win32"]`，`dsh.compatibility >=0.2.0-rc.1 <0.3.0-0` |
| git tag | `v0.2.0 … v0.6.1`，**无 `v0.7.0` / `v0.8.0`** |
| npm 已发布版本 | `0.0.0-stage, 0.3.0, 0.4.0, 0.5.0, 0.6.0` —— **latest 仍是 0.6.0**，`0.6.1` 也没有发到 npm |
| `npm test` | **293 项 / 14 支**，逐支 16 / 10 / 46 / 14 / 18 / 105 / 10 / 6 / 1 / 11 / 29 / 4 / 6 / 17，全绿 |
| `npm run check:ui` | **13 条**用户可见契约，全绿 |
| `npm run check:client` | `client.js up to date (328073 bytes, 23 fragments)` |
| `npm run check:docs` | **17 项**，全绿；`npm run check` 27 个 `node --check` 全过 |
| `npm run acceptance:auto` | **A 层 16 项全 PASS**；打印 `发布状态：pending 2 / 45 天（责任人 LuoShanHui）` |
| 真机清单勾选 | `acceptance-0.7.0.md` **0/25**、`acceptance-0.8.0.md` **0/22**、`file-origin-sample.md` **0/6** —— 合计 **0/53** |
| `npm pack --dry-run` | **78 个文件** |

与 11-23 相比，本地新增 29 个提交，重点是 `2e33536`（方案 B′）、`f34f93f`→`596ec1f`（O06 第二～八次切片）、
`a9f8b59`（0.8.0 装入桌面 profile）。

---

## 2. 实现状态对照（前三轮整改清单 → 当前实证）

### 2.1 11-23 复核的 8 个整改点：8/8 落地

| 整改点 | 当前实证 |
|---|---|
| P0-1 发布口径回退 unreleased | `CHANGELOG.md` 0.7.0 / 0.8.0 段均标「未发布（unreleased）」；`market-submission.md`、`review-status.md` 同步 |
| P0-2 数字漂移 + 工具盲区 | `docs-consistency-check.mjs` 改为实跑各检查器派生总数，「每一处提及都必须等于真源」；`currentDocs()` 用 `readdirSync("docs")` + 按版本号豁免历史文档 |
| P0-C UI 回归转硬门禁 | `ci.yml` 两个 leg 去掉 `continue-on-error`，失败重试一次；Windows leg 设 `DOC_LEDGER_REQUIRE_UI=1` |
| P1-1 状态机膨胀 | 八次切片后 `120-frame-inner.js` **2239 → 1470 行**、`useState` **35 → 14** |
| P1-3 `/api/file-uses` 安全断言 | `route-check` 有 rebinding / 外部 Origin / 外部 Referer 断言（195 / 209 / 220 行） |
| P1-4 `via` 污染 `snapshotRev` | 拆出 `channelRev`，`cache-check` 18 项含 rev/channelRev 拆分断言 |
| P1-5 搜索语法口径 | `parseQuery` 支持 `ext:` / `type:` / `session:` / `-` 否定 / `before:` / `after:`；无头 UI 有日期搜索契约 |
| P2 备注持久化边界 | 备注输入框说明「按本机绝对路径保存，换设备 / 文件重命名后不迁移」 |

### 2.2 第三轮整改简报 5 条：5/5 落地

验收清单改 A/B/C 三层 ✅；`recordOriginSample` 自动取证 + 11-25 补 `DOC_LEDGER_SAMPLE_DIR` 隔离（避免 `npm test` 污染真机证据文件）✅；
`CURRENT_DOCS` 枚举改目录扫描 ✅；i18n 动态前缀改显式 `DYNAMIC_PREFIX` allowlist ✅；`deliverables/` 归属在 `review-status.md` §79 写明 ✅。

### 2.3 方案 B′：6 项全部落地，且已在真机生效

| 设计项 | 实证 |
|---|---|
| `isHostProtocolUrl` 精确白名单 | `index.js`：`url.protocol === "dsh-app:"` 且 `url.host === "app"`，无前缀匹配 / 无端口 |
| `/api/config` 的 `observed` | 回报 host / origin / referer / sec-fetch-site / hasAuthCookie |
| `debug` 下首个通过请求落 PASS 样本 | `route-check.mjs:278` 起有去重断言；解决「健康桌面永远采不到证据」 |
| `route-check` 37 → 46 | 9 项桌面断言（`236`～`320` 行区间）：`dsh-app://app` 放行、Referer 带完整路径放行、`evil` / `:8080` / `null` 仍 403、宿主转发形态 200、PASS 样本、observed |
| 文档纠错 R4 | **部分完成**，见 §3.1 |
| 验收 B 层改为验证转发链路 | `acceptance-0.8.0.md` B 层已改；`file-origin-sample.md` 有完整链路图 |

11-25 真机进展（`file-origin-sample.md` §4.3）：0.8.0 已镜像进 `~/.dsh/profiles/desktop/node_modules/`，宿主热加载后实测
`live plugin version = 0.8.0`、`Origin: dsh-app://app → 200`（0.5.0 时是 403）、`Referer: dsh-app://app/ → 200`、
`Origin: null → 403`、`dsh-app://evil → 403`、`GET /api/all?scope=current → 200 sessions=35`。
**方案 B′ 的技术结论已经被真机证实，这一块不再是风险。**

### 2.4 0.8.0 新增能力（初评 ⑦⑨ 档）

`/api/file-uses`（会话作用域 + 跨会话聚合两种形态、归属两步校验、独立 ETag）、操作记录抽屉、文件级 `via` 外显、
收藏 / 备注、导出为文件、`HOST_CAPABILITIES` 声明表、`CACHE_GRAPH` + 单一 `invalidate()`、`lib/session-log.js` 统一宿主格式绑定、
`deriveViewState()` 纯函数、静态报告 O11 对拍。初评里被标为「零成本外显」的几项已全部产品化。

---

## 3. 剩余问题（按发布阻断程度分级）

### P0 · 直接阻断「发布」动作

| # | 问题 | 证据 |
|---|---|---|
| 1 | **53 项真机清单 0 勾选**。A 层 16 项已由 `acceptance:auto` 证明可勾，但没人勾；B/C 层全空 | `grep -c "^- \[ \]"`：25 / 22 / 6；`grep -c "^- \[x\]"` 全 0 |
| 2 | **B 层安全证据差最后一步**：桌面 renderer 仍跑旧 `client.js`，需 Ctrl+R 刷新；当前 PASS 样本来自 `user-agent: node` 的独立挂载探测，不是桌面 renderer 流量；`debug: true` 未开 | `file-origin-sample.md` §4.3 第 125–128 行自述「仍待用户操作」 |
| 3 | **无 `v0.7.0` / `v0.8.0` tag**；`CHANGELOG` / `market-submission` / `review-status` 三处写「未发布」；npm latest 仍是 **0.6.0**（连 0.6.1 都没发） | `git tag -l`、`npm view dsh-doc-ledger versions --json` |
| 4 | **验收清单存在循环依赖**：要求用 `github:LuoShanHui/dsh-doc-ledger#v0.8.0` 安装，但「打 tag」被列在发布收尾最后一步，外部无法按清单安装 | `acceptance-0.8.0.md:8` vs `:55` |
| 5 | **发布动作本身会被检查器阻断**：`docs-consistency-check.mjs` 把「未发布」写成了永久硬断言 —— `L392` 要求 `review-status.md` 必须含 `挂起\|unreleased`、`L396` 要求清单必须写「打 `v0.7.0`」、`L381` 组要求 `acceptance-auto` 常驻挂起计时器。**一旦把文档改回「已发布」，`npm test` 立刻变红** | `tools/docs-consistency-check.mjs:381-397` |

> 第 5 条是本轮最值得注意的新发现：整改期为了防止「假装已发布」而加的护栏，没有设计「已发布」这个合法终态，
> 于是护栏本身成了发布的技术障碍。这是「整改过度」，不是功能缺陷。

### P1 · 发布前应修的一致性 / 纪律问题

| # | 问题 | 证据 |
|---|---|---|
| 6 | **R4「15 处 `file://` 措辞全部改正」不成立**。至少 14 处仍把桌面版与 `file://` 绑定或把旧前提当现状 | `CHANGELOG.md:10-11`（顶部写「唯一硬门禁是桌面版 `file://` 验收」）、`:133`、`:193`；`docs/release-v0.7.0.md:27` / `.en.md:31`；`docs/release-v0.8.0.md:56` / `.en.md:26,61`；`docs/review-status.md:99`（仍写「**待你拍板**：桌面版 `file://` 是否在支持范围内」，而真机结论早已回答）；`tools/harness/README.md:96`；`README.md:313`；`src/client/120-frame-inner.js:243` 注释 |
| 7 | **CHANGELOG 0.8.0 段自相矛盾**：同一段顶部说「唯一硬门禁是 `file://` 验收、`file://` 采样是唯一未验证项」，正文 Added 却说「真机实测推翻了桌面版是 `file://` 的前提」「15 处全部改正」 | `CHANGELOG.md:6-11` vs `:17-37` |
| 8 | **R4 断言覆盖面过窄**：只查 README×2 + SECURITY 的 4 条精确短语黑名单，不查 CHANGELOG / release notes / harness README / 源码注释；且 `L328` 反过来要求验收清单必须含 `file:`（旧门禁残留），与 R4 方向冲突 | `tools/docs-consistency-check.mjs:399-427`、`:328` |
| 9 | **数字漂移换了形态复发**：「8 条桌面断言」（`acceptance-0.8.0.md:36`、`file-origin-sample.md:45`）vs「9 项」（CHANGELOG / review-status / release-v0.8.0.md）；`release-v0.8.0.md:34` 的「客户端纯函数 82 → 91；缓存 13 → 16」与真源 105 / 18 不符。`statedNumbers()` 只认「数字 + 单位」，纯数字演进 `82 → 91` 溜过 | `tools/docs-consistency-check.mjs:135-138` |
| 10 | **英文 README 仍说 advisory**：`README.md:883,886` 写「advisory in CI for one release」，但 CI 已是硬门禁（中文版已改）；硬门禁断言只查 `ci.yml` | `README.md:883,886` |
| 11 | **产品决策被固化进断言**：`L396` 强制「必须打 `v0.7.0` tag」，若决定 0.7.0 不单独发布，改文档就会让 `npm test` 失败；`L364` 说 B 层「必须点名要裁决的 `Origin: null`」，但 B 层实际门禁已是转发链路验证 | 同上 `:364`、`:396` |
| 12 | **npm 包内容过宽**：78 个文件，整个 `docs/` 进包，含写着「未发布 / 0 勾选」的验收清单、`review-status.md` 内部评审落地、`file-origin-sample.md` 的本机端口 / 进程号 / 绝对路径、上架材料、14 张截图与 social-preview。且这些文档引用 `deliverables/software-company/…`，而该目录**不在包内 → 包内断链** | `npm pack --dry-run --json`、`package.json` 的 `files` |
| 13 | **B 层措辞过时**：`acceptance-0.8.0.md:36` 仍写「8 条桌面断言全绿」，且 B 层第 4 项要求「采样文件无 `Referer: dsh-app://…` 的拒绝记录」，与「Referer 已放行」的新规则语义含混 | `acceptance-0.8.0.md:34-36` |

### P2 · 可优化 / 已知但未处理

| # | 问题 | 说明 |
|---|---|---|
| 14 | `deliverables/` 4 份内部评审文档已进 git（自 `4643f67` 起），**push 后进入公开仓库且不可逆** | 项目方在 `review-status.md` §79-84 已明确「建议保留」并给出 `git rm -r --cached deliverables` 的方法，属已知决策；但 push 前是最后窗口 |
| 15 | `v0.6.1` tag 存在、CHANGELOG 记 2026-11-20「已发布」，npm 上却没有 0.6.1 | 直接发 0.8.0 等于连跳 0.6.1 / 0.7.0 两个版本，版本序列会断层 |
| 16 | 状态机**形状改善、总量未降**：`FrameInner` 35 → 14 个 `useState`，但全仓库面板侧合计仍是 35 个；`useReducer` 全量重切未做 | 项目方在 `review-status.md` §102-112 诚实记录，判断正确：继续按 hook 收敛即可，不建议一次性重切 |
| 17 | 文档持续膨胀：`README.md` 64.7 KB / `README.zh.md` 69.2 KB / `CHANGELOG.md` 69.6 KB | 初评「做减法」的产品建议未被采纳，反而在加；建议 0.9.0 把历史段落归档、主 README 压成导航 |
| 18 | `review-status.md` §114-126 的 8 项「明确未做」（O05 全量、O06 useReducer 全量、#4 完整 IA 减法、#13 批量多选、O11 删第二套渲染、#8 预览分流、O02 跨平台、O12 报告 i18n/主题统一） | 每项都有合理原因，**不建议现在动**，发布后再按真机数据排期 |

---

## 4. 发布就绪度评估

### 4.1 技术通道：可用

- **git**：`93ca954` 是 HEAD 的祖先，29 个提交可快进，无冲突，工作区干净 → `git push origin main` 不会出问题。
- **CI**：`actions/checkout@v7` / `setup-node@v7` 在 2026 年是真实的现行主版本（检索确认 v7.0.1 / v7.1.0 存在），
  Node 22 / 24 矩阵 + `windows-latest` leg 配置有效；`npm test` / `check:ui` / `check:client` 本地全绿。
- **包内容**：`deliverables/` 不在 `files` 白名单，不会进 npm 包 ✅。

### 4.2 发布口径：未就绪

| 门禁 | 状态 |
|---|---|
| A 层自动可验 | ✅ 16 项全 PASS（但清单未勾） |
| B 层桌面链路 | ⚠️ 机制已真机证实，PASS 样本 / renderer 刷新差最后一步 |
| C 层人工目视 | ❌ 0/11 |
| `v0.8.0` tag | ❌ 不存在 |
| CHANGELOG / market / review-status 状态 | ❌ 均写 unreleased |
| 检查器允许「已发布」终态 | ❌ **不存在，改文档会红** |
| npm latest | ❌ 0.6.0（0.6.1 / 0.7.0 / 0.8.0 均未发） |

### 4.3 决策

> **不要现在「发布」。可以现在「同步代码」，但建议连同收尾一起做。**

分三种情形：

1. **只想把 29 个提交同步到远程**（让别人能看到代码、CI 先跑起来）：**可以做**，但必须先拍板两件事——
   ① `deliverables/` 是否公开（不可逆）；② 修掉 `CHANGELOG.md:6-11` 的自相矛盾。
   否则公开仓库首页会同时出现「0.8.0 未发布 / 唯一硬门禁是 `file://` 验收」和「真机推翻了 `file://` 前提」。
2. **想打 tag / 发 GitHub Release / `npm publish` / 提市场 PR**：**现在不行**，先完成 §5 阶段 0+1。
3. **想省事一次性做完**：按 §5 顺序走，约 30–60 分钟，是成本最低的路径。

**关于 0.7.0 的建议：不单独发布。** 0.7.0 代码已不是 HEAD，补发要 checkout `4643f67` 单独打包，
收益低且会多出一个「没有对应 npm 包」的 tag。建议把 `CHANGELOG` 0.7.0 段标注
「未单独发版，改动并入 0.8.0」，删掉「必须打 `v0.7.0`」的要求，**只打 `v0.8.0`**。
同理 `0.6.1` 要么顺手补发 npm（纯文档版，成本极低），要么在 CHANGELOG 标注「仅 tag，未发 npm」。

---

## 5. 行动清单（按顺序，不可跳步）

### 阶段 0 · 文档与断言（本地，约 20 分钟）

1. **修 R4 残留**：把 §3 P1-6 列出的 14 处旧措辞改成 `dsh-app://app` 口径；
   重点重写 `CHANGELOG.md:6-11` 的顶部状态说明为「真机门禁 = 真实 Cordis 安装 + 桌面转发链路复核 + PASS 样本」；
   `review-status.md:99` 的「待你拍板」改成已裁决结论。
2. **把 R4 断言从黑名单改成扫描**：`docs-consistency-check.mjs:399-427` 改为对
   `currentDocs() + 当前 CHANGELOG 段 + 源码注释` 做正则扫描（例如 `/桌面版.{0,24}file:\/\//`，
   排除「不是 / 推翻 / 已作废 / 原」等否定语境）；删掉 `L328` 反向要求 `file:` 的旧断言。
3. **统一数字**：8 → 9 条桌面断言（`acceptance-0.8.0.md:36`、`file-origin-sample.md:45`）；
   `release-v0.8.0.md:34` 的纯数字演进加「当时」限定或补单位；给 `statedNumbers()` 补 `\d+\s*→\s*\d+` 形态的守卫。
4. **修英文 README**：`README.md:883,886` 的 advisory 改为 hard gate；把硬门禁断言扩到 README 措辞。
5. **把「未发布」断言改成状态机**：`L381-397` 改为允许两种合法终态 ——
   `unreleased`（必须有挂起计时 + 责任人 + 清单未勾）或 `released`（`CHANGELOG` 当前段必须有日期、
   `git tag` 必须有 `v<VERSION>`、`acceptance-<VERSION>.md` 必须已勾选）。
   同时移除 `L396` 对 `v0.7.0` 的硬编码要求。**这一步必须先做，否则阶段 2 改文档会直接让 `npm test` 变红。**
6. **拍板 `deliverables/`**（二选一，push 前完成）：
   - 推荐：`git rm -r --cached deliverables` + `.gitignore` 加 `deliverables/`，并把 CHANGELOG / release notes /
     `review-status.md` 里对 `deliverables/software-company/…` 的引用改为「内部评审记录（不随仓库分发）」；
   - 或明确保留公开，并确认 4 份文档里没有不想公开的本机路径 / 安全论证细节。
7. **收紧 npm 包**（可选但推荐）：`files` 里把 `"docs"` 换成显式清单，排除
   `acceptance-*`、`review-status.md`、`file-origin-sample.md`、`market-submission.md`、`i18n-plan.md`、
   `plugin-registry-entry.json`、`awesome-plugin-entry.yml`、`social-preview.png`；同时消除包内断链。

### 阶段 1 · 真机收尾（约 10 分钟）

8. 桌面版 **Ctrl+R** 刷新，让 renderer 加载 0.8.0 的 `client.js`；临时在 `cordis.patch.yml` 的 `doc-ledger` insert 下加 `debug: true`，
   取一条来自桌面 renderer UA 的 `PASS: first /api/config` 样本，验完删掉 `debug`。
9. 核对 `observed` 与 `~/.dsh/doc-ledger-origin-sample.json`，把结果补进 `file-origin-sample.md` §4.3 / §6，勾掉 6 项。
10. 勾 `acceptance-0.8.0.md`：A 层 3 项（脚本已 PASS）、B 层 6 项、C 层可目视项；
    `acceptance-0.7.0.md` 标注「已由 0.8.0 验收覆盖 / 合并发布」而不是假勾 25 项。
11. 留档一条命令：`npm test && npm run check:ui && npm run check:client && npm run acceptance:auto`。

### 阶段 2 · 发布（顺序不可反）

12. 把 `CHANGELOG.md` 的 `## [0.8.0] - 未发布（unreleased）` 改成 `## [0.8.0] - 2026-11-25`；
    `market-submission.md` / `review-status.md` 的 unreleased 改回已发布（此时阶段 0-5 的新断言已允许）。
13. `git push origin main`（29 提交快进）→ **等 CI 两个 leg 全绿**。
14. `git tag v0.8.0 && git push origin v0.8.0`；发 GitHub Release（用 `docs/release-v0.8.0.md` / `.en.md`）。
15. 按需 `npm publish`（注意 npm latest 目前 0.6.0，先决定是否补发 0.6.1）。
16. 用 `docs/awesome-plugin-entry.yml` 向 `awesome-dsh-plugin` 提 PR（一个 PR 最多 3 条）。

---

## 6. 可优化点汇总（按投入产出排序）

| 优先级 | 建议 | 投入 | 收益 |
|---|---|---|---|
| 现在做 | 修 `CHANGELOG` 自相矛盾 + R4 残留 + 把「未发布」断言改成状态机 | 20 分钟 | 解除发布阻断、避免公开仓库出现矛盾口径 |
| 现在做 | 桌面 Ctrl+R + `debug` 取真 PASS 样本 + 勾清单 | 10 分钟 | 唯一安全门禁闭环 |
| 现在做 | 拍板 `deliverables/` 归属；收紧 `files` 白名单 | 10 分钟 | 避免不可逆公开、npm 包减重约 20 文件、消除包内断链 |
| 现在做 | 0.7.0 不单独发布、0.6.1 补发或标注 | 5 分钟 | 版本序列不再断层 |
| 0.9.0 | 文档瘦身：CHANGELOG 历史段归档、主 README 压成导航 + docs 分册 | 半天 | 解决 200 KB 级文档维护成本，呼应初评「做减法」 |
| 0.9.0 | 状态机按 hook 继续收敛（把 `116-filter` 5 个开关 + `117-prefs` 5 个偏好并成一个 reducer） | 半天 | 把总量 35 真正降下来，而不是只改变形状 |
| 0.9.0 | 真机数据回来后再评估 O05 落盘介质收敛 / #8 预览分流 | 需真机基线 | 避免盲改热路径 |
| 不建议 | `useReducer` 全量重切、删第二套静态报告渲染、批量多选、跨平台 | 大 | 评审已给出「与稳定版目标冲突 / a11y 回归面大 / 无跨平台等价物」的理由 |

---

## 7. 一句话给决策者

**代码已经比 11-20 初评时健康得多，方案 B′ 也被真机证实了；现在缺的不是功能，是「把状态从『未发布』切到『已发布』」这一套行政动作——
而这套动作目前被自己写的检查器挡住了。做完阶段 0+1（约半小时），再 push + 打 `v0.8.0` tag，就是干净的发布。**

---

### 附：本轮执行过的核查命令（均为只读）

```
git status --porcelain=v1 -b / git log --oneline --decorate -25 / git tag -l / git remote -v
git diff --stat origin/main..HEAD / git ls-remote origin main / git merge-base --is-ancestor 93ca954 HEAD
npm test / npm run check / npm run check:client / npm run check:ui / npm run check:docs
npm run acceptance:auto / npm pack --dry-run --json / npm view dsh-doc-ledger versions --json
grep -rn "file://" … / grep -c "^- \[ \]" docs/acceptance-*.md docs/file-origin-sample.md
```
