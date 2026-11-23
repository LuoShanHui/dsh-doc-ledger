# 桌面版 `file://` 请求头采样（0.8.0 发布门禁 B 层）

> **状态：未采样。** 本文件是产出物的模板；真机采样后把下面的占位内容替换成实测值。
> 采样的作用是决定 `Origin: null` 应该**加白名单**还是**维持 403**——现在的规则是在从未采样的情况下
> 固化的（`tools/route-check.mjs` 的头矩阵 + `SECURITY.md` 的四道防线），所以这一步不能省。
>
> 不需要 DevTools：插件会把被拒请求的真实头写进 `~/.dsh/doc-ledger-origin-sample.json`
> （最多 5 条、按形态去重、每个值截断 200 字符）。

## 实测环境

| 项 | 值 |
|---|---|
| DSH 版本 | _待填_ |
| 桌面版 / Web GUI | _待填_ |
| Windows 版本 | _待填_ |
| 插件版本 | 待发布（`github:` 或 npm 0.8.0） |
| 面板是否加载成功 | _待填（加载成功 / 被 403 挡住）_ |

## 请求头表

| 头 | `/api/all` | `/api/file-uses` |
|---|---|---|
| `Host` | _待填_ | _待填_ |
| `Origin` | _待填（有 / 无 / "null"）_ | _待填_ |
| `Referer` | _待填_ | _待填_ |
| `Sec-Fetch-Site` | _待填_ | _待填_ |
| `Sec-Fetch-Mode` | _待填_ | _待填_ |
| `Sec-Fetch-Dest` | _待填_ | _待填_ |
| `Accept-Encoding` | _待填_ | _待填_ |

## 结论（采样后填）

- 规则是否误挡桌面版：_待填_
- `Origin: null` 的处理：_待填（加白名单 / 维持 403）_
- `tools/route-check.mjs` 需要改的断言：_待填_
- `SECURITY.md` 需要改的表述：_待填_
