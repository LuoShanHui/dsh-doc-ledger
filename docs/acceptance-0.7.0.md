# 0.7.0 真机安装验收清单（发布门禁）

> **状态：0.7.0 未单独发版，本清单不再单独执行——它已被 `docs/acceptance-0.8.0.md` 覆盖。**
> 0.7.0 的改动全部并入 0.8.0（见 `CHANGELOG.md` 的 0.7.0 段标题），因此在一台机器上按 0.8.0 清单验收一次，
> 就等于同时验了 0.7.0。**保留本文件是为了留档**：它记录了 0.7.0 当初打算验什么，以及为什么这些项只能真机做。
> 下面的复选框**故意保持未勾**：勾了会让人以为 0.7.0 单独发布过。

---

> 自动断言覆盖不到的只有「真实运行时」这一层。0.7.0 的发布硬门禁是：**下面每一项都在一台装有真实
> DSH 的 Windows 机器上勾掉**。装法必须用 `github:LuoShanHui/dsh-doc-ledger#v0.7.0` 或 npm 0.7.0，
> **不要用 `file:` 本地目录**（pnpm 的 `file:` 是一次性拷贝，测到的可能是旧 bundle——
> 见 `docs/release-v0.6.0.md`）。

## 1. 安装与挂载（真实 Cordis）

- [ ] 在 `~/.dsh/profiles/<profile>/package.json` 加 `"dsh-doc-ledger": "github:LuoShanHui/dsh-doc-ledger#v0.7.0"`；
- [ ] 用运行时自带 pnpm 安装（`--config.confirmModulesPurge=false`），确认 `node_modules/dsh-doc-ledger/package.json` 的 version 是 0.7.0；
- [ ] 在 `cordis.patch.yml` 末尾 insert `doc-ledger` 一行，刷新页面；
- [ ] 右侧 Sidebar 出现「文档台账」tab，点开能看到当前会话清单；
- [ ] 面板工具栏的构建标记（BUILD_TAG）比发布 tag 新（或与发布 tag 的构建时间一致），**不是旧 bundle**。

## 2. 真实 slot / iframe / locale

- [ ] 真实 Cordis 运行时下 tab 正常挂载（不是 harness 的假 ctx），打开/关闭/切换会话不报错；
- [ ] 切换宿主界面语言（zh ⇄ en）后，面板文案、排序菜单、暂停原因、覆盖率说明、降级提示都跟着切，无裸 key；
- [ ] 明暗主题切换后面板重绘，无残留的旧配色。

## 3. 桌面版链路验证（原「`file://` 请求头采样」；2026-11-23 真机结论：桌面版是 `dsh-app://app/`）

- [ ] 桌面版打开面板确认有数据；`~/.dsh/doc-ledger-client.log` 出现 `all ok`、`href: "dsh-app://app/"`
- [ ] `/doc-ledger/api/config` 的 `observed` 字段记录真实头形态（见 `docs/file-origin-sample.md`）
- [ ] 采样文件无 `Origin: null` / `Referer: dsh-app://…` 的拒绝记录
- [ ] 规则维持：`dsh-app://app` 精确放行（`evil` / 端口混淆 / `null` 仍 403），由 `tools/route-check.mjs` 的桌面断言守着

## 4. Windows 专属能力（真机）

- [ ] 文件行右键 →「在资源管理器中显示」/「用默认程序打开」窗口真的出现（不是静默 200）；
- [ ] 「打开方式」列出的程序带真实图标，默认程序标记正确；
- [ ] 已删除文件行：变暗 + 「已删除」，右键「重新检查存在状态」在删除后立即消失（不用等 20 秒）；
- [ ] 快速查看弹窗的「原文视图 · 非宿主渲染 · 最多 200 KB」与实际内容一致；宿主预览入口仍可用。

## 5. 0.7.0 新交互

- [ ] 默认是简单筛选态；勾一个家族后扩展名行就地展开；清除筛选后列表恢复、没有隐形筛选；
- [ ] 「仅推断」只留推断行，计数与行数一致；
- [ ] 主题下拉只有「卡片 / 紧凑」两项；切换后列表与滚动位置不丢；
- [ ] 摘要行「更新于 X 秒前」随轮询更新，列表仍无多余重渲染；
- [ ] 导出四种格式，头部都有时间 / 范围 / 筛选原文 / 覆盖说明；
- [ ] 非 Windows 或能力缺失时面板出现降级提示（可在受限 profile 上验证，或临时移除 `uiWorkspace` 注入）。

## 6. 发布前最后一步

- [ ] `npm test`、`npm run check:client`、`npm run check:ui` 全绿（0.7.0 当时是 221 项 / 13 支 / 7 条 UI 契约）；
- [ ] 本清单全部勾掉后打 tag `v0.7.0`，同步 GitHub Release 与 `docs/release-v0.7.0.md`；
- [ ] 若勾选过程中发现文档与实际不符，**先改文档与 docs-consistency 断言，再发布**。
