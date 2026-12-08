# 0.8.1 真机安装验收清单（发布门禁）

> 三层结构沿用 0.8.0：**A 自动可验 · B 真机一次性采样 · C 人工目视**。每层都有明确产出物。
> 0.8.1 是**承接版**：`v0.8.0` tag 落后 HEAD 六个提交，0.8.0 段里写的 12-04 / 12-06 改动（契约 v1.1、
> 8 项交互优化、类型选择器与 P0 体验）并没有进已发布的 0.8.0 产物；0.8.1 把它们装进一个可发布版本，
> 同时收口上一轮遗留的三条 P3，并在 `/api/config` 增加配置契约探测字段 `configContract`。

**装法（按顺序取第一个可用的）**：

1. 已发布：`github:LuoShanHui/dsh-doc-ledger#v0.8.1` 或 npm `dsh-doc-ledger@0.8.1`；
2. **发布前自查（本清单此刻的状态）**：未发布 / unreleased。用本地路径安装当前工作区
   `file:D:/Users/hemin/Documents/deepseek-harness/default-workspace/dsh-doc-ledger`
   ——这是**唯一**允许 `file:` 的场景：清单还没打完 tag，否则会出现「要求按 tag 安装，而 tag 由本清单最后一步创建」
   的循环依赖。注意 pnpm 的 `file:` 是一次性拷贝，装完要核对 `node_modules/dsh-doc-ledger/package.json`
   的 version 与 `client.js` 字节数，确认不是旧 bundle（见 `docs/release-v0.6.0.md`）。

> **本清单当前未勾任何项**：0.8.1 是承接版，A 层证据由 T4 实跑采集，B/C 层需要真机。
> 本轮文档收尾不代替实跑，任何一项在拿到原始输出前都不得写成「已通过」。

## A 层 · 自动可验（可直接勾）

`npm run acceptance:auto` 会跑引擎 / 客户端纯函数 / i18n / 文档一致性 / 产物逐字节 / 无头 UI 六个门禁，
并打印逐项 PASS/FAIL。**全部 PASS 才勾这一层**（否则不要勾）。

- [ ] `npm run acceptance:auto` 输出「A 层全部通过」（当前 16 项）
- [ ] `npm test` 全绿：**344 项 / 15 支**，其中 docs consistency 20、i18n 420 keys / 364 referenced、release notes 33
- [ ] `npm run check:ui` 全绿：19 条用户可见契约
- [ ] `node tools/route-check.mjs` 59 项全绿——`configContract` 是逐字段断言之外的载荷字段，断言数不因此漂移
- [ ] `npm run check:client` 全绿：提交产物与源码分片逐字节一致（23 分片）
- [ ] `node tools/build-client.mjs --check` 报 up to date，且 `git diff client.js` 由构建产生（无手改）

> 实跑状态：以上六项中除 `npm run acceptance:auto`（不在 T4 的门禁清单内，留给发布收尾）之外的五项，
> 已由 T4 实跑并留原始输出——`npm test` **344 项 / 15 支**、`check:ui` 19 条、`route-check` 59 项、
> `check:client`（即 `build-client --check`）均 exit 0，读数见 `TEST.md` §2.1–§2.6。
> 勾选动作仍按本清单开头的口径：A 层全 PASS 后一次勾，未跑的那一项不得冒充已通过。

## B 层 · 桌面版链路验证（唯一的安全采样门禁）

**背景**：桌面版不是 `file://`，而是宿主私有协议 `dsh-app://app/`；请求由 Electron 主进程
`forwardWebRequest` 转发到回环端口，转发时剥离 `host`/`origin`/`cookie`/`sec-fetch-site` 并注入
`dsh-auth-token`。所以桌面版在插件看来就是「非浏览器客户端」，链路一直可用。
**产出物**：`docs/file-origin-sample.md` 的实测表（已建，链路已验；0.8.1 装上后按 §6 复核一次）。

- [ ] 桌面版打开「文档台账」tab，确认有数据（不是空态 / 不是「刷新失败」）
- [ ] `~/.dsh/doc-ledger-client.log` 最新 `step:"data"` 为 `all ok sessions=N`，`href` 为 `dsh-app://app/`
- [ ] `GET /doc-ledger/api/config` 的 `observed` 字段记录到真实 host / origin / referer / sec-fetch-site / hasAuthCookie
- [ ] **`/api/config.configContract` 在真实 Cordis 宿主下为 `"schemastery+standard"`**：本机没有
      `@deepseek-ai/cordis`，只能证明 `"standard"`（合法状态之一），**不得用假 ctx 冒充**该取值
- [ ] `~/.dsh/doc-ledger-origin-sample.json` 里没有**真实流量**留下的 `Origin: null` 拒绝记录
      （`Referer: dsh-app://app/` 自 0.8.0 起已放行，不该再出现该形状的拒绝）
- [ ] 把实测表填进 `docs/file-origin-sample.md`（差异处标注）；本层产出物是本版发布前唯一的人工安全证据

## C 层 · 人工目视（自动断言覆盖不到的真实运行时）

- [ ] 真实 Cordis 运行时下 tab 正常挂载（不是 harness 的假 ctx），打开 / 关闭 / 切换会话不报错
- [ ] `node_modules/dsh-doc-ledger/package.json` 的 version 是 0.8.1；`cordis.patch.yml` 已 insert
- [ ] 菜单项与预览下拉聚焦时可见焦点环，菜单关闭后不再累积登记（T9-F2 的 `ringOnEphemeral`）
- [ ] 条件条 chip 点击后**搜索词与搜索框草稿仍在**、只清类型 / 视图；用过滤造出 0 行后点空态按钮，
      query 与草稿均清空（T9-F4 拆成「清除筛选」与「全部重置」两个动作）
- [ ] 冷加载（`ready=false`）与空台账时 `[data-filter-bar]` 的计算样式为 `display:none`、无 28px 死态行；
      数据 ready 且有至少一个家族后恢复可见（T9R2-1）
- [ ] 切换宿主界面语言（zh ⇄ en）后面板文案、排序菜单、抽屉、收藏 / 备注菜单都跟着切，无裸 key
- [ ] 明暗主题切换后面板重绘，无残留旧配色
- [ ] 非 Windows 或能力缺失时面板出现降级提示

## 发布收尾

> 顺序不可反：**A/B/C 三层勾完 → 打 tag → 才改「已发布」口径**。清单开头第 2 种装法只在打 tag 之前有效，
> 打 tag 之后一律按第 1 种（tag / npm）复验一次，避免「用本地路径验完就宣布发布」。

- [ ] A 层全 PASS、B 层产出物落盘、C 层全部勾选
- [ ] 复核既成事实：`v0.8.0` tag 已存在但落后 HEAD 六个提交；`v0.8.1` 未 tag、npm 上也没有 0.8.1
- [ ] 打 tag 之后才把 `CHANGELOG` / `market-submission.md` / `docs/review-status.md` 的 unreleased 改回已发布，
      并把本清单全部勾选

> 显式真值门禁：`npm run release:gate`（`tools/release-gate.mjs`，**不并入 `npm test`**，因为 CI 常是浅克隆看不到 tag）。
> 它以 git tag 与 npm registry 为真值核对上述四份文档的当前状态；未发布且四份文档老实写 unreleased 时应判 PASS。
> 真值不一致时输出 FAIL 与可操作指引，真值无法观测时输出 BLOCKED（不是假 PASS）。