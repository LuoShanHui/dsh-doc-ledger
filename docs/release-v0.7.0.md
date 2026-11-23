# v0.7.0 · 稳定版：做减法、可信度外显、验收自动化

[English](release-v0.7.0.en.md) · **中文**

0.7.0 不新增用户可见的新能力。它把评审报告（`deliverables/software-company/dsh-doc-ledger-optimization-review-2026-11-20.md`）
的「0.7.0 稳定版」清单落地：先让台账可信、让现有复杂度可解释、让文档与上架材料对齐，并把验收自动化到 CI 里。

## 改了什么

| 方向 | 内容 |
|---|---|
| 可信度外显（#1 / #2 / #18） | 摘要行常驻覆盖率说明；每行标出「创建·确认 / 创建·推断」；新增「仅推断」视图；摘要显示「更新于 X 秒前」与暂停原因；未挂载卡片给骨架占位；已删除状态说明 20 秒缓存与「重新检查」（`force=1` 会清 stat 缓存） |
| 做减法（#4 / #6 / #20） | 类型筛选增加「简单 / 高级」两态，**默认简单**且永不隐形；网格主题下线、时间轴 / `rowSpine` 死代码清理，主题只剩卡片 / 紧凑；旧偏好安全回落 |
| 平台与能力（#14 / #17 / O02） | `package.json` 声明 `os: ["win32"]`；`/api/config` 报告版本 / 平台 / 能力 / `degraded[]`，面板显示实验性、平台与能力缺席提示；宿主版本号拿不到，因此不承诺「版本不兼容」检查 |
| 导出与离线快照（#3 / #10 第一期 / #16） | 所有导出头部带筛选条件原文 + 生成时间 + 覆盖说明；静态报告页头固定范围 / 时间 / 数据源 / 分享警示；每行可展开 `uses[]` 逐次操作，`--uses` 导出明细 |
| 一致性（#15 / O10） | 新增 `tools/docs-consistency-check.mjs`，断言总数 / i18n key / CI 矩阵 / 防线数 / 版本 / os / 主题数都从单一真源派生；修 SECURITY.md、i18n.md、market-submission、registry 图标、源码注释、CI 幽灵脚本与 README 重复段 |
| 验证（O07 / #19 / O02） | 新增零依赖无头 UI 回归 `npm run check:ui`（7 条用户可见契约）与 Windows CI leg；安全断言 23 → 32（含请求头矩阵） |

## 验证

- `npm test`：**221 项断言，13 支检查**（原 187 / 12 支），含新增的文档一致性与扩充后的路由 / 客户端 / 主题 / 报告断言。
- `npm run check:ui`：无头 Chrome / Edge 驱动真 `client.js` 的 7 条契约；CI 先以「失败只告警」运行一个版本。
- `npm run check:client`：提交产物与源码分片逐字节一致。

## 仍未验证（发布门禁）

真实 Cordis 安装（pnpm install + `cordis.patch.yml` insert）与桌面版 `file://` 下的 slot props / iframe
挂载；桌面版请求头形态需要一次真机采样。逐项可勾选清单见 [`acceptance-0.7.0.md`](acceptance-0.7.0.md)。

## 升级

```json
"dsh-doc-ledger": "github:LuoShanHui/dsh-doc-ledger#v0.7.0"
```

或 npm：`"dsh-doc-ledger": "0.7.0"`。

> 升级提示：删除网格主题后，之前在 `localStorage` 里选过网格 / 时间轴的偏好会回落到「卡片」；
> 引擎与数据模型没有变化，因此**不需要**回放全部会话（没有 0.6.0 那种首次打开的缓存重建停顿）。
