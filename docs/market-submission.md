# 提交到插件市场

## 主路径：`awesome-dsh-plugin`（社区列表，商店数据源）

`https://github.com/awesome-dsh-plugin/awesome-dsh-plugin` 是社区维护的收录列表，多个市场（含
`dsh-plugin-catalog`、`awesome-dsh-plugin.com`、`dsh-market` 详情页）都从它取数。
提交方式是**一个 YAML 文件一个 PR**，不改 README（README 由脚本生成）：

1. fork `awesome-dsh-plugin/awesome-dsh-plugin`；
2. 新增 `data/plugins/LuoShanHui__dsh-doc-ledger.yml`，内容直接用
   [`docs/awesome-plugin-entry.yml`](awesome-plugin-entry.yml)；
3. 提 PR（一个 PR 最多 3 条）。

它 CI 会依次查：

| 检查 | 本仓库状态 |
|---|---|
| `dsh.bundle` manifest（只声明 `dsh.client` 会被拒） | ✅ `dsh.bundle.patch: ./cordis.patch.yml` |
| 仓库创建满 **1 天** | ✅ 仓库创建于 2026-11-06，早已满足 |
| `awesome-lint` + README 能重新生成 | ✅ 双语描述、分类合法 |
| `icon` 必须是 **GitHub 托管的位图**（SVG 拒收） | ✅ 条目已改用 `docs/icon-512.png`（SVG 仍保留在仓库里做矢量源） |
| 仓库有 `dsh-plugin` topic | ✅ 已有 |
| 描述属实、不带营销词 | ✅ 只写了功能并标明实验性与发行/未发布边界；本地候选尚待提交 |

合并后网站自动重建，不用再动别的。想换截图不用来提 PR：本仓库根目录的
`screenshots.json` 声明了展示用的 18 张图（中文 9 / 英文 9，含卡片默认、紧凑主题与暗色各一组），市场下次构建自动读。

## 当前版本与平台口径

 - 当前版本 **0.9.2（发布候选，尚未发布；2026-12-18）**（`package.json` 为唯一真源；本文件与 README / registry 条目 /
   awesome 条目由 `tools/docs-consistency-check.mjs` 交叉校验，数字过时会让 `npm test` 失败）。
   0.9.2 的验收门禁与发布收尾记录在 `docs/acceptance-0.9.2.md`；0.9.1 / 0.9.0 / 0.8.3 的验收清单按史实保留。
- **实验性（0.9.2 发布候选 · Unreleased 跨平台支持）**：`package.json` 已声明 `"os": ["win32", "darwin", "linux"]`，兼容区间
  `dsh: >=0.2.0-rc.1`（无上界）。npm 已发布的最新版仍是 **0.9.1（仅 Windows x64）**；0.9.2 发布候选把支持扩展到 macOS Apple Silicon Desktop 与 Linux x64/arm64 Web/CLI，当前仍是 **Unreleased**：本地市场候选仅描述实际形态并声明尚未发布，不改写已发布版本的历史说明、不提交 PR；Linux 仅本机回环或 SSH 隧道，不新增 trusted-host，原生缺口见 README 平台矩阵。
  版本上界已经取消——兼容性由运行时探测报告缺哪个宿主接口，而不是由版本号整包拒绝。
- 静态报告（`node tools/report.mjs`）不需要安装插件，是离线归档兜底。

## 可选：发布到 npm

列表收录**不依赖** npm；不发也能装（`github:` spec 已实测 4.3 s 装好）。发 npm 的收益：
市场能显示下载量、安装跳过源码构建的授权步骤。

一次性动作（仓库已完成，发布新版本时重复第 3–4 步）：

1. `package.json` 没有 `"private": true` ✅；
2. `"files"` 是**显式白名单**（`index.js`、`client.js`、`lib`、`tools/report.mjs`、`README*.md`、`CHANGELOG.md`、
   `SECURITY.md`、`docs/i18n.md`、`docs/i18n-strings.md`、`docs/icon.svg` 与 `docs/*.png`），**不含 `docs/*.md` 全集** ✅：
   README 引用的 18 张截图与 `docs/i18n.md` / `docs/i18n-strings.md` 会随包发布，验收清单、评审记录、
   检查脚本与 harness 则刻意不进包；
3. `npm login`（账号需开 2FA）→ `npm publish --access public`；
4. 校验：`npm view dsh-doc-ledger version` 应回 **0.9.2**（发布后）。

包名 `dsh-doc-ledger` 已占用（本仓库发布），`repository` 指向本仓库，市场会自动关联。

## 不是投稿入口的两个地方

| 看起来像 | 实际 |
|---|---|
| `vlln/plugin-registry` | 是 **vlln 自己的插件清单**（`plugins/*.json` + 脚本生成 `index.json`），不是公共目录，给别人的插件提 PR 没有意义 |
| `dsh-plugin-catalog`（4704 条） | 从上面的 awesome 列表 / npm 生成，全量 `source.type: npm`；它本身不收 YAML |
