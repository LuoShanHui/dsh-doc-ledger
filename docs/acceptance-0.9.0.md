# dsh-doc-ledger 0.9.0 验收清单

> **状态：0.9.0 尚未发布** —— 代码与门禁已就绪，tag / npm / GitHub Release 均未执行。
>
> 发布顺序固定：`npm test` + `check:ui` + `check:client` 全绿 → 提交并合并到 `main` →
> 打 `v0.9.0` tag → `npm publish --registry https://registry.npmjs.org` → 创建 GitHub Release
> → 最后把六份文档（本清单、`CHANGELOG.md`、`docs/review-status.md`、`docs/market-submission.md`、
> 两版 README）一起改成「已发布」。

## 一、代码与门禁

- [x] `npm test` 全绿：**397 项 / 20 支**（逐支直跑，无跳过）
- [x] `npm run check:ui` 全绿：**22 条无头契约**（含能力缺席降级、打开闭环、请求竞态）
- [x] `npm run check:client` 逐字节一致（24 分片，产物 283 561 字节）
- [x] `npm run check:structure` 四项预算通过（`index.js` 3 053 行 / `apply()` 2 532 行）
- [x] `npm run check` 全量语法检查通过

## 二、DSH 0.3.0 兼容性（本版主因）

- [x] `engines.dsh` = `>=0.2.0-rc.1`（无上界），`compat-check` 断言未来版本不被拒
- [x] `lib/host-compat.js` 逐接口探测，`/api/config` 暴露 `host.verdict` / `host.surfaces` / `host.admission`
- [x] 路由声明 `auth: "required"`，伪造凭据实测 401，跨站 / 外部 Origin / 重绑定 Host 实测 403
- [x] 客户端 `exports.inject = []`，缺 `slots` / `sidebarRightTabs` / `locale` 时挂载并降级
- [x] 真机（DSH 0.3.0-rc.1，Windows）面板正常、台账落盘、`host.verdict = ok`

## 三、发布前自查

- [ ] `npm publish --dry-run --registry https://registry.npmjs.org` 的包内容只含运行时 + 报告 CLI
- [ ] `git tag -a v0.9.0` 且 tag 指向合并后的 `main` HEAD
- [ ] `npm publish --registry https://registry.npmjs.org` 后 `latest = 0.9.0`
- [ ] GitHub Release `v0.9.0` 正文取自 `docs/release-v0.9.0.md`（英文版 `docs/release-v0.9.0.en.md`）
- [ ] registry 条目追加 `0.9.0` 版本记录（含真实 commit 与发布时间戳）

## 发布收尾

- [ ] 六份文档一起切到「已发布」后重跑 `node tools/release-gate.mjs`
- [ ] `npm test` 复跑一次，确认文档与实测数字仍然一致

## 四、已知边界

- 仅 Windows（`os: ["win32"]`）；打开方式 / 程序图标 / 资源管理器定位依赖 shell32。
- 依赖宿主内部接口（`sessionQuery`、`webServer` 前缀路由、bundle patch）；宿主改动由运行时探测报出，
  不会再因版本号整包拒绝。
- `sidebarRight` 在 `apply` 时读取一次并缓存，宿主在其后才有该服务时本次不补挂（与 0.8.3 一致）。
