# dsh-doc-ledger 0.8.3 验收清单

> **状态：未发布。** 0.8.3 是本地候选版本，尚未 commit / tag / push / publish。
> 本清单的目标是让用户先审阅代码与自动证据，再决定是否进入真实安装和发布。

## 安装方式

1. **发布前自查（本清单此刻的状态）**：使用本地目录依赖：

   ```json
   "dsh-doc-ledger": "file:<path>/dsh-doc-ledger"
   ```

2. **发布后**：使用 `github:LuoShanHui/dsh-doc-ledger#v0.8.3` 或 npm `dsh-doc-ledger@0.8.3`。
   顺序不可反：先完成本地审计与真机验收，再由用户授权 commit / tag / push / publish。

## A 层 · 自动可验

- [x] `npm run check`：所有运行时、客户端、新拆分模块与工具脚本语法通过
- [x] `npm test`：**366 项 / 17 支**，包含发布门禁自测、结构预算与文档一致性
- [x] `npm run check:client`：提交的 `client.js` 与 24 个源码分片逐字节一致
- [x] `npm run check:ui`：**22 条**无头契约，含请求竞态、切 tab 恢复与响应式检查
- [x] `node tools/route-check.mjs`：59 路安全 / 路由断言全绿
- [x] `npm run acceptance:auto`：A1–A19 全 PASS
- [x] `npm run pack:smoke`：真实 tarball 安装与运行时导入通过
- [x] `npm run check:structure`：主文件行数、`useState` 与 `apply()` 长度在预算内

## B 层 · 桌面链路

产出物仍写入 `docs/file-origin-sample.md`；桌面 renderer 使用 `dsh-app://app/` 私有协议。

- [ ] 真实 DSH Desktop 加载 0.8.3 本地目录依赖后，文档台账 tab 有数据
- [ ] `/api/config` 的 `observed` 记录 `dsh-app://app/` 转发形态
- [ ] 无真实流量产生 `Origin: null` 拒绝记录

## C 层 · 人工目视

- [ ] 真实 Cordis 运行时挂载、切换会话、关闭 / 重开不报错
- [ ] 520px 侧栏下无横向溢出，预览弹窗完整可见
- [ ] 焦点环、减少动效、强制高对比度在实际宿主中可辨认
- [ ] shell 重定向示例在真实日志中显示为「文本推断」创建
- [ ] 切出文档台账再切回，搜索词、卡片展开与滚动位置保持，且不出现冷加载态

## 发布收尾

- [ ] A / B / C 全部完成
- [ ] 用户明确授权 commit、tag、push、GitHub Release 与 npm publish
- [ ] 发布后重跑 `npm run release:gate`，确认 tag / npm / GitHub Release / README 四处一致
