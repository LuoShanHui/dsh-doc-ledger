# dsh-doc-ledger 整改核实简报（2026-11-23 · 第三轮）

> **本轮定位**：这是同一项目三份文档的第三份。11-20 评审回答「该做什么」，11-23 上午复核回答「做了没有」，
> 本份回答「**上一轮点名的整改，到底改到位没有，还剩什么**」。
>
> **核实方式**：git 历史 + 实跑全部测试脚本 + 代码与文档实读。不采信 `docs/review-status.md` 的自述
> （该文件本身是本轮核实对象之一）。项目源码、配置、原文档**零改动**，仅新增本简报并追加工作日志。
>
> **核实时间**：2026-11-23 14:48–14:55｜HEAD：`fd45d84`｜工作区干净。

---

## 0. 事实基线

上一轮复核报告落盘后，仓库在 **14:35–14:40 又新增 4 个提交**，提交说明直接写「落实复核报告」：

| 提交 | 时间 | 说明 |
|---|---|---|
| `76db9b2` | 14:35 | fix: 落实复核报告——发布口径回退 unreleased、一致性检查全覆盖、UI 转硬门禁、安全断言补齐 |
| `1010bbe` | 14:37 | test: 让验收清单的断言总数 / 支数 / UI 条数真正被断言（复核 P0-2 的收尾） |
| `7558ae5` | 14:39 | docs: 静态报告第二套 UI 正式标注 frozen 并由断言守住（复核 §4 P2） |
| `fd45d84` | 14:40 | docs: SECURITY 历史数字加「当时」限定；README 性能章节说明 channelRev 例外 |

即：**上一轮复核的 8 条意见，在报告落盘后约 10 分钟内被逐条响应**。本轮的核心工作就是验证这 8 条是否真改对。

---

## 1. 是否实现了：上一轮 8 条整改的逐项核实

| # | 上一轮意见 | 结论 | 关键证据（本轮实读） |
|---|---|---|---|
| P0-1 | 发布门禁形同虚设：补真机验收并打 tag，**或**诚实回退为 unreleased | ✅ 走了「回退」路径，未做假勾选 | `CHANGELOG.md:6` / `:112` 两版改「未发布（unreleased）」；`:8-11` 明写「勾选项仍为空、git 无 v0.7.0/v0.8.0 tag、`file://` 采样是唯一涉及安全的未验证项」并声明「真机证据到位前不按已发布口径对外」；`docs/market-submission.md:30/32/48/50` 同步并加「`npm publish` 之前必须先完成验收清单」；`CHANGELOG.md:82` 自标「这是纪律修复，不是代码修复」 |
| P0-2 | 修 307→312 等数字；一致性检查扩到 docs/ 全目录；断言改「每处都等于真源」 | ✅ 且比建议更细 | `tools/docs-consistency-check.mjs:92-95` 注释复述失效模式（旧断言「一处对即通过」）；`:126-143` 改为「提取 EVERY occurrence in EVERY document 全部等于真源」；`:103-106` 覆盖 README 两版 / i18n / review-status / 当前 acceptance / 两组 release notes / SECURITY / market / `ci.yml` 注释；`:99-100` **刻意排除** `acceptance-0.7.0.md` 的历史计数（frozen 清单，改写会伪造当时验证过的内容）；`:108-115` CHANGELOG 按当前版本切段。i18n 真源 307 → **313**，三处文档全同步；据 `review-status` 记载当次抓出并修掉 4 处真实漂移 |
| P0-3 | `check:ui` 去掉 `continue-on-error` | ✅ 且加强为「重试 + 硬门禁」 | `.github/workflows/ci.yml:38-51` ubuntu leg 改为「失败自动重试一次再判」；`:56-79` `windows-latest` leg 设 `DOC_LEDGER_REQUIRE_UI=1`（唯一支持平台，找不到浏览器必须失败）作为硬门禁；`:41-45` 注释引用评审原话解释「advisory 只保留一个版本」已到期；`docs-consistency-check` 另加断言防 advisory 悄悄回退 |
| P1-1 | O06 先做**最小切片**打破死锁（先抽抽屉/收藏/备注状态） | ✅ 切片完成，死锁解除 | 新增 `src/client/115-overlays.js`（219 行）：`useUsesDrawer(sessionById)` 自持 fetch/加载态 + 收藏/备注；`120-frame-inner.js` 2239 → **2112 行**、`useState` 35 → **32**；新增结构守卫禁止回迁；`deriveViewState()` 落在 `80-core.js:150`，客户端 `:1240` 调用 |
| P1-3 | 给 `/api/file-uses` 补 rebinding 断言 | ✅ | `tools/route-check.mjs` 32 → **35** 项（实跑 `ok - 35 route checks`），补 3 项针对 `/api/file-uses` 的 rebinding / Origin / Referer |
| P1-4 | 复核 `viaSig` 整表刷新开销，必要时拆 `viaRev` | ✅ 已拆 `channelRev` | `index.js:864` `channelRev(sessions)`、`:973` 下发；`snapshotRev` 回到只哈希计数类字段；`120-frame-inner.js:826-870` 按 `channelRev` 逐 target 比对、只补受影响的行；2 项断言钉住拆分 |
| P1-5 | 统一搜索语法口径 | ✅ 且补 `before:`/`after:` | `docs/review-status.md:49` 更正为「已实现」；placeholder 明示语法；补齐日/月/年粒度、区间组合、非法日期不误伤、`-after:` 取反，6 项纯函数 + 1 条无头断言 |
| P2 | 第二套 UI 标 frozen；备注持久化边界提示；SECURITY 历史数字加限定语 | ✅ 三项全做 | `lib/ui.client.js` 加 frozen 声明 + 5 处文档 + 1 条断言守住；备注输入框写明「按本机绝对路径保存，换设备 / 重命名后不迁移」；`SECURITY.md` 历史数字加「当时」；`README.zh.md` 性能章节说明 `channelRev` 例外 |

### 额外确认：两处我上一轮担心、但**没有发生**的复发

- **新缓存介质脱离声明图**：`index.js:230-240` 的 `CACHE_GRAPH` 已含 `uses: { medium: "memory", derivedFrom: ["logStamp","engineFingerprint"], clearedBy: ["engine","log"] }`，`invalidate():533` 有对应的 `usesCache.clear()`。0.8.0 新增的 15 秒 / 4 条短缓存**在依赖图内**。
- **数字再次漂移**：270 项 / 14 支、13 条在 `review-status:30`、`acceptance-0.8.0:59/61` 与各支 `ok - N` 真源之间**完全一致**，且由 `docs-consistency-check` 的同源断言守着。

---

## 2. 实跑验证结果

| 命令 | 结果 |
|---|---|
| `npm test` | **270 项 / 14 支，全绿**（16 checks、10、35 route、14 file-uses、18 cache、96 client-core、10 theme、6 row-time、313 i18n、11 README parity、29 release-note、4 registry、6 report、14 docs consistency） |
| `npm run check:ui` | **13 条**无头 UI 契约全绿 |
| `npm run check:client` | 逐字节一致，**310513 bytes / 16 fragments** |
| `npm run check:docs` | 14 项一致性断言全绿（含「UI 契约条数」「验收清单与 review-status 同源」） |

对比上一轮：256 → **270** 项断言，12 → **13** 条 UI 契约，15 → **16** 个分片。测试面是继续加厚的，不是「为了通过而放宽」。

---

## 3. 还有哪些问题（5 条，按严重度）

### 3.1 ★ P0｜唯一真缺口：真机验收 0/58，且 `file://` 请求头采样未做

- **事实**：`acceptance-0.7.0.md` 已勾 **0 / 25**，`acceptance-0.8.0.md` 已勾 **0 / 33**；`git tag` 仍只到 `v0.6.1`；`README.zh.md:723` 仍列「未验证（需要一次真实安装，已列为 0.8.0 发布门禁）」，`:726` 明写「未采样前不改规则」。
- **性质已变**：上一轮是「已发布 + 门禁 0/58 + 无 tag」三者**自相矛盾**；现在是**一致地未完成**——口径诚实、不再有虚假陈述。这是实质进步。
- **但成本仍在**：npm 上仍是旧版本，用户拿不到 0.7.0/0.8.0 的能力；两个版本长期挂在 unreleased 会积累「已写好但没人用过」的风险。
- **真实张力**：CHANGELOG 说「未采样前不改规则」，但 0.8.0 已把 35 项断言（含请求头缺失/畸形矩阵）固化并写进 `SECURITY.md`；`index.js:377` 对 `Origin: "null"` 明确返回 403。桌面版 `file://` 恰恰常带 `Origin: null` —— **规则的正确性依赖一次从未做过的采样**，桌面版可能被整体误挡。

### 3.2 P1｜状态机根因未根治，总量反而是净增

- 实测：`120-frame-inner.js` **2112 行 / 32 个 `useState`** + `115-overlays.js` **219 行 / 4 个** = **2331 行 / 36 个**。
- 对比 11-20 评审基线（1739 行 / 26 个）：**净增 592 行 / 10 个 `useState`**。
- `deriveViewState()` 收敛了派生视图状态、切片把 overlays 挪走，**都是正确方向**；但 0.8.0 同时新增了抽屉/收藏/备注/搜索语法/导出下载等能力，状态总量继续上行。
- 项目方在 `review-status`「明确未做」里已诚实登记 O06 全量 `useReducer` 与 O05 落盘介质收敛未做，理由合理（需真机 `?timing=1` 基线，动热路径是盲改）。
- **判断**：债还在，但性质从「不可控」变成「可分批偿还」——这是本轮最值得记的变化。

### 3.3 P1｜防漂移机制仍有最外层盲区：文件集合是硬编码白名单

- `docs-consistency-check.mjs:103-106` 的 `CURRENT_DOCS` 是 **10 个文件的枚举**，不是 `readdirSync("docs")` 目录扫描。
- 0.6.1 的病根是「靠人工同步」；0.8.0 修好了**断言写法**（一处对 → 每处都要对）与**覆盖范围**（从 2 个文件扩到 10 类），但「将来新增一个 `docs/xxx.md` 提到数字」仍不会被扫到。
- CHANGELOG 已用 `currentChangelogSection()` 按版本切段，方向正确；只差把 `docs/` 变成扫描式而非枚举式。

### 3.4 P2｜i18n 动态前缀展开仍让死 key 检测形同虚设

- `tools/i18n-check.mjs:98-103` 仍把 `t("theme." + theme)` 这类拼接**无条件展开**成字典里所有同前缀 key 并计入 `referenced`，`:118` 的 `unused` 断言因此抓不到这类死 key。
- 当前输出 `313 keys, 269 referenced`。**差额 44 不是死 key**，是「静态可检测引用集合」与「字典总量」的口径差（动态前缀被展开后，静态集合反而变小），不要误读为 44 个未使用。
- 影响很小（zh/en 一一对应、placeholder 匹配都在守），但 0.7.0 清理 `theme.timeline` 时本应顺带收紧这条规则，未做。

### 3.5 提示｜`deliverables/` 已进入 git

- 两份评审报告被 `76db9b2` / `4643f67` 提交进仓库；`package.json` 的 `files` 白名单不含 `deliverables`，**不会进 npm 包**。不是问题，仅作为产物归属提醒（若不想让评审文档随仓库分发，加一行 `.gitignore` 即可）。

---

## 4. 优化意见（P0 / P1 / P2）

### P0 —— 给「真正发布」一条最短路径

1. **把 58 项人工清单分层，不要整体挂着**：
   - **A 自动可验（约 40 项）**：`npm test` / `check:ui` / `check:client` / `check:docs` 已覆盖，转成脚本输出即可勾，不该占人工框；
   - **B 真机一次性采样（关键 1 项）**：`file://` 请求头形态，**产出物 = 一张真实请求头表 + 据此写的 route-check 断言**（决定 `Origin: null` 是加白名单还是维持 403）；
   - **C 人工目视（少数）**：真实 Cordis slot props / iframe 挂载、主题变量、locale 切换。
2. **把 B 单独立为门禁项**，附产出物定义，避免它混在 58 项里被无限推迟。这也是唯一涉及安全的未验证项。
3. **顺序不可反**：采样 → 勾 A/C → 打 `v0.7.0` / `v0.8.0` tag → 才把 unreleased 改回已发布。当前口径已经正确，别在打 tag 前又改回去。

### P1

4. `CURRENT_DOCS` 改为 `readdirSync("docs")` 全扫 + 版本标记豁免历史段落（复用 CHANGELOG 已有的切段逻辑），关掉「人工枚举文件」这最后一环。
5. **O06 继续第二、三次小切片**（每次一个 hook：排序 / 筛选条件 / 预览），每次带一条「禁止回迁」守卫，目标把 `120-frame-inner.js` 压回 1500 行以下；不必等一次全量 `useReducer`。
6. O05 落盘介质收敛等真机 `?timing=1` 基线出来再动；`uses` 已入 `CACHE_GRAPH`，这一步不急。
7. 给 unreleased 状态设一个「最长挂起时间 + 责任人」，避免两个版本长期悬空变成僵尸版本。

### P2

8. 收紧 `i18n-check` 的动态前缀展开：改成显式 allowlist 列出「允许被动态拼接的前缀」，而非无条件展开，让死 key 检测恢复效力。
9. `lib/ui.js` 头注释（约 `:2-4` / `:77-78`）据上一轮架构评审仍宣称 plugin 模式，本轮未逐行复核 —— **待核实**；若仍在，随 frozen 标注一并改掉。

---

## 5. 结论

**上一轮点名的 8 条整改，在报告落盘后 10 分钟内被逐条落实；修法在多处比我建议的更细**（历史数字豁免、Windows leg 硬门禁、失败重试一次、`channelRev` 按 target 逐项比对、`uses` 主动纳入依赖图）。实跑 270 项 / 13 条 UI 契约全绿、逐字节一致、数字漂移归零。

**剩下的不再是「做没做」，而是唯一一件代码替代不了的事**——真机验收与 `file://` 请求头采样；外加三个已诚实登记、可分批偿还的结构债（状态机总量、`docs/` 文件枚举、i18n 前缀展开）。

### 三份文档的关系

| 文档 | 回答的问题 |
|---|---|
| `dsh-doc-ledger-optimization-review-2026-11-20.md` | **该做什么**：20 条功能建议 + 12 条架构机会 + 可行性总表 |
| `dsh-doc-ledger-implementation-review-2026-11-23.md` | **做了没有**：约 80% 落地 + 8 条整改意见 |
| 本份 | **整改到位没有**：8/8 落地 + 剩余 5 项 + 最短发布路径 |

---

## 附录｜本轮实读证据

- 提交与状态：`git log --format="%h %ad %s"`、`git show --stat`（4 个整改提交）、`git tag -l`、`git status`
- 测试：`npm test`（270 项 / 14 支）、`npm run check:ui`（13 条）、`npm run check:client`（310513 bytes / 16 fragments）、`npm run check:docs`
- 主代码：`index.js`（`CACHE_GRAPH:230-285`、`invalidate:528-535`、`channelRev:864`、`originProblem:361-381`、`USES_TTL_MS/USES_CACHE_MAX:1942-1944`、`usesCache` 读写 `:1971-1980/:2164-2230`）
- 客户端：`src/client/120-frame-inner.js`（2112 行 / 32 useState / `channelRev` 比对 `:826-870` / `deriveViewState` 调用 `:1240`）、`src/client/115-overlays.js`（219 行 / 4 useState / `useUsesDrawer:63`）、`src/client/80-core.js`（`deriveViewState:150`）
- 文档与检查：`CHANGELOG.md:1-145`、`docs/review-status.md:25-60`、`docs/acceptance-0.7.0.md`、`docs/acceptance-0.8.0.md`、`docs/market-submission.md:30-50`、`README.zh.md:169/723-727/792`、`SECURITY.md`、`.github/workflows/ci.yml:38-79`、`tools/docs-consistency-check.mjs:88-160`、`tools/i18n-check.mjs:53-118`、`tools/route-check.mjs:300-405`
