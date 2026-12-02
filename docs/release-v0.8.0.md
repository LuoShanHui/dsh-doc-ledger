# v0.8.0 · 差异化：把已有的数据产品化

[English](release-v0.8.0.en.md) · **中文**

0.7.0 让台账可信、让复杂度可解释；0.8.0 开始**把引擎里早就算出来的东西真正交到用户手上**。
对应评审报告 `dsh-doc-ledger-optimization-review-2026-11-20.md`（内部评审记录，不随 npm 包分发）
的 0.8.0 执行清单（⑦ ⑨ 两档），来源编号（#n / Oxx）写在各条后面。

## 改了什么

| 方向 | 内容 |
|---|---|
| 逐次操作时间轴（#10 第二期） | 新增按需接口 `GET /api/file-uses?path=&session=`：行菜单里的「操作记录」抽屉按时间列出这个文件在本会话的每一次读 / 写 / 改 / 删除 / 交付（时间 + 轮次 + `seq`）。标题旁按钮可切「跨会话」，按会话分组并标出会话名 |
| 数据通道外显（#1 / O03-A） | `finalize()` 产出文件级 `via`（`dispatch` / `code` / `literal`，取该文件**最不确定**的一档），随 `slimFile` / `ledgerForDisk` 下发与落盘；启发式行带「文本推断 / 路径推断」标记，导出多一列「数据通道」，静态报告同样标注 |
| 跨会话归属（#11） | 合并视图的行按路径查询时，接口聚合所有常驻台账并分组返回；抽屉的「跨会话」视角因此能回答「哪些会话动过这个文件」 |
| 收藏与备注（#13，只做非多选部分） | 行菜单可收藏（★）与写一句备注；两者都存在本机 `localStorage`（按绝对路径），不进台账、不进缓存；行上出现 ★ / 备注标记，筛选行多一个「收藏」计数与「仅收藏」视图，生效条件条同步显示 |
| 统一数据入口（O11 的一部分） | 宿主落盘格式（zstd 多帧解码、projcache 元数据、会话目录遍历）收敛到 `lib/session-log.js`，静态报告与对拍断言共用同一份绑定；`buildReport()` 现在会像插件一样**播种 header**（日志缺 `session` 事件时用 projcache 的 cwd / createdAt），两条链路对同一份日志给出同样的行 |
| O06 第八次切片（达成 <1500 行） | `113-mounting.js`（`useCardMounting`）：视口懒挂载、跳转后多趟补齐、展开全部的 0 ms 分块任务。`FrameInner` **1470 行**（评审建议 <1500 达标）、`useState` 14；累计 2239 → 1470（−34.3%）/ 35 → 14（−60%） |
| O06 第七次切片 | `114-data.js`（`useLedgerData`）：快照抓取、两套视图缓存、`rev`/`channelRev` 跳过规则与静默轮询收进一处。`FrameInner` 1667 → 1595 行、`useState` 19 → 16；累计 2239 → 1595（−28.8%）/ 35 → 16（−54.3%） |
| O06 第六次切片 | `116-filter.js`（`useFilterState`）：两级类型筛选 + 扩展名展开 + 三个视图开关及变更函数收进一处，「清除筛选」走单一入口。`FrameInner` 1737 → 1667 行、`useState` 24 → 19 |
| O06 第五次切片 | `121-menus.js`：三份菜单模型（行 / 排序 / 会话卡）纯函数化，条目顺序与条件项变成可断言的数据。`FrameInner` 1744 → 1737 行；4 项新断言 |
| O06 第四次切片 | `119-preview.js`（`usePreviewModal`）把快速查看对话框的状态、加载器、焦点陷阱与整棵树搬出面板：`FrameInner` 2030 → 1800 行、`useState` 27 → 24，累计 2239 → 1800 行 / 35 → 24 |
| unreleased 挂起上限 | `npm run acceptance:auto` 先打印「发布状态：pending N / 45 天（责任人）」并按上限警示，防两个版本变成僵尸版本 |
| 桌面版支持（方案 B′） | 真机实测推翻「桌面版是 `file://`」的前提：它是宿主私有协议 **`dsh-app://app/`**，`/doc-ledger/*` 由 Electron 主进程转发到回环端口（剥离 host/origin/cookie/sec-fetch-site、注入 `dsh-auth-token`），所以桌面版一直在工作。据此加「宿主协议**精确**白名单」（`dsh-app://app` 放行，`evil` / 带端口 / `null` 仍拒）、`/api/config` 的 `observed` 观测字段、`debug` 下的 PASS 样本，以及 9 项桌面断言（route-check 37 → 46）；15 处 `file://` 文档措辞全部纠正并加一致性断言 |
| 验收分层 + 采样取证（整改简报 P0） | 验收清单分 A（`npm run acceptance:auto` 直接出 PASS 表）/ B（桌面转发链路复核，唯一手工安全项）/ C（人工目视）三层；被 `originProblem` 拒绝的请求形态自动写进 `~/.dsh/doc-ledger-origin-sample.json`（去重 / 截断 / 上限），桌面版一次尝试即可产出采样证据，规则本身不改 |
| 检查器去枚举（整改简报 3.3 / 3.4） | `docs-consistency-check` 从 10 文件枚举改为 `docs/` 目录扫描 + 版本号豁免；`i18n-check` 的动态前缀展开改为显式 allowlist（theme id 从 `THEME_ORDER` 派生），死 key 检测恢复效力 |
| O06 第一 / 二 / 三次切片 | `115-overlays.js`（抽屉 + 收藏备注）、`118-export.js`（导出纯函数）、`117-prefs.js`（排序 / 布局偏好）：`FrameInner` 2239 → **2030 行**、`useState` 35 → **27**，守卫随之下调；切片还暴露并修掉 Markdown 导出少一列的真实缺陷 |
| O06 第一次切片 | 新增 `src/client/115-overlays.js`（`useAnnotations` / `useUsesDrawer`），把抽屉与收藏 / 备注的状态移出 `FrameInner`：2239 → 2110 行、`useState` 35 → 32，并加结构守卫禁止回迁。这是「先止住增长曲线、再谈全量重切」的第一步 |
| 复核整改（`dsh-doc-ledger-implementation-review-2026-11-23.md`） | ① 发布口径改为 **unreleased**（验收清单 0 勾选、无 tag 时不得写「已发布」）；② 一致性检查从「任意一处正确即通过」改为「**每一处提及都必须等于真源**」并扩到 review-status / 验收清单 / release notes / ci.yml 注释；③ UI 回归转硬门禁（失败重试一次，Windows leg 要求必须找到浏览器）；④ `/api/file-uses` 补 3 项 rebinding 断言；⑤ `via` 拆出独立 `channelRev`，恢复「轮询 0 重渲染」契约；⑥ 补齐 `before:` / `after:` 搜索语法；⑦ 备注输入框说明持久化边界 |
| 派生视图状态收敛（O06 的可行内核） | 新增纯函数 `deriveViewState()`：暂停原因、筛选条是否挂载、扩展名行是否可见、卡片默认开合、空态是否需要解释条件，全部从一处派生。断言按组合枚举——这类缺陷的共同形状就是「两个布尔互相矛盾」 |
| 导出为文件（#12 的下载半边） | 导出菜单新增「下载为 Markdown / CSV 文件」（Blob + `<a download>`），内容与头部与复制一致；沙箱 origin 拒绝下载时回落到剪贴板并明确提示。导出多一列「收藏 / 备注」，★ 与备注正文随导出带走 |
| 能力探测声明化（O01 轻量层） | `/api/config` 的 `capabilities` 由 `HOST_CAPABILITIES` 表遍历产生（`sessionQuery` / `webServer` / `logger`，各有 `probe()` 与缺位说明），声明处与面板降级提示是同一份数据；`route-check` 钉住「每个能力都被探测并报告、每条 degraded 都有可读说明」 |
| 缓存失效依赖图（O05 的可行子集） | 9 个缓存的介质 / 依赖 / 失效原因声明在一处（`CACHE_GRAPH`），`invalidate(reason)` 是唯一失效入口；断言钉的是不变式「一个缓存必须被它依赖的每一个原因清掉」，而不是 TTL 列表。`force=1` 改走 `invalidate("disk")` |
| 验证 | 新增 `tools/file-uses-check.mjs`（14 项：会话归属校验、跨会话聚合、字段白名单、ETag 304、冷进程 404）；客户端纯函数 82 → 107；缓存 13 → 19；报告 4 → 6；无头 UI 回归 10 → 13 条（操作记录抽屉、收藏闭环、导出下载） |

## 验证

- `npm test`：**304 项断言，15 支检查**（0.7.0 是 221 / 13），含新增的操作记录路由回归、收藏 / 备注断言与本轮 4 项运行时性能不变量；`npm run verify` 是串行复核全部自动门禁的单一入口。
- `npm run check:ui`：16 条用户可见契约，含「抽屉按会话分组」「收藏标记 + 条件条同步」「视图 chip 数字与点下去的行数一致」「语法示例点击后回填搜索框」与「全部会话提示可见且 scope 跨挂载记忆」。
- **「已删除」与「仅推断」两个开关的判定对称**：原来 `deletedPasses` 无视 `inferredOnly` 而 `inferredPasses` 尊重 `deletedOnly`，所以打开「仅推断」后「已删除」chip 报 2、点下去只有 1 行。现在每个 chip 只忽略自己那一项。
- `npm run check:client`：提交产物与源码分片逐字节一致。

## 升级提示

```json
"dsh-doc-ledger": "github:LuoShanHui/dsh-doc-ledger#v0.8.0"
```

或 npm：`"dsh-doc-ledger": "0.8.0"`。

> **升级后第一次打开面板会有一次停顿**（本机 82 个会话约 4.5 秒）：`lib/ledger.js` 的源码字节变了，
> 引擎指纹随之变化，旧的落盘缓存整批作废并重放。这是 0.6.0 引入的失效机制的预期行为——它保证
> 「改了扫描规则，旧缓存一定不会冒充新结果」。之后 `via` 就随缓存一起落盘，不再有额外成本。

## 用户可见行为变更（运行时性能优化）

本版收尾时做了一轮运行时性能优化（快照缓存复用 + 派生统计 memo 化），带来两处**用户可感知**的变化，
均已由产品裁决正式接受为取舍，见 `deliverables/software-company/fix-log-perf-2026-11-30.md` §12：

- **删除文件后「已删除」标记出现得稍慢**：默认最多约 **24 s** 才出现（此前约 16 s）。
  原因是静默轮询命中快照缓存时返回同一份数据，磁盘变化要等下一次折叠才反映；
  `force=1` / `timing=1` 不走缓存，不受影响。
- **摘要行的 Freshness 可能显示「N 秒前」而不是「刚刚」**：缓存命中不会刷新 `generatedAt`。
  默认 **UI 显示上限约 16 s**（等于折叠间隔）；它与 payload 内 `generatedAt` 的 age
  （默认 8 s）是**两个不同观测量**，不要混写。这是 UI 语义变化，不是数据错误，
  `rev` / `channelRev` 等字段前后完全一致。

**想要更快的感知**：

- 右键行菜单「重新检查存在状态」或点面板「刷新」（`force=1`）会立即重查磁盘，无需等待。
- 在 `cordis.patch.yml` 的 `insert.config` 里加 `snapshotTtlMs: 0` 可禁用快照复用，
  QA 实测删除感知窗口从 24 s 回到 16 s；代价是失去本轮 −17~35% CPU 与 −33% `statSync`
  总量的收益。`config.snapshotTtlMs` 也接受 0–30 000 ms 之间的其他值，生效值由 `/api/config` 回报。

## 仍未验证（发布门禁）

真实 Cordis 安装与桌面版（`dsh-app://app/`）下的 slot props / iframe 挂载、转发链路复核；以及
「`uses` 抽屉在超大会话上的回放耗时」需要一次真机测量。逐项可勾选清单见
[`acceptance-0.8.0.md`](acceptance-0.8.0.md)。
