# 0.8.0 真机安装验收清单（发布门禁）

> 三层结构（来自 2026-11-23 整改核实简报 P0 建议）：**A 自动可验 · B 真机一次性采样 · C 人工目视**。
> 上一版把 33 项混在一张表里，导致「已经能自动验的」和「只能真机做的」一起被无限推迟；
> 现在每层有明确的产出物，**B 是唯一涉及安全的未验证项，单独作为门禁**。

装法必须用 `github:LuoShanHui/dsh-doc-ledger#v0.8.0` 或 npm 0.8.0，
**不要用 `file:` 本地目录**（pnpm 的 `file:` 是一次性拷贝，测到的可能是旧 bundle——见 `docs/release-v0.6.0.md`）。

## A 层 · 自动可验（可直接勾）

`npm run acceptance:auto` 会跑引擎 / 客户端纯函数 / i18n / 文档一致性 / 产物逐字节 / 无头 UI 六个门禁，
并打印逐项 PASS/FAIL。**全部 PASS 才勾这一层**（否则不要勾）。

- [ ] `npm run acceptance:auto` 输出「A 层全部通过」（当前 16 项）
- [ ] 勾之前确认输出里的 `A11`（`before:`/`after:`）、`A5`（逐字节一致）都是 PASS 而不是跳过
- [ ] 该脚本本身在 CI 之外可重复运行：`npm test` 全绿（278 项 / 14 支）、`npm run check:ui` 全绿（13 条）

> A 层覆盖的是：引擎折叠、解码与客户端纯函数、i18n 键集合与动态前缀、文档↔代码一致性、
> 产物逐字节一致、无头 UI 的 13 条用户可见契约（筛选不隐形 / 数据通道 / 抽屉 / 收藏备注 / 导出下载 /
> 日期搜索 / 主题 / 降级 / 双语 / a11y）。

## B 层 · 真机一次性采样（唯一涉及安全的未验证项）

**产出物**：一张真实请求头表，写进 `docs/file-origin-sample.md`；并据此决定 `Origin: null` 是加白名单还是维持 403。

- [ ] 在桌面版（`file://` 载入）打开面板，看数据是否加载（当前规则对 `Origin: null` 返回 403）
- [ ] 若被挡：**不需要 DevTools**——插件已经把被拒请求的真实头写进
      `~/.dsh/doc-ledger-origin-sample.json`（最多 5 条、去重、值截断 200 字符）
- [ ] 把该文件内容整理成表，写进 `docs/file-origin-sample.md`（含 `Host` / `Origin` / `Referer` /
      `Sec-Fetch-Site` / `Sec-Fetch-Mode` / `Sec-Fetch-Dest` / 是否带 `Accept-Encoding`）
- [ ] 若没被挡：记录「桌面版请求不带 `Origin`」这一事实，同样写进该文件（这本身也是采样结论）
- [ ] 采样后按结论**更新** `tools/route-check.mjs` 的头矩阵与 `SECURITY.md`，并重跑 `npm test`
- [ ] **顺序不可反**：采样 → A/C 勾选 → 打 tag → 才允许把 unreleased 改回已发布

## C 层 · 人工目视（自动断言覆盖不到的真实运行时）

- [ ] 真实 Cordis 运行时下 tab 正常挂载（不是 harness 的假 ctx），打开 / 关闭 / 切换会话不报错
- [ ] `node_modules/dsh-doc-ledger/package.json` 的 version 是 0.8.0；`cordis.patch.yml` 已 insert
- [ ] 面板工具栏 BUILD_TAG 与发布 tag 的构建时间一致（不是旧 bundle）
- [ ] 切换宿主界面语言（zh ⇄ en）后，面板文案、排序菜单、抽屉、收藏 / 备注菜单都跟着切，无裸 key
- [ ] 明暗主题切换后面板重绘，无残留旧配色
- [ ] 升级后**第一次**打开明显停顿一次（引擎指纹变化，整批缓存重放；本机 82 会话约 4.5 秒）；
      停顿期间显示加载态；**第二次**打开不再停顿（`via` 已随缓存落盘）
- [ ] 超大会话（>1 万事件）上打开「操作记录」抽屉，记录首次耗时（阈值 ≤ 3 秒，超过要写进 README）
- [ ] 右键「在资源管理器中显示」/「用默认程序打开」窗口真的出现（不是静默 200）
- [ ] 已删除文件行变暗 +「已删除」，「重新检查存在状态」立即生效
- [ ] 非 Windows 或能力缺失时面板出现降级提示

## 发布收尾

- [ ] A 层全 PASS、B 层产出物落盘、C 层全部勾选
- [ ] 打 `v0.7.0` 与 `v0.8.0` tag（当前 `git tag` 只到 `v0.6.1`）
- [ ] 打 tag 之后才把 `CHANGELOG` / `market-submission.md` / `docs/review-status.md` 的 unreleased 改回已发布
