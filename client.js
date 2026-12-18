window.__ModuleLoader__.load({
id: "dsh-doc-ledger",
factory: function (require) {
var module = { exports: {} };
var exports = module.exports;
var react = require("react");
var NS = "doc-ledger";
var TAB_ID = "dsh-doc-ledger";
var KIND = "doc-ledger";
var BASE = "/doc-ledger";
var ZH_FALLBACK = {};
var EN_FALLBACK = {};
var rawT = null;
var currentLocale = "zh";
var pluralRules = null;
function pluralLocale() {
return currentLocale === "zh" ? "zh" : "en";
}
function lookup(key) {
var text = rawT !== null ? rawT(key) : undefined;
if (text === undefined || text === null || text === "" || text === key) {
text = fallbackDict()[key];
}
return text;
}
function pluralForm(count) {
try {
if (pluralRules === null && typeof Intl !== "undefined" && Intl.PluralRules) {
pluralRules = new Intl.PluralRules(pluralLocale());
}
if (pluralRules !== null) return pluralRules.select(Number(count));
} catch (error) {
}
return "other";
}
function countOf(params) {
if (!params) return null;
if (typeof params.count === "number") return params.count;
for (var name in params) {
if (!Object.prototype.hasOwnProperty.call(params, name)) continue;
if (typeof params[name] === "number") return params[name];
}
return null;
}
function t(key, params) {
var text;
var num = countOf(params);
if (num !== null) {
var form = pluralForm(num);
text = lookup(key + "_" + form);
if (text === undefined) text = lookup(key + "_other");
if (text === undefined) text = lookup(key + "_one");
}
if (text === undefined) text = lookup(key);
if (text === undefined || text === null) return String(key);
if (!params) return String(text);
return String(text).replace(/\{(\w+)\}/g, function (all, name) {
return params[name] === undefined || params[name] === null ? all : String(params[name]);
});
}
function setTranslator(fn, locale) {
rawT = fn;
if (typeof locale === "string" && locale !== "") {
currentLocale = locale;
pluralRules = null;
}
}
function setFallback(dicts) {
if (dicts !== null && typeof dicts === "object" && dicts.zh !== undefined) {
ZH_FALLBACK = dicts.zh || {};
EN_FALLBACK = dicts.en || {};
return;
}
ZH_FALLBACK = dicts || {};
EN_FALLBACK = {};
}
function fallbackDict() {
return currentLocale === "zh" ? ZH_FALLBACK : EN_FALLBACK;
}
function readActiveLocale(ctx) {
try {
if (ctx === null || ctx === undefined || ctx.locale === null || ctx.locale === undefined) return "en";
if (typeof ctx.locale.getLocale !== "function") return "en";
var snapshot = ctx.locale.getLocale();
if (typeof snapshot === "string" && snapshot !== "") return snapshot;
if (snapshot !== null && typeof snapshot === "object" && typeof snapshot.active === "string" && snapshot.active !== "") {
return snapshot.active;
}
return "en";
} catch (error) {
return "en";
}
}
var zh = {
"tab.title": "文档台账",
"guide.title": "文档台账",
"guide.description": "按会话查看用过与创建/修改过的文档",
"category.doc": "文档",
"category.sheet": "表格",
"category.slide": "演示",
"category.image": "图片",
"category.code": "代码",
"category.web": "网页",
"category.config": "配置",
"category.data": "数据",
"category.media": "音视频",
"category.archive": "压缩",
"category.binary": "二进制",
"category.other": "其他",
"encoding.gb18030Mixed": "GB18030 混合解码",
"search.placeholder": "搜索… 点右侧「语法」看全部写法  (Ctrl+K)",
"search.aria": "搜索文档路径、类型或会话",
"search.help": "语法",
"search.helpTitle": "搜索语法：字段前缀、AND、排除与日期",
"search.helpIntro": "点下面的例子直接套用；空格分词取 AND，同字段多个值取「或」。",
"search.helpExampleField": "ext:md 订单",
"search.helpExampleFieldTitle": "字段前缀 + 关键词：只看 md 扩展名且含「订单」的文件",
"search.helpExampleNeg": "-ext:md 说明",
"search.helpExampleNegTitle": "前缀 - 表示排除：排除 md 文件后找「说明」",
"search.helpExampleDate": "after:2026-11-01 before:2026-11-30",
"search.helpExampleDateTitle": "日期区间：按最近活动筛选（最后使用 / 更新 / 创建取最晚），不是创建时间",
"search.helpRules": "规则：ext: / type: / session: 可叠加，跨字段 AND；before: / after: 支持 YYYY-MM-DD、MM-DD（今年）、YYYY-MM、YYYY，可写 -after: 取反向区间；认不出的前缀当成普通词。",
"search.keyboardHint": "Ctrl+K 聚焦搜索 · Shift+回车看原文 · Shift+F10 打开行菜单",
"row.missingSuffix": "（文件已不存在）",
"row.menuLabel": "{name}：更多操作",
"row.ariaSuffix": "，回车打开预览，Shift+回车快速查看，Shift+F10 打开菜单",
"row.hoverHint": "　·　悬停看完整路径；右键菜单可复制完整路径",
"row.keyboardHint": "点击 = 宿主渲染 · Shift+回车 = 插件原文 · Shift+F10 = 行菜单",
"row.missingTag": "已删除",
"row.read": "读",
"row.writeSlash": "/写",
"row.onlyCreated": "建 {time}",
"row.onlyUpdated": "改 {time}",
"row.onlyUsed": "{time}",
"section.collapse": "收起这个分区",
"section.expand": "展开这个分区",
"section.sortTitle": "排序方式（再点一次收起）",
"section.sortPrefix": "排序方式：",
"section.morePrefix": "显示更多（还有 ",
"section.moreSuffix": " 行）",
"section.mergeTitle": "合并「创建 / 修改」",
"section.splitTitle": "把「创建」和「修改」拆成两个分区",
"section.merge": "合并",
"section.split": "拆开",
"section.cardAria": "，文档台账，右键打开会话菜单",
"section.usedShort": "使用 ",
"section.createdShort": " · 创建 ",
"section.modifiedShort": " · 修改 ",
"section.used": "使用过",
"section.created": "创建",
"section.modifiedOnly": "修改（仅改动）",
"section.createdModified": "创建 / 修改",
"section.crossHint": "既读过又写过的文件会在「使用过」与「创建 / 修改」两边都出现，计数含交叉，不是去重后的清单",
"section.crossShort": " · 含交叉",
"section.titleWithCount": "{title}（{count}）",
"sort.menu": "操作菜单",
"sort.lastUsed": "最近使用",
"sort.firstUsed": "首次使用",
"sort.reads": "读取次数",
"sort.exists": "存在状态",
"sort.type": "类型",
"sort.path": "路径",
"sort.createdAt": "创建时间",
"sort.updatedAt": "更新时间",
"sort.writes": "写入次数",
"sort.directionHint": " · 点当前项切方向",
"sort.toggleDirTitle": "切换升序 / 降序；也可在菜单里再点当前项",
"sort.asc": "升序",
"sort.desc": "降序",
"sort.modified": "修改排序",
"sort.createdModified": "创建 / 修改排序",
"sort.used": "使用过排序",
"frame.errorPrefix": "文档台账面板出错：",
"toast.copiedChars": "（{n} 字符）",
"toast.copiedChars_one": "（{n} 字符）",
"toast.copiedChars_other": "（{n} 字符）",
"toast.copyFailed": "复制失败：",
"toast.copiedMd": "已复制 Markdown",
"toast.copiedCsv": "已复制 CSV",
"toast.copiedPaths": "已复制路径",
"toast.copiedSummary": "已复制摘要",
"toast.copiedSessionName": "已复制会话名称",
"toast.copiedSessionId": "已复制会话 ID",
"toast.switchedTo": "已切换到「{name}」",
"toast.thisSession": "该会话",
"toast.jumpUnsupported": "这个环境不支持跳转会话",
"toast.copiedPath": "已复制路径",
"toast.openRequested": "已向宿主发送打开请求",
"toast.locateRequested": "已向宿主发送定位请求",
"toast.openWithRequested": "已向宿主发送打开方式请求",
"toast.openUnavailable": "当前运行时不可用：无法发送打开文件的请求。你仍可预览、复制路径或导出后查看。",
"toast.locateUnavailable": "当前运行时不可用：无法发送在文件管理器中定位的请求。你可以复制路径后手动打开。",
"toast.chooseUnavailable": "当前运行时不可用：无法打开选择其他程序的对话框。你可以使用可用的打开方式、预览、复制路径或导出。",
"toast.refreshed": "已刷新",
"toast.refreshFailed": "刷新失败：",
"ui.sep": "　·　",
"toast.backgroundFailed": "后台刷新失败，显示的是上次成功的数据",
"toast.retry": "重试",
"toast.copiedContent": "已复制内容",
"toast.hostPreviewUnavailable": "当前宿主没有文档预览能力，无法查看这类文件",
"export.titlePrefix": "文档台账 · ",
"export.scopeAll": "全部会话",
"export.scopeCurrent": "当前会话",
"export.query": " · 搜索「{q}」",
"export.lines": "\n行数 {lines} · 使用过 {used} · 创建 {created}",
"export.colSession": "会话",
"export.colFile": "文件",
"export.colRel": "相对路径",
"export.colAbs": "绝对路径",
"export.colRead": "读",
"export.colWrite": "写",
"export.colCreated": "创建时间",
"export.colUpdated": "修改时间",
"export.colVia": "数据通道",
"export.colNote": "收藏 / 备注",
"export.colCreatedShort": "创建",
"export.colModified": "修改",
"export.currentListWithCount": "导出当前清单（{n} 行）",
"export.currentListWithCount_one": "导出当前清单（{n} 行）",
"export.currentListWithCount_other": "导出当前清单（{n} 行）",
"export.markdown": "复制清单（Markdown 表格）",
"export.csv": "复制清单（CSV）",
"export.paths": "复制全部路径",
"export.summary": "复制摘要",
"toolbar.title": "文档台账",
"toolbar.separate": "区分会话",
"toolbar.autoDesc": "每 8 秒自动刷新（预览打开时暂停），点击暂停",
"toolbar.auto": "自动刷新",
"toolbar.paused": "已暂停",
"toolbar.export": "导出当前清单",
"toolbar.exportShort": "导出",
"toolbar.refresh": "刷新",
"theme.title": "主题：",
"theme.compact": "紧凑",
"theme.card": "卡片",
"theme.next": "主题",
"theme.pick": "选择主题",
"menu.previewInSidebar": "在侧边栏预览",
"menu.quick": "快速查看",
"menu.hostPreview": "交给宿主预览",
"menu.hostPreviewBinaryDetail": "图片 / PDF / Office / 压缩包是二进制格式，插件弹窗只会显示乱码，因此交给宿主渲染",
"menu.preview": "预览",
"menu.previewGuessed": "不提供预览（读取证据不足）",
"menu.previewGuessedDetail": "这一行没有可验证的读取 / 写入证据，可能是文本推断，也可能是旧缓存缺少来源标记；宿主只预览精确工具调用或程序文本调用产生、且能确认的文件。展开「操作记录」可以查看已有记录。",
"menu.openWith": "打开方式",
"menu.openWithGroupTitle": "这是分组标题，不是按钮；下面的程序会直接打开文件",
"menu.noApps": "没有找到为这个类型注册的程序",
"menu.default": "（默认）",
"menu.chooseOther": "选择其他程序…",
"menu.reveal": "在文件管理器中显示",
"menu.copyFullPath": "复制完整路径",
"menu.uses": "操作记录",
"menu.usesTitle": "按时间列出这次会话对这个文件的每一次读、写、交付",
"uses.title": "操作记录",
"uses.close": "关闭操作记录",
"uses.resizeGrip": "拖动调整操作记录抽屉宽度，或用左右方向键",
"uses.resizeGripTitle": "拖动左边缘调整宽度；左右方向键每次 20 像素",
"uses.loading": "正在读取操作记录…",
"uses.error": "读取操作记录失败：",
"uses.empty": "这个文件还没有任何记录",
"uses.meta": "读 {reads} 写 {writes}",
"uses.count": " {n} 次",
"uses.count_one": " {n} 次",
"uses.count_other": " {n} 次",
"uses.seq": "seq {seq}",
"uses.turn": "第 {turn} 轮",
"uses.sessionScope": "本会话",
"uses.pathScope": "跨会话（{n} 个会话）",
"uses.pathScope_one": "跨会话（{n} 个会话）",
"uses.pathScope_other": "跨会话（{n} 个会话）",
"uses.viewPath": "看跨会话",
"uses.viewSession": "看本会话",
"uses.viewPathTitle": "切换为跨会话视图：看看还有哪些会话动过这个文件",
"uses.viewSessionTitle": "切回本会话视图：只看当前会话对这个文件的操作",
"uses.truncated": "只列出最近的 {n} 个会话",
"uses.truncated_one": "只列出最近的 {n} 个会话",
"uses.truncated_other": "只列出最近的 {n} 个会话",
"uses.opRead": "读",
"uses.opWrite": "写",
"uses.opEdit": "改",
"uses.opDelete": "删",
"uses.opPresent": "交付",
"uses.opOther": "操作",
"uses.viaDispatch": "精确",
"uses.viaCode": "文本推断",
"uses.viaLiteral": "路径推断",
"menu.favourite": "收藏",
"menu.favouriteTitle": "把这个文件加入收藏；再点一次取消（收藏按绝对路径记在本机）",
"menu.note": "备注…",
"menu.noteHas": "（已有）",
"menu.noteTitle": "给这个文件写一句备注，清空即删除（只存在本机，不进台账）",
"note.prompt": "备注（清空即删除）",
"note.unavailable": "这个环境不允许输入备注",
"note.editorTitle": "编辑备注",
"note.editorHint": "写一句你自己的说明，只存在本机；清空后保存即删除。Esc 关闭面板输入层。",
"note.editorPath": "文件：",
"note.remaining": "剩余 {n} 字",
"note.remaining_one": "剩余 {n} 字",
"note.remaining_other": "剩余 {n} 字",
"note.existing": "（已有备注，修改后保存）",
"note.clearConfirm": "确定清空这条备注？清空后无法恢复。",
"note.confirmClear": "确认清空",
"note.cancel": "取消",
"note.save": "保存",
"note.fallback": "改用系统输入框",
"note.fallbackTitle": "宿主 iframe 屏蔽面板输入时，可退回系统输入框",
"filter.favourite": "收藏",
"filter.favouriteTitle": "只看我收藏的文件",
"filter.favouriteEmpty": "收藏夹里没有符合当前筛选的文件",
"filter.chipDeadReason": "{label}：当前筛选下 0 条，暂不可用",
"row.favouriteTitle": "已收藏（在行菜单里可取消）",
"row.noteTag": "备注",
"row.noteTitle": "备注：",
"toast.favouriteAdded": "已加入收藏",
"toast.favouriteRemoved": "已取消收藏",
"toast.noteSaved": "备注已保存",
"toast.noteCleared": "备注已删除",
"note.scope": "收藏与备注按本机绝对路径保存：换设备或文件重命名后不会跟着走",
"condition.favourite": "仅收藏",
"menu.copySessionName": "复制会话名称",
"menu.copySessionId": "复制会话 ID",
"menu.jumpToSession": "跳转到这个会话",
"menu.jumpToParentWith": "跳到父会话：",
"menu.jumpToParent": "跳到父会话",
"menu.jumpToChildWith": "跳到子会话：",
"preview.defaultApp": "默认程序",
"preview.lines": " {n} 行",
"preview.lines_one": " {n} 行",
"preview.lines_other": " {n} 行",
"preview.createdAt": "创建于 ",
"preview.updatedAt": "改于 ",
"preview.readWrite": "读 {reads} 写 {writes}",
"preview.truncated": "文件已截断（已读 {shown} / 共 {total}）",
"preview.continueRead": "续读下一部分",
"preview.continuing": "正在续读…",
"preview.undecodable": " {n} 个字符无法解码",
"preview.undecodable_one": " {n} 个字符无法解码",
"preview.undecodable_other": " {n} 个字符无法解码",
"preview.aria": "预览 ",
"preview.openWith": "用 {app} 打开",
"preview.chooseOther": "选择其他程序",
"preview.moreActions": "更多操作",
"preview.sidebarTitle": "在侧边栏的文档预览中打开（图片 / PDF / Office / Markdown 都由宿主渲染）",
"preview.sidebar": "侧边栏",
"preview.reloadTitle": "重新读取这个文件（没变时宿主只回 304，不重传正文）",
"preview.copyTruncated": "复制可见内容（文件已截断）",
"preview.copyContent": "复制文件内容",
"preview.copy": "复制",
"preview.close": "关闭",
"preview.loading": "加载中…",
"preview.copyPathHint": "（点击复制完整路径）",
"preview.esc": "　·　Esc 关闭",
"preview.keyboardHint": "点文件行 = 宿主渲染 · Shift+回车 = 原文弹窗 · Shift+F10 = 行菜单",
"summary.line": "会话 {sessions} · 使用 {used} · 创建 {created} · 修改 {modified} · 读 {reads} 次 · 写 {writes} 次",
"summary.totalScope": "（创建 / 修改：全部总量，不随筛选变化）",
"summary.filteredLine": "　·　筛选后{files} /{sessions}",
"summary.countFiles": " {n} 个文件",
"summary.countFiles_one": " {n} 个文件",
"summary.countFiles_other": " {n} 个文件",
"summary.countSessions": " {n} 个会话",
"summary.countSessions_one": " {n} 个会话",
"summary.countSessions_other": " {n} 个会话",
"summary.onlyRecentLine": "　（仅最近 {shown} 个会话，共 {total}）",
"summary.announceFiltered": "筛选后 {files} 个文件，{sessions} 个会话",
"summary.announceClear": "筛选已清除，共 {files} 个文件",
"summary.onlyRecentLine_one": "　（仅最近 {shown} 个会话，共 {total}）",
"summary.onlyRecentLine_other": "　（仅最近 {shown} 个会话，共 {total}）",
"summary.loadEarlier": "加载更早的会话",
"empty.mergeAll": "全部合并（按路径去重）",
"empty.noCurrent": "本会话还没有文档记录",
"empty.noDocs": "没有文档记录",
"empty.earlierNotLoaded": "；更早的会话尚未加载，可点摘要行的「加载更早的会话」",
"empty.noMatchConditions": "没有匹配当前生效条件的文档：{conditions}",
"empty.readFailed": "读取失败：",
"empty.loadingReplay": "正在重建本机台账索引，约几秒，仅首次打开或升级后发生",
"empty.loadingReplayHint": "这是预期的一次性耗时，不是卡死；请稍候，不要重复刷新面板",
"filter.typePick": "类型",
"filter.noTypes": "没有可选类型",
"filter.familySubTitle": "{family}：只筛了 {exts}（点一下改为整个{family}）",
"filter.add": "＋ 添加类型",
"filter.addClose": "收起类型",
"filter.addTitle": "打开类型选择器：按固定顺序列出当前台账里出现的类型，选中一类可就地看到它的扩展名",
"filter.tokenRemove": "移除「{name}」条件",
"filter.tokenRows": "{n} 个文件",
"filter.pickerTitle": "选择文件类型",
"filter.pickerSearch": "搜索类型或扩展名…",
"filter.pickerHeadFamilies": "{n} 类文件 · 选中一类可继续细分",
"filter.pickerHeadExtensions": "「{family}」的扩展名 · 选一个即只筛它",
"filter.pickerFamilyTitle": "{family} · {n} 个文件（点开看扩展名）",
"filter.pickerAllTitle": "改为整个「{family}」",
"filter.pickerAllFamilies": "整个家族",
"filter.pickerBack": "返回所有类型",
"filter.pickerDone": "完成",
"filter.pickerNoMatch": "没有匹配的类型",
"filter.tokenRows_one": "{n} 个文件",
"filter.tokenRows_other": "{n} 个文件",
"filter.pickerHeadFamilies_one": "{n} 类文件 · 选中一类可继续细分",
"filter.pickerHeadFamilies_other": "{n} 类文件 · 选中一类可继续细分",
"filter.pickerFamilyTitle_one": "{family} · {n} 个文件（点开看扩展名）",
"filter.pickerFamilyTitle_other": "{family} · {n} 个文件（点开看扩展名）",
"filter.noExt": "无扩展名",
"filter.moreExts": "还有 {n} 个扩展名",
"filter.moreExts_one": "还有 {n} 个扩展名",
"filter.moreExts_other": "还有 {n} 个扩展名",
"filter.fewerExts": "收起",
"filter.missingTitle": "只看磁盘上已经不存在的文件",
"filter.missingArmedEmpty": "已开启「只看已删除」，但当前筛选条件下没有已删除文件",
"filter.clearTitle": "清除类型与「已删除」筛选（搜索框里的词保留）",
"filter.clearAria": "清除筛选条件",
"filter.clear": "清除筛选",
"filter.resetAll": "全部重置",
"filter.resetAllTitle": "清除类型、视图与搜索词，连同搜索框内容一起清空",
"condition.title": "生效条件",
"condition.none": "无（未筛选）",
"condition.scope": "范围：{scope}",
"condition.queryChip": "搜索「{q}」",
"condition.sep": " · ",
"condition.remove": "移除这个条件",
"condition.dateInvalid": "日期条件未生效：{term}",
"condition.dateInvalidExample": "写法无法识别或超出范围，已忽略（不会按时间筛选）。可复制写法：before:2026-11-20、after:2026-11、after:2026、11-20（今年）",
"condition.dateBasis": "日期按「最近活动」筛选：取最后使用 / 更新 / 创建中最晚的一个，不是创建时间",
"filter.viewGroupLabel": "视图",
"filter.viewGroupTitle": "下面是视图开关（已删除 / 仅推断 / 仅收藏），它们与类型筛选分开显示",
"filter.remember": "记住视图",
"filter.rememberTitle": "开启后，重开面板会恢复这三个视图开关与搜索词；关闭时它们是临时的，每次重开重置",
"filter.scopeRemembered": "筛选口径：类型筛选会记住；视图开关与搜索词因「记住视图」已开启也会保留，重开面板后恢复",
"filter.scopeTransient": "筛选口径：类型筛选会记住；视图开关与搜索词是临时的，重开面板后重置（点「记住视图」可保留）",
"uses.showEarlier": "显示更早的 {n} 条",
"uses.showEarlier_one": "显示更早的 {n} 条",
"uses.showEarlier_other": "显示更早的 {n} 条",
"uses.showEarlierTitle": "点击加载更早的操作记录（每次 60 条）",
"annotation.export": "导出标注 JSON（收藏 / 备注）",
"annotation.exportTitle": "把收藏与备注连同文件路径导出成一个可再导入的 JSON 文件",
"annotation.import": "导入标注 JSON",
"annotation.importTitle": "从标注 JSON 恢复收藏与备注；匹配不到的路径会提示，但不会丢弃",
"annotation.empty": "还没有可导出的收藏或备注",
"annotation.pickerUnavailable": "当前环境无法选择文件，导入未开始",
"annotation.invalid": "标注 JSON 无法读取或格式不对，未导入任何内容",
"annotation.imported": "已导入 {fav} 条收藏、{note} 条备注",
"annotation.unmatched": "；其中 {n} 条路径不在当前台账（可能换了设备或文件被改名），已保留但不会显示为已收藏 / 带备注",
"annotation.unmatched_one": "；其中 {n} 条路径不在当前台账（可能换了设备或文件被改名），已保留但不会显示为已收藏 / 带备注",
"annotation.unmatched_other": "；其中 {n} 条路径不在当前台账（可能换了设备或文件被改名），已保留但不会显示为已收藏 / 带备注",
"annotation.invalidPaths": "；跳过 {n} 条无法识别的条目",
"annotation.invalidPaths_one": "；跳过 {n} 条无法识别的条目",
"annotation.invalidPaths_other": "；跳过 {n} 条无法识别的条目",
"expand.collapseTitle": "收起所有会话卡片",
"expand.expandTitle": "展开所有会话卡片",
"expand.collapse": "全部折叠",
"expand.expand": "全部展开",
"toast.close": "点击关闭",
"row.viaCode": "文本推断",
"row.viaLiteral": "路径推断",
"row.viaCodeTitle": "这一行来自程序文本扫描（启发式），不是精确的工具调用记录",
"row.viaLiteralTitle": "这一行来自程序文本里的绝对路径字面量（启发式），可能误判读写",
"row.createdConfirmed": "创建·确认",
"row.createdInferred": "创建·推断",
"row.createdConfirmedTitle": "同一次会话里写过，并作为交付物呈现过",
"row.createdInferredTitle": "第一次接触就是整文件写入且此前没有读取，因此按「新建」推断（启发式）",
"row.missingTitle": "文件已不存在。存在状态有 20 秒缓存，删除后最多 20 秒才显示；可用菜单里的「重新检查」立即刷新",
"menu.recheck": "重新检查存在状态",
"menu.recheckDetail": "绕过存在状态缓存，立刻重新 stat（force 刷新）",
"toast.rechecked": "已重新检查存在状态",
"filter.inferred": "仅推断",
"filter.inferredTitle": "只看引擎按启发式推断出来的行（创建状态为 inferred，或仅由程序文本推断）",
"filter.inferredEmpty": "已开启「仅推断」，但当前筛选条件下没有推断行",
"summary.coverage": "本台账基于工具调用推断：字面量 shell 写入可识别；动态目标 / 解压 / 无路径参数的写入可能未收录。",
"summary.generatedAt": "生成于 {time}",
"summary.updatedNow": "刚刚更新",
"summary.updatedSeconds": "更新于 {n} 秒前",
"summary.updatedSeconds_one": "更新于 {n} 秒前",
"summary.updatedSeconds_other": "更新于 {n} 秒前",
"summary.updatedMinutes": "更新于 {n} 分钟前",
"summary.updatedMinutes_one": "更新于 {n} 分钟前",
"summary.updatedMinutes_other": "更新于 {n} 分钟前",
"summary.updatedHours": "更新于 {n} 小时前",
"summary.updatedHours_one": "更新于 {n} 小时前",
"summary.updatedHours_other": "更新于 {n} 小时前",
"toolbar.pausedManual": "已暂停：手动关闭自动刷新",
"toolbar.pausedAll": "已暂停：切到「全部会话」时不轮询",
"summary.pausedAllNote": "此视图不自动刷新，点「刷新」更新",
"toolbar.pausedPreview": "已暂停：快速查看打开中",
"toolbar.pausedHidden": "已暂停：面板不可见",
"toolbar.pausedResume": "，点击恢复",
"toolbar.experimental": "实验性",
"toolbar.experimentalTitle": "实验性插件 · 仅 DSH 0.2.x rc 区间。插件 {version} · 平台 {platform} · Node {node} · 兼容声明 {compat}",
"toolbar.runtimeInfo": "插件 {version} · 平台 {platform} · 兼容 DSH {compat} · 实验性",
"degraded.desktopFiles": "缺什么：当前运行时没有可用的桌面文件集成（desktopFiles）。对你意味着什么：打开文件、在文件管理器中定位和选择打开程序不可用；预览、复制、导出和静态报告仍可使用。你可以怎么办：在本机桌面会话中使用提供该能力的宿主；Linux 仅支持本机或 SSH 隧道，请确认宿主可访问当前会话和桌面服务。",
"degraded.desktopUnavailable": "缺什么：当前运行时没有可用的系统桌面集成。对你意味着什么：打开文件、在文件管理器中定位和选择打开程序不可用；预览、复制、导出和静态报告仍可使用。你可以怎么办：使用提供桌面集成的宿主，或复制路径后在系统文件管理器中手动打开。",
"degraded.sessionQuery": "缺什么：宿主没有 sessionQuery。对你意味着什么：无法列出或重放会话，台账为空。你可以怎么办：确认 DSH 在兼容区间内，或改用静态报告查看已有数据。",
"degraded.openResource": "缺什么：宿主没有 openResource。对你意味着什么：点击文件只能打开插件自带的原文弹窗，看不到宿主的渲染视图。你可以怎么办：升级到兼容区间的 DSH，或在弹窗里用「用默认程序打开」。",
"degraded.uiWorkspace": "缺什么：宿主没有 uiWorkspace。对你意味着什么：会话卡片右键菜单里没有「跳转到会话」。你可以怎么办：升级到兼容区间的 DSH，或在宿主自己的会话列表里手动切换。",
"section.loadingRows": "… {n} 行（滚动到附近时构建）",
"section.loadingRows_one": "… {n} 行（滚动到附近时构建）",
"section.loadingRows_other": "… {n} 行（滚动到附近时构建）",
"export.metaHeader": "# 文档台账导出 · {scope} · {time}",
"export.metaFilters": "# 筛选：{filters}",
"export.metaCoverage": "# 覆盖说明：台账基于工具调用推断；字面量 shell 写入可识别，动态目标 / 解压 / 无路径参数的写入可能未收录。",
"export.metaQuery": "搜索「{q}」",
"export.metaDateInvalid": "日期条件未生效（写法无法识别，未参与筛选）：{terms}；示例 before:2026-11-20",
"export.metaDateBasis": "日期口径：最近活动（最后使用 / 更新 / 创建取最晚），非创建时间",
"export.metaNone": "无（全部）",
"export.metaInferred": "仅推断行",
"export.metaFavourite": "仅收藏",
"export.downloadMd": "下载为 Markdown 文件",
"export.downloadCsv": "下载为 CSV 文件",
"toast.downloaded": "已下载 ",
"toast.copiedText": "下载被拒绝，已改为复制到剪贴板",
"export.metaDeleted": "仅已删除",
"export.metaTypes": "类型 {types}",
"preview.binaryTitle": "这类文件（{family}）是二进制格式，插件的原文视图无法显示内容。",
"preview.binaryHint": "二进制文件 · 原文视图不可用 · 请用「交给宿主预览」",
"preview.binaryBody": "这里不输出文件内容：二进制文件按纯文本读取只会得到乱码。请点上方「交给宿主预览」，或关闭弹窗后用默认程序打开。",
"preview.hostOnly": "交给宿主预览",
"preview.hostOnlyTitle": "用 DSH 自带的文档预览渲染这个文件（图片 / PDF / Office / 压缩包等）",
"preview.hostUnavailable": "当前宿主没有 openResource 能力，无法在这里预览二进制文件；请升级到兼容区间的 DSH，或用本机程序打开。",
"preview.modeHint": "原文视图 · 非宿主渲染 · 最多 200 KB",
"preview.modeHintTitle": "本弹窗由插件自己的解码器渲染纯文本；渲染视图请点文件行或用「侧边栏」。",
"menu.previewInSidebarDetail": "在宿主文档预览里渲染（Markdown / 图片 / PDF / Office）",
"menu.quickDetail": "在本插件弹窗里看原文（最多 200 KB，按行猜编码）",
};
var en = {
"tab.title": "Doc ledger",
"guide.title": "Doc ledger",
"guide.description": "Documents used and created per session",
"category.doc": "Docs",
"category.sheet": "Sheets",
"category.slide": "Slides",
"category.image": "Images",
"category.code": "Code",
"category.web": "Web",
"category.config": "Config",
"category.data": "Data",
"category.media": "Media",
"category.archive": "Archives",
"category.binary": "Binaries",
"category.other": "Other",
"encoding.gb18030Mixed": "GB18030 mixed decoding",
"search.placeholder": "Search… click Syntax for the full grammar  (Ctrl+K)",
"search.aria": "Search document paths, types or sessions",
"search.help": "Syntax",
"search.helpTitle": "Search syntax: field prefixes, AND, exclusion and dates",
"search.helpIntro": "Click an example to apply it; space-separated terms are ANDed, multiple values in one field are ORed.",
"search.helpExampleField": "ext:md order",
"search.helpExampleFieldTitle": "Field prefix + word: only md files whose name/path contains 'order'",
"search.helpExampleNeg": "-ext:md notes",
"search.helpExampleNegTitle": "A leading - excludes: find 'notes' after excluding md files",
"search.helpExampleDate": "after:2026-11-01 before:2026-11-30",
"search.helpExampleDateTitle": "Date range: filters on last activity (latest of used / updated / created), not creation time",
"search.helpRules": "Rules: ext: / type: / session: combine with AND across fields; before: / after: accept YYYY-MM-DD, MM-DD (this year), YYYY-MM, YYYY, and -after: reverses a window; unknown prefixes stay literal words.",
"search.keyboardHint": "Ctrl+K focuses search · Shift+Enter opens raw text · Shift+F10 opens the row menu",
"row.missingSuffix": " (file no longer exists)",
"row.menuLabel": "{name}: more actions",
"row.ariaSuffix": ", Enter to preview, Shift+Enter for quick look, Shift+F10 for menu",
"row.hoverHint": "  ·  Hover for the full path; use the row menu to copy it",
"row.keyboardHint": "Click = host preview · Shift+Enter = plugin raw text · Shift+F10 = row menu",
"row.missingTag": "Deleted",
"row.read": "R",
"row.writeSlash": "/W",
"row.onlyCreated": "created {time}",
"row.onlyUpdated": "updated {time}",
"row.onlyUsed": "{time}",
"section.collapse": "Collapse this section",
"section.expand": "Expand this section",
"section.sortTitle": "Sort by (click again to close)",
"section.sortPrefix": "Sort by: ",
"section.morePrefix": "Show more (",
"section.moreSuffix": " more)",
"section.mergeTitle": "Merge Created / Modified",
"section.splitTitle": "Split Created and Modified into two sections",
"section.merge": "Merge",
"section.split": "Split",
"section.cardAria": ", document ledger, right-click for the session menu",
"section.usedShort": "Used ",
"section.createdShort": " · Created ",
"section.modifiedShort": " · Modified ",
"section.used": "Used",
"section.created": "Created",
"section.modifiedOnly": "Modified (only)",
"section.createdModified": "Created / Modified",
"section.crossHint": "A file that was both read and written appears in both Used and Created / Modified; counts include the overlap and are not deduplicated",
"section.crossShort": " · overlap",
"section.titleWithCount": "{title} ({count})",
"sort.menu": "Actions",
"sort.lastUsed": "Recently used",
"sort.firstUsed": "First used",
"sort.reads": "Read count",
"sort.exists": "Exists",
"sort.type": "Type",
"sort.path": "Path",
"sort.createdAt": "Created time",
"sort.updatedAt": "Updated time",
"sort.writes": "Write count",
"sort.directionHint": " · click again to reverse",
"sort.toggleDirTitle": "Toggle ascending / descending; you can also click the current item in the menu",
"sort.asc": "Ascending",
"sort.desc": "Descending",
"sort.modified": "Modified sort",
"sort.createdModified": "Created / Modified sort",
"sort.used": "Used sort",
"frame.errorPrefix": "Document ledger panel error: ",
"toast.copiedChars": " ({n} chars)",
"toast.copiedChars_one": " ({n} char)",
"toast.copiedChars_other": " ({n} chars)",
"toast.copyFailed": "Copy failed: ",
"toast.copiedMd": "Markdown copied",
"toast.copiedCsv": "CSV copied",
"toast.copiedPaths": "Paths copied",
"toast.copiedSummary": "Summary copied",
"toast.copiedSessionName": "Session name copied",
"toast.copiedSessionId": "Session ID copied",
"toast.switchedTo": "Switched to {name}",
"toast.thisSession": "this session",
"toast.jumpUnsupported": "Session switching is unavailable here",
"toast.copiedPath": "Path copied",
"toast.openRequested": "Open request sent to the host",
"toast.locateRequested": "Reveal request sent to the host",
"toast.openWithRequested": "Open-with request sent to the host",
"toast.openUnavailable": "Not available in this runtime: no open request can be sent. Preview, copying the path and export still work.",
"toast.locateUnavailable": "Not available in this runtime: no request to reveal the file can be sent. You can copy the path and open it manually.",
"toast.chooseUnavailable": "Not available in this runtime: the dialog for choosing another application cannot be opened. You can use an available open action, preview, copy the path or export.",
"toast.refreshed": "Refreshed",
"toast.refreshFailed": "Refresh failed: ",
"ui.sep": "  ·  ",
"toast.backgroundFailed": "Background refresh failed; showing last successful data",
"toast.retry": "Retry",
"toast.copiedContent": "Content copied",
"toast.hostPreviewUnavailable": "This host has no document preview, so this file cannot be viewed here",
"export.titlePrefix": "Doc ledger · ",
"export.scopeAll": "All sessions",
"export.scopeCurrent": "Current session",
"export.query": " · search \"{q}\"",
"export.lines": "\nRows {lines} · used {used} · created {created}",
"export.colSession": "Session",
"export.colFile": "File",
"export.colRel": "Relative path",
"export.colAbs": "Absolute path",
"export.colRead": "R",
"export.colWrite": "W",
"export.colCreated": "Created",
"export.colUpdated": "Updated",
"export.colVia": "Channel",
"export.colNote": "Star / note",
"export.colCreatedShort": "Created",
"export.colModified": "Modified",
"export.currentListWithCount": "Export current list ({n} rows)",
"export.currentListWithCount_one": "Export current list ({n} row)",
"export.currentListWithCount_other": "Export current list ({n} rows)",
"export.markdown": "Copy list (Markdown table)",
"export.csv": "Copy list (CSV)",
"export.paths": "Copy all paths",
"export.summary": "Copy summary",
"toolbar.title": "Doc ledger",
"toolbar.separate": "Group by session",
"toolbar.autoDesc": "Auto-refresh every 8s (paused while previewing); click to pause",
"toolbar.auto": "Auto",
"toolbar.paused": "Paused",
"toolbar.export": "Export current list",
"toolbar.exportShort": "Export",
"toolbar.refresh": "Refresh",
"theme.title": "Theme: ",
"theme.compact": "Compact",
"theme.card": "Card",
"theme.next": "Theme",
"theme.pick": "Choose a theme",
"menu.previewInSidebar": "Preview in sidebar",
"menu.quick": "Quick look",
"menu.hostPreview": "Open in host preview",
"menu.hostPreviewBinaryDetail": "Images / PDF / Office documents / archives are binary; the plugin dialog would only show gibberish, so the host renders them instead",
"menu.preview": "Preview",
"menu.previewGuessed": "Preview unavailable (insufficient evidence)",
"menu.previewGuessedDetail": "This row has no verifiable read/write evidence. It may be a text inference or an older cache row without a channel marker. The host only previews confirmed exact tool-call or program-text evidence; reveal and open-with remain available.",
"menu.openWith": "Open with",
"menu.openWithGroupTitle": "This is a group heading, not a button; the programs below open the file directly",
"menu.noApps": "No program registered for this file type",
"menu.default": " (default)",
"menu.chooseOther": "Choose another program…",
"menu.reveal": "Show in file manager",
"menu.copyFullPath": "Copy full path",
"menu.uses": "Operation history",
"menu.usesTitle": "Every read, write and hand-off this session made to this file, in order",
"uses.title": "Operation history",
"uses.close": "Close operation history",
"uses.resizeGrip": "Drag to resize the operation-history drawer, or use the Left/Right arrow keys",
"uses.resizeGripTitle": "Drag the left edge to resize; Left/Right arrow keys adjust by 20 px",
"uses.loading": "Loading the operation history…",
"uses.error": "Could not load the operation history: ",
"uses.empty": "No operations recorded for this file yet",
"uses.meta": "R {reads} W {writes}",
"uses.count": " {n} ops",
"uses.count_one": " {n} op",
"uses.count_other": " {n} ops",
"uses.seq": "seq {seq}",
"uses.turn": "turn {turn}",
"uses.sessionScope": "This session",
"uses.pathScope": "Across sessions ({n})",
"uses.pathScope_one": "Across sessions ({n})",
"uses.pathScope_other": "Across sessions ({n})",
"uses.viewPath": "Across sessions",
"uses.viewSession": "This session",
"uses.viewPathTitle": "Switch to across-sessions view: see which other sessions touched this file",
"uses.viewSessionTitle": "Switch back to this session: only operations recorded in this session",
"uses.truncated": "Showing the latest {n} sessions",
"uses.truncated_one": "Showing the latest {n} session",
"uses.truncated_other": "Showing the latest {n} sessions",
"uses.opRead": "read",
"uses.opWrite": "write",
"uses.opEdit": "edit",
"uses.opDelete": "delete",
"uses.opPresent": "present",
"uses.opOther": "op",
"uses.viaDispatch": "exact",
"uses.viaCode": "text-inferred",
"uses.viaLiteral": "path-inferred",
"menu.favourite": "favourite",
"menu.favouriteTitle": "Star this file; click again to unstar (stored locally, by absolute path)",
"menu.note": "Note…",
"menu.noteHas": " (has one)",
"menu.noteTitle": "Write a one-line note for this file; empty deletes it (local only, never in the ledger)",
"note.prompt": "Note (empty deletes it)",
"note.unavailable": "This environment does not allow typing a note",
"note.editorTitle": "Edit note",
"note.editorHint": "Write your own note; it stays on this machine. Save with empty text to delete. Esc closes the in-panel editor.",
"note.editorPath": "File: ",
"note.remaining": "{n} characters left",
"note.remaining_one": "{n} character left",
"note.remaining_other": "{n} characters left",
"note.existing": " (existing note - save to update)",
"note.clearConfirm": "Clear this note? It cannot be restored.",
"note.confirmClear": "Confirm clear",
"note.cancel": "Cancel",
"note.save": "Save",
"note.fallback": "Use system input",
"note.fallbackTitle": "Fall back to the system input if the host iframe blocks the in-panel editor",
"filter.favourite": "Favourites",
"filter.favouriteTitle": "Show only the files I starred",
"filter.favouriteEmpty": "No favourites match the current filters",
"filter.chipDeadReason": "{label}: 0 rows in this view, unavailable",
"row.favouriteTitle": "Starred (unstar from the row menu)",
"row.noteTag": "note",
"row.noteTitle": "Note: ",
"toast.favouriteAdded": "Added to favourites",
"toast.favouriteRemoved": "Removed from favourites",
"toast.noteSaved": "Note saved",
"toast.noteCleared": "Note deleted",
"note.scope": "Favourites and notes are stored locally by absolute path: they do not follow a device change or a file rename",
"condition.favourite": "Favourites only",
"menu.copySessionName": "Copy session name",
"menu.copySessionId": "Copy session ID",
"menu.jumpToSession": "Jump to this session",
"menu.jumpToParentWith": "Jump to parent: ",
"menu.jumpToParent": "Jump to parent",
"menu.jumpToChildWith": "Jump to child: ",
"preview.defaultApp": "Default program",
"preview.lines": " {n} lines",
"preview.lines_one": " {n} line",
"preview.lines_other": " {n} lines",
"preview.createdAt": "Created ",
"preview.updatedAt": "Updated ",
"preview.readWrite": "R {reads} W {writes}",
"preview.truncated": "File truncated ({shown} read of {total})",
"preview.continueRead": "Read next section",
"preview.continuing": "Reading more…",
"preview.undecodable": " {n} undecodable chars",
"preview.undecodable_one": " {n} undecodable char",
"preview.undecodable_other": " {n} undecodable chars",
"preview.aria": "Preview ",
"preview.openWith": "Open with {app}",
"preview.chooseOther": "Choose another program",
"preview.moreActions": "More actions",
"preview.sidebarTitle": "Open in the sidebar preview (host renders images / PDF / Office / Markdown)",
"preview.sidebar": "Sidebar",
"preview.reloadTitle": "Re-read this file (unchanged files get a 304, no body re-sent)",
"preview.copyTruncated": "Copy visible content (file truncated)",
"preview.copyContent": "Copy file content",
"preview.copy": "Copy",
"preview.close": "Close",
"preview.loading": "Loading…",
"preview.copyPathHint": " (click to copy the full path)",
"preview.esc": "  ·  Esc to close",
"preview.keyboardHint": "Click a row = host preview · Shift+Enter = raw-text dialog · Shift+F10 = row menu",
"summary.line": "Sessions {sessions} · used {used} · created {created} · modified {modified} · R {reads} · W {writes}",
"summary.totalScope": " (created / modified: totals for all sessions, unaffected by the view)",
"summary.filteredLine": "  ·  filtered{files} /{sessions}",
"summary.countFiles": " {n} files",
"summary.countFiles_one": " {n} file",
"summary.countFiles_other": " {n} files",
"summary.countSessions": " {n} sessions",
"summary.countSessions_one": " {n} session",
"summary.countSessions_other": " {n} sessions",
"summary.onlyRecentLine": "  (latest {shown} sessions of {total})",
"summary.announceFiltered": "Filtered: {files} files in {sessions} sessions",
"summary.announceClear": "Filters cleared: {files} files",
"summary.onlyRecentLine_one": "  (latest {shown} session of {total})",
"summary.onlyRecentLine_other": "  (latest {shown} sessions of {total})",
"summary.loadEarlier": "Load earlier sessions",
"empty.mergeAll": "Merge all (dedupe by path)",
"empty.noCurrent": "No document records for this session yet",
"empty.noDocs": "No document records",
"empty.earlierNotLoaded": "; earlier sessions are not loaded yet — use Load earlier sessions in the summary",
"empty.noMatchConditions": "No documents match the active conditions: {conditions}",
"empty.readFailed": "Read failed: ",
"empty.loadingReplay": "Rebuilding the local ledger index — a few seconds, only on first open or after an upgrade",
"empty.loadingReplayHint": "This one-off delay is expected, not a freeze; please wait rather than refreshing the panel",
"filter.typePick": "Type",
"filter.noTypes": "No types to pick",
"filter.familySubTitle": "{family}: narrowed to {exts} (click for all of {family})",
"filter.add": "+ Add type",
"filter.addClose": "Hide types",
"filter.addTitle": "Open the type picker: the families present in this ledger, in a fixed order; a family opens its extensions in place",
"filter.tokenRemove": "Remove the {name} condition",
"filter.tokenRows": "{n} files",
"filter.pickerTitle": "Pick file types",
"filter.pickerSearch": "Search a type or extension…",
"filter.pickerHeadFamilies": "{n} families · open one to narrow it",
"filter.pickerHeadExtensions": "Extensions of {family} · pick one to filter by it",
"filter.pickerFamilyTitle": "{family} · {n} files (open for extensions)",
"filter.pickerAllTitle": "Switch to all of {family}",
"filter.pickerAllFamilies": "Whole family",
"filter.pickerBack": "All types",
"filter.pickerDone": "Done",
"filter.pickerNoMatch": "No matching type",
"filter.tokenRows_one": "{n} file",
"filter.tokenRows_other": "{n} files",
"filter.pickerHeadFamilies_one": "{n} family · open one to narrow it",
"filter.pickerHeadFamilies_other": "{n} families · open one to narrow it",
"filter.pickerFamilyTitle_one": "{family} · {n} file (open for extensions)",
"filter.pickerFamilyTitle_other": "{family} · {n} files (open for extensions)",
"filter.noExt": "(none)",
"filter.moreExts": "{n} more extensions",
"filter.moreExts_one": "{n} more extension",
"filter.moreExts_other": "{n} more extensions",
"filter.fewerExts": "Less",
"filter.missingTitle": "Only files that no longer exist on disk",
"filter.missingArmedEmpty": "Showing deleted files only, but none match the rest of the filter",
"filter.clearTitle": "Clear type / deleted filters (keeps the search text)",
"filter.clearAria": "Clear filters",
"filter.clear": "Clear filters",
"filter.resetAll": "Reset all",
"filter.resetAllTitle": "Clear type and view filters and the search term, including the search box",
"condition.title": "Active conditions",
"condition.none": "none (no filter)",
"condition.scope": "scope: {scope}",
"condition.queryChip": "search \"{q}\"",
"condition.sep": " · ",
"condition.remove": "Remove this condition",
"condition.dateInvalid": "Date condition not applied: {term}",
"condition.dateInvalidExample": "Unrecognised or out of range, ignored (no time filtering). Copyable forms: before:2026-11-20, after:2026-11, after:2026, 11-20 (this year)",
"condition.dateBasis": "Dates filter on last activity: the latest of last used / updated / created, not the creation time",
"filter.viewGroupLabel": "Views",
"filter.viewGroupTitle": "These are view toggles (deleted / inferred / favourites), shown apart from the type filters",
"filter.remember": "Remember views",
"filter.rememberTitle": "When on, reopening the panel restores these three view toggles and the query; when off they are temporary and reset on every open",
"filter.scopeRemembered": "Scope: type filters are remembered; with Remember views on, the view toggles and query are kept and restored on reopen",
"filter.scopeTransient": "Scope: type filters are remembered; view toggles and query are temporary and reset on reopen (turn on Remember views to keep them)",
"uses.showEarlier": "Show {n} earlier",
"uses.showEarlier_one": "Show {n} earlier entry",
"uses.showEarlier_other": "Show {n} earlier entries",
"uses.showEarlierTitle": "Click to load earlier operations (60 at a time)",
"annotation.export": "Export annotations JSON (favourites / notes)",
"annotation.exportTitle": "Download favourites and notes together with their file paths as a re-importable JSON file",
"annotation.import": "Import annotations JSON",
"annotation.importTitle": "Restore favourites and notes from annotations JSON; paths that do not match are reported, never discarded",
"annotation.empty": "No favourites or notes to export yet",
"annotation.pickerUnavailable": "This environment cannot open a file picker; import did not start",
"annotation.invalid": "Annotations JSON could not be read or is malformed; nothing was imported",
"annotation.imported": "Imported {fav} favourites and {note} notes",
"annotation.unmatched": "; {n} paths are absent from the current ledger (possible device change or rename) — kept, but not shown as starred / annotated",
"annotation.unmatched_one": "; {n} path is absent from the current ledger (possible device change or rename) — kept, but not shown as starred / annotated",
"annotation.unmatched_other": "; {n} paths are absent from the current ledger (possible device change or rename) — kept, but not shown as starred / annotated",
"annotation.invalidPaths": "; skipped {n} unrecognised entries",
"annotation.invalidPaths_one": "; skipped {n} unrecognised entry",
"annotation.invalidPaths_other": "; skipped {n} unrecognised entries",
"expand.collapseTitle": "Collapse all session cards",
"expand.expandTitle": "Expand all session cards",
"expand.collapse": "Collapse all",
"expand.expand": "Expand all",
"toast.close": "Click to dismiss",
"row.viaCode": "text-inferred",
"row.viaLiteral": "path-inferred",
"row.viaCodeTitle": "This row comes from scanning program text (heuristic), not an exact tool-call record",
"row.viaLiteralTitle": "This row comes from an absolute-path literal in program text (heuristic); reads/writes may be misclassified",
"row.createdConfirmed": "created·confirmed",
"row.createdInferred": "created·inferred",
"row.createdConfirmedTitle": "Written in this session and presented as a deliverable",
"row.createdInferredTitle": "First contact was a whole-file write with no prior read, so it is inferred as a new file (heuristic)",
"row.missingTitle": "The file is gone. Existence is cached for 20 s, so a deletion may take up to 20 s to show; use Re-check in the menu to refresh now",
"menu.recheck": "Re-check existence",
"menu.recheckDetail": "Bypass the existence cache and stat the file now (forced refresh)",
"toast.rechecked": "Existence re-checked",
"filter.inferred": "Inferred only",
"filter.inferredTitle": "Only rows the engine inferred heuristically (created is inferred, or supported only by program text)",
"filter.inferredEmpty": "Inferred-only is on, but no inferred row matches the rest of the filter",
"summary.coverage": "This ledger is inferred from tool calls: literal shell writes are recognized; dynamic targets, archives and writes without a path argument may be missing.",
"summary.generatedAt": "generated at {time}",
"summary.updatedNow": "updated just now",
"summary.updatedSeconds": "updated {n}s ago",
"summary.updatedSeconds_one": "updated {n}s ago",
"summary.updatedSeconds_other": "updated {n}s ago",
"summary.updatedMinutes": "updated {n}m ago",
"summary.updatedMinutes_one": "updated {n}m ago",
"summary.updatedMinutes_other": "updated {n}m ago",
"summary.updatedHours": "updated {n}h ago",
"summary.updatedHours_one": "updated {n}h ago",
"summary.updatedHours_other": "updated {n}h ago",
"toolbar.pausedManual": "Paused: auto-refresh turned off",
"toolbar.pausedAll": "Paused: no polling in the all-sessions view",
"summary.pausedAllNote": "This view does not auto-refresh; click Refresh to update",
"toolbar.pausedPreview": "Paused: quick look is open",
"toolbar.pausedHidden": "Paused: the panel is not visible",
"toolbar.pausedResume": ", click to resume",
"toolbar.experimental": "experimental",
"toolbar.experimentalTitle": "Experimental plugin · DSH 0.2.x rc range only. Plugin {version} · platform {platform} · Node {node} · compatibility {compat}",
"toolbar.runtimeInfo": "Plugin {version} · platform {platform} · compatible with DSH {compat} · experimental",
"degraded.desktopFiles": "Missing: this runtime has no usable desktop file integration (desktopFiles). What it means: opening files, showing them in the file manager and choosing an opening application are unavailable; preview, copying, export and static reports still work. What you can do: use a host that offers this capability in a local desktop session. On Linux only local or SSH-tunnelled sessions are supported; make sure the host can reach this session and the desktop service.",
"degraded.desktopUnavailable": "Missing: this runtime has no usable system desktop integration. What it means: opening files, showing them in the file manager and choosing an opening application are unavailable; preview, copying, export and static reports still work. What you can do: use a host that provides desktop integration, or copy the path and open it manually in your system file manager.",
"degraded.sessionQuery": "Missing: the host has no sessionQuery. What it means: sessions cannot be listed or replayed, so the ledger is empty. What you can do: check that DSH is inside the compatible range, or use a static report for existing data.",
"degraded.openResource": "Missing: the host has no openResource. What it means: clicking a file only opens the plugin's raw-text dialog, with no rendered view. What you can do: upgrade to a DSH build inside the compatible range, or use Open with default program in the dialog.",
"degraded.uiWorkspace": "Missing: the host has no uiWorkspace. What it means: the session card menu has no Jump to session entry. What you can do: upgrade to a DSH build inside the compatible range, or switch sessions manually in the host's own list.",
"section.loadingRows": "… {n} rows (built when scrolled nearby)",
"section.loadingRows_one": "… {n} row (built when scrolled nearby)",
"section.loadingRows_other": "… {n} rows (built when scrolled nearby)",
"export.metaHeader": "# Doc ledger export · {scope} · {time}",
"export.metaFilters": "# Filters: {filters}",
"export.metaCoverage": "# Coverage: this ledger is inferred from tool calls; literal shell writes are recognized, while dynamic targets, archives and writes without a path argument may be missing.",
"export.metaQuery": "search \"{q}\"",
"export.metaDateInvalid": "Date condition not applied (unrecognised, excluded from filtering): {terms}; example before:2026-11-20",
"export.metaDateBasis": "Date basis: last activity (latest of last used / updated / created), not creation time",
"export.metaNone": "none (everything)",
"export.metaInferred": "inferred rows only",
"export.metaFavourite": "favourites only",
"export.downloadMd": "Download as a Markdown file",
"export.downloadCsv": "Download as a CSV file",
"toast.downloaded": "Saved ",
"toast.copiedText": "The download was refused; copied to the clipboard instead",
"export.metaDeleted": "deleted only",
"export.metaTypes": "types {types}",
"preview.binaryTitle": "This file ({family}) is binary; the plugin's raw-text view cannot display it.",
"preview.binaryHint": "Binary file · no raw-text view · use Open in host preview",
"preview.binaryBody": "No file content is printed here: reading binary bytes as text only produces gibberish. Use Open in host preview above, or close this dialog and open the file with its default program.",
"preview.hostOnly": "Open in host preview",
"preview.hostOnlyTitle": "Render this file with DSH's built-in document preview (images / PDF / Office / archives)",
"preview.hostUnavailable": "This host has no openResource capability, so binary files cannot be previewed here; upgrade to a DSH build in the compatible range or open the file with a local program.",
"preview.modeHint": "Raw text view · not host-rendered · first 200 KB only",
"preview.modeHintTitle": "This dialog renders plain text with the plugin's own decoder; for the rendered view click the row or use Sidebar.",
"menu.previewInSidebarDetail": "Render in the host document preview (Markdown / images / PDF / Office)",
"menu.quickDetail": "Read raw text in the plugin dialog (first 200 KB, per-line encoding guess)",
};
var artwork = {};
try {
artwork = require("@deepseek-ai/dsh-client-ui-primitives") || {};
} catch (error) {
artwork = {};
}
var tabIcon = artwork.GuideArtworkFiles || artwork.PluginArtworkDefault || null;
var APP_ICON = { explorer: "explorer", vscode: "vscode", idea: "intellij", "git-bash": "gitbash", finder: "finder" };
var REPORT_QUEUE = [];
var REPORT_QUEUE_MAX = 200;
function reportFlush() {
var queued = REPORT_QUEUE.splice(0, REPORT_QUEUE.length);
for (var i = 0; i < queued.length; i += 1) reportSend(queued[i][0], queued[i][1]);
}
function reportSend(step, detail) {
try {
var body = JSON.stringify({ step: step, detail: String(detail === undefined ? "" : detail), href: String(location.href).slice(0, 200) });
if (typeof fetch === "function") fetch(BASE + "/api/_clienterror", { method: "POST", body: body, keepalive: true }).catch(function () {});
} catch (error) {
}
}
function reportEnable(enabled) {
if (enabled === true) {
if (typeof window !== "undefined") window.__DOC_LEDGER_DEBUG__ = true;
reportFlush();
return;
}
REPORT_QUEUE.length = 0;
}
function report(step, detail) {
if (typeof window === "undefined") return;
if (window.__DOC_LEDGER_DEBUG__ === true) { reportSend(step, detail); return; }
if (window.__DOC_LEDGER_DEBUG__ === false) return;
if (REPORT_QUEUE.length < REPORT_QUEUE_MAX) REPORT_QUEUE.push([step, detail]);
}
function decodeJson(response) {
return response.json().catch(function () { return null; }).then(function (payload) {
if (!response.ok || !payload || payload.ok !== true) {
throw new Error((payload && payload.error) || "HTTP " + response.status);
}
return payload.data;
});
}
function getJson(path, init) {
var options = { headers: { accept: "application/json" }, cache: "no-store" };
if (init !== null && typeof init === "object") {
for (var key in init) {
if (Object.prototype.hasOwnProperty.call(init, key)) options[key] = init[key];
}
}
return fetch(BASE + path, options).then(decodeJson);
}
function postJson(path) {
return fetch(BASE + path, { method: "POST", headers: { accept: "application/json" }, cache: "no-store" }).then(decodeJson);
}
var RUNTIME_CONFIG = null;
var runtimeConfigListeners = new Set();
function setRuntimeConfig(data) {
RUNTIME_CONFIG = data !== null && typeof data === "object" ? data : null;
runtimeConfigListeners.forEach(function (listener) {
try { listener(RUNTIME_CONFIG); } catch (error) {  }
});
}
function runtimeConfigInfo() {
return RUNTIME_CONFIG;
}
function onRuntimeConfig(listener) {
if (typeof listener !== "function") return function () {};
if (RUNTIME_CONFIG !== null) listener(RUNTIME_CONFIG);
runtimeConfigListeners.add(listener);
return function () { runtimeConfigListeners.delete(listener); };
}
function readSessionId(props) {
try {
var direct = props && (props.sessionId || (props.session && props.session.id));
if (typeof direct === "string" && direct !== "") return direct;
var useSession = props && props.useSession;
if (typeof useSession !== "function") return null;
var picked = useSession(function (state) {
if (state === null || state === undefined) return null;
if (typeof state === "string") return state;
return state.sessionId || state.id || (state.session && state.session.id) || null;
});
if (typeof picked === "string" && picked !== "") return picked;
} catch (error) {
report("session-hook", (error && error.stack) || error);
}
return null;
}
var CATEGORY_COLOR = {
doc: "#3b6fe0",
sheet: "#12805c",
slide: "#c2640a",
image: "#8b5cf6",
code: "#0e7490",
web: "#dc2626",
config: "#64748b",
data: "#0891b2",
media: "#c026d3",
archive: "#92400e",
binary: "#525252",
other: "#94a3b8"
};
var CATEGORY_LABEL = {
doc: "category.doc",
sheet: "category.sheet",
slide: "category.slide",
image: "category.image",
code: "category.code",
web: "category.web",
config: "category.config",
data: "category.data",
media: "category.media",
archive: "category.archive",
binary: "category.binary",
other: "category.other"
};
var CATEGORY_ORDER = Object.keys(CATEGORY_LABEL);
var CATEGORY_RANK = {};
CATEGORY_ORDER.forEach(function (name, position) { CATEGORY_RANK[name] = position; });
function categoryRank(category) {
var rank = CATEGORY_RANK[category];
return rank === undefined ? CATEGORY_ORDER.length : rank;
}
function categoryColor(category) {
return CATEGORY_COLOR[category] || CATEGORY_COLOR.other;
}
function categoryLabel(category) {
var key = CATEGORY_LABEL[category] || "category.other";
return t(key);
}
function pad(value) {
return value < 10 ? "0" + value : String(value);
}
function fmtTime(ms) {
if (!ms || !isFinite(ms)) return "--";
var date = new Date(ms);
if (isNaN(date.getTime())) return "--";
var stamp = pad(date.getMonth() + 1) + "-" + pad(date.getDate()) + " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
return date.getFullYear() === new Date().getFullYear() ? stamp : date.getFullYear() + "-" + stamp;
}
function fmtBytes(bytes) {
if (typeof bytes !== "number" || !isFinite(bytes) || bytes < 0) return "";
if (bytes < 1024) return bytes + " B";
if (bytes < 1024 * 1024) {
var kb = bytes / 1024;
return (kb < 10 ? kb.toFixed(1) : Math.round(kb)) + " KB";
}
return (bytes / 1024 / 1024).toFixed(1) + " MB";
}
function encodingLabel(encoding) {
if (encoding === "utf-8+gb18030") return t("encoding.gb18030Mixed");
if (encoding === "utf-16le") return "UTF-16LE";
if (encoding === "utf-16be") return "UTF-16BE";
return null;
}
var CLIENT_SURFACES = [
{
id: "sidebarRight",
required: false,
label: function () { return t("degraded.openResource"); },
available: function (ctx) {
var sidebar = hostService(ctx || hostCtx, "sidebarRight");
return sidebar !== null && typeof sidebar.openResource === "function";
}
},
{
id: "uiWorkspace",
required: false,
label: function () { return t("degraded.uiWorkspace"); },
available: function (ctx) {
var workspace = hostService(ctx || hostCtx, "uiWorkspace");
return workspace !== null && typeof workspace.openSession === "function";
}
},
{
id: "locale",
required: true,
available: function (ctx) { return hostService(ctx, "locale") !== null; }
},
{
id: "sidebarRightTabs",
required: true,
available: function (ctx) { return hostService(ctx, "sidebarRightTabs") !== null; }
},
{
id: "slots",
required: true,
available: function (ctx) { return hostService(ctx, "slots") !== null; }
}
];
var hostCtx = null;
function hostService(ctx, name) {
if (ctx === null || ctx === undefined) return null;
try {
if (typeof ctx.get === "function") {
var viaGet = ctx.get(name);
if (viaGet !== undefined && viaGet !== null) return viaGet;
}
} catch (error) {
return null;
}
try {
var direct = ctx[name];
return direct === undefined || direct === null ? null : direct;
} catch (error) {
return null;
}
}
function clientSurfaceAvailable(entry) {
if (entry === null || entry === undefined) return false;
try {
return entry.available(hostCtx) === true;
} catch (error) {
return false;
}
}
function clientSurfaceOf(id) {
for (var i = 0; i < CLIENT_SURFACES.length; i++) {
if (CLIENT_SURFACES[i].id === id) return CLIENT_SURFACES[i];
}
return null;
}
function clientHostSurface(id) {
return clientSurfaceAvailable(clientSurfaceOf(id));
}
function clientHostMissing() {
var missing = [];
for (var i = 0; i < CLIENT_SURFACES.length; i++) {
var surface = CLIENT_SURFACES[i];
if (surface.required === true || typeof surface.label !== "function") continue;
if (clientSurfaceAvailable(surface)) continue;
missing.push({ id: surface.id, label: surface.label });
}
return missing;
}
function clientRequiredMissing(ctx) {
var missing = [];
for (var i = 0; i < CLIENT_SURFACES.length; i++) {
var surface = CLIENT_SURFACES[i];
if (surface.required !== true) continue;
var present = false;
try {
present = surface.available(ctx) === true;
} catch (error) {
present = false;
}
if (!present) missing.push(surface.id);
}
return missing.join(",");
}
function canJumpToSession() {
return clientHostSurface("uiWorkspace");
}
function jumpToSession(sessionId) {
if (!canJumpToSession()) return false;
if (typeof sessionId !== "string" || sessionId === "") return false;
var workspace = hostService(hostCtx, "uiWorkspace");
if (workspace === null || typeof workspace.openSession !== "function") return false;
try {
workspace.openSession(sessionId);
return true;
} catch (error) {
report("session-jump-error", (error && error.message) || error);
return false;
}
}
function hostFileAddress(sessionId, path, dialect) {
var encodeSegment = function (segment) {
return encodeURIComponent(segment).replace(/%3A/gi, ":");
};
var raw = String(path);
var normalized = resolveDialect(dialect) === "win32"
? raw.replace(/\\/g, "/").replace(/^(?:\.\/)+/, "")
: raw.replace(/^(?:\.\/)+/, "");
return "dsh-resource://file/session/" + encodeSegment(String(sessionId)) + "/" +
normalized.split("/").map(encodeSegment).join("/");
}
function hostPreviewReady() {
return clientHostSurface("sidebarRight");
}
function hostPreviewOpen(file, sessionId) {
if (file === null || file === undefined || file.path === undefined) return false;
if (!hostPreviewReady()) return false;
var sidebar = hostService(hostCtx, "sidebarRight");
if (sidebar === null || typeof sidebar.openResource !== "function") return false;
try {
sidebar.openResource(hostFileAddress(sessionId || file.sessionId, file.path));
return true;
} catch (error) {
report("host-preview-error", (error && error.message) || error);
return false;
}
}
function foldCase(text) {
var lowered = "";
var map = [];
var index = 0;
while (index < text.length) {
var width = 1;
var unit = text.charAt(index);
var code = text.charCodeAt(index);
if (code >= 0xD800 && code <= 0xDBFF && index + 1 < text.length) {
var next = text.charCodeAt(index + 1);
if (next >= 0xDC00 && next <= 0xDFFF) { width = 2; unit = text.slice(index, index + 2); }
}
var folded = unit.toLowerCase();
for (var k = 0; k < folded.length; k += 1) map.push({ start: index, width: width });
lowered += folded;
index += width;
}
return { text: lowered, map: map };
}
function highlight(text, query) {
var value = String(text === null || text === undefined ? "" : text);
var terms = termsOf(query);
if (terms.length === 0) return value;
var folded = foldCase(value);
var lower = folded.text;
var ranges = [];
for (var t = 0; t < terms.length; t += 1) {
var term = terms[t];
var at = lower.indexOf(term);
while (at !== -1) {
var first = folded.map[at];
var last = folded.map[at + term.length - 1];
ranges.push([first.start, last.start + last.width]);
at = lower.indexOf(term, at + term.length);
}
}
if (ranges.length === 0) return value;
ranges.sort(function (left, right) { return left[0] - right[0]; });
var merged = [];
for (var r = 0; r < ranges.length; r += 1) {
var last = merged[merged.length - 1];
if (last !== undefined && ranges[r][0] <= last[1]) {
last[1] = Math.max(last[1], ranges[r][1]);
} else {
merged.push(ranges[r]);
}
}
var parts = [];
var cursor = 0;
for (var m = 0; m < merged.length; m += 1) {
if (merged[m][0] > cursor) parts.push(value.slice(cursor, merged[m][0]));
parts.push(react.createElement("mark", { key: "h" + parts.length, style: S.mark }, value.slice(merged[m][0], merged[m][1])));
cursor = merged[m][1];
}
if (cursor < value.length) parts.push(value.slice(cursor));
return parts;
}
function shortPath(dir, max) {
if (!dir) return "";
if (dir.length <= max) return dir;
return "…" + dir.slice(dir.length - max + 1);
}
function readDarkScheme() {
try {
if (typeof document !== "undefined") {
var html = document.documentElement;
var body = document.body;
if (html !== null && html.getAttribute("data-ds-theme-source") === "dark") return true;
if (html !== null && html.getAttribute("data-ds-theme-source") === "light") return false;
if (body !== null && body.hasAttribute("data-ds-dark-theme")) return true;
if (html !== null) {
var scheme = getComputedStyle(html).colorScheme;
if (scheme === "dark") return true;
if (scheme === "light") return false;
}
}
if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
return window.matchMedia("(prefers-color-scheme: dark)").matches === true;
}
} catch (error) {
}
return false;
}
var COLOR_MIX_SUPPORTED = (function () {
try {
if (typeof CSS === "undefined" || CSS === null || typeof CSS.supports !== "function") return false;
return CSS.supports("color", "color-mix(in oklab, red 50%, transparent)") === true;
} catch (error) {
return false;
}
})();
function supportsColorMix() {
return COLOR_MIX_SUPPORTED === true;
}
var HOST = {
text: "var(--dsw-alias-label-primary, #1c1f23)",
textDim: "var(--dsw-alias-label-secondary, #5c626b)",
textFaint: "var(--dsw-alias-label-secondary, #8a919b)",
bg: "var(--dsw-alias-bg-layer-1, #ffffff)",
bgSoft: "var(--dsw-alias-bg-layer-2, #f4f5f7)",
bgBase: "var(--dsw-alias-bg-base, #ffffff)",
bgOverlay: "var(--dsw-alias-bg-overlay, #ffffff)",
border: "var(--dsw-alias-border-l1, #dfe3e8)",
borderStrong: "var(--dsw-alias-border-l2, #c7ccd4)",
accent: "var(--dsw-alias-brand-primary, #3b6fe0)",
info: "var(--dsw-alias-state-info-primary, #2f7fb8)",
danger: "var(--dsw-alias-state-error-primary, #c0392b)",
success: "var(--dsw-alias-state-success-primary, #12805c)",
warn: "var(--dsw-alias-state-warn-primary, #a86512)"
};
var prefersDark = readDarkScheme();
function schemeIsDark() {
prefersDark = readDarkScheme();
return prefersDark;
}
var LIGHT = {
text: "#1c1f23", textDim: "#5c626b", textFaint: "#8a919b",
bg: "#ffffff", bgSoft: "#f4f5f7", bgBase: "#ffffff", bgOverlay: "#ffffff",
border: "#dfe3e8", borderStrong: "#c7ccd4",
accent: "#3b6fe0", info: "#2f7fb8", danger: "#c0392b", success: "#12805c", warn: "#a86512"
};
var DARK = {
text: "#e6e8ec", textDim: "#a3a9b3", textFaint: "#767d88",
bg: "#1e2126", bgSoft: "#171a1e", bgBase: "#131518", bgOverlay: "#262a30",
border: "#343941", borderStrong: "#444b55",
accent: "#6b93ff", info: "#7fb3d9", danger: "#ff6b6b", success: "#4ec9a0", warn: "#e0a030"
};
var TOKEN = HOST;
function accentFor(dark) {
return dark ? "#6b93ff" : "#3b6fe0";
}
var ACCENT = accentFor(prefersDark);
function palette() {
var dark = schemeIsDark();
var backdrop = dark
? "color-mix(in oklab, " + TOKEN.bg + " 72%, #000)"
: "color-mix(in oklab, " + TOKEN.bg + " 94%, #000)";
var accent = ACCENT;
return {
text: TOKEN.text,
textDim: TOKEN.textDim,
textFaint: TOKEN.textFaint,
bg: TOKEN.bg,
bgSoft: backdrop,
bgBase: TOKEN.bgBase,
bgOverlay: TOKEN.bgOverlay,
border: TOKEN.border,
borderStrong: TOKEN.borderStrong,
borderSoft: "color-mix(in oklab, " + TOKEN.border + " 55%, transparent)",
accent: accent,
info: TOKEN.info,
infoSoft: "color-mix(in oklab, " + TOKEN.info + " 14%, transparent)",
infoBorder: "color-mix(in oklab, " + TOKEN.info + " 30%, transparent)",
accentSoft: "color-mix(in oklab, " + accent + " 14%, transparent)",
accentBorder: "color-mix(in oklab, " + accent + " 72%, transparent)",
danger: TOKEN.danger,
dangerSoft: "color-mix(in oklab, " + TOKEN.danger + " 16%, transparent)",
success: TOKEN.success,
successSoft: "color-mix(in oklab, " + TOKEN.success + " 14%, transparent)",
warn: TOKEN.warn,
warnSoft: "color-mix(in oklab, " + TOKEN.warn + " 14%, transparent)",
mark: "color-mix(in oklab, #facc15 45%, transparent)",
radius: { sm: "4px", md: "6px", lg: "8px", xl: "10px", xxl: "14px" },
rowHover: "color-mix(in oklab, " + accent + " 8%, transparent)",
hairline: "color-mix(in oklab, " + TOKEN.border + " 40%, transparent)",
warnBorder: "color-mix(in oklab, " + TOKEN.warn + " 30%, transparent)",
scrim: "rgba(0,0,0,0.55)",
shadowMenu: dark ? "0 8px 24px rgba(0,0,0,0.5)" : "0 8px 24px rgba(0,0,0,0.14)",
shadowToast: "0 4px 14px rgba(0,0,0,0.22)",
shadowCard: dark
? "0 1px 2px rgba(0,0,0,0.4), 0 8px 24px rgba(0,0,0,0.28)"
: "0 1px 3px rgba(0,0,0,0.08), 0 8px 24px rgba(0,0,0,0.06)",
onAccent: "#ffffff"
};
}
var ROW_H = 22;
var SCROLLBAR_CSS = [
"[data-dl-scroll] { scrollbar-color: var(--dl-scroll-thumb) var(--dl-scroll-track); scrollbar-width: thin; }",
"[data-dl-scroll]::-webkit-scrollbar { width: 8px; height: 8px; }",
"[data-dl-scroll]::-webkit-scrollbar-track { background: var(--dl-scroll-track); }",
"[data-dl-scroll]::-webkit-scrollbar-thumb { background: var(--dl-scroll-thumb); border-radius: 4px; }",
"[data-dl-scroll]::-webkit-scrollbar-thumb:hover { background: var(--dl-scroll-thumb-hover); }",
"[data-dl-scroll]::-webkit-scrollbar-corner { background: transparent; }"
].join("\n");
var HOVER_CSS = [
"[data-dl-hover-row]:hover { background: var(--dl-hover-row) !important; }",
"[data-dl-hover-card]:hover { background: var(--dl-hover-card) !important; }",
"[data-dl-hover-chip=\"off\"]:hover { background: var(--dl-hover-chip) !important; color: var(--dl-hover-chip-text) !important; }",
"[data-dl-hover-chip=\"on\"]:hover { background: var(--dl-hover-chip-on) !important; }"
].join("\n");
var A11Y_CSS = [
"@media (prefers-reduced-motion: reduce) {",
"  *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }",
"}",
"@media (forced-colors: active) {",
"  button:focus-visible, [role=\"button\"]:focus-visible, [data-row-index]:focus-visible { outline: 2px solid CanvasText !important; outline-offset: 2px !important; }",
"}"
].join("\n");
function installScrollbarStyles() {
if (typeof document === "undefined") return;
var head = document.head || (typeof document.getElementsByTagName === "function" ? document.getElementsByTagName("head")[0] : null);
if (head === null || head === undefined) return;
var tag = typeof document.getElementById === "function" ? document.getElementById("doc-ledger-scrollbars") : null;
if (tag === null || tag === undefined) {
if (typeof document.createElement !== "function") return;
tag = document.createElement("style");
tag.id = "doc-ledger-scrollbars";
tag.setAttribute("data-doc-ledger", "1");
head.appendChild(tag);
}
var css = SCROLLBAR_CSS + "\n" + HOVER_CSS + "\n" + A11Y_CSS;
if ((tag.textContent || "").indexOf(css) < 0) tag.textContent = css;
}
function scrollbarStyle(c) {
return {
scrollbarColor: c.textDim + " " + c.bgSoft,
scrollbarWidth: "thin",
"--dl-scroll-thumb": c.textDim,
"--dl-scroll-track": c.bgSoft,
"--dl-scroll-thumb-hover": c.text
};
}
function hoverStyle(c) {
return {
"--dl-hover-row": "color-mix(in oklab, " + c.textDim + " 28%, transparent)",
"--dl-hover-card": "color-mix(in oklab, " + c.textDim + " 24%, " + c.bg + ")",
"--dl-hover-chip": "color-mix(in oklab, " + c.textDim + " 28%, transparent)",
"--dl-hover-chip-text": c.text,
"--dl-hover-chip-on": "color-mix(in oklab, " + c.accent + " 32%, transparent)"
};
}
function compactStyles() {
var c = palette();
return {
root: Object.assign({ display: "flex", flexDirection: "column", height: "100%", minHeight: "320px", fontSize: "12px", color: c.text, background: c.bg, overflow: "hidden", position: "relative" }, hoverStyle(c)),
bar: { display: "flex", flexDirection: "column", gap: "4px", padding: "6px 8px", borderBottom: "1px solid " + c.borderSoft },
barRow: { display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap", minWidth: 0 },
buttonBase: { minWidth: 0, flexShrink: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
title: { fontWeight: 600, fontSize: "12px", marginRight: "2px" },
input: { flex: "1 1 120px", minWidth: "80px", height: "22px", padding: "0 7px", borderRadius: c.radius.sm, border: "1px solid " + c.border, background: "transparent", color: "inherit", fontSize: "12px" },
noteInput: { width: "100%", minHeight: "72px", resize: "vertical", boxSizing: "border-box", padding: "6px 8px", borderRadius: c.radius.sm, border: "1px solid " + c.border, background: c.bgSoft, color: "inherit", fontFamily: "inherit", fontSize: "12px", lineHeight: "17px" },
helpPanel: { flexBasis: "100%", display: "flex", flexDirection: "column", gap: "4px", padding: "6px", borderRadius: c.radius.sm, background: c.bgSoft, border: "1px solid " + c.borderSoft, color: c.textDim, fontSize: "11px", lineHeight: "15px" },
button: { height: "22px", padding: "0 8px", borderRadius: c.radius.sm, border: "1px solid transparent", background: "transparent", color: c.textDim, fontSize: "12px", cursor: "pointer", minWidth: 0, flexShrink: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
buttonOn: { height: "22px", padding: "0 8px", borderRadius: c.radius.sm, border: "1px solid transparent", background: c.accentSoft, color: c.accent, fontWeight: 600, fontSize: "12px", cursor: "pointer", minWidth: 0, flexShrink: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
summary: { display: "flex", alignItems: "center", gap: "6px", padding: "4px 8px", color: c.textDim, fontSize: "11px", borderBottom: "1px solid " + c.borderSoft },
summaryText: { flex: "1 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
summaryNote: { padding: "4px 8px", fontSize: "11px", lineHeight: "15px", color: c.warn, background: c.warnSoft, borderBottom: "1px solid " + c.borderSoft },
notice: { padding: "4px 8px", fontSize: "11px", color: c.warn, background: c.warnSoft, cursor: "pointer" },
noticeError: { padding: "4px 8px", fontSize: "11px", lineHeight: "15px", color: c.danger, background: c.dangerSoft, display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" },
noticeRetry: { border: "1px solid " + c.danger, borderRadius: c.radius.sm, background: "transparent", color: c.danger, fontSize: "11px", lineHeight: 1, height: "20px", padding: "0 8px", cursor: "pointer", fontFamily: "inherit", flex: "0 0 auto", whiteSpace: "nowrap" },
list: Object.assign({ flex: 1, overflowY: "auto", padding: "2px 4px 12px" }, scrollbarStyle(c)),
card: { border: "1px solid " + c.borderSoft, borderRadius: c.radius.sm, marginBottom: "6px", overflow: "hidden", background: c.bg },
cardHead: { display: "flex", alignItems: "center", gap: "6px", height: "26px", padding: "0 8px", cursor: "pointer", background: c.bgSoft },
cardTitle: { fontWeight: 600, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
cardMeta: { color: c.textFaint, fontSize: "11px", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" },
sectionHead: { display: "flex", alignItems: "center", gap: "6px", height: "24px", padding: "0 8px", color: c.textDim, fontSize: "11px", fontWeight: 600, userSelect: "none" },
sectionHint: { padding: "0 8px 4px", color: c.textFaint, fontSize: "10px", lineHeight: "13px" },
sectionTitle: { cursor: "pointer", flex: 1, background: "transparent", border: "none", padding: 0, margin: 0, fontFamily: "inherit", color: "inherit", textAlign: "left", fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
sortChip: { display: "inline-flex", alignItems: "center", gap: "3px", height: "18px", padding: "0 7px", borderRadius: "999px", border: "1px solid " + c.borderSoft, background: "transparent", cursor: "pointer", fontWeight: 400, whiteSpace: "nowrap", color: c.textDim, fontSize: "11px", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease", flex: "0 0 auto" },
row: { display: "flex", alignItems: "center", gap: "6px", height: ROW_H + "px", lineHeight: ROW_H + "px", padding: "0 7px", cursor: "pointer", borderRadius: c.radius.sm, flexWrap: "nowrap", minWidth: 0 },
rowAlt: { background: "transparent" },
rowMissing: { opacity: 0.5 },
mark: { background: c.mark, color: "inherit", borderRadius: "2px", padding: "0 1px" },
rowMenuBtn: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: "18px", height: "18px", marginLeft: "auto", marginRight: "-2px", flex: "0 0 auto", border: "none", borderRadius: c.radius.sm, background: "transparent", color: c.textFaint, fontSize: "13px", lineHeight: 1, cursor: "pointer", fontFamily: "inherit", padding: 0, opacity: 0.55, transition: "opacity 110ms ease, background 110ms ease" },
tagMissing: { padding: "0 4px", borderRadius: "3px", background: c.dangerSoft, color: c.danger, whiteSpace: "nowrap", flex: "0 0 auto", fontSize: "10px", lineHeight: "14px" },
filterBar: { display: "flex", alignItems: "center", gap: "4px", padding: "4px 8px", borderBottom: "1px solid " + c.borderSoft, flexWrap: "wrap" },
typeBarRow: { display: "flex", alignItems: "center", gap: "6px", width: "100%", minWidth: 0, flexWrap: "wrap" },
filterGroupDivider: { width: "1px", height: "16px", flex: "0 0 auto", background: c.border, opacity: 0.7 },
typeToken: { display: "inline-flex", alignItems: "center", height: "24px", maxWidth: "100%", padding: "0 2px 0 9px", borderRadius: "999px", border: "1px solid " + c.accentBorder, background: c.accentSoft, color: c.accent, fontSize: "11px", fontWeight: 600, whiteSpace: "nowrap", fontFamily: "inherit" },
typeTokenSub: { color: c.accent, opacity: 0.85, fontWeight: 600 },
typeTokenRemove: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: "18px", height: "18px", marginLeft: "4px", border: "none", borderRadius: "999px", background: "transparent", color: "inherit", fontSize: "11px", lineHeight: "18px", cursor: "pointer", fontFamily: "inherit", padding: 0 },
typeAddBtn: { display: "inline-flex", alignItems: "center", gap: "4px", height: "24px", padding: "0 9px", borderRadius: "999px", border: "1px dashed " + c.borderSoft, background: "transparent", color: c.textDim, fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit" },
typeAddBtnOn: { display: "inline-flex", alignItems: "center", gap: "4px", height: "24px", padding: "0 9px", borderRadius: "999px", border: "1px solid " + c.accentBorder, background: c.accentSoft, color: c.accent, fontSize: "11px", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit" },
typePicker: Object.assign({ position: "absolute", zIndex: 78, left: "8px", right: "8px", padding: "8px", borderRadius: c.radius.md, background: c.bg, border: "1px solid " + c.border, boxShadow: c.shadowMenu, maxHeight: "min(60vh, 420px)", overflowY: "auto" }, scrollbarStyle(c)),
typePickerSearch: { display: "block", width: "100%", boxSizing: "border-box", height: "26px", padding: "0 8px", marginBottom: "7px", borderRadius: c.radius.sm, border: "1px solid " + c.accentBorder, background: c.bgBase, color: c.text, fontSize: "11px", fontFamily: "inherit", outline: "none" },
typePickerHead: { display: "flex", alignItems: "center", gap: "6px", padding: "0 2px 5px", color: c.textFaint, fontSize: "10px" },
typePickerGrid: { display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap", minWidth: 0 },
typePickerFoot: { display: "flex", alignItems: "center", gap: "6px", marginTop: "8px", paddingTop: "7px", borderTop: "1px solid " + c.borderSoft },
typePickerBack: { display: "inline-flex", alignItems: "center", gap: "4px", height: "22px", padding: "0 8px", border: "1px solid " + c.borderSoft, borderRadius: c.radius.sm, background: "transparent", color: c.textDim, fontSize: "11px", cursor: "pointer", fontFamily: "inherit" },
typePickerNote: { color: c.textFaint, fontSize: "10px", marginLeft: "auto" },
extBar: { display: "flex", alignItems: "center", gap: "4px", padding: "4px 8px 4px 10px", flexWrap: "wrap", marginLeft: "8px", borderLeft: "2px solid " + c.accentSoft },
typeRowWrap: { display: "grid", gridTemplateColumns: "auto 1fr", alignItems: "start", columnGap: "6px", rowGap: "4px", width: "100%" },
typeRowChips: { display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap", rowGap: "4px", minWidth: 0 },
typeChip: { display: "inline-flex", alignItems: "center", gap: "4px", height: "24px", padding: "0 9px", borderRadius: "999px", border: "1px solid " + c.borderSoft, background: "transparent", color: c.textDim, fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
typeChipOn: { display: "inline-flex", alignItems: "center", gap: "4px", height: "24px", padding: "0 9px", borderRadius: "999px", border: "1px solid " + c.accentBorder, background: c.accentSoft, color: c.accent, fontWeight: 600, fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
typeChipDead: { display: "inline-flex", alignItems: "center", gap: "4px", height: "24px", padding: "0 9px", borderRadius: "999px", border: "1px dashed " + c.borderSoft, background: "transparent", color: c.textFaint, fontSize: "11px", cursor: "not-allowed", whiteSpace: "nowrap", fontFamily: "inherit", opacity: 0.55 },
typeExtChip: { display: "inline-flex", alignItems: "center", gap: "4px", height: "22px", padding: "0 8px", borderRadius: "999px", border: "1px dashed " + c.borderSoft, background: "transparent", color: c.textFaint, fontSize: "10px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
typeExtChipOn: { display: "inline-flex", alignItems: "center", gap: "4px", height: "22px", padding: "0 8px", borderRadius: "999px", border: "1px solid " + c.accentBorder, background: c.accentSoft, color: c.accent, fontWeight: 600, fontSize: "10px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
typeExtFamily: { color: "inherit", opacity: 0.7, fontSize: "10px" },
typeExtChipMore: { display: "inline-flex", alignItems: "center", height: "22px", padding: "0 8px", borderRadius: "999px", border: "1px solid " + c.borderSoft, background: "transparent", color: c.textDim, fontSize: "10px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", fontVariantNumeric: "tabular-nums" },
typeEmptyInline: { color: c.textFaint, fontSize: "11px" },
srOnly: { position: "absolute", width: "1px", height: "1px", margin: "-1px", padding: 0, border: 0, overflow: "hidden", clip: "rect(0 0 0 0)", clipPath: "inset(50%)", whiteSpace: "nowrap" },
typeSelectedChip: { display: "inline-flex", alignItems: "center", gap: "2px", maxWidth: "160px", height: "18px", padding: "0 2px 0 7px", borderRadius: "999px", background: c.accentSoft, color: c.accent, fontSize: "10px", fontWeight: 600, border: "1px solid " + c.accentBorder },
typeSelectedClear: { border: "none", background: "transparent", color: c.accent, cursor: "pointer", fontSize: "12px", lineHeight: 1, padding: "0 4px", fontFamily: "inherit", opacity: 0.75 },
filterLabel: { color: c.textFaint, fontSize: "11px", lineHeight: "18px", whiteSpace: "nowrap" },
filterChip: { display: "inline-flex", alignItems: "center", gap: "4px", height: "18px", padding: "0 8px", borderRadius: "999px", border: "1px solid " + c.borderSoft, background: "transparent", color: c.textDim, fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
filterChipOn: { display: "inline-flex", alignItems: "center", gap: "4px", height: "18px", padding: "0 8px", borderRadius: "999px", border: "1px solid " + c.accentBorder, background: c.accentSoft, color: c.accent, fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
chipCount: { color: c.textFaint, fontSize: "10px", fontVariantNumeric: "tabular-nums" },
chipCountOn: { color: c.accent, fontSize: "10px", fontWeight: 600, fontVariantNumeric: "tabular-nums" },
filterDivider: { width: "1px", height: "12px", background: c.borderSoft, flex: "0 0 auto", margin: "0 1px" },
filterAction: { display: "inline-flex", alignItems: "center", gap: "4px", height: "18px", padding: "0 6px", border: "none", borderRadius: c.radius.sm, background: "transparent", color: c.textFaint, fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
filterActionGlyph: { fontSize: "10px", opacity: 0.7 },
moreRow: { display: "flex", alignItems: "center", justifyContent: "center", height: ROW_H + "px", cursor: "pointer", color: c.accent, fontSize: "11px" },
dot: { width: "7px", height: "7px", borderRadius: "2px", flex: "0 0 auto" },
cardRail: null,
fileBadge: { display: "inline-block", flex: "0 0 auto", borderRadius: "3px", color: c.onAccent, fontWeight: 700, textAlign: "center", textTransform: "uppercase", letterSpacing: "0.02em", overflow: "hidden" },
name: { fontWeight: 500, color: c.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "46%", flex: "0 1 auto", minWidth: 0 },
dir: { color: c.textFaint, fontSize: "11px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: "1 1 0", minWidth: 0 },
io: { color: c.textFaint, whiteSpace: "nowrap", flex: "0 0 auto", fontSize: "11px", fontVariantNumeric: "tabular-nums", textAlign: "right", minWidth: "34px" },
times: { color: c.textFaint, whiteSpace: "nowrap", flex: "0 0 auto", fontVariantNumeric: "tabular-nums", fontSize: "11px", textAlign: "right", minWidth: "74px" },
tag: { padding: "0 5px", borderRadius: "3px", background: c.accentSoft, color: c.accent, whiteSpace: "nowrap", maxWidth: "88px", overflow: "hidden", textOverflow: "ellipsis", flex: "0 0 auto", fontSize: "10px" },
empty: { padding: "24px 12px", textAlign: "center", color: c.textFaint, fontSize: "12px" },
modal: { position: "fixed", inset: 0, background: c.scrim, display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: "24px" },
modalBox: { background: c.bg, color: "inherit", borderRadius: c.radius.lg, width: "min(900px, 100%)", maxHeight: "82vh", display: "flex", flexDirection: "column", overflow: "visible", border: "1px solid " + c.border, boxShadow: c.shadowMenu },
modalHead: { display: "flex", alignItems: "center", gap: "8px", padding: "8px 12px", minWidth: 0, flex: "0 0 auto", borderBottom: "1px solid " + c.borderSoft },
pre: Object.assign({ margin: 0, padding: "10px 12px", overflow: "auto", fontSize: "12px", lineHeight: 1.55, fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace", whiteSpace: "pre-wrap", wordBreak: "break-word", flex: "1 1 auto", minHeight: 0 }, scrollbarStyle(c)),
modalFoot: { padding: "5px 12px", borderTop: "1px solid " + c.borderSoft, fontSize: "11px", lineHeight: "16px", color: c.textFaint, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: "0 0 auto" },
modalMeta: { padding: "4px 12px", fontSize: "11px", lineHeight: "16px", color: c.textDim, borderBottom: "1px solid " + c.borderSoft, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: "0 0 auto" },
modalWarn: { padding: "4px 12px", fontSize: "11px", lineHeight: "16px", color: c.warn, background: c.warnSoft, borderBottom: "1px solid " + c.warnBorder, flex: "0 0 auto" },
menu: Object.assign({ position: "absolute", zIndex: 80, padding: "3px", borderRadius: c.radius.md, background: c.bg, border: "1px solid " + c.border, boxShadow: c.shadowMenu }, scrollbarStyle(c)),
menuItem: { display: "flex", alignItems: "center", gap: "8px", height: "26px", padding: "0 8px", borderRadius: c.radius.sm, cursor: "pointer", whiteSpace: "nowrap", fontSize: "12px" },
menuLabel: { padding: "4px 8px 2px", color: c.textFaint, fontSize: "11px" },
menuSep: { height: "1px", margin: "3px 2px", background: c.borderSoft },
menuPath: { padding: "2px 8px 4px", color: c.textFaint, fontSize: "11px", maxWidth: "280px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
appIcon: { position: "relative", width: "16px", height: "16px", flex: "0 0 auto", display: "inline-block" },
headActions: { display: "flex", alignItems: "center", gap: "6px", flex: "0 0 auto" },
split: { position: "relative", display: "flex", alignItems: "stretch" },
splitMain: { display: "flex", alignItems: "center", gap: "6px", height: "24px", padding: "0 9px", borderRadius: c.radius.sm + " 0 0 " + c.radius.sm, border: "1px solid " + c.border, background: "transparent", color: "inherit", fontSize: "12px", cursor: "pointer", whiteSpace: "nowrap" },
splitArrow: { height: "24px", padding: "0 5px", borderRadius: "0 " + c.radius.sm + " " + c.radius.sm + " 0", border: "1px solid " + c.border, borderLeft: "none", background: "transparent", color: "inherit", fontSize: "10px", cursor: "pointer" },
dropdown: Object.assign({ position: "absolute", right: 0, top: "calc(100% + 4px)", width: "230px", maxHeight: "280px", overflowY: "auto", padding: "3px", borderRadius: c.radius.md, background: c.bg, border: "1px solid " + c.border, boxShadow: c.shadowMenu, zIndex: 85 }, scrollbarStyle(c)),
toast: { position: "absolute", left: "10px", right: "10px", bottom: "10px", padding: "7px 10px", borderRadius: c.radius.md, color: c.onAccent, fontSize: "12px", zIndex: 70, wordBreak: "break-word", boxShadow: c.shadowToast },
toastOk: { background: c.success, color: c.onAccent },
toastError: { background: c.danger, color: c.onAccent },
createdTag: { padding: "0 4px", borderRadius: "3px", background: c.successSoft, color: c.success, whiteSpace: "nowrap", flex: "0 0 auto", fontSize: "10px", lineHeight: "14px" },
inferredTag: { padding: "0 4px", borderRadius: "3px", background: c.warnSoft, color: c.warn, whiteSpace: "nowrap", flex: "0 0 auto", fontSize: "10px", lineHeight: "14px" },
freshness: { color: c.textFaint, fontSize: "11px", whiteSpace: "nowrap", flex: "0 0 auto", fontVariantNumeric: "tabular-nums" },
coverage: { padding: "3px 8px 4px", color: c.textFaint, fontSize: "11px", lineHeight: "14px", borderBottom: "1px solid " + c.borderSoft },
degraded: { padding: "5px 8px", fontSize: "11px", lineHeight: "15px", color: c.info, background: c.infoSoft, borderBottom: "1px solid " + c.infoBorder },
skeleton: { padding: "4px 10px 8px", color: c.textFaint, fontSize: "10px", lineHeight: "16px" },
skeletonRow: { height: ROW_H + "px", margin: "1px 0", borderRadius: c.radius.sm, background: c.hairline, opacity: 0.75, display: "flex", alignItems: "center", gap: "6px" },
skeletonGlyph: { width: "16px", height: "16px", borderRadius: "3px", background: c.hairline, flex: "0 0 auto" },
skeletonBar: { height: "8px", borderRadius: c.radius.sm, background: c.hairline },
experimental: { color: c.textFaint, fontSize: "10px", whiteSpace: "nowrap", opacity: 0.8 },
conditionBar: { display: "flex", alignItems: "center", gap: "4px", padding: "3px 8px 4px", borderBottom: "1px solid " + c.borderSoft, flexWrap: "wrap", rowGap: "3px" },
conditionLabel: { color: c.textFaint, fontSize: "10px", whiteSpace: "nowrap" },
conditionNone: { color: c.textFaint, fontSize: "10px", fontStyle: "italic" },
conditionChip: { display: "inline-flex", alignItems: "center", gap: "2px", maxWidth: "190px", height: "18px", padding: "0 2px 0 7px", borderRadius: "999px", background: c.accentSoft, color: c.accent, fontSize: "10px", fontWeight: 600, border: "1px solid " + c.accentBorder, whiteSpace: "nowrap" },
conditionHint: { flexBasis: "100%", color: c.textFaint, fontSize: "10px", lineHeight: "14px" },
viewGroupLabel: { alignSelf: "center", padding: "0 3px", marginLeft: "2px", color: c.textFaint, fontSize: "10px", whiteSpace: "nowrap", borderLeft: "1px solid " + c.border, opacity: 0.85 },
conditionRemove: { border: "none", background: "transparent", color: c.accent, cursor: "pointer", fontSize: "12px", lineHeight: 1, padding: "0 4px", fontFamily: "inherit", opacity: 0.75 },
usesBox: { position: "absolute", top: 0, right: 0, bottom: 0, width: "min(340px, 100%)", boxSizing: "border-box", display: "flex", flexDirection: "column", background: c.bg, borderLeft: "1px solid " + c.border, boxShadow: c.shadowMenu, zIndex: 55 },
usesResizeGrip: { position: "absolute", left: 0, top: 0, bottom: 0, width: "10px", cursor: "col-resize", zIndex: 2, display: "flex", alignItems: "center", justifyContent: "center", background: "transparent", touchAction: "none" },
usesResizeBar: { width: "3px", height: "32px", borderRadius: "2px", background: c.borderStrong, opacity: 0.8, flex: "0 0 auto" },
usesHead: { display: "flex", alignItems: "center", gap: "6px", padding: "7px 10px", borderBottom: "1px solid " + c.borderSoft, flex: "0 0 auto", minWidth: 0 },
usesTitle: { fontSize: "12px", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0, flex: "1 1 auto" },
usesMeta: { padding: "4px 10px", fontSize: "10px", lineHeight: "15px", color: c.textFaint, borderBottom: "1px solid " + c.borderSoft, flex: "0 0 auto" },
usesList: Object.assign({ margin: 0, padding: "4px 0 10px", listStyle: "none", overflowY: "auto", flex: "1 1 auto", minHeight: 0 }, scrollbarStyle(c)),
useRow: { display: "flex", alignItems: "baseline", gap: "6px", padding: "3px 10px", fontSize: "11px", lineHeight: "16px" },
useTime: { color: c.textFaint, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", flex: "0 0 auto" },
useOp: { padding: "0 5px", borderRadius: "3px", fontSize: "10px", lineHeight: "15px", whiteSpace: "nowrap", flex: "0 0 auto" },
useTurn: { color: c.textFaint, fontSize: "10px", whiteSpace: "nowrap", flex: "0 0 auto" },
useBadge: { display: "inline-flex", alignItems: "center", gap: "2px", border: "none", background: "transparent", color: "inherit", font: "inherit", padding: 0, cursor: "pointer" },
useBadgeOn: { color: c.accent },
focusRing: supportsColorMix() ? "color-mix(in oklab, " + TOKEN.accent + " 55%, transparent)" : TOKEN.accent,
hoverWash: "color-mix(in oklab, " + TOKEN.textDim + " 22%, transparent)",
ghostLabel: TOKEN.textDim,
menuHover: c.rowHover,
checkMark: TOKEN.accent
};
}
function cardStyles() {
var c = palette();
var base = compactStyles();
return Object.assign({}, base, {
root: Object.assign({}, base.root, { fontSize: "13px", background: c.bgSoft }),
bar: Object.assign({}, base.bar, { gap: "6px", padding: "10px 12px", borderBottom: "none", background: c.bg }),
barRow: Object.assign({}, base.barRow, { gap: "6px" }),
title: Object.assign({}, base.title, { fontWeight: 700, fontSize: "14px" }),
input: Object.assign({}, base.input, { height: "26px", padding: "0 10px", borderRadius: c.radius.xl, background: c.bgSoft, border: "1px solid transparent" }),
button: Object.assign({}, base.button, { height: "26px", padding: "0 10px", borderRadius: c.radius.xl, background: c.bgSoft }),
buttonOn: Object.assign({}, base.buttonOn, { height: "26px", padding: "0 10px", borderRadius: c.radius.xl }),
summary: Object.assign({}, base.summary, { padding: "6px 12px", borderBottom: "none" }),
notice: Object.assign({}, base.notice, { padding: "7px 12px", borderRadius: c.radius.lg, margin: "0 8px 6px" }),
list: Object.assign({}, base.list, { padding: "10px 10px 20px" }),
card: (function () {
var style = Object.assign({}, base.card, {
border: "none", borderLeft: "3px solid " + c.accent,
marginBottom: "12px", boxShadow: c.shadowCard, background: c.bg, overflow: "hidden"
});
delete style.borderRadius;
style.borderTopLeftRadius = "0";
style.borderBottomLeftRadius = "0";
style.borderTopRightRadius = c.radius.xxl;
style.borderBottomRightRadius = c.radius.xxl;
return style;
})(),
cardHead: Object.assign({}, base.cardHead, { height: "36px", padding: "0 12px", background: "transparent" }),
cardTitle: Object.assign({}, base.cardTitle, { fontSize: "13px" }),
sectionHead: Object.assign({}, base.sectionHead, { height: "30px", padding: "0 12px" }),
row: Object.assign({}, base.row, { height: "28px", lineHeight: "28px", padding: "0 12px 0 21px", borderRadius: 0 }),
filterBar: Object.assign({}, base.filterBar, { gap: "6px", padding: "6px 12px", borderBottom: "none" }),
filterChip: Object.assign({}, base.filterChip, { height: "22px", padding: "0 10px", background: c.bg }),
filterChipOn: Object.assign({}, base.filterChipOn, { height: "22px", padding: "0 10px" }),
name: Object.assign({}, base.name, { fontWeight: 600 }),
skeletonRow: Object.assign({}, base.skeletonRow, { height: "28px" }),
moreRow: Object.assign({}, base.moreRow, { height: "30px" }),
empty: Object.assign({}, base.empty, { padding: "40px 16px" })
});
}
var STYLE_THEMES = {
compact: compactStyles,
card: cardStyles
};
var THEME_ORDER = ["card", "compact"];
var currentTheme = "card";
var S = cardStyles();
var styleListeners = new Set();
function styleTheme() {
return currentTheme;
}
function refreshStyles() {
if (S === null) return;
prefersDark = readDarkScheme();
ACCENT = accentFor(prefersDark);
S = STYLE_THEMES[currentTheme]();
styleListeners.forEach(function (fn) {
try { fn(S); } catch (error) {  }
});
}
function setStyleTheme(id) {
var next = Object.prototype.hasOwnProperty.call(STYLE_THEMES, id) ? id : "card";
if (next === currentTheme && S !== null) return;
currentTheme = next;
S = STYLE_THEMES[next]();
if (typeof clearHoverArtifacts === "function") clearHoverArtifacts();
styleListeners.forEach(function (fn) {
try { fn(S); } catch (error) {  }
});
}
function useStyles() {
var state = react.useState(S);
var set = state[1];
react.useEffect(function () {
var onStyle = function (styles) { set(styles); };
styleListeners.add(onStyle);
return function () { styleListeners.delete(onStyle); };
}, []);
return S;
}
function defaultDir(key) {
return key === "type" || key === "path" || key === "exists" ? "asc" : "desc";
}
function isDesktopDialect(value) {
return value === "win32" || value === "darwin" || value === "linux";
}
function dialectFromConfig(config) {
if (config === null || typeof config !== "object") return "";
var runtime = config.runtime !== null && typeof config.runtime === "object" ? config.runtime : null;
if (runtime !== null && isDesktopDialect(runtime.dialect)) return runtime.dialect;
if (runtime !== null && isDesktopDialect(runtime.platform)) return runtime.platform;
if (isDesktopDialect(config.dialect)) return config.dialect;
return "";
}
function resolveDialect(explicit) {
if (typeof explicit === "string" && isDesktopDialect(explicit)) return explicit;
if (explicit !== null && typeof explicit === "object") {
var embedded = dialectFromConfig(explicit);
if (embedded !== "") return embedded;
}
if (typeof runtimeConfigInfo === "function") return dialectFromConfig(runtimeConfigInfo());
return "win32";
}
function darwinIdentityKey(path) {
return String(path === null || path === undefined ? "" : path)
.normalize("NFD").toUpperCase().normalize("NFD").toLowerCase().normalize("NFD");
}
function identityKey(path, dialect) {
var resolved = resolveDialect(dialect);
var text = path === null || path === undefined ? "" : String(path);
if (resolved === "win32") return text.toLowerCase();
if (resolved === "darwin") return darwinIdentityKey(text);
return text;
}
function emptyDesktopCapabilities(dialect, platform) {
return {
dialect: isDesktopDialect(dialect) ? dialect : "",
platform: typeof platform === "string" ? platform : (isDesktopDialect(dialect) ? dialect : ""),
backend: "none",
available: false,
actions: { open: false, reveal: false, choose: false, openWith: false },
icons: { app: "none", file: "none" }
};
}
function desktopCapabilities(config) {
var dialect = dialectFromConfig(config);
var runtime = config !== null && typeof config === "object" && config.runtime !== null && typeof config.runtime === "object" ? config.runtime : null;
var platform = runtime !== null && typeof runtime.platform === "string" ? runtime.platform : dialect;
var none = emptyDesktopCapabilities(dialect, platform);
if (config === null || typeof config !== "object" || config.desktop === null || typeof config.desktop !== "object") return none;
var desktop = config.desktop;
var rawActions = desktop.actions !== null && typeof desktop.actions === "object" ? desktop.actions : {};
var rawIcons = desktop.icons !== null && typeof desktop.icons === "object" ? desktop.icons : {};
if (desktop.backend === "win32") {
if (dialect !== "win32") return none;
var winAvailable = desktop.available === true;
return {
dialect: "win32", platform: platform, backend: "win32", available: winAvailable,
actions: { open: winAvailable && rawActions.open === true, reveal: winAvailable && rawActions.reveal === true, choose: winAvailable && rawActions.choose === true, openWith: winAvailable && rawActions.openWith === true },
icons: { app: winAvailable && rawIcons.app === "win32" ? "win32" : "none", file: winAvailable && rawIcons.file === "win32" ? "win32" : "none" }
};
}
if (desktop.backend === "desktopFiles") {
if (dialect !== "darwin" && dialect !== "linux") return none;
var posixAvailable = desktop.available === true;
return {
dialect: dialect, platform: platform, backend: "desktopFiles", available: posixAvailable,
actions: {
open: posixAvailable && rawActions.open === true,
reveal: posixAvailable && rawActions.reveal === true,
choose: false,
openWith: posixAvailable && rawActions.openWith === true
},
icons: { app: posixAvailable && rawIcons.app === "host" ? "host" : "none", file: "none" }
};
}
return none;
}
function currentDesktopCapabilities() {
var next = typeof runtimeConfigInfo !== "function" ? legacyWin32Capabilities() : desktopCapabilities(runtimeConfigInfo());
var previous = currentDesktopCapabilities.last || null;
if (previous !== null && previous.dialect === next.dialect && previous.platform === next.platform
&& previous.backend === next.backend && previous.available === next.available
&& previous.actions.open === next.actions.open && previous.actions.reveal === next.actions.reveal
&& previous.actions.choose === next.actions.choose && previous.actions.openWith === next.actions.openWith
&& previous.icons.app === next.icons.app && previous.icons.file === next.icons.file) return previous;
currentDesktopCapabilities.last = next;
return next;
}
function legacyWin32Capabilities() {
if (legacyWin32Capabilities.value) return legacyWin32Capabilities.value;
legacyWin32Capabilities.value = {
dialect: "win32", platform: "win32", backend: "win32", available: true,
actions: { open: true, reveal: true, choose: true, openWith: true },
icons: { app: "win32", file: "win32" }
};
return legacyWin32Capabilities.value;
}
function desktopCapabilityValue(value) {
if (value !== null && typeof value === "object") {
if (value.runtime !== undefined || value.desktop !== undefined) return desktopCapabilities(value);
if (typeof value.backend === "string" && value.actions && value.icons) return value;
}
return currentDesktopCapabilities();
}
function validHostAppIcon(icon) {
if (typeof icon !== "string" || icon.length > 1048576) return "";
var match = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(icon);
if (match === null || match[1].length % 4 !== 0) return "";
return match[1].slice(0, 12) === "iVBORw0KGgoA" ? icon : "";
}
function appIconSource(app, desktop) {
var caps = desktop !== undefined && desktop !== null ? desktopCapabilityValue(desktop) : currentDesktopCapabilities();
if (caps.icons.app === "win32") {
var id = app !== null && app !== undefined && typeof app === "object" ? app.exe : app;
return typeof id === "string" && id !== "" ? iconUrl(id) : null;
}
if (caps.icons.app === "host" && app !== null && typeof app === "object") {
var valid = validHostAppIcon(app.icon);
return valid === "" ? null : valid;
}
return null;
}
var SECTION_PREFIXES = ["u", "c", "cs", "ms"];
function sortSpecOf(prefix, usedSort, createdSort, modifiedSort) {
if (prefix === "u") return usedSort;
if (prefix === "ms") return modifiedSort;
return createdSort;
}
function rowModeOf(prefix) {
if (prefix === "u") return "used";
if (prefix === "ms") return "modified";
return "created";
}
function rowsReachable(open, rendered) {
return open !== false && rendered !== false;
}
function rowLimitOf(prefix, limits, defaultLimit) {
var value = limits === null || limits === undefined ? 0 : Number(limits[prefix]);
return value > 0 ? value : defaultLimit;
}
function clampRowIndex(from, delta, total) {
if (total <= 0) return 0;
return Math.min(total - 1, Math.max(0, from + delta));
}
function filterConditions(input) {
var source = input || {};
var query = String(source.query === null || source.query === undefined ? "" : source.query);
var typeSet = source.typeSet === null || source.typeSet === undefined ? null : source.typeSet;
var extSet = source.extSet === null || source.extSet === undefined ? null : source.extSet;
return Object.freeze({
query: query,
typeSet: typeSet,
extSet: extSet,
deletedOnly: source.deletedOnly === true,
inferredOnly: source.inferredOnly === true,
favouriteOnly: source.favouriteOnly === true,
favourites: Object.freeze(favouriteList(source.favourites, source.dialect)),
dialect: resolveDialect(source.dialect)
});
}
function filterIsActive(conditions) {
if (conditions === null || conditions === undefined) return false;
return conditions.query !== ""
|| conditions.deletedOnly === true
|| conditions.inferredOnly === true
|| conditions.favouriteOnly === true
|| (conditions.typeSet !== null && conditions.typeSet !== undefined && Object.keys(conditions.typeSet).length > 0)
|| (conditions.extSet !== null && conditions.extSet !== undefined && Object.keys(conditions.extSet).length > 0);
}
function filterSignature(conditions) {
if (conditions === null || conditions === undefined) return "";
var families = conditions.typeSet === null || conditions.typeSet === undefined
? []
: Object.keys(conditions.typeSet).filter(function (name) { return conditions.typeSet[name] === true; }).sort();
var extensions = [];
var extSet = conditions.extSet || {};
var owners = Object.keys(extSet).sort();
for (var i = 0; i < owners.length; i += 1) {
var bucket = extSet[owners[i]] || {};
var keys = Object.keys(bucket).filter(function (name) { return bucket[name] === true; }).sort();
for (var k = 0; k < keys.length; k += 1) extensions.push(owners[i] + "/" + keys[k]);
}
return JSON.stringify([conditions.query, families, extensions, conditions.deletedOnly, conditions.inferredOnly === true, conditions.favouriteOnly === true, conditions.dialect || ""]);
}
function deriveViewState(input) {
var source = input || {};
var scope = source.scope === "all" ? "all" : "current";
var separate = source.separate === true;
var autoRefresh = source.autoRefresh !== false;
var previewOpen = source.previewOpen === true;
var hidden = source.hidden === true;
var familyCount = Number(source.familyCount) || 0;
var selectedFamilyCount = Number(source.selectedFamilyCount) || 0;
var filterActive = source.filterActive === true;
var extSelectionCount = Number(source.extSelectionCount) || 0;
var theme = typeof source.theme === "string" && source.theme !== "" ? source.theme : "card";
var pauseReason = "";
if (autoRefresh !== true) pauseReason = "manual";
else if (previewOpen === true) pauseReason = "preview";
else if (scope !== "current") pauseReason = "all";
else if (hidden === true) pauseReason = "hidden";
var showFilterBar = familyCount >= 2
|| (scope === "all" && separate === true)
|| filterActive === true
|| selectedFamilyCount > 0
|| extSelectionCount > 0;
var showExtRow = selectedFamilyCount > 0 || extSelectionCount > 0;
return Object.freeze({
scope: scope,
theme: theme,
separate: separate,
pauseReason: pauseReason,
polling: pauseReason === "",
showFilterBar: showFilterBar,
showExtRow: showExtRow,
narrowed: filterActive === true,
cardsOpenByDefault: scope === "current",
emptyStateNeedsConditions: filterActive === true
});
}
function passesTypeFilter(file, conditions) {
var c = conditions || {};
var category = String(file.category || "other");
var ext = extOf(file.name || file.path || "", c.dialect);
var typeSet = c.typeSet;
var familyWanted = typeSet !== null && typeSet !== undefined && typeSet[category] === true;
var bucket = (c.extSet || {})[category];
var extWanted = bucket !== null && bucket !== undefined && bucket[ext] === true;
var filtersTypes = (typeSet !== null && typeSet !== undefined && Object.keys(typeSet).length > 0)
|| (c.extSet !== null && c.extSet !== undefined && Object.keys(c.extSet).length > 0);
if (filtersTypes === false) return true;
return familyWanted === true || extWanted === true;
}
function rowPasses(file, conditions) {
var c = conditions || {};
if (c.deletedOnly === true && file.exists !== false) return false;
if (c.inferredOnly === true && file.created !== "inferred") return false;
if (c.favouriteOnly === true && isFavourite(c.favourites, file.path, c.dialect) === false) return false;
if (passesTypeFilter(file, c) === false) return false;
return matches(file, c.query, c.dialect);
}
function deletedPasses(file, conditions) {
if (file === null || file === undefined) return false;
if (file.exists !== false) return false;
var c = conditions || {};
if (c.inferredOnly === true && file.created !== "inferred") return false;
if (c.favouriteOnly === true && isFavourite(c.favourites, file.path, c.dialect) === false) return false;
if (passesTypeFilter(file, c) === false) return false;
return matches(file, c.query, c.dialect);
}
function countDeleted(sessions, conditions) {
var total = 0;
(sessions || []).forEach(function (session) {
(session && session.files ? session.files : []).forEach(function (file) {
if (deletedPasses(file, conditions)) total += 1;
});
});
return total;
}
function inferredPasses(file, conditions) {
if (file === null || file === undefined) return false;
if (file.created !== "inferred") return false;
var c = conditions || {};
if (c.deletedOnly === true && file.exists !== false) return false;
if (c.favouriteOnly === true && isFavourite(c.favourites, file.path, c.dialect) === false) return false;
if (passesTypeFilter(file, c) === false) return false;
return matches(file, c.query, c.dialect);
}
function countInferred(sessions, conditions) {
var total = 0;
(sessions || []).forEach(function (session) {
(session && session.files ? session.files : []).forEach(function (file) {
if (inferredPasses(file, conditions)) total += 1;
});
});
return total;
}
function typeFilterOf(families, exts) {
var familyMap = {};
var source = families === null || families === undefined ? null : families;
if (source !== null && typeof source === "object") {
var names = Object.keys(source);
for (var i = 0; i < names.length; i += 1) {
if (source[names[i]] === true && names[i] !== "") familyMap[names[i]] = true;
}
}
var extMap = {};
var from = exts === null || exts === undefined ? null : exts;
if (from !== null && typeof from === "object") {
var owners = Object.keys(from);
for (var j = 0; j < owners.length; j += 1) {
var family = owners[j];
if (familyMap[family] === true) continue;
var bucket = from[family];
if (bucket === null || bucket === undefined || typeof bucket !== "object") continue;
var kept = {};
var any = false;
var keys = Object.keys(bucket);
for (var k = 0; k < keys.length; k += 1) {
if (bucket[keys[k]] === true) { kept[keys[k]] = true; any = true; }
}
if (any === true) extMap[family] = kept;
}
}
return { families: familyMap, exts: extMap };
}
function withFamilyToggled(state, family) {
var current = state === null || state === undefined ? typeFilterOf(null, null) : state;
var families = Object.assign({}, current.families);
var exts = Object.assign({}, current.exts);
if (families[family] === true) {
delete families[family];
} else {
families[family] = true;
delete exts[family];
}
return typeFilterOf(families, exts);
}
function withExtensionToggled(state, family, ext) {
var current = state === null || state === undefined ? typeFilterOf(null, null) : state;
var key = ext === null || ext === undefined ? "" : String(ext);
var families = Object.assign({}, current.families);
delete families[family];
var exts = {};
var owners = Object.keys(current.exts || {});
for (var i = 0; i < owners.length; i += 1) {
exts[owners[i]] = Object.assign({}, current.exts[owners[i]]);
}
var bucket = Object.assign({}, exts[family]);
if (bucket[key] === true) delete bucket[key]; else bucket[key] = true;
if (Object.keys(bucket).length === 0) delete exts[family]; else exts[family] = bucket;
return typeFilterOf(families, exts);
}
function withoutType(state, family, ext) {
if (ext === null || ext === undefined) return withFamilyToggled(state, family);
return withExtensionToggled(state, family, ext);
}
function familiesOf(state) {
if (state === null || state === undefined) return [];
return Object.keys(state.families || {}).filter(function (name) {
return state.families[name] === true;
}).sort();
}
function extensionsOf(state) {
if (state === null || state === undefined) return [];
var out = [];
var owners = Object.keys(state.exts || {}).sort();
for (var i = 0; i < owners.length; i += 1) {
var family = owners[i];
var bucket = state.exts[family] || {};
var keys = Object.keys(bucket).filter(function (name) { return bucket[name] === true; }).sort();
for (var k = 0; k < keys.length; k += 1) out.push({ family: family, ext: keys[k] });
}
return out;
}
function typeSelections(state) {
var out = [];
var families = familiesOf(state);
for (var i = 0; i < families.length; i += 1) out.push({ family: families[i], ext: null });
var extensions = extensionsOf(state);
for (var k = 0; k < extensions.length; k += 1) out.push(extensions[k]);
return out;
}
function extensionCensus(files, family, dialect) {
var counts = {};
(files || []).forEach(function (file) {
if (family !== null && family !== undefined && String(file.category || "other") !== family) return;
var ext = extOf(file.name || file.path || "", dialect);
counts[ext] = (counts[ext] || 0) + 1;
});
return Object.keys(counts).map(function (ext) {
return { ext: ext, count: counts[ext] };
}).sort(function (left, right) {
return right.count - left.count || left.ext.localeCompare(right.ext);
});
}
var EXT_CHIP_MAX = 8;
function extensionChips(census, max) {
var limit = max > 0 ? max : EXT_CHIP_MAX;
var list = census || [];
if (list.length <= limit + 1) return { shown: list, hidden: 0, hiddenFiles: 0, rest: [] };
var shown = list.slice(0, limit);
var rest = list.slice(limit);
return {
shown: shown,
hidden: rest.length,
hiddenFiles: rest.reduce(function (total, entry) { return total + entry.count; }, 0),
rest: rest
};
}
function isActiveRow(file) {
if (file === null || file === undefined) return false;
return (file.reads || 0) > 0 || Boolean(file.firstUsedAt) || Boolean(file.createdAt) || (file.writes || 0) > 0;
}
function hasActiveRow(files, passes) {
var list = files || [];
for (var i = 0; i < list.length; i += 1) {
if (typeof passes === "function" && !passes(list[i])) continue;
if (isActiveRow(list[i])) return true;
}
return false;
}
function nextRowLimit(current, page) {
var step = page > 0 ? page : 100;
var base = Number(current) > 0 ? Number(current) : step;
return base + step;
}
function sortFiles(files, spec) {
var key = spec.key;
var dir = spec.dir === "asc" ? 1 : -1;
var list = files.slice();
list.sort(function (left, right) {
var a;
var b;
if (key === "type") { a = String(left.category); b = String(right.category); }
else if (key === "path") { a = String(left.rel || left.path); b = String(right.rel || right.path); }
else if (key === "exists") { a = left.exists === false ? 1 : 0; b = right.exists === false ? 1 : 0; }
else if (key === "reads") { a = left.reads || 0; b = right.reads || 0; }
else if (key === "writes") { a = left.writes || 0; b = right.writes || 0; }
else if (key === "createdAt") { a = left.createdAt || 0; b = right.createdAt || 0; }
else if (key === "updatedAt") { a = left.updatedAt || 0; b = right.updatedAt || 0; }
else if (key === "firstUsed") { a = left.firstUsedAt || 0; b = right.firstUsedAt || 0; }
else { a = left.lastUsedAt || 0; b = right.lastUsedAt || 0; }
if (a === b) return String(left.name).localeCompare(String(right.name));
if (typeof a === "string") return a.localeCompare(b) * (dir < 0 ? -1 : 1);
return (a < b ? -1 : 1) * (dir < 0 ? -1 : 1);
});
return list;
}
var QUERY_CACHE = { query: null, plan: null };
var DATE_FIELDS = ["before", "after"];
function parseQuery(query) {
var text = String(query === null || query === undefined ? "" : query).trim();
var plan = { free: [], fields: { ext: [], type: [], session: [], before: [], after: [] }, negated: [] };
if (text === "") return plan;
var tokens = text.split(/\s+/);
for (var i = 0; i < tokens.length; i += 1) {
var token = tokens[i];
if (token === "") continue;
var negate = false;
var body = token;
if (body.length > 1 && body.charAt(0) === "-") {
negate = true;
body = body.slice(1);
}
var field = null;
var value = body;
var colon = body.indexOf(":");
if (colon > 0) {
var prefix = body.slice(0, colon).toLowerCase();
if (prefix === "ext" || prefix === "type" || prefix === "session" || prefix === "before" || prefix === "after") {
field = prefix;
value = body.slice(colon + 1);
}
}
if (value === "") continue;
if (field !== null) {
if (field === "before" || field === "after") {
if (negate) plan.negated.push({ field: field, value: value });
else plan.fields[field].push(value);
continue;
}
var normalized = field === "ext" ? value.replace(/^\./, "").toLowerCase() : value.toLowerCase();
if (negate) plan.negated.push({ field: field, value: normalized });
else plan.fields[field].push(normalized);
} else if (negate) {
plan.negated.push({ field: null, value: value.toLowerCase() });
} else {
plan.free.push(value.toLowerCase());
}
}
return plan;
}
function queryPlan(query) {
var text = String(query === null || query === undefined ? "" : query);
if (QUERY_CACHE.query === text) return QUERY_CACHE.plan;
var plan = parseQuery(text);
QUERY_CACHE.query = text;
QUERY_CACHE.plan = plan;
return plan;
}
function termsOf(query) {
return queryPlan(query).free.slice();
}
function parseDateToken(raw) {
var text = String(raw === null || raw === undefined ? "" : raw).trim();
if (text === "") return null;
var year = new Date().getFullYear();
var match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
if (match !== null) {
var y = Number(match[1]), m = Number(match[2]) - 1, d = Number(match[3]);
if (m < 0 || m > 11 || d < 1 || d > 31) return null;
var start = new Date(y, m, d);
if (isNaN(start.getTime()) || start.getMonth() !== m || start.getDate() !== d) return null;
return { from: start.getTime(), to: start.getTime() + 24 * 60 * 60 * 1000 - 1 };
}
match = /^(\d{1,2})-(\d{1,2})$/.exec(text);
if (match !== null) {
var mm = Number(match[1]) - 1, dd = Number(match[2]);
if (mm < 0 || mm > 11 || dd < 1 || dd > 31) return null;
var day = new Date(year, mm, dd);
if (isNaN(day.getTime()) || day.getMonth() !== mm || day.getDate() !== dd) return null;
return { from: day.getTime(), to: day.getTime() + 24 * 60 * 60 * 1000 - 1 };
}
match = /^(\d{4})-(\d{1,2})$/.exec(text);
if (match !== null) {
var my = Number(match[1]), mo = Number(match[2]) - 1;
if (mo < 0 || mo > 11) return null;
var monthStart = new Date(my, mo, 1).getTime();
if (isNaN(monthStart)) return null;
return { from: monthStart, to: new Date(my, mo + 1, 1).getTime() - 1 };
}
match = /^(\d{4})$/.exec(text);
if (match !== null) {
var yy = Number(match[1]);
return { from: new Date(yy, 0, 1).getTime(), to: new Date(yy + 1, 0, 1).getTime() - 1 };
}
return null;
}
function activityStamp(file) {
var stamps = [file.lastUsedAt, file.updatedAt, file.createdAt];
var latest = null;
for (var i = 0; i < stamps.length; i += 1) {
var value = stamps[i];
if (typeof value !== "number" || !isFinite(value) || value <= 0) continue;
if (latest === null || value > latest) latest = value;
}
return latest;
}
function dateTermMatches(file, term) {
var window = parseDateToken(term.value);
if (window === null) return true;
var stamp = activityStamp(file);
if (stamp === null) return false;
if (term.field === "before") return stamp <= window.to;
return stamp >= window.from;
}
function dateTermsOf(query) {
var text = String(query === null || query === undefined ? "" : query).trim();
var plan = queryPlan(text);
var terms = [];
DATE_FIELDS.forEach(function (field) {
plan.fields[field].forEach(function (value) {
terms.push({ field: field, value: value, negated: false, window: parseDateToken(value) });
});
});
plan.negated.forEach(function (term) {
if (term.field === "before" || term.field === "after") {
terms.push({ field: term.field, value: term.value, negated: true, window: parseDateToken(term.value) });
}
});
return terms;
}
function fieldValueMatches(file, field, value, dialect) {
if (field === "ext") return extOf(file.name || file.path || "", dialect) === value;
if (field === "type") return String(file.category || "other").toLowerCase() === value;
if (field === "session") {
var id = String(file.sessionId || "").toLowerCase();
var title = String(file.sessionTitle || "").toLowerCase();
return id.indexOf(value) >= 0 || title.indexOf(value) >= 0;
}
return false;
}
function matches(file, query, dialect) {
var plan = queryPlan(query);
var free = plan.free;
var negated = plan.negated;
var hasFieldTerm = plan.fields.ext.length > 0 || plan.fields.type.length > 0 || plan.fields.session.length > 0
|| plan.fields.before.length > 0 || plan.fields.after.length > 0;
if (free.length === 0 && negated.length === 0 && hasFieldTerm === false) return true;
var haystack = (
String(file.name) + " " + String(file.rel) + " " + String(file.path) + " " +
String(file.category) + " " + String(file.sessionTitle || "") + " " +
String(file.sessionId || "") + " " +
String(file.sessionId || "").replace(/^session-/, "")
).toLowerCase();
for (var index = 0; index < free.length; index += 1) {
if (haystack.indexOf(free[index]) === -1) return false;
}
var fields = ["ext", "type", "session"];
for (var f = 0; f < fields.length; f += 1) {
var wanted = plan.fields[fields[f]];
if (wanted.length === 0) continue;
var found = false;
for (var v = 0; v < wanted.length && found === false; v += 1) {
found = fieldValueMatches(file, fields[f], wanted[v], dialect);
}
if (found === false) return false;
}
for (var df = 0; df < DATE_FIELDS.length; df += 1) {
var dateField = DATE_FIELDS[df];
var dateTerms = plan.fields[dateField];
for (var dt = 0; dt < dateTerms.length; dt += 1) {
if (dateTermMatches(file, { field: dateField, value: dateTerms[dt] }) === false) return false;
}
}
for (var n = 0; n < negated.length; n += 1) {
var term = negated[n];
if (term.field === "before" || term.field === "after") {
if (dateTermMatches(file, term) === true) return false;
continue;
}
if (term.field === null) {
if (haystack.indexOf(term.value) >= 0) return false;
} else if (fieldValueMatches(file, term.field, term.value, dialect)) {
return false;
}
}
return true;
}
function minStamp(left, right) {
var a = typeof left === "number" && isFinite(left) ? left : null;
var b = typeof right === "number" && isFinite(right) ? right : null;
if (a === null) return b;
if (b === null) return a;
return a < b ? a : b;
}
function maxStamp(left, right) {
var a = typeof left === "number" && isFinite(left) ? left : null;
var b = typeof right === "number" && isFinite(right) ? right : null;
if (a === null) return b;
if (b === null) return a;
return a > b ? a : b;
}
function favouriteList(raw, dialect) {
var out = [];
if (!raw) return out;
var resolved = resolveDialect(dialect);
var source = typeof raw === "string" ? [raw] : (raw.length === undefined ? [] : raw);
for (var i = 0; i < source.length; i += 1) {
var entry = source[i];
if (typeof entry !== "string" || entry === "") continue;
var key = identityKey(entry, resolved);
if (out.indexOf(key) < 0) out.push(key);
}
return out;
}
function isFavourite(list, path, dialect) {
if (typeof path !== "string" || path === "") return false;
var resolved = resolveDialect(dialect);
var key = identityKey(path, resolved);
var normalized = favouriteList(list, resolved);
for (var i = 0; i < normalized.length; i += 1) {
if (normalized[i] === key) return true;
}
return false;
}
function withFavourite(list, path, on, dialect) {
var resolved = resolveDialect(dialect);
if (typeof path !== "string" || path === "") return favouriteList(list, resolved);
var key = identityKey(path, resolved);
var normalized = favouriteList(list, resolved).filter(function (entry) { return entry !== key; });
if (on === true) normalized.unshift(key);
return normalized;
}
function noteOf(notes, path, dialect) {
if (!notes || typeof notes !== "object" || typeof path !== "string" || path === "") return "";
var key = identityKey(path, resolveDialect(dialect));
var text = notes[key];
return typeof text === "string" ? text : "";
}
function canonicalNotes(notes, dialect) {
var resolved = resolveDialect(dialect);
var next = {};
var source = notes && typeof notes === "object" ? notes : {};
for (var name in source) {
if (!Object.prototype.hasOwnProperty.call(source, name)) continue;
if (typeof source[name] !== "string" || source[name] === "") continue;
next[identityKey(name, resolved)] = source[name];
}
return next;
}
function withNote(notes, path, text, dialect) {
var resolved = resolveDialect(dialect);
var next = {};
var key = typeof path === "string" ? identityKey(path, resolved) : "";
var source = notes && typeof notes === "object" ? notes : {};
for (var name in source) {
if (!Object.prototype.hasOwnProperty.call(source, name)) continue;
if (typeof source[name] !== "string" || source[name] === "") continue;
next[identityKey(name, resolved)] = source[name];
}
if (key !== "") {
var trimmed = typeof text === "string" ? text.replace(/\s+$/, "") : "";
if (trimmed === "") delete next[key];
else next[key] = trimmed;
}
return next;
}
function hydrateSessions(sessions) {
var dialect = arguments.length > 1 ? arguments[1] : undefined;
var list = Array.isArray(sessions) ? sessions : [];
var resolved = resolveDialect(dialect);
for (var index = 0; index < list.length; index += 1) {
var session = list[index];
if (session === null || session === undefined) continue;
var cwd = typeof session.cwd === "string" ? session.cwd : "";
var sessionId = String(session.sessionId || "");
var files = Array.isArray(session.files) ? session.files : [];
for (var f = 0; f < files.length; f += 1) {
var row = files[f];
if (row === null || row === undefined) continue;
var path = String(row.path || "");
if (resolved !== "") {
if (row.name === undefined || row.name === "") row.name = baseOf(path, resolved);
if (row.rel === undefined || row.rel === null) row.rel = relOf(path, cwd, resolved);
}
if (row.sessionId === undefined || row.sessionId === "") row.sessionId = sessionId;
}
}
return list;
}
function baseOf(path, dialect) {
var text = String(path || "");
var cut = resolveDialect(dialect) === "win32" ? Math.max(text.lastIndexOf("\\"), text.lastIndexOf("/")) : text.lastIndexOf("/");
return cut >= 0 ? text.slice(cut + 1) : text;
}
function relOf(path, cwd, dialect) {
var resolved = resolveDialect(dialect);
if (resolved === "win32") {
var text = String(path === null || path === undefined ? "" : path);
if (typeof cwd !== "string" || !cwd) return text;
var prefix = cwd.charAt(cwd.length - 1) === "\\" ? cwd : cwd + "\\";
return text.toLowerCase().indexOf(prefix.toLowerCase()) === 0 ? text.slice(prefix.length) : text;
}
if (typeof path !== "string" || path.charAt(0) !== "/") return path;
if (typeof cwd !== "string" || cwd.charAt(0) !== "/" || path === "/") return path;
var normalizedCwd = normalizePosixClient(cwd);
if (normalizedCwd === "") return path;
var idParts = path.replace(/\/+$/, "").split("/").slice(1);
var baseParts = normalizedCwd === "/" ? [] : normalizedCwd.split("/").slice(1);
if (idParts.length <= baseParts.length) return path;
for (var partIndex = 0; partIndex < baseParts.length; partIndex += 1) {
if (identityKey(idParts[partIndex], resolved) !== identityKey(baseParts[partIndex], resolved)) return path;
}
return idParts.slice(baseParts.length).join("/");
}
function normalizePosixClient(input) {
if (typeof input !== "string" || input.indexOf("\0") >= 0 || input.charAt(0) !== "/") return "";
var raw = input.split("/");
var parts = [];
for (var i = 0; i < raw.length; i += 1) {
var part = raw[i];
if (part === "" || part === ".") continue;
if (part === "..") { if (parts.length > 0) parts.pop(); continue; }
parts.push(part);
}
return "/" + parts.join("/");
}
function isCreatedRow(file) {
if (file === null || file === undefined) return false;
if (file.created === "confirmed" || file.created === "inferred") return true;
if (file.created === null) return false;
return Boolean(file.createdAt) && (file.reads || 0) === 0;
}
function isModifiedRow(file) {
return (file.writes || 0) > 0 && isCreatedRow(file) !== true;
}
function isWrittenRow(file) {
return Boolean(file.createdAt) || (file.writes || 0) > 0;
}
function writeBreakdown(sessions) {
var out = { written: 0, created: 0, modified: 0 };
var list = Array.isArray(sessions) ? sessions : [];
for (var s = 0; s < list.length; s += 1) {
var files = list[s] !== null && list[s] !== undefined && Array.isArray(list[s].files) ? list[s].files : [];
for (var f = 0; f < files.length; f += 1) {
if (isWrittenRow(files[f]) !== true) continue;
out.written += 1;
if (isCreatedRow(files[f]) === true) out.created += 1;
else out.modified += 1;
}
}
return out;
}
function mergeSessions(sessions) {
var byPath = new Map();
sessions.forEach(function (session) {
(session.files || []).forEach(function (file) {
var existing = byPath.get(file.path);
if (existing === undefined) {
byPath.set(file.path, Object.assign({}, file, { sessionTitle: session.title || session.sessionId, sessionId: session.sessionId, merged: true }));
return;
}
existing.reads = (existing.reads || 0) + (file.reads || 0);
existing.writes = (existing.writes || 0) + (file.writes || 0);
existing.firstUsedAt = minStamp(existing.firstUsedAt, file.firstUsedAt);
existing.lastUsedAt = maxStamp(existing.lastUsedAt, file.lastUsedAt);
existing.createdAt = minStamp(existing.createdAt, file.createdAt);
existing.updatedAt = maxStamp(existing.updatedAt, file.updatedAt);
});
});
return Array.from(byPath.values());
}
var APP_BADGE = ["#f5a623", "#0f9ce8", "#fe315d", "#1f9d55", "#a855f7", "#ef4444"];
function iconUrl(exe) {
return BASE + "/icon?path=" + encodeURIComponent(String(exe));
}
function fileIconUrl(ext) {
return BASE + "/fileicon?ext=" + encodeURIComponent(String(ext || "").toLowerCase());
}
function freshnessOf(generatedAt, now) {
if (typeof generatedAt !== "number" || !isFinite(generatedAt) || generatedAt <= 0) return null;
var at = typeof now === "number" && isFinite(now) ? now : Date.now();
var seconds = Math.max(0, Math.round((at - generatedAt) / 1000));
if (seconds < 5) return { unit: "now", n: 0 };
if (seconds < 60) return { unit: "seconds", n: seconds };
var minutes = Math.round(seconds / 60);
if (minutes < 60) return { unit: "minutes", n: minutes };
var hours = Math.round(minutes / 60);
if (hours < 24) return { unit: "hours", n: hours };
return { unit: "hours", n: hours };
}
function extOf(path, dialect) {
var name = String(path || "");
var resolved = resolveDialect(dialect);
var slash = resolved === "win32" ? Math.max(name.lastIndexOf("/"), name.lastIndexOf("\\")) : name.lastIndexOf("/");
var base = slash >= 0 ? name.slice(slash + 1) : name;
var dot = base.lastIndexOf(".");
if (dot <= 0 || dot === base.length - 1) return "";
var ext = base.slice(dot + 1);
if (resolved === "win32") return ext.toLowerCase();
if (!/^[A-Za-z0-9_+-]{1,16}$/.test(ext)) return "";
return ext.toLowerCase();
}
var BINARY_PREVIEW_EXTS = {
pdf: true, doc: true, docx: true, odt: true, rtf: true, epub: true,
xls: true, xlsx: true, xlsm: true, xlsb: true, ods: true, numbers: true,
ppt: true, pptx: true, odp: true, key: true, pps: true, ppsx: true,
db: true, sqlite: true, sqlite3: true, parquet: true, arrow: true,
avro: true, orc: true, dump: true, bak: true,
exe: true, dll: true, so: true, dylib: true, bin: true, o: true, obj: true,
lib: true, a: true, pdb: true, msi: true, deb: true, rpm: true,
class: true, pyc: true, wasm: true, gz: true, tgz: true
};
function isBinaryPreviewFile(file, dialect) {
if (file === null || file === undefined) return false;
var category = String(file.category || "").toLowerCase();
if (category === "image" || category === "media" || category === "archive" || category === "binary") return true;
var ext = extOf(file.path || file.name || "", dialect);
return BINARY_PREVIEW_EXTS[ext] === true;
}
function isPreviewableVia(via) {
return via === "dispatch" || via === "code";
}
function AppIcon(props) {
var label = String(props.label || "?");
var sum = 0;
for (var i = 0; i < label.length; i++) sum = (sum + label.charCodeAt(i)) % APP_BADGE.length;
var desktop = props.desktop && props.desktop.icons ? props.desktop : currentDesktopCapabilities();
var src = appIconSource({ exe: props.exe, icon: props.icon }, desktop);
var badge = react.createElement("span", {
style: {
position: "absolute", inset: 0, borderRadius: "3px", background: APP_BADGE[sum], color: "#fff",
fontSize: "10px", lineHeight: "16px", textAlign: "center", fontWeight: 600,
display: src ? "none" : "block"
}
}, label.slice(0, 1));
if (!src) return react.createElement("span", { style: S.appIcon }, badge);
var image = react.createElement("img", {
src: src,
alt: "",
width: 16,
height: 16,
"data-app-icon-source": desktop.icons.app,
style: { position: "relative", width: "16px", height: "16px", objectFit: "contain", display: "block" },
onError: function (event) {
event.currentTarget.style.display = "none";
var previous = event.currentTarget.previousSibling;
if (previous !== null) previous.style.display = "block";
}
});
return react.createElement("span", { style: S.appIcon }, badge, image);
}
function useHandlers(handlers) {
var ref = react.useRef(handlers);
ref.current = handlers;
return react.useMemo(function () {
return {
open: function (file) { ref.current.open(file); },
quick: function (file) { ref.current.quick(file); },
menu: function (event, file) { ref.current.menu(event, file); },
sortMenu: function (event, target) { ref.current.sortMenu(event, target); },
toggleDir: function (target) { ref.current.toggleDir(target); },
sessionMenu: function (event, session) { ref.current.sessionMenu(event, session); }
};
}, []);
}
function SearchBox(props) {
var h = react.createElement;
var draftState = react.useState(function () { return typeof props.initialValue === "string" ? props.initialValue : ""; });
var draft = draftState[0];
var setDraft = draftState[1];
var timer = react.useRef(null);
var firstReset = react.useRef(true);
var firstSeed = react.useRef(true);
react.useEffect(function () {
return function () { if (timer.current !== null) clearTimeout(timer.current); };
}, []);
react.useEffect(function () {
if (firstReset.current === true) { firstReset.current = false; return; }
setDraft("");
}, [props.resetToken]);
react.useEffect(function () {
if (firstSeed.current === true) { firstSeed.current = false; return; }
if (timer.current !== null) { clearTimeout(timer.current); timer.current = null; }
setDraft(typeof props.seedValue === "string" ? props.seedValue : "");
}, [props.seedToken]);
return h("input", {
ref: props.inputRef,
style: S.input,
placeholder: t("search.placeholder"),
"aria-label": t("search.aria"),
value: draft,
onChange: function (event) {
var value = event.target.value;
setDraft(value);
if (timer.current !== null) clearTimeout(timer.current);
timer.current = setTimeout(function () { props.onQuery(value.toLowerCase().trim()); }, 150);
}
});
}
function Freshness(props) {
useStyles();
var state = react.useState(function () { return freshnessOf(props.generatedAt, Date.now()); });
var info = state[0];
var setInfo = state[1];
react.useEffect(function () {
var timer = setInterval(function () { setInfo(freshnessOf(props.generatedAt, Date.now())); }, 5000);
return function () { clearInterval(timer); };
}, [props.generatedAt]);
if (info === null) return null;
var FRESHNESS_KEY = {
now: "summary.updatedNow",
seconds: "summary.updatedSeconds",
minutes: "summary.updatedMinutes",
hours: "summary.updatedHours"
};
var label = t(FRESHNESS_KEY[info.unit] || FRESHNESS_KEY.now, { n: info.n });
return react.createElement("span", {
style: S.freshness,
"data-freshness": info.unit,
title: t("summary.generatedAt", { time: fmtTime(props.generatedAt) })
}, label);
}
var primitivesModule;
var primitivesProbed = false;
function dshPrimitives() {
if (primitivesProbed === true) return primitivesModule;
primitivesProbed = true;
primitivesModule = null;
var failure = "";
try {
var loaded = require("@deepseek-ai/dsh-client-ui-primitives");
var icon = loaded ? (loaded.FileTypeIcon || loaded.FileIcon || loaded.FileGlyph) : null;
if (typeof icon === "function") primitivesModule = { FileTypeIcon: icon };
else failure = loaded ? "no icon export" : "empty module";
} catch (error) {
failure = String((error && error.message) || error).slice(0, 200);
}
report("primitives", failure === "" ? "tier-A: ok" : "tier-A: miss (" + failure + ")");
return primitivesModule;
}
function fileBadgeText(ext) {
var value = String(ext || "").toLowerCase();
if (value === "") return "";
if (value.length <= 3) return value;
return value.slice(0, 2);
}
function PosixFileGlyph(props) {
var size = props.size || 16;
return react.createElement("svg", {
width: size,
height: size,
viewBox: "0 0 16 16",
"aria-hidden": "true",
focusable: "false",
"data-file-glyph": "tier-c",
style: { display: "block", flex: "0 0 auto", color: categoryColor(props.category) || "currentColor" }
},
react.createElement("path", { d: "M3.5 1.5h5.6l3.4 3.4v9.6h-9z", fill: "currentColor", fillOpacity: "0.18", stroke: "currentColor", strokeWidth: "1.2", strokeLinejoin: "round" }),
react.createElement("path", { d: "M9 1.5v3.5h3.5", fill: "none", stroke: "currentColor", strokeWidth: "1.2", strokeLinejoin: "round" }),
react.createElement("circle", { cx: "8", cy: "10.4", r: "1.55", fill: "currentColor" })
);
}
function FileGlyph(props) {
useStyles();
var ext = String(props.ext || "").toLowerCase();
var size = props.size || 16;
var state = react.useState(ext === "" ? "fallback" : "image");
var mode = state[0];
var setMode = state[1];
var desktop = props.desktop && props.desktop.icons ? props.desktop : currentDesktopCapabilities();
var nativeFileIcons = desktop.icons.file === "win32";
if (!nativeFileIcons) return react.createElement(PosixFileGlyph, { category: props.category, size: size });
var primitives = dshPrimitives();
if (primitives !== null) {
return react.createElement(primitives.FileTypeIcon, {
path: props.path || props.name || "",
size: size
});
}
if (mode === "fallback") {
return react.createElement("span", {
style: Object.assign({}, S.fileBadge, { background: categoryColor(props.category), width: size + "px", height: size + "px", fontSize: Math.max(8, Math.round(size * 0.56)) + "px", lineHeight: size + "px" }),
"aria-hidden": "true"
}, fileBadgeText(ext).toUpperCase());
}
return react.createElement("span", { style: { position: "relative", width: size + "px", height: size + "px", flex: "0 0 auto", display: "inline-block" } },
react.createElement("span", {
style: Object.assign({}, S.fileBadge, {
position: "absolute", inset: 0, background: categoryColor(props.category),
width: size + "px", height: size + "px", fontSize: Math.max(8, Math.round(size * 0.56)) + "px", lineHeight: size + "px"
}),
"aria-hidden": "true"
}, fileBadgeText(ext).toUpperCase()),
react.createElement("img", {
src: fileIconUrl(ext),
alt: "",
width: size,
height: size,
loading: "lazy",
decoding: "async",
style: { position: "relative", width: size + "px", height: size + "px", objectFit: "contain", display: "block" },
onError: function () { setMode("fallback"); }
})
);
}
var FileRow = react.memo(function FileRow(props) {
useStyles();
var file = props.file;
var open = function () { props.onOpen(file); };
var missing = file.exists === false;
var desktop = props.desktop && props.desktop.icons ? props.desktop : currentDesktopCapabilities();
var rowStyle = props.parity === 1 ? Object.assign({}, S.row, S.rowAlt) : S.row;
return react.createElement("div", {
style: missing ? Object.assign({}, rowStyle, S.rowMissing) : rowStyle,
tabIndex: props.active === true ? 0 : -1,
"data-row-index": props.index >= 0 ? props.index : undefined,
"data-dl-hover-row": "1",
role: "button",
"aria-label": file.name + (missing ? t("row.missingSuffix") : "") + t("row.ariaSuffix"),
onFocus: function (event) {
ringOn(event);
if (typeof props.onFocusIndex === "function") props.onFocusIndex(props.index);
},
onBlur: ringOff,
onClick: open,
onKeyDown: function (event) {
if (event.key === "Enter" || event.key === " ") {
event.preventDefault();
if (event.shiftKey && typeof props.onQuick === "function") { props.onQuick(file); return; }
open();
} else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
event.preventDefault();
if (typeof props.onMove === "function") props.onMove(props.index, event.key === "ArrowDown" ? 1 : -1);
} else if (event.key === "Home" || event.key === "End") {
event.preventDefault();
if (typeof props.onEdge === "function") props.onEdge(event.key === "Home" ? "first" : "last");
} else if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
event.preventDefault();
var rect = event.currentTarget.getBoundingClientRect();
props.onMenu({ clientX: rect.left + 24, clientY: rect.top + 8, currentTarget: event.currentTarget, preventDefault: function () {}, stopPropagation: function () {} }, file);
}
},
onContextMenu: function (event) {
event.preventDefault();
event.stopPropagation();
props.onMenu(event, file);
},
title: file.path + (missing ? t("row.missingSuffix") : "") + t("row.hoverHint") + t("row.keyboardHint")
},
react.createElement(FileGlyph, { ext: extOf(file.name || file.path, desktop.dialect || undefined), path: file.path, name: file.name, category: file.category, size: 16, desktop: desktop }),
react.createElement("span", { style: S.name, title: file.name }, highlight(file.name, props.query)),
file.created === "confirmed" ? react.createElement("span", {
style: S.createdTag,
"data-created-badge": "confirmed",
title: t("row.createdConfirmedTitle")
}, t("row.createdConfirmed")) : null,
file.created === "inferred" ? react.createElement("span", {
style: S.inferredTag,
"data-created-badge": "inferred",
title: t("row.createdInferredTitle")
}, t("row.createdInferred")) : null,
file.via === "code" || file.via === "literal" ? react.createElement("span", {
style: S.inferredTag,
"data-via": file.via,
title: t(file.via === "code" ? "row.viaCodeTitle" : "row.viaLiteralTitle")
}, t(file.via === "code" ? "row.viaCode" : "row.viaLiteral")) : null,
missing ? react.createElement("span", { style: S.tagMissing, title: t("row.missingTitle"), "data-missing": "1" }, t("row.missingTag")) : null,
props.favourite === true ? react.createElement("span", {
style: S.createdTag,
"data-favourite": "1",
title: t("row.favouriteTitle")
}, "\u2605") : null,
props.note !== "" && props.note !== undefined ? react.createElement("span", {
style: S.inferredTag,
"data-note": "1",
title: t("row.noteTitle") + props.note
}, t("row.noteTag")) : null,
file.sessionTitle ? react.createElement("span", { style: S.tag, title: file.sessionId }, file.sessionTitle) : null,
react.createElement("span", { style: S.dir, title: file.rel || file.path }, highlight(shortPath(file.rel, 34), props.query)),
react.createElement("span", { style: S.io }, t("row.read") + (file.reads || 0) + t("row.writeSlash") + (file.writes || 0) + rowSize(file)),
react.createElement("span", { style: S.times }, rowTime(file, props.mode)),
react.createElement("button", {
type: "button",
tabIndex: -1,
style: S.rowMenuBtn,
"data-row-menu": "1",
"aria-label": t("row.menuLabel", { name: file.name }),
title: t("row.menuLabel", { name: file.name }),
onFocus: ringOn,
onBlur: ringOff,
onClick: function (event) {
event.preventDefault();
event.stopPropagation();
var rect = event.currentTarget.getBoundingClientRect();
props.onMenu({
clientX: rect.left + rect.width / 2,
clientY: rect.bottom + 2,
currentTarget: event.currentTarget,
preventDefault: function () {},
stopPropagation: function () {}
}, file);
},
onMouseEnter: function (event) { event.currentTarget.style.opacity = "1"; },
onMouseLeave: function (event) { event.currentTarget.style.opacity = "0.55"; }
}, "\u22EF")
);
}, function (prev, next) {
return prev.file === next.file && prev.query === next.query
&& prev.active === next.active && prev.index === next.index
&& prev.mode === next.mode && prev.parity === next.parity
&& prev.favourite === next.favourite && prev.note === next.note;
});
function rowTime(file, mode) {
if (mode === "created") {
return file.createdAt ? t("row.onlyCreated", { time: fmtTime(file.createdAt) }) : "";
}
if (mode === "modified") {
return file.updatedAt ? t("row.onlyUpdated", { time: fmtTime(file.updatedAt) }) : "";
}
return t("row.onlyUsed", { time: fmtTime(file.lastUsedAt || file.updatedAt) });
}
function rowSize(file, enabled) {
if (enabled === false) return "";
var bytes = file.bytes;
if (typeof bytes !== "number" || !isFinite(bytes) || bytes < 0) return "";
var text = fmtBytes(bytes);
return text === "" ? "" : t("ui.sep") + text;
}
var HOVER_NODES = new Set();
function track(node) {
if (node !== null && node !== undefined) HOVER_NODES.add(node);
return node;
}
function ringOn(event) {
var node = track(event.currentTarget);
node.style.boxShadow = "0 0 0 2px " + (S.focusRing || "rgba(79,124,247,0.55)");
}
function ringOnEphemeral(event) {
var node = event.currentTarget;
node.style.boxShadow = "0 0 0 2px " + (S.focusRing || "rgba(79,124,247,0.55)");
}
function ringOff(event) {
event.currentTarget.style.boxShadow = "";
}
function hoverOn(event) {
var node = track(event.currentTarget);
node.style.background = S.hoverWash || "rgba(128,128,128,0.14)";
node.style.color = "inherit";
}
function hoverOff(event) {
var node = event.currentTarget;
node.style.background = "transparent";
node.style.color = S.ghostLabel || "inherit";
}
function clearHoverArtifacts() {
HOVER_NODES.forEach(function (node) {
try {
node.style.boxShadow = "";
node.style.background = "";
node.style.color = "";
} catch (error) {
}
});
HOVER_NODES.clear();
}
function onActivate(handler) {
return function (event) {
if (event.key === "Enter" || event.key === " " || event.key === "Spacebar") {
event.preventDefault();
event.stopPropagation();
handler(event);
}
};
}
function Section(props) {
var h = react.createElement;
return h("div", null,
h("div", { style: S.sectionHead },
h("button", {
type: "button",
style: S.sectionTitle,
"aria-expanded": props.open === true,
title: props.open ? t("section.collapse") : t("section.expand"),
onFocus: ringOn,
onBlur: ringOff,
onClick: props.onToggle
}, (props.open ? "▾ " : "▸ ") + t("section.titleWithCount", { title: props.title, count: props.count })),
props.extra ? props.extra : null,
h("button", {
type: "button",
style: S.sortChip,
title: t("section.sortTitle"),
"aria-label": t("section.sortPrefix") + props.sortLabel,
"aria-haspopup": "menu",
onFocus: ringOn,
onBlur: ringOff,
onClick: function (event) {
event.stopPropagation();
props.onSort(event);
}
}, props.sortLabel + (props.dir === "asc" ? " ↑" : " ↓")),
typeof props.onToggleDir === "function" ? h("button", {
type: "button",
style: S.sortChip,
title: t("sort.toggleDirTitle"),
"aria-label": t("sort.toggleDirTitle"),
onFocus: ringOn,
onBlur: ringOff,
onClick: function (event) { event.stopPropagation(); props.onToggleDir(); }
}, (props.dir === "asc" ? t("sort.asc") : t("sort.desc")) + (props.dir === "asc" ? " ↑" : " ↓")) : null
),
props.hint ? h("div", { style: S.sectionHint, "data-section-hint": "1" }, props.hint) : null,
props.open ? props.rows : null
);
}
var ROW_PAGE = 100;
var SessionCard = react.memo(function SessionCard(props) {
var h = react.createElement;
useStyles();
var session = props.session;
var files = session.files || [];
var limitState = useMemoryState(props.stateKey, "card.limits:" + props.scope + ":" + props.sessionId, function () { return {}; });
var limits = limitState[0];
var setLimits = limitState[1];
var cardRef = react.useRef(null);
var rowState = useMemoryState(props.stateKey, "card.activeRow:" + props.scope + ":" + props.sessionId, null);
var activeRow = rowState[0];
var setActiveRow = rowState[1];
var rowCursor = 0;
var rowCountRef = react.useRef(0);
var focusRow = function (index) {
var box = cardRef.current;
if (box === null || box === undefined) return;
var nodes = box.querySelectorAll("[data-row-index]");
for (var i = 0; i < nodes.length; i += 1) {
if (String(i) === String(index)) {
setActiveRow(index);
nodes[i].focus();
return;
}
}
};
var moveRow = function (from, delta) {
var box = cardRef.current;
if (box === null || box === undefined) return;
var total = box.querySelectorAll("[data-row-index]").length;
var next = clampRowIndex(from, delta, total);
if (next !== from) focusRow(next);
};
var edgeRow = function (which) {
var box = cardRef.current;
if (box === null || box === undefined) return;
var total = box.querySelectorAll("[data-row-index]").length;
focusRow(which === "first" ? 0 : Math.max(0, total - 1));
};
react.useEffect(function () {
var box = cardRef.current;
if (box === null || box === undefined || activeRow === null) return;
var total = box.querySelectorAll("[data-row-index]").length;
if (activeRow >= total) setActiveRow(null);
});
var isCreated = isCreatedRow;
var matchesQuery = function (file) {
return rowPasses(file, props.conditions);
};
var highlightQuery = function () {
return props.conditions ? props.conditions.query : "";
};
var usedAll = files.filter(function (file) { return (file.reads || 0) > 0; });
var createdAll = files.filter(isWrittenRow);
var createdOnly = files.filter(isCreatedRow);
var modifiedOnly = files.filter(isModifiedRow);
var used = usedAll.filter(matchesQuery);
var created = createdAll.filter(matchesQuery);
var createdSplit = createdOnly.filter(matchesQuery);
var modifiedSplit = modifiedOnly.filter(matchesQuery);
if (used.length === 0 && created.length === 0) return null;
var split = props.splitWrites === true;
var showBody = props.open === true && props.near !== false;
var showMore = function (prefix) {
setLimits(function (previous) {
var next = Object.assign({}, previous);
next[prefix] = nextRowLimit(previous[prefix], ROW_PAGE);
return next;
});
};
var rowsOf = function (prefix, list, open, rendered) {
var rowDialect = props.desktop ? props.desktop.dialect : undefined;
var reachable = rowsReachable(open, rendered);
var sort = sortSpecOf(prefix, props.usedSort, props.createdSort, props.modifiedSort);
var mode = rowModeOf(prefix);
var sorted = sortFiles(list, sort);
var limit = rowLimitOf(prefix, limits, ROW_PAGE);
var rows = sorted.slice(0, limit).map(function (file, ordinal) {
var index = reachable === true ? rowCursor : -1;
if (reachable === true) rowCursor += 1;
return react.createElement(FileRow, {
key: prefix + ":" + file.path,
file: file,
index: index,
mode: mode,
parity: ordinal % 2,
active: reachable === true && index === (activeRow === null ? 0 : activeRow),
query: highlightQuery(),
onOpen: props.onOpen,
onQuick: props.onQuick,
onMenu: props.onMenu,
onFocusIndex: setActiveRow,
onMove: moveRow,
onEdge: edgeRow,
desktop: props.desktop,
favourite: isFavourite(props.favourites, file.path, rowDialect),
note: noteOf(props.notes, file.path, rowDialect)
});
});
if (sorted.length > limit) {
rows.push(h("div", {
key: prefix + ":more",
style: S.moreRow,
role: "button",
tabIndex: 0,
onFocus: ringOn,
onBlur: ringOff,
onClick: function (event) { event.stopPropagation(); showMore(prefix); },
onKeyDown: onActivate(function () { showMore(prefix); })
}, t("section.morePrefix") + (sorted.length - limit) + t("section.moreSuffix")));
}
return rows;
};
var usedRows = showBody ? rowsOf("u", used, props.usedOpen, true) : null;
var createdRows = showBody ? rowsOf("c", created, props.createdOpen, split === false) : null;
var createdSplitRows = showBody ? rowsOf("cs", createdSplit, props.createdOpen, split === true) : null;
var modifiedSplitRows = showBody ? rowsOf("ms", modifiedSplit, props.modifiedOpen, split === true) : null;
var splitChip = h("button", {
type: "button",
style: S.sortChip,
title: split ? t("section.mergeTitle") : t("section.splitTitle"),
"aria-pressed": split === true,
onFocus: ringOn,
onBlur: ringOff,
onClick: function (event) { event.stopPropagation(); props.onToggleSplit(); }
}, split ? t("section.merge") : t("section.split"));
rowCountRef.current = rowCursor;
return react.createElement("div", {
ref: cardRef,
style: S.card,
"data-card": props.sessionId,
onFocusCapture: function () { props.onMount(); }
},
react.createElement("div", (function () {
var head = {
style: S.cardHead,
"data-dl-hover-card": "1",
onContextMenu: function (event) {
event.preventDefault();
event.stopPropagation();
if (typeof props.onSessionMenu === "function") props.onSessionMenu(event, session);
}
};
head.role = "button";
head.tabIndex = 0;
head["aria-expanded"] = props.open === true;
head["aria-label"] = (session.title || session.sessionId) + t("section.cardAria");
head.onFocus = ringOn;
head.onBlur = ringOff;
head.onClick = function () { props.onToggleCard(props.sessionId); };
var activateCard = onActivate(function () { props.onToggleCard(props.sessionId); });
head.onKeyDown = function (event) {
if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey === true)) {
event.preventDefault();
event.stopPropagation();
if (typeof props.onSessionMenu === "function") {
var rect = event.currentTarget.getBoundingClientRect();
props.onSessionMenu({
currentTarget: event.currentTarget,
clientX: rect.left + rect.width / 2,
clientY: rect.bottom
}, session);
}
return;
}
activateCard(event);
};
return head;
})(),
S.cardRail ? react.createElement("span", { style: S.cardRail, "aria-hidden": "true" }) : null,
react.createElement("span", { style: S.cardTitle, title: session.title },
(props.open ? "▾ " : "▸ ") + (session.title || session.sessionId)),
react.createElement("span", { style: S.cardMeta },
t("section.usedShort") + used.length +
t("section.createdShort") + createdOnly.length +
(modifiedOnly.length > 0 ? t("section.modifiedShort") + modifiedOnly.length : "") +
(used.length > 0 && createdOnly.length + modifiedOnly.length > 0 ? t("section.crossShort") : "")
)
),
showBody ? react.createElement("div", null,
used.length > 0 ? react.createElement(Section, {
title: t("section.used"), count: used.length, open: props.usedOpen, rows: usedRows,
hint: t("section.crossHint"),
sortLabel: props.usedLabel, dir: props.usedSort.dir,
onToggle: function () { props.onToggleSection(props.sessionId + ":used"); },
onSort: function (event) { props.onSortMenu(event, "used"); },
onToggleDir: function () { props.onToggleDir("used"); }
}) : null,
split
? [
createdSplit.length > 0 ? react.createElement(Section, {
key: "created", title: t("section.created"), count: createdSplit.length, open: props.createdOpen, rows: createdSplitRows,
hint: t("section.crossHint"),
sortLabel: props.createdLabel, dir: props.createdSort.dir,
onToggle: function () { props.onToggleSection(props.sessionId + ":created"); },
onSort: function (event) { props.onSortMenu(event, "created"); },
onToggleDir: function () { props.onToggleDir("created"); },
extra: splitChip
}) : null,
modifiedSplit.length > 0 ? react.createElement(Section, {
key: "modified", title: t("section.modifiedOnly"), count: modifiedSplit.length, open: props.modifiedOpen, rows: modifiedSplitRows,
hint: t("section.crossHint"),
sortLabel: props.modifiedLabel, dir: props.modifiedSort.dir,
onToggle: function () { props.onToggleSection(props.sessionId + ":modified"); },
onSort: function (event) { props.onSortMenu(event, "modified"); },
onToggleDir: function () { props.onToggleDir("modified"); }
}) : null
]
: (created.length > 0 ? react.createElement(Section, {
title: t("section.createdModified"), count: created.length, open: props.createdOpen, rows: createdRows,
hint: t("section.crossHint"),
sortLabel: props.createdLabel, dir: props.createdSort.dir,
onToggle: function () { props.onToggleSection(props.sessionId + ":created"); },
onSort: function (event) { props.onSortMenu(event, "created"); },
onToggleDir: function () { props.onToggleDir("created"); },
extra: splitChip
}) : null)
) : (props.open === true ? react.createElement("div", { style: S.skeleton, "data-skeleton": "1", "aria-hidden": "true" },
react.createElement("div", { style: S.skeletonRow },
react.createElement("span", { style: S.skeletonGlyph }),
react.createElement("span", { style: Object.assign({}, S.skeletonBar, { width: "42%" }) }),
react.createElement("span", { style: Object.assign({}, S.skeletonBar, { width: "22%", marginLeft: "auto" }) })
),
react.createElement("div", { style: S.skeletonRow },
react.createElement("span", { style: S.skeletonGlyph }),
react.createElement("span", { style: Object.assign({}, S.skeletonBar, { width: "55%" }) }),
react.createElement("span", { style: Object.assign({}, S.skeletonBar, { width: "18%", marginLeft: "auto" }) })
),
react.createElement("div", { style: S.skeletonRow },
react.createElement("span", { style: S.skeletonGlyph }),
react.createElement("span", { style: Object.assign({}, S.skeletonBar, { width: "36%" }) }),
react.createElement("span", { style: Object.assign({}, S.skeletonBar, { width: "24%", marginLeft: "auto" }) })
),
react.createElement("span", { style: Object.assign({}, S.skeletonBar, { width: "40%", marginTop: "3px" }) }, t("section.loadingRows", { n: used.length + created.length }))
) : null)
);
}, function (prev, next) {
return prev.session === next.session
&& prev.sessionId === next.sessionId
&& prev.index === next.index
&& prev.onToggleCard === next.onToggleCard
&& prev.conditions === next.conditions
&& prev.query === next.query
&& prev.typeSet === next.typeSet
&& prev.deletedOnly === next.deletedOnly
&& prev.near === next.near
&& prev.open === next.open
&& prev.usedOpen === next.usedOpen
&& prev.createdOpen === next.createdOpen
&& prev.modifiedOpen === next.modifiedOpen
&& prev.splitWrites === next.splitWrites
&& prev.usedSort === next.usedSort
&& prev.createdSort === next.createdSort
&& prev.modifiedSort === next.modifiedSort
&& prev.usedLabel === next.usedLabel
&& prev.createdLabel === next.createdLabel
&& prev.modifiedLabel === next.modifiedLabel
&& prev.favourites === next.favourites
&& prev.notes === next.notes;
});
function Menu(props) {
var h = react.createElement;
var boxRef = react.useRef(null);
var open = props.menu !== null;
react.useEffect(function () {
if (open !== true) return undefined;
var trigger = props.menu && props.menu.returnFocus ? props.menu.returnFocus : null;
var box = boxRef.current;
if (box !== null) {
var first = box.querySelector("[data-menu-item='1']");
(first !== null ? first : box).focus();
}
return function () {
if (trigger !== null && typeof trigger.focus === "function") {
try { trigger.focus(); } catch (error) {  }
}
};
}, [open]);
var menu = props.menu;
if (menu === null) return null;
var bounds = menu.bounds || { w: 420, h: 640 };
var width = 224;
var top = Math.min(menu.y, Math.max(4, bounds.h - 240));
var maxHeight = Math.max(120, bounds.h - top - 8);
var item = function (entry, index) {
if (entry.sep === true) return h("div", { key: "sep" + index, style: S.menuSep });
if (entry.labelOnly === true) return h("div", {
key: "lbl" + index,
style: S.menuLabel,
"data-preview-guessed": entry["data-preview-guessed"]
}, entry.label);
return h("div", {
key: "item" + index,
style: S.menuItem,
role: "menuitem",
tabIndex: -1,
"data-menu-item": "1",
title: entry.title || undefined,
onMouseEnter: function (event) { event.currentTarget.style.background = S.menuHover; },
onMouseLeave: function (event) { event.currentTarget.style.background = "transparent"; },
onFocus: ringOnEphemeral,
onBlur: ringOff,
onClick: function (event) {
event.stopPropagation();
props.onPick(entry.action);
},
onKeyDown: onActivate(function () { props.onPick(entry.action); })
},
entry.iconLabel ? h(AppIcon, { label: entry.iconLabel, exe: entry.iconExe, icon: entry.icon, desktop: props.desktop }) : null,
h("span", { style: { flex: 1 } }, entry.label),
entry.current === true ? h("span", { style: { color: S.checkMark } }, "✓") : null
);
};
return h("div", {
ref: boxRef,
style: Object.assign({}, S.menu, { left: Math.min(menu.x, Math.max(4, bounds.w - width - 4)) + "px", top: top + "px", maxHeight: maxHeight + "px", overflowY: "auto", width: width + "px" }),
role: "menu",
tabIndex: -1,
"data-dl-scroll": "1",
"aria-label": menu.title || t("sort.menu"),
onClick: function (event) { event.stopPropagation(); },
onKeyDown: function (event) {
var node = event.currentTarget;
var items = [].slice.call(node.querySelectorAll("[data-menu-item='1']"));
if (items.length === 0) return;
var index = items.indexOf(document.activeElement);
if (event.key === "ArrowDown" || event.key === "ArrowUp") {
event.preventDefault();
var delta = event.key === "ArrowDown" ? 1 : -1;
var next = index < 0
? (delta === 1 ? 0 : items.length - 1)
: (index + delta + items.length) % items.length;
items[next].focus();
} else if (event.key === "Home" || event.key === "End") {
event.preventDefault();
(event.key === "Home" ? items[0] : items[items.length - 1]).focus();
} else if (event.key === "Escape") {
event.preventDefault();
event.stopPropagation();
if (typeof props.onClose === "function") props.onClose();
} else if (event.key === "Tab") {
event.preventDefault();
if (typeof props.onClose === "function") props.onClose();
}
}
},
menu.title ? h("div", { style: S.menuPath, title: menu.fullPath || menu.title }, menu.title) : null,
(menu.items || []).map(item)
);
}
var USED_KEYS = [
{ key: "lastUsed", label: "sort.lastUsed" },
{ key: "firstUsed", label: "sort.firstUsed" },
{ key: "reads", label: "sort.reads" },
{ key: "exists", label: "sort.exists" },
{ key: "type", label: "sort.type" },
{ key: "path", label: "sort.path" }
];
var CREATED_KEYS = [
{ key: "createdAt", label: "sort.createdAt" },
{ key: "updatedAt", label: "sort.updatedAt" },
{ key: "writes", label: "sort.writes" },
{ key: "exists", label: "sort.exists" },
{ key: "type", label: "sort.type" },
{ key: "path", label: "sort.path" }
];
var MODIFIED_KEYS = [
{ key: "updatedAt", label: "sort.updatedAt" },
{ key: "createdAt", label: "sort.createdAt" },
{ key: "writes", label: "sort.writes" },
{ key: "exists", label: "sort.exists" },
{ key: "type", label: "sort.type" },
{ key: "path", label: "sort.path" }
];
function panelRect(node) {
try {
var root = node && node.closest ? node.closest("[data-doc-ledger-root]") : null;
if (root !== null) return root.getBoundingClientRect();
} catch (error) {
}
return { left: 0, top: 0, width: 420, height: 640 };
}
function labelOf(keys, spec) {
for (var i = 0; i < keys.length; i++) {
if (keys[i].key === spec.key) return t(keys[i].label);
}
return spec.key;
}
var UI_MEMORY_MAX_SESSIONS = 4;
var UI_MEMORY_ENTRIES = Object.create(null);
var UI_MEMORY_ORDER = [];
function uiMemoryToken(sessionId) {
var value = sessionId === null || sessionId === undefined ? "" : String(sessionId);
return value === "" ? "__no_session__" : value;
}
function uiMemoryEntry(sessionId) {
var token = uiMemoryToken(sessionId);
var entry = UI_MEMORY_ENTRIES[token];
if (entry === undefined) {
if (UI_MEMORY_ORDER.length >= UI_MEMORY_MAX_SESSIONS) {
var oldest = UI_MEMORY_ORDER.shift();
if (oldest !== undefined) delete UI_MEMORY_ENTRIES[oldest];
}
entry = { values: Object.create(null) };
UI_MEMORY_ENTRIES[token] = entry;
} else {
var at = UI_MEMORY_ORDER.indexOf(token);
if (at >= 0) UI_MEMORY_ORDER.splice(at, 1);
}
UI_MEMORY_ORDER.push(token);
return entry;
}
function uiMemoryRead(sessionId, key, fallback) {
var entry = uiMemoryEntry(sessionId);
return Object.prototype.hasOwnProperty.call(entry.values, key)
? entry.values[key]
: (typeof fallback === "function" ? fallback() : fallback);
}
function uiMemoryWrite(sessionId, key, value) {
uiMemoryEntry(sessionId).values[key] = value;
}
function useMemoryState(sessionId, key, initialValue) {
var token = uiMemoryToken(sessionId);
var state = react.useState(function () {
return uiMemoryRead(token, key, initialValue);
});
var valueRef = react.useRef(state[0]);
valueRef.current = state[0];
var tokenRef = react.useRef(token);
react.useEffect(function () {
uiMemoryWrite(tokenRef.current, key, valueRef.current);
}, [state[0]]);
react.useEffect(function () {
if (tokenRef.current === token) return;
uiMemoryWrite(tokenRef.current, key, valueRef.current);
tokenRef.current = token;
state[1](uiMemoryRead(token, key, initialValue));
}, [token, key]);
react.useEffect(function () {
return function () {
uiMemoryWrite(tokenRef.current, key, valueRef.current);
};
}, [key]);
return state;
}
function Frame(props) {
try {
return FrameInner(props);
} catch (error) {
report("frame-error", (error && error.stack) || error);
return react.createElement("div", { style: { padding: "12px", fontSize: "12px", color: "#b91c1c" } }, t("frame.errorPrefix") + ((error && error.message) || String(error)));
}
}
var PREF_PREFIX = "dsh.docLedger.v1.";
function loadPref(key, fallback) {
try {
var raw = window.localStorage.getItem(PREF_PREFIX + key);
if (raw === null) return fallback;
var parsed = JSON.parse(raw);
return parsed === null || parsed === undefined ? fallback : parsed;
} catch (error) {
return fallback;
}
}
function savePref(key, value) {
try {
window.localStorage.setItem(PREF_PREFIX + key, JSON.stringify(value));
} catch (error) {
}
}
function useCardMounting(options) {
var opts = options || {};
var sessions = opts.sessions || [];
var cardOpen = opts.cardOpen || {};
var setCardOpen = opts.setCardOpen;
var everyOpen = opts.everyOpen === true;
var measuredOn = Array.isArray(opts.measuredOn) ? opts.measuredOn : [];
var stateKey = opts.stateKey;
var scope = opts.scope === "all" ? "all" : "current";
var scrollKey = "scroll:" + scope;
var listRef = react.useRef(null);
var mountedRef = react.useRef(new Set());
var scrollRafRef = react.useRef(null);
var mountTickState = react.useState(0);
var setMountTick = mountTickState[1];
var expandJobRef = react.useRef(null);
var pendingScrollRef = react.useRef(uiMemoryRead(stateKey, scrollKey, null));
var restoreRafRef = react.useRef(null);
var lastScopeRef = react.useRef(scope);
var lastStateKeyRef = react.useRef(stateKey);
var bulkState = react.useState(false);
var bulkBusy = bulkState[0];
var setBulkBusy = bulkState[1];
var mountNear = function () {
var list = listRef.current;
if (list === null || list === undefined) return;
var mounted = mountedRef.current;
var before = mounted.size;
var base = list.getBoundingClientRect().top - list.scrollTop;
var budget = 6;
for (var index = 0; index < list.children.length; index += 1) {
var child = list.children[index];
var top = child.getBoundingClientRect().top - base;
var bottom = top + (child.offsetHeight || 0);
if (mounted.has(index) === true) continue;
if (bottom < list.scrollTop - 600 || top > list.scrollTop + list.clientHeight + 1000) continue;
var visible = bottom >= list.scrollTop && top <= list.scrollTop + list.clientHeight;
if (visible !== true) {
if (budget <= 0) break;
budget -= 1;
}
mounted.add(index);
}
if (mounted.size !== before) setMountTick(function (tick) { return tick + 1; });
return mounted.size !== before;
};
var settleMount = function () {
var passes = 0;
var step = function () {
var grew = mountNear();
passes += 1;
if (grew === true && passes < 4) requestAnimationFrame(step);
};
step();
};
var onListScroll = function () {
if (scrollRafRef.current !== null) return;
scrollRafRef.current = requestAnimationFrame(function () {
scrollRafRef.current = null;
var list = listRef.current;
if (list !== null && list !== undefined) uiMemoryWrite(stateKey, scrollKey, list.scrollTop);
settleMount();
});
};
react.useEffect(function () {
if (lastScopeRef.current === scope && lastStateKeyRef.current === stateKey) return;
lastScopeRef.current = scope;
lastStateKeyRef.current = stateKey;
pendingScrollRef.current = uiMemoryRead(stateKey, "scroll:" + scope, null);
}, [scope, stateKey]);
react.useEffect(function () {
var list = listRef.current;
var restoring = false;
if (list !== null && list !== undefined && pendingScrollRef.current !== null) {
restoring = true;
var target = Math.max(0, Number(pendingScrollRef.current) || 0);
var attempts = 0;
var restore = function () {
restoreRafRef.current = null;
var node = listRef.current;
if (node === null || node === undefined || pendingScrollRef.current === null) return;
node.scrollTop = target;
settleMount();
attempts += 1;
if (Math.abs(node.scrollTop - target) > 2 && attempts < 6) {
restoreRafRef.current = requestAnimationFrame(restore);
} else {
pendingScrollRef.current = null;
}
};
restore();
}
if (restoring !== true) settleMount();
}, measuredOn);
react.useEffect(function () {
return function () {
var list = listRef.current;
if (list !== null && list !== undefined) uiMemoryWrite(stateKey, scrollKey, list.scrollTop);
if (restoreRafRef.current !== null) cancelAnimationFrame(restoreRafRef.current);
restoreRafRef.current = null;
if (scrollRafRef.current !== null) cancelAnimationFrame(scrollRafRef.current);
scrollRafRef.current = null;
};
}, [stateKey, scrollKey]);
var mountCard = function (index) {
if (index === undefined || index === null) return;
if (mountedRef.current.has(index)) return;
mountedRef.current.add(index);
setMountTick(function (tick) { return tick + 1; });
};
var stopExpandJob = function () {
var job = expandJobRef.current;
if (job === null) return false;
job.cancelled = true;
if (job.timer !== 0) clearTimeout(job.timer);
expandJobRef.current = null;
return true;
};
var cancelExpandJob = function () {
if (stopExpandJob() === true) setBulkBusy(false);
};
var toggleAllCards = function () {
var expand = everyOpen !== true && bulkBusy !== true;
cancelExpandJob();
if (!expand) {
var collapsed = Object.assign({}, cardOpen);
sessions.forEach(function (session) { collapsed[session.sessionId] = false; });
setCardOpen(collapsed);
mountedRef.current.clear();
setMountTick(function (tick) { return tick + 1; });
return;
}
var pending = [];
sessions.forEach(function (session) {
if (cardOpen[session.sessionId] !== true) pending.push(session.sessionId);
});
if (pending.length === 0) return;
var job = { ids: pending, cancelled: false, timer: 0 };
expandJobRef.current = job;
setBulkBusy(true);
var step = function () {
if (job.cancelled === true || expandJobRef.current !== job) return;
var batch = job.ids.splice(0, 8);
if (batch.length === 0) {
expandJobRef.current = null;
setBulkBusy(false);
return;
}
setCardOpen(function (previous) {
var next = Object.assign({}, previous);
batch.forEach(function (id) { next[id] = true; });
return next;
});
var list = listRef.current;
if (list !== null && list !== undefined) {
var grew = false;
for (var index = 0; index < list.children.length; index += 1) {
var cardId = list.children[index].getAttribute("data-card");
if (cardId !== null && batch.indexOf(cardId) >= 0 && mountedRef.current.has(index) === false) {
mountedRef.current.add(index);
grew = true;
}
}
if (grew === true) setMountTick(function (tick) { return tick + 1; });
}
if (job.ids.length > 0) job.timer = setTimeout(step, 0);
else {
expandJobRef.current = null;
setBulkBusy(false);
}
};
step();
};
return {
listRef: listRef,
mountedRef: mountedRef,
mountTick: mountTickState[0],
bulkBusy: bulkBusy,
mountNear: mountNear,
settleMount: settleMount,
onListScroll: onListScroll,
mountCard: mountCard,
stopExpandJob: stopExpandJob,
cancelExpandJob: cancelExpandJob,
toggleAllCards: toggleAllCards
};
}
var LEDGER_VIEW_MEMORY = { current: null, all: null };
function ledgerViewMemoryRead(target, sessionId, limit) {
var entry = LEDGER_VIEW_MEMORY[target];
if (entry === null || entry === undefined) return null;
if (entry.sessionId !== (sessionId || "")) return null;
if (target === "all" && entry.limit !== (Number(limit) || 0)) return null;
return entry;
}
function ledgerViewMemoryWrite(target, sessionId, limit, payload) {
LEDGER_VIEW_MEMORY[target] = {
sessionId: sessionId || "",
limit: target === "all" ? (Number(limit) || 0) : 0,
payload: payload,
at: Date.now()
};
}
function useLedgerData(options) {
var opts = options || {};
var sessionId = opts.sessionId;
var sessionLimit = Number(opts.sessionLimit) || 0;
var previewRef = opts.previewRef;
var previewWasOpen = opts.previewWasOpen;
var autoRef = opts.autoRef;
var initialCurrentMemory = ledgerViewMemoryRead("current", sessionId, 0);
var initialAllMemory = ledgerViewMemoryRead("all", sessionId, sessionLimit);
var dataState = react.useState(function () {
return initialCurrentMemory === null
? { status: "loading" }
: { status: "ok", payload: initialCurrentMemory.payload };
});
var data = dataState[0];
var setData = dataState[1];
var allDataState = react.useState(function () {
return initialAllMemory === null
? { status: "idle", payload: null }
: { status: "ok", payload: initialAllMemory.payload };
});
var allData = allDataState[0];
var setAllData = allDataState[1];
var offlineState = react.useState(null);
var offline = offlineState[0];
var setOffline = offlineState[1];
var scopeRef = react.useRef(opts.scope);
scopeRef.current = opts.scope;
var revRef = react.useRef({
current: initialCurrentMemory?.payload?.rev,
all: initialAllMemory?.payload?.rev
});
var channelRevRef = react.useRef({
current: initialCurrentMemory?.payload?.channelRev,
all: initialAllMemory?.payload?.channelRev
});
var requestSeqRef = react.useRef({ current: 0, all: 0 });
var requestAbortRef = react.useRef({ current: null, all: null });
var sessionRef = react.useRef(sessionId);
sessionRef.current = sessionId;
var cancelRequest = function (target) {
var pending = requestAbortRef.current[target];
requestAbortRef.current[target] = null;
if (pending !== null && pending !== undefined) {
try { pending.abort(); } catch (error) {  }
}
};
var fetchScope = function (target, alive, fetchOptions) {
var settings = fetchOptions || {};
var requestedSession = sessionId;
var sequence = (requestSeqRef.current[target] || 0) + 1;
requestSeqRef.current[target] = sequence;
cancelRequest(target);
var controller = typeof AbortController === "function" ? new AbortController() : null;
requestAbortRef.current[target] = controller;
var query = target === "current" && sessionId
? "?scope=current&session=" + encodeURIComponent(sessionId)
: "?scope=all";
var limit = settings.limit !== undefined ? settings.limit : sessionLimit;
if (target === "all" && limit > 0) query += "&limit=" + encodeURIComponent(limit);
if (settings.force === true) query += "&force=1";
var setter = target === "all" ? setAllData : setData;
if (settings.silent !== true) {
setter(function (previous) { return { status: "loading", payload: previous ? previous.payload : null }; });
}
getJson("/api/all" + query, controller === null ? undefined : { signal: controller.signal }).then(function (payload) {
if (!alive()) return;
if (requestSeqRef.current[target] !== sequence) return;
if (sessionRef.current !== requestedSession) return;
ledgerViewMemoryWrite(target, requestedSession, target === "all" ? limit : 0, payload);
setOffline(null);
var unchanged = payload.rev !== undefined && payload.rev === revRef.current[target];
var channelUnchanged = payload.channelRev === undefined || payload.channelRev === channelRevRef.current[target];
if (unchanged === true && settings.silent === true) {
report("data", "unchanged " + target);
if (channelUnchanged === false) {
channelRevRef.current[target] = payload.channelRev;
setter({ status: "ok", payload: payload });
report("data", "channel-only " + target);
}
return;
}
revRef.current[target] = payload.rev;
channelRevRef.current[target] = payload.channelRev;
setter({ status: "ok", payload: payload });
report("data", target + " ok sessions=" + (payload.sessions || []).length + " partial=" + (payload.partial === true) + " rev=" + payload.rev);
}).catch(function (error) {
if (!alive()) return;
if (requestSeqRef.current[target] !== sequence) return;
if (error && error.name === "AbortError") return;
if (sessionRef.current !== requestedSession) return;
if (settings.silent === true) {
setOffline((error && error.message) || String(error));
report("data-error", "silent: " + ((error && error.stack) || error));
return;
}
setter({ status: "error", message: (error && error.message) || String(error) });
report("data-error", (error && error.stack) || error);
}).finally(function () {
if (requestSeqRef.current[target] === sequence) requestAbortRef.current[target] = null;
});
};
react.useEffect(function () {
var live = true;
var alive = function () { return live; };
var currentMemory = ledgerViewMemoryRead("current", sessionId, 0);
var allMemory = ledgerViewMemoryRead("all", sessionId, sessionLimit);
if (currentMemory === null) {
setData({ status: "loading" });
} else {
setData({ status: "ok", payload: currentMemory.payload });
}
revRef.current.current = currentMemory?.payload?.rev;
channelRevRef.current.current = currentMemory?.payload?.channelRev;
if (allMemory === null) {
setAllData({ status: "idle", payload: null });
revRef.current.all = undefined;
channelRevRef.current.all = undefined;
} else {
setAllData({ status: "ok", payload: allMemory.payload });
revRef.current.all = allMemory.payload?.rev;
channelRevRef.current.all = allMemory.payload?.channelRev;
}
fetchScope("current", alive, { silent: currentMemory !== null });
var timer = setInterval(function () {
if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
if (scopeRef.current !== "current") return;
if (previewRef.current !== null) return;
if (autoRef.current !== true) return;
fetchScope("current", alive, { silent: true });
}, 8000);
return function () { live = false; clearInterval(timer); };
}, [sessionId]);
react.useEffect(function () {
return function () {
cancelRequest("current");
cancelRequest("all");
requestSeqRef.current.current += 1;
requestSeqRef.current.all += 1;
};
}, []);
return {
data: data,
allData: allData,
offline: offline,
setOffline: setOffline,
fetchScope: fetchScope,
scopeRef: scopeRef,
revRef: revRef,
invalidateRev: function (target) { revRef.current[target] = undefined; }
};
}
function useAnnotations() {
var dialect = resolveDialect();
var favouritesState = react.useState(function () { return favouriteList(loadPref("favourites", []), dialect); });
var favourites = favouritesState[0];
var setFavourites = favouritesState[1];
var notesState = react.useState(function () { return canonicalNotes(loadPref("notes", {}) || {}, dialect); });
var notes = notesState[0];
var setNotes = notesState[1];
react.useEffect(function () {
if (typeof onRuntimeConfig !== "function") return undefined;
return onRuntimeConfig(function () {
var next = resolveDialect();
setFavourites(function (previous) { return favouriteList(previous, next); });
setNotes(function (previous) { return canonicalNotes(previous, next); });
});
}, []);
react.useEffect(function () { savePref("favourites", favourites); }, [favourites]);
react.useEffect(function () { savePref("notes", notes); }, [notes]);
var importAnnotations = function (text, knownPaths) {
var data = annotationsFromJson(text, dialect);
if (data === null) return null;
var known = typeof knownPaths === "function" ? knownPaths : function () { return true; };
var unmatched = 0;
var nextFavourites = favourites.slice();
data.favourites.forEach(function (path) {
if (known(path) === false) unmatched += 1;
nextFavourites = withFavourite(nextFavourites, path, true, dialect);
});
var nextNotes = {};
Object.keys(notes).forEach(function (path) { if (notes[path] !== "") nextNotes[path] = notes[path]; });
Object.keys(data.notes).forEach(function (path) {
if (known(path) === false) unmatched += 1;
nextNotes = withNote(nextNotes, path, data.notes[path], dialect);
});
setFavourites(nextFavourites);
setNotes(nextNotes);
return {
addedFavourites: data.favourites.length,
addedNotes: Object.keys(data.notes).length,
unmatched: unmatched,
invalidPaths: data.invalidPaths
};
};
return {
favourites: favourites,
notes: notes,
toggleFavourite: function (path) {
var marked = isFavourite(favourites, path, dialect) === false;
setFavourites(withFavourite(favourites, path, marked, dialect));
return marked;
},
setNote: function (path, text) { setNotes(withNote(notes, path, text, dialect)); },
isFavourite: function (path) { return isFavourite(favourites, path, dialect); },
noteOf: function (path) { return noteOf(notes, path, dialect); },
exportJson: function () { return annotationsToJson(favourites, notes, dialect); },
importAnnotations: importAnnotations
};
}
function useSyntaxHelp() {
var state = react.useState(false);
var seedState = react.useState({ token: 0, value: "" });
return {
open: state[0],
toggle: function () { state[1](state[0] !== true); },
close: function () { state[1](false); },
seedToken: seedState[0].token,
seedValue: seedState[0].value,
applyExample: function (text) {
state[1](false);
seedState[1](function (previous) { return { token: previous.token + 1, value: text }; });
}
};
}
function useNoteEditor() {
var state = react.useState(null);
var editor = state[0];
var setEditor = state[1];
var patch = function (changes) {
setEditor(function (previous) {
return previous === null ? null : Object.assign({}, previous, changes);
});
};
return {
editor: editor,
open: function (file, existing, returnFocus) {
var text = String(existing || "");
setEditor({ file: file, existing: text, value: text, confirmClear: false, returnFocus: returnFocus });
},
change: function (value) { patch({ value: value, confirmClear: false }); },
askClear: function () { patch({ confirmClear: true }); },
cancelClear: function () { patch({ confirmClear: false }); },
close: function () { setEditor(null); }
};
}
var USES_DRAW_LIMIT = 60;
var USES_WIDTH_PREF = "usesWidth";
var USES_WIDTH_DEFAULT = 340;
var USES_WIDTH_MIN = 280;
var USES_WIDTH_STEP = 20;
var USES_WIDTH_MAX = 1020; 
function useUsesDrawer(sessionById) {
var usesState = react.useState(null);
var uses = usesState[0];
var setUses = usesState[1];
var drawLimitState = react.useState(USES_DRAW_LIMIT);
var drawLimit = drawLimitState[0];
var setDrawLimit = drawLimitState[1];
var widthRef = react.useRef(null);
if (widthRef.current === null) {
var savedWidth = Number(loadPref(USES_WIDTH_PREF, USES_WIDTH_DEFAULT));
widthRef.current = isFinite(savedWidth) && savedWidth >= USES_WIDTH_MIN
? Math.min(Math.round(savedWidth), USES_WIDTH_MAX)
: USES_WIDTH_DEFAULT;
}
var boxRef = react.useRef(null);
var gripRef = react.useRef(null);
var rafRef = react.useRef(0);
var clampUsesWidth = function (value) {
var max = USES_WIDTH_MAX;
var box = boxRef.current;
var parent = box !== null && box !== undefined ? box.parentElement : null;
if (parent !== null && parent !== undefined && typeof parent.clientWidth === "number" && parent.clientWidth > 0) {
max = Math.max(USES_WIDTH_MIN, Math.min(parent.clientWidth, USES_WIDTH_MAX));
}
var n = Number(value);
if (!isFinite(n)) return USES_WIDTH_DEFAULT;
return Math.max(USES_WIDTH_MIN, Math.min(Math.round(n), max));
};
var applyUsesWidth = function (value) {
var next = clampUsesWidth(value);
widthRef.current = next;
var box = boxRef.current;
if (box !== null && box !== undefined) box.style.width = "min(" + next + "px, 100%)";
var grip = gripRef.current;
if (grip !== null && grip !== undefined) grip.setAttribute("aria-valuenow", String(next));
if (box !== null && box !== undefined) box.setAttribute("data-uses-width", String(next));
return next;
};
var commitUsesWidth = function () { savePref(USES_WIDTH_PREF, widthRef.current); };
var beginResize = function (event) {
if (event.button !== undefined && event.button !== 0) return;
event.preventDefault();
event.stopPropagation();
var startX = event.clientX;
var startWidth = widthRef.current;
var pendingX = startX;
var applyFrame = function () {
rafRef.current = 0;
applyUsesWidth(startWidth + (startX - pendingX));
};
var onMove = function (moveEvent) {
pendingX = moveEvent.clientX;
if (rafRef.current === 0 && typeof requestAnimationFrame === "function") {
rafRef.current = requestAnimationFrame(applyFrame);
}
};
var onUp = function () {
if (rafRef.current !== 0 && typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafRef.current);
rafRef.current = 0;
if (typeof document !== "undefined") {
document.removeEventListener("mousemove", onMove);
document.removeEventListener("mouseup", onUp);
document.body.style.cursor = "";
document.body.style.userSelect = "";
}
applyUsesWidth(startWidth + (startX - pendingX));
commitUsesWidth();
};
if (typeof document !== "undefined") {
document.addEventListener("mousemove", onMove);
document.addEventListener("mouseup", onUp);
document.body.style.cursor = "col-resize";
document.body.style.userSelect = "none";
}
};
var onResizeKey = function (event) {
if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
event.preventDefault();
event.stopPropagation();
var step = event.key === "ArrowLeft" ? USES_WIDTH_STEP : -USES_WIDTH_STEP;
applyUsesWidth(widthRef.current + step);
commitUsesWidth();
};
var load = function (file, scope) {
var query = "?path=" + encodeURIComponent(file.path) + (scope === "session" ? "&session=" + encodeURIComponent(file.sessionId) : "");
setDrawLimit(USES_DRAW_LIMIT);
setUses({ file: file, scope: scope, status: "loading", groups: [], error: "" });
getJson("/api/file-uses" + query).then(function (payload) {
setUses({ file: file, scope: scope, status: "ok", groups: payload.groups || [], truncated: payload.truncated === true, error: "" });
}).catch(function (error) {
setUses({ file: file, scope: scope, status: "error", groups: [], error: String((error && error.message) || error) });
});
};
var showEarlier = function () {
setDrawLimit(function (previous) { return previous + USES_DRAW_LIMIT; });
};
var opLabel = function (op) {
if (op === "read") return t("uses.opRead");
if (op === "write") return t("uses.opWrite");
if (op === "edit") return t("uses.opEdit");
if (op === "delete") return t("uses.opDelete");
if (op === "present") return t("uses.opPresent");
return t("uses.opOther");
};
var viaLabel = function (via) {
if (via === "code") return t("uses.viaCode");
if (via === "literal") return t("uses.viaLiteral");
return t("uses.viaDispatch");
};
var openUses = function (file) {
load(file, file.merged === true || !file.sessionId ? "path" : "session");
};
var toggleUsesScope = function () {
if (uses === null || uses.file === null || uses.file === undefined) return;
var file = uses.file;
var next = uses.scope === "session" ? "path" : "session";
if (next === "session" && !file.sessionId) return;
load(file, next);
};
var renderUses = function () {
if (uses === null) return null;
var h = react.createElement;
var file = uses.file || {};
var title = file.name || file.path || "";
var groups = uses.groups || [];
var totalUses = 0;
var totalReads = 0;
var totalWrites = 0;
groups.forEach(function (group) {
totalUses += (group.uses || []).length;
totalReads += group.reads || 0;
totalWrites += group.writes || 0;
});
var metaBits = [t("uses.meta", { reads: totalReads, writes: totalWrites })];
metaBits.push(uses.scope === "session" ? t("uses.sessionScope") : t("uses.pathScope", { n: groups.length }));
if (groups.length === 1) metaBits.push(viaLabel(groups[0].via || "dispatch"));
if (totalUses > 0) metaBits.push(t("uses.count", { n: totalUses }));
var rows = [];
var drawn = 0;
groups.forEach(function (group) {
if (groups.length > 1) {
var known = sessionById(group.sessionId);
rows.push(h("li", { key: "g:" + group.sessionId, style: Object.assign({}, S.usesMeta, { borderTop: "none", paddingTop: "6px" }), "data-uses-group": group.sessionId },
(known !== null ? (known.title || known.sessionId) : group.sessionId) + " · " +
t("uses.meta", { reads: group.reads || 0, writes: group.writes || 0 }) +
" · " + viaLabel(group.via || "dispatch")
));
}
(group.uses || []).forEach(function (use, index) {
if (drawn >= drawLimit) return;
drawn += 1;
var bits = [];
if (use.turn !== null && use.turn !== undefined) bits.push(t("uses.turn", { turn: use.turn }));
if (use.seq !== null && use.seq !== undefined) bits.push(t("uses.seq", { seq: use.seq }));
rows.push(h("li", { key: "u:" + group.sessionId + ":" + index, style: S.useRow, "data-use": use.op || "other" },
h("span", { style: S.useTime, title: use.time ? new Date(use.time).toLocaleString() : "" }, fmtTime(use.time)),
h("span", { style: Object.assign({}, S.useOp, use.op === "read" ? { background: S.tag.background, color: S.tag.color } : { background: S.conditionChip.background, color: S.conditionChip.color }) }, opLabel(use.op)),
bits.length > 0 ? h("span", { style: S.useTurn }, bits.join(t("ui.sep"))) : null
));
});
});
var more = totalUses > drawn
? h("li", { style: Object.assign({}, S.usesMeta, { borderTop: "none" }) },
h("button", {
type: "button",
style: S.filterAction,
"data-uses-more": "1",
title: t("uses.showEarlierTitle"),
onClick: function (event) { event.stopPropagation(); showEarlier(); }
}, t("uses.showEarlier", { n: totalUses - drawn }))
)
: null;
var body = null;
if (uses.status === "loading") {
body = h("div", { style: S.usesMeta }, t("uses.loading"));
} else if (uses.status === "error") {
body = h("div", { style: Object.assign({}, S.usesMeta, { color: S.conditionChip.color }) }, t("uses.error") + uses.error);
} else if (rows.length === 0) {
body = h("div", { style: S.usesMeta }, t("uses.empty"));
} else {
body = h("ul", { style: S.usesList, "data-dl-scroll": "1" }, rows, more);
}
return h("div", {
ref: boxRef,
style: Object.assign({}, S.usesBox, { width: "min(" + widthRef.current + "px, 100%)" }),
role: "dialog",
"aria-modal": "false",
"aria-label": t("uses.title") + t("ui.sep") + title,
"data-uses-scope": uses.scope,
"data-uses-status": uses.status,
"data-uses-width": widthRef.current,
onClick: function (event) { event.stopPropagation(); }
},
h("div", {
ref: gripRef,
style: S.usesResizeGrip,
role: "separator",
"aria-orientation": "vertical",
"aria-label": t("uses.resizeGrip"),
title: t("uses.resizeGripTitle"),
"aria-valuemin": USES_WIDTH_MIN,
"aria-valuemax": USES_WIDTH_MAX,
"aria-valuenow": widthRef.current,
"data-uses-resize": "1",
tabIndex: 0,
onMouseDown: beginResize,
onKeyDown: onResizeKey
}, h("span", { style: S.usesResizeBar })),
h("div", { style: S.usesHead },
h("span", { style: S.usesTitle, title: file.path || "" }, title),
uses.status === "ok" ? h("button", {
type: "button",
style: S.useBadge,
title: uses.scope === "session" ? t("uses.viewPathTitle") : t("uses.viewSessionTitle"),
"aria-label": uses.scope === "session" ? t("uses.viewPathTitle") : t("uses.viewSessionTitle"),
"data-uses-scope-toggle": uses.scope === "session" ? "path" : "session",
onClick: function () { toggleUsesScope(); }
}, uses.scope === "session" ? t("uses.viewPath") : t("uses.viewSession")) : null,
h("button", {
type: "button",
style: S.useBadge,
title: t("uses.close"),
"aria-label": t("uses.close"),
onClick: function () { setUses(null); }
}, "✕")
),
h("div", { style: S.usesMeta }, metaBits.join(t("ui.sep"))),
uses.truncated === true ? h("div", { style: S.usesMeta }, t("uses.truncated", { n: groups.length })) : null,
body
);
};
return {
uses: uses,
usesRef: { current: uses },
openUses: openUses,
toggleUsesScope: toggleUsesScope,
showEarlier: showEarlier,
renderUses: renderUses,
closeUses: function () { setUses(null); }
};
}
function useFilterState(sessionId) {
var typeFilterState = react.useState(function () {
var savedFamilies = loadPref("typeFilter", []);
var families = {};
if (Array.isArray(savedFamilies)) {
savedFamilies.forEach(function (key) { if (typeof key === "string" && key !== "") families[key] = true; });
}
var savedExts = loadPref("extFilterPairs", []);
var exts = {};
if (Array.isArray(savedExts)) {
savedExts.forEach(function (pair) {
if (pair === null || pair === undefined) return;
if (typeof pair.family !== "string" || pair.family === "") return;
if (typeof pair.ext !== "string") return;
exts[pair.family] = exts[pair.family] || {};
exts[pair.family][pair.ext] = true;
});
}
return typeFilterOf(families, exts);
});
var typeFilter = typeFilterState[0];
var setTypeFilter = typeFilterState[1];
var extExpandedState = useMemoryState(sessionId, "filter.extExpanded", false);
var extExpanded = extExpandedState[0];
var setExtExpanded = extExpandedState[1];
var rememberState = react.useState(function () { return loadPref("rememberViews", false) === true; });
var rememberViews = rememberState[0];
var deletedState = useMemoryState(sessionId, "filter.deletedOnly", function () {
return rememberViews === true && loadPref("viewDeleted", false) === true;
});
var inferredState = useMemoryState(sessionId, "filter.inferredOnly", function () {
return rememberViews === true && loadPref("viewInferred", false) === true;
});
var favouriteOnlyState = useMemoryState(sessionId, "filter.favouriteOnly", function () {
return rememberViews === true && loadPref("viewFavourite", false) === true;
});
react.useEffect(function () {
if (rememberViews !== true) return;
savePref("viewDeleted", deletedState[0] === true);
savePref("viewInferred", inferredState[0] === true);
savePref("viewFavourite", favouriteOnlyState[0] === true);
}, [deletedState[0], inferredState[0], favouriteOnlyState[0], rememberViews]);
var families = familiesOf(typeFilter);
var familyKey = families.join(",");
var selectedExts = extensionsOf(typeFilter);
var extKey = selectedExts.map(function (pair) { return pair.family + "/" + pair.ext; }).join(",");
var persistTypeFilter = function (next) {
savePref("typeFilter", familiesOf(next));
savePref("extFilterPairs", extensionsOf(next));
};
var typeSet = react.useMemo(function () {
if (familyKey === "") return null;
var set = {};
families.forEach(function (key) { set[key] = true; });
return set;
}, [familyKey]);
var extSet = react.useMemo(function () {
if (extKey === "") return null;
var set = {};
selectedExts.forEach(function (pair) {
set[pair.family] = set[pair.family] || {};
set[pair.family][pair.ext] = true;
});
return set;
}, [extKey]);
var apply = function (next) {
setTypeFilter(next);
persistTypeFilter(next);
};
return {
typeFilter: typeFilter,
families: families,
selectedExts: selectedExts,
typeSet: typeSet,
extSet: extSet,
extExpanded: extExpanded,
setExtExpanded: setExtExpanded,
deletedOnly: deletedState[0],
setDeletedOnly: deletedState[1],
inferredOnly: inferredState[0],
setInferredOnly: inferredState[1],
favouriteOnly: favouriteOnlyState[0],
setFavouriteOnly: favouriteOnlyState[1],
rememberViews: rememberViews,
toggleRemember: function () {
var next = rememberViews !== true;
rememberState[1](next);
savePref("rememberViews", next);
},
pickFamily: function (key) { apply(withFamilyToggled(typeFilter, key)); },
pickExtension: function (family, ext) { apply(withExtensionToggled(typeFilter, family, ext)); },
removeType: function (family, ext) { apply(withoutType(typeFilter, family, ext)); },
clearTypes: function () { apply(typeFilterOf(null, null)); },
clearFamily: function (family) {
var families = {};
familiesOf(typeFilter).forEach(function (key) { if (key !== family) families[key] = true; });
var exts = {};
Object.keys(typeFilter.exts || {}).forEach(function (key) {
if (key !== family) exts[key] = Object.assign({}, typeFilter.exts[key]);
});
apply(typeFilterOf(families, exts));
},
clearViews: function () {
deletedState[1](false);
inferredState[1](false);
favouriteOnlyState[1](false);
}
};
}
var SORT_DEFAULTS = {
used: { key: "lastUsed", dir: "desc" },
created: { key: "createdAt", dir: "desc" },
modified: { key: "updatedAt", dir: "desc" }
};
function useViewPreferences(sessionId) {
var usedSortState = react.useState(function () { return loadPref("usedSort", SORT_DEFAULTS.used); });
var createdSortState = react.useState(function () { return loadPref("createdSort", SORT_DEFAULTS.created); });
var modifiedSortState = react.useState(function () { return loadPref("modifiedSort", SORT_DEFAULTS.modified); });
var storedSplit = loadPref("splitWrites", false);
var splitDefault = typeof storedSplit === "boolean" ? storedSplit : false;
var splitWritesState = useMemoryState(sessionId, "view.splitWrites", function () {
return { bySession: Object.create(null), fallback: splitDefault };
});
var separateState = react.useState(function () { return loadPref("separate", true) !== false; });
var scopeState = react.useState(function () { return loadPref("scope", "current") === "all" ? "all" : "current"; });
var usedSort = usedSortState[0];
var createdSort = createdSortState[0];
var modifiedSort = modifiedSortState[0];
var splitWrites = splitWritesState[0];
var splitOf = function (sessionId) {
var map = splitWrites && splitWrites.bySession ? splitWrites.bySession : null;
if (map !== null && sessionId in map) return map[sessionId] === true;
return splitWrites && splitWrites.fallback === true;
};
var toggleSplitOf = function (sessionId) {
splitWritesState[1](function (previous) {
var map = Object.assign(Object.create(null), previous && previous.bySession ? previous.bySession : null);
var current = sessionId in map ? map[sessionId] === true : (previous && previous.fallback === true);
map[sessionId] = current !== true;
return { bySession: map, fallback: previous && previous.fallback === true };
});
};
var setSplitAll = function (value) {
splitWritesState[1](function (previous) {
return { bySession: Object.create(null), fallback: value === true };
});
};
var separate = separateState[0];
var scope = scopeState[0];
react.useEffect(function () { savePref("usedSort", usedSort); }, [usedSort.key, usedSort.dir]);
react.useEffect(function () { savePref("createdSort", createdSort); }, [createdSort.key, createdSort.dir]);
react.useEffect(function () { savePref("modifiedSort", modifiedSort); }, [modifiedSort.key, modifiedSort.dir]);
react.useEffect(function () {
if (splitWrites && splitWrites.fallback !== undefined) savePref("splitWrites", splitWrites.fallback === true);
}, [splitWrites && splitWrites.fallback]);
react.useEffect(function () { savePref("separate", separate); }, [separate]);
react.useEffect(function () { savePref("scope", scope); }, [scope]);
return {
usedSort: usedSort, setUsedSort: usedSortState[1],
createdSort: createdSort, setCreatedSort: createdSortState[1],
modifiedSort: modifiedSort, setModifiedSort: modifiedSortState[1],
splitWrites: splitWrites, splitOf: splitOf, toggleSplitOf: toggleSplitOf, setSplitAll: setSplitAll,
separate: separate, setSeparate: separateState[1],
scope: scope, setScope: scopeState[1]
};
}
function exportCsvCell(value) {
var text = String(value === null || value === undefined ? "" : value);
return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}
function exportFilterSummary(conditions) {
var cond = conditions || {};
var parts = [];
if (cond.query) parts.push(t("export.metaQuery", { q: cond.query }));
var families = cond.typeSet ? Object.keys(cond.typeSet).filter(function (key) { return cond.typeSet[key] === true; }) : [];
var exts = [];
var extSet = cond.extSet || {};
Object.keys(extSet).forEach(function (family) {
Object.keys(extSet[family] || {}).forEach(function (ext) {
if (extSet[family][ext] === true) exts.push(ext === "" ? t("filter.noExt") : ext);
});
});
var types = families.map(categoryLabel).concat(exts);
if (types.length > 0) parts.push(t("export.metaTypes", { types: types.join(" / ") }));
if (cond.deletedOnly === true) parts.push(t("export.metaDeleted"));
if (cond.inferredOnly === true) parts.push(t("export.metaInferred"));
if (cond.favouriteOnly === true) parts.push(t("export.metaFavourite"));
var dateTerms = dateTermsOf(cond.query);
var invalidDates = dateTerms.filter(function (term) { return term.window === null; });
if (invalidDates.length > 0) {
var raw = invalidDates.map(function (term) {
return (term.negated ? "-" : "") + term.field + ":" + term.value;
}).join(" ");
parts.push(t("export.metaDateInvalid", { terms: raw }));
}
if (dateTerms.length > 0) parts.push(t("export.metaDateBasis"));
return parts.length === 0 ? t("export.metaNone") : parts.join(" · ");
}
function exportMetaLines(data) {
var scopeLabel = data.scope === "all" ? t("export.scopeAll") : t("export.scopeCurrent");
return [
t("export.metaHeader", { scope: scopeLabel, time: fmtTime(data.generatedAt) }),
t("export.metaFilters", { filters: exportFilterSummary(data.conditions) }),
t("export.metaCoverage")
];
}
function exportColumns(format) {
if (format === "csv") {
return [
t("export.colSession"), t("export.colFile"), t("export.colRel"), t("export.colAbs"),
t("export.colRead"), t("export.colWrite"), t("export.colCreated"), t("export.colUpdated"),
t("export.colVia"), t("export.colNote")
];
}
return [
t("export.colSession"), t("export.colFile"), t("export.colRel"), t("export.colRead"),
t("export.colWrite"), t("export.colCreatedShort"), t("export.colModified"),
t("export.colVia"), t("export.colNote")
];
}
function exportNoteCell(row) {
return (row && row.favourite === true ? "\u2605 " : "") + String((row && row.note) || "");
}
function buildExportText(data, format) {
var snapshot = data || { rows: [] };
var rows = snapshot.rows || [];
var meta = exportMetaLines(snapshot);
if (format === "paths") return meta.concat(rows.map(function (row) { return row.file.path; })).join("\n");
if (format === "summary") {
var used = rows.filter(function (row) { return (row.file.reads || 0) > 0; }).length;
var createdRows = rows.filter(function (row) { return row.file.created === "confirmed" || row.file.created === "inferred"; }).length;
return meta.concat([
t("export.titlePrefix") + (snapshot.scope === "all" ? t("export.scopeAll") : t("export.scopeCurrent")) +
(snapshot.query ? t("export.query", { q: snapshot.query }) : "") +
t("export.lines", { lines: rows.length, used: used, created: createdRows })
]).join("\n");
}
var header = exportColumns(format);
if (format === "csv") {
return meta.concat([header.map(exportCsvCell).join(",")], rows.map(function (row) {
return [row.sessionTitle, row.file.name, row.file.rel, row.file.path, row.file.reads || 0, row.file.writes || 0,
fmtTime(row.file.createdAt), fmtTime(row.file.updatedAt), row.file.via || "", exportNoteCell(row)].map(exportCsvCell).join(",");
})).join("\n");
}
var lines = meta.concat(["| " + header.join(" | ") + " |", "|" + header.map(function () { return " --- "; }).join("|") + "|"]);
rows.forEach(function (row) {
lines.push("| " + [
row.sessionTitle.replace(/\|/g, "\\|"),
row.file.name.replace(/\|/g, "\\|"),
String(row.file.rel || "").replace(/\|/g, "\\|"),
row.file.reads || 0,
row.file.writes || 0,
fmtTime(row.file.createdAt),
fmtTime(row.file.updatedAt),
row.file.via || "",
exportNoteCell(row).replace(/\|/g, "\\|")
].join(" | ") + " |");
});
return lines.join("\n");
}
function exportFileName(scope, format, now) {
var stamp = fmtTime(now || Date.now()).replace(/[^0-9]/g, "");
var ext = format === "csv" ? "csv" : format === "md" ? "md" : format === "json" ? "json" : "txt";
return "doc-ledger-" + (scope === "all" ? "all" : "current") + "-" + (stamp || "export") + "." + ext;
}
function annotationsToJson(favourites, notes, dialect) {
var resolved = resolveDialect(dialect);
var favs = favouriteList(favourites, resolved);
var pairs = [];
var source = canonicalNotes(notes, resolved);
Object.keys(source).forEach(function (path) {
if (typeof source[path] !== "string" || source[path] === "") return;
pairs.push({ path: path, text: source[path] });
});
favs.sort();
pairs.sort(function (a, b) { return a.path < b.path ? -1 : a.path > b.path ? 1 : 0; });
return JSON.stringify({ version: 1, favourites: favs, notes: pairs }, null, 2) + "\n";
}
function annotationsFromJson(text, dialect) {
var resolved = resolveDialect(dialect);
var parsed = null;
try {
parsed = JSON.parse(String(text === null || text === undefined ? "" : text));
} catch (error) {
return null;
}
if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
var favs = favouriteList(parsed.favourites, resolved);
var notes = {};
var invalid = 0;
var rawNotes = parsed.notes;
var addNote = function (path, value) {
if (typeof path !== "string" || path === "" || typeof value !== "string" || value.trim() === "") return;
notes[identityKey(path, resolved)] = value;
};
if (Array.isArray(rawNotes)) {
rawNotes.forEach(function (pair) {
if (pair === null || typeof pair !== "object") { invalid += 1; return; }
addNote(pair.path, pair.text);
});
} else if (rawNotes !== null && typeof rawNotes === "object") {
Object.keys(rawNotes).forEach(function (path) { addNote(path, rawNotes[path]); });
} else if (rawNotes !== undefined && rawNotes !== null) {
invalid += 1;
}
return { favourites: favs, notes: notes, invalidPaths: invalid };
}
function usePreviewModal(options) {
var copyText = options.copyText;
var act = options.act;
var hostPreviewReady = options.hostPreviewReady;
var hostPreviewOpen = options.hostPreviewOpen;
var sessionId = options.sessionId;
var narrow = options.narrow === true;
var runtimeConfig = typeof runtimeConfigInfo === "function" ? runtimeConfigInfo() : null;
var desktopNow = function () {
return typeof options.getDesktop === "function" ? desktopCapabilityValue(options.getDesktop()) : currentDesktopCapabilities();
};
var normalizeApps = function (list, caps) {
var out = [];
if (!caps || !caps.actions || caps.actions.openWith !== true || caps.actions.open !== true) return out;
var source = Array.isArray(list) ? list : [];
for (var index = 0; index < source.length; index += 1) {
var app = source[index];
if (app === null || typeof app !== "object") continue;
var id = typeof app.id === "string" && app.id !== "" ? app.id : (typeof app.exe === "string" && app.exe !== "" ? app.exe : "");
if (id === "") continue;
out.push({ app: app, id: id, exe: typeof app.exe === "string" && app.exe !== "" ? app.exe : id });
}
return out;
};
var previewState = react.useState(null);
var preview = previewState[0];
var setPreview = previewState[1];
var previewRef = react.useRef(null);
previewRef.current = preview;
var previewToken = react.useRef(0);
var preRef = react.useRef(null);
var modalRef = react.useRef(null);
var previewWasOpen = react.useRef(false);
var appsState = react.useState([]);
var previewApps = appsState[0];
var setPreviewApps = appsState[1];
var menuState = react.useState(false);
var previewMenu = menuState[0];
var setPreviewMenu = menuState[1];
var modalOpen = preview !== null;
react.useEffect(function () {
if (preview === null) return;
var caps = desktopNow();
if (!caps.actions || caps.actions.openWith !== true || caps.actions.open !== true) {
setPreviewApps([]);
setPreviewMenu(false);
return;
}
setPreviewApps(function (list) { return normalizeApps(list, caps); });
}, [runtimeConfig, preview]);
react.useEffect(function () {
if (previewMenu !== true) return;
var caps = desktopNow();
var actions = caps.actions || {};
if (actions.choose !== true && actions.reveal !== true && !(actions.open === true && actions.openWith === true)) setPreviewMenu(false);
}, [runtimeConfig, previewMenu]);
react.useEffect(function () {
if (modalOpen !== true) return undefined;
var previous = document.activeElement;
var box = modalRef.current;
if (box !== null) box.focus();
return function () {
if (previous !== null && typeof previous.focus === "function") {
try { previous.focus(); } catch (error) {  }
}
};
}, [modalOpen]);
var loadPreviewBody = function (file, token) {
getJson("/api/file?path=" + encodeURIComponent(file.path), { cache: "default" }).then(function (payload) {
if (previewToken.current !== token) return;
var nextOffset = typeof payload.nextOffset === "number" ? payload.nextOffset : undefined;
var truncated = payload.truncated === true;
setPreview({
file: file,
path: file.path,
name: file.name,
status: "ok",
text: payload.text,
truncated: truncated,
nextOffset: nextOffset,
pageSize: typeof payload.shown === "number" && payload.shown > 0 ? payload.shown : undefined,
shown: nextOffset !== undefined ? nextOffset : (truncated ? payload.shown : payload.bytes),
bytes: payload.bytes,
lines: payload.lines,
encoding: payload.encoding,
replacements: payload.replacements,
binary: payload.binary === true,
loadingMore: false,
moreError: "",
loadedAt: Date.now()
});
}).catch(function (error) {
if (previewToken.current !== token) return;
setPreview({ file: file, path: file.path, name: file.name, status: "error", text: String((error && error.message) || error) });
});
};
var continuePreview = function () {
var current = previewRef.current;
if (current === null || current.status !== "ok" || current.truncated !== true) return;
if (typeof current.nextOffset !== "number") return;
if (current.loadingMore === true) return;
var token = previewToken.current;
setPreview(Object.assign({}, current, { loadingMore: true, moreError: "" }));
var url = "/api/file?path=" + encodeURIComponent(current.path)
+ "&offset=" + encodeURIComponent(String(current.nextOffset))
+ (typeof current.pageSize === "number" ? "&limit=" + encodeURIComponent(String(current.pageSize)) : "");
getJson(url, { cache: "default" }).then(function (payload) {
if (previewToken.current !== token) return;
var latest = previewRef.current;
if (latest === null || latest.path !== current.path) return;
var nextOffset = typeof payload.nextOffset === "number" ? payload.nextOffset : undefined;
var truncated = payload.truncated === true;
setPreview(Object.assign({}, latest, {
status: "ok",
text: (latest.text || "") + (payload.text || ""),
truncated: truncated,
nextOffset: nextOffset,
shown: nextOffset !== undefined ? nextOffset : (truncated ? (latest.shown || 0) : payload.bytes),
lines: (latest.lines || 0) + (payload.lines || 0),
replacements: (latest.replacements || 0) + (payload.replacements || 0),
loadingMore: false,
moreError: "",
loadedAt: Date.now()
}));
}).catch(function (error) {
if (previewToken.current !== token) return;
var latest = previewRef.current;
if (latest === null) return;
setPreview(Object.assign({}, latest, {
loadingMore: false,
moreError: String((error && error.message) || error)
}));
});
};
var openPreview = function (file) {
var token = previewToken.current + 1;
previewToken.current = token;
setPreview({ file: file, path: file.path, name: file.name, status: "loading" });
setPreviewMenu(false);
setPreviewApps([]);
var caps = desktopNow();
if (caps.actions && caps.actions.openWith === true && caps.actions.open === true) {
getJson("/api/openwith?path=" + encodeURIComponent(file.path)).then(function (payload) {
if (previewToken.current !== token) return;
var currentCaps = desktopNow();
if (!currentCaps.actions || currentCaps.actions.openWith !== true || currentCaps.actions.open !== true) {
setPreviewApps([]);
return;
}
setPreviewApps(normalizeApps(payload && payload.apps, currentCaps));
}).catch(function () {
if (previewToken.current !== token) return;
setPreviewApps([]);
});
}
loadPreviewBody(file, token);
};
var refreshPreview = function () {
if (preview === null || preview.file === null || preview.file === undefined) return;
var box = preRef.current;
var scrollTop = box === null ? 0 : box.scrollTop;
var token = previewToken.current + 1;
previewToken.current = token;
loadPreviewBody(preview.file, token);
if (scrollTop > 0) {
setTimeout(function () {
var node = preRef.current;
if (node !== null) node.scrollTop = scrollTop;
}, 60);
}
};
var renderModal = function () {
if (preview === null) return null;
var h = react.createElement;
var caps = desktopNow();
var actions = caps.actions || {};
var canOpen = actions.open === true;
var canOpenWith = canOpen && actions.openWith === true;
var offeredApps = canOpenWith ? normalizeApps(previewApps, caps) : [];
var defaultApp = null;
for (var appIndex = 0; appIndex < offeredApps.length; appIndex++) {
if (offeredApps[appIndex].app.isDefault) { defaultApp = offeredApps[appIndex]; break; }
}
var defaultLabel = defaultApp !== null
? (typeof defaultApp.app.label === "string" && defaultApp.app.label !== "" ? defaultApp.app.label : defaultApp.id)
: t("preview.defaultApp");
var showNativeMenu = canOpenWith || actions.choose === true || actions.reveal === true;
var binary = preview.binary === true || isBinaryPreviewFile(preview.file || {}, caps.dialect || undefined);
var binaryFamily = preview.file && preview.file.category
? categoryLabel(preview.file.category) : t("category.binary");
var metaBits = [];
if (typeof preview.bytes === "number") metaBits.push(fmtBytes(preview.bytes));
if (preview.lines > 0) metaBits.push(t("preview.lines", { n: preview.lines }));
var decodedAs = encodingLabel(preview.encoding);
if (decodedAs !== null) metaBits.push(decodedAs);
var known = preview.file || null;
if (known !== null) {
if (known.createdAt) metaBits.push(t("preview.createdAt") + fmtTime(known.createdAt));
if (known.updatedAt) metaBits.push(t("preview.updatedAt") + fmtTime(known.updatedAt));
var reads = known.reads || 0;
var writes = known.writes || 0;
if (reads > 0 || writes > 0) metaBits.push(t("preview.readWrite", { reads: reads, writes: writes }));
}
var previewMeta = metaBits.length === 0 ? null : h("div", { style: S.modalMeta }, metaBits.join(t("ui.sep")));
var notices = [];
if (binary === true) {
notices.push(t("preview.binaryTitle", { family: binaryFamily }));
if (hostPreviewReady() === false) notices.push(t("preview.hostUnavailable"));
} else {
if (preview.truncated === true) {
notices.push(t("preview.truncated", { shown: fmtBytes(preview.shown), total: fmtBytes(preview.bytes) }));
}
if (preview.replacements > 0) notices.push(t("preview.undecodable", { n: preview.replacements }));
}
var previewNotice = notices.length === 0 ? null : h("div", { style: S.modalWarn }, notices.join(t("ui.sep")));
var canContinue = binary !== true && preview.truncated === true
&& typeof preview.nextOffset === "number";
var continueRow = canContinue === true ? h("div", {
style: S.modalWarn,
"data-preview-progress": "1",
"data-shown": String(preview.shown || 0),
"data-total": String(preview.bytes || 0),
"data-next-offset": String(preview.nextOffset)
},
h("button", {
type: "button",
style: Object.assign({}, S.noticeRetry, { flex: "0 0 auto" }),
"data-preview-continue": "1",
disabled: preview.loadingMore === true,
"aria-busy": preview.loadingMore === true,
onClick: function (event) { event.stopPropagation(); continuePreview(); }
}, preview.loadingMore === true ? t("preview.continuing") : t("preview.continueRead"))
) : null;
var moreErrorRow = typeof preview.moreError === "string" && preview.moreError !== ""
? h("div", { style: S.modalWarn, "data-preview-more-error": "1" }, preview.moreError)
: null;
return h("div", { style: S.modal, onClick: function () { setPreview(null); } },
h("div", {
ref: modalRef,
style: S.modalBox,
role: "dialog",
"aria-modal": "true",
"aria-label": t("preview.aria") + preview.name,
tabIndex: -1,
onClick: function (event) { event.stopPropagation(); },
onKeyDown: function (event) {
if (event.key === "Escape") {
event.preventDefault();
event.stopPropagation();
setPreview(null);
return;
}
if (event.key !== "Tab") return;
var node = event.currentTarget;
var focusable = [].slice.call(node.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"));
if (focusable.length === 0) { event.preventDefault(); node.focus(); return; }
var first = focusable[0];
var last = focusable[focusable.length - 1];
if (event.shiftKey && (document.activeElement === first || document.activeElement === node)) {
event.preventDefault();
last.focus();
} else if (!event.shiftKey && document.activeElement === last) {
event.preventDefault();
first.focus();
}
}
},
h("div", { style: S.modalHead },
h("span", { style: S.cardTitle, title: preview.path }, preview.name),
h("div", { style: S.headActions },
showNativeMenu ? h("div", { style: S.split },
canOpen ? h("button", {
style: S.splitMain,
title: t("preview.openWith", { app: defaultLabel }),
"aria-label": t("preview.openWith", { app: defaultLabel }),
onClick: function () { act({ kind: "open", file: preview, app: "" }); }
},
defaultApp !== null ? h(AppIcon, { label: defaultLabel, exe: defaultApp.exe, icon: defaultApp.app.icon, desktop: caps }) : null,
narrow === true ? null : h("span", null, t("preview.openWith", { app: defaultLabel }))
) : null,
showNativeMenu ? h("button", {
style: S.splitArrow,
title: actions.choose === true ? t("preview.chooseOther") : t("preview.moreActions"),
"aria-label": actions.choose === true ? t("preview.chooseOther") : t("preview.moreActions"),
"aria-haspopup": "menu",
"aria-expanded": previewMenu === true,
onClick: function (event) { event.stopPropagation(); setPreviewMenu(!previewMenu); }
}, "\u25be") : null,
showNativeMenu && previewMenu === true ? h("div", { style: S.dropdown, "data-dl-scroll": "1" },
canOpenWith && offeredApps.length === 0 ? h("div", { style: S.menuLabel }, t("menu.noApps")) : null,
canOpenWith ? offeredApps.map(function (entry) {
var app = entry.app;
var appLabel = typeof app.label === "string" && app.label !== "" ? app.label : entry.id;
return h("div", {
key: entry.id,
style: S.menuItem,
title: entry.exe,
role: "menuitem",
tabIndex: 0,
onFocus: ringOnEphemeral,
onBlur: ringOff,
onKeyDown: onActivate(function () { setPreviewMenu(false); act({ kind: "open", file: preview, app: entry.id }); }),
onClick: function () { setPreviewMenu(false); act({ kind: "open", file: preview, app: entry.id }); }
},
h(AppIcon, { label: appLabel, exe: entry.exe, icon: app.icon, desktop: caps }),
h("span", { style: { flex: 1 } }, appLabel + (app.isDefault ? t("menu.default") : ""))
);
}) : null,
canOpenWith && (actions.choose === true || actions.reveal === true) ? h("div", { style: S.menuSep }) : null,
actions.choose === true ? h("div", {
style: S.menuItem,
role: "menuitem",
tabIndex: 0,
onFocus: ringOnEphemeral,
onBlur: ringOff,
onKeyDown: onActivate(function () { setPreviewMenu(false); act({ kind: "choose", file: preview }); }),
onClick: function () { setPreviewMenu(false); act({ kind: "choose", file: preview }); }
}, t("menu.chooseOther")) : null,
actions.reveal === true ? h("div", {
style: S.menuItem,
role: "menuitem",
tabIndex: 0,
onFocus: ringOnEphemeral,
onBlur: ringOff,
onKeyDown: onActivate(function () { setPreviewMenu(false); act({ kind: "reveal", file: preview }); }),
onClick: function () { setPreviewMenu(false); act({ kind: "reveal", file: preview }); }
}, t("menu.reveal")) : null
) : null
) : null,
hostPreviewReady() && preview.file !== null && preview.file !== undefined && preview.file.exists !== false ? h("button", {
style: binary === true ? Object.assign({}, S.buttonOn || S.button, { fontWeight: 700 }) : S.button,
title: binary === true ? t("preview.hostOnlyTitle") : t("preview.sidebarTitle"),
onClick: function () {
if (hostPreviewOpen(preview.file, sessionId)) setPreview(null);
}
}, binary === true ? t("preview.hostOnly") : t("preview.sidebar")) : null,
h("button", {
style: S.button,
title: t("preview.reloadTitle"),
onClick: refreshPreview
}, t("toolbar.refresh")),
binary === true ? null : h("button", {
style: S.button,
title: preview.truncated === true ? t("preview.copyTruncated") : t("preview.copyContent"),
onClick: function () { copyText(preview.text || "", t("toast.copiedContent")); }
}, t("preview.copy")),
h("button", { style: S.button, onClick: function () { setPreview(null); } }, t("preview.close"))
)
),
h("div", {
style: S.modalMeta,
title: binary === true ? t("preview.hostOnlyTitle") : t("preview.modeHintTitle")
}, binary === true ? t("preview.binaryHint") : t("preview.modeHint")),
previewMeta,
previewNotice,
continueRow,
moreErrorRow,
binary === true
? h("div", { style: S.modalWarn, "data-binary-body": "1" },
preview.status === "loading" ? t("preview.loading") : t("preview.binaryBody"))
: h("pre", { ref: preRef, style: S.pre, tabIndex: 0, "data-dl-scroll": "1" },
preview.status === "loading" ? t("preview.loading") : (preview.text || "")),
h("div", { style: S.modalMeta }, t("preview.keyboardHint")),
h("div", {
style: Object.assign({}, S.modalFoot, { cursor: "pointer" }),
title: preview.path + t("preview.copyPathHint"),
onClick: function () { copyText(preview.path, t("toast.copiedPath")); }
}, preview.path + t("preview.esc"))
)
);
};
return {
preview: preview,
previewRef: previewRef,
previewWasOpen: previewWasOpen,
previewApps: previewApps,
previewMenu: previewMenu,
setPreviewMenu: setPreviewMenu,
openPreview: openPreview,
refreshPreview: refreshPreview,
renderModal: renderModal,
closePreview: function () { setPreview(null); },
closePreviewMenu: function () { setPreviewMenu(false); }
};
}
function menuItemsForFile(file, apps, options) {
var opts = options || {};
var list = Array.isArray(apps) ? apps : [];
var desktop = desktopCapabilityValue(opts.desktop);
var actions = desktop.actions || {};
var verified = file !== null && file !== undefined && isPreviewableVia(file.via);
var canHost = opts.hostPreviewReady() === true && file !== null && file !== undefined && file.exists !== false && verified === true;
var binary = isBinaryPreviewFile(file, desktop.dialect || undefined) && file !== null && file !== undefined && file.exists !== false;
var items = [];
var addSep = function () {
if (items.length > 0 && items[items.length - 1].sep !== true) items.push({ sep: true });
};
if (canHost && binary === false) {
items.push({ label: t("menu.previewInSidebar"), title: t("menu.previewInSidebarDetail"), action: { kind: "preview", file: file } });
} else if (file !== null && file !== undefined && file.exists !== false && verified !== true) {
items.push({ label: t("menu.previewGuessed"), title: t("menu.previewGuessedDetail"), labelOnly: true, "data-preview-guessed": "1" });
}
if (verified === true || (file !== null && file !== undefined && file.exists === false)) {
items.push({
label: binary ? t("menu.hostPreview") : (canHost ? t("menu.quick") : t("menu.preview")),
title: binary ? t("menu.hostPreviewBinaryDetail") : t("menu.quickDetail"),
"data-binary-preview": binary === true ? "1" : "0",
action: { kind: "quick", file: file }
});
}
addSep();
items.push({ label: t("menu.uses"), title: t("menu.usesTitle"), action: { kind: "uses", file: file } });
items.push({
label: (opts.isFavourite(file.path) ? "\u2605 " : "\u2606 ") + t("menu.favourite"),
title: t("menu.favouriteTitle"),
action: { kind: "favourite", file: file }
});
items.push({
label: t("menu.note") + (opts.noteOf(file.path) !== "" ? t("menu.noteHas") : ""),
title: t("menu.noteTitle"),
action: { kind: "note", file: file }
});
var canOpen = actions.open === true;
if (actions.openWith === true) {
addSep();
items.push({ label: t("menu.openWith"), title: t("menu.openWithGroupTitle"), labelOnly: true });
var offeredApps = [];
if (canOpen) {
list.forEach(function (app) {
if (app === null || typeof app !== "object") return;
var appId = typeof app.id === "string" && app.id !== "" ? app.id : (typeof app.exe === "string" && app.exe !== "" ? app.exe : "");
if (appId === "") return;
offeredApps.push({ app: app, id: appId, label: typeof app.label === "string" && app.label !== "" ? app.label : appId });
});
}
if (offeredApps.length === 0) {
items.push({ label: t("menu.noApps"), labelOnly: true });
}
offeredApps.forEach(function (entry) {
var app = entry.app;
var item = {
label: entry.label + (app.isDefault ? t("menu.default") : ""),
iconLabel: entry.label,
iconExe: typeof app.exe === "string" && app.exe !== "" ? app.exe : entry.id,
action: { kind: "open", file: file, app: entry.id }
};
if (desktop.icons.app === "host" && validHostAppIcon(app.icon) !== "") item.icon = app.icon;
items.push(item);
});
}
if (file.exists === false) {
addSep();
items.push({ label: t("menu.recheck"), title: t("menu.recheckDetail"), action: { kind: "restat", file: file } });
}
if (actions.choose === true || actions.reveal === true) {
addSep();
if (actions.choose === true) items.push({ label: t("menu.chooseOther"), action: { kind: "choose", file: file } });
if (actions.reveal === true) items.push({ label: t("menu.reveal"), action: { kind: "reveal", file: file } });
}
addSep();
items.push({ label: t("menu.copyFullPath"), action: { kind: "copy", file: file } });
return items;
}
function menuItemsForSort(keys, current) {
return keys.map(function (key) {
return {
label: t(key.label),
title: t(key.label) + t("sort.directionHint"),
current: current.key === key.key,
action: { kind: "sort", key: key.key }
};
});
}
function menuItemsForSession(session, options) {
var opts = options || {};
var items = [
{ label: t("menu.copySessionName"), action: { kind: "copySessionName", session: session } },
{ label: t("menu.copySessionId"), action: { kind: "copySessionId", session: session } }
];
if (opts.canJump() !== true) return items;
items.push({ sep: true });
items.push({ label: t("menu.jumpToSession"), action: { kind: "jumpSession", session: session } });
var parent = opts.sessionById(session.parentSessionId);
if (typeof session.parentSessionId === "string" && session.parentSessionId !== "") {
items.push({
label: parent !== null ? t("menu.jumpToParentWith") + (parent.title || parent.sessionId) : t("menu.jumpToParent"),
action: { kind: "jumpSession", session: parent !== null ? parent : { sessionId: session.parentSessionId, title: session.parentSessionId } }
});
}
opts.childSessionsOf(session.sessionId).slice(0, 5).forEach(function (child) {
items.push({
label: t("menu.jumpToChildWith") + (child.title || child.sessionId),
action: { kind: "jumpSession", session: child }
});
});
return items;
}
function FrameInner(props) {
var h = react.createElement;
useStyles();
var sessionId = readSessionId(props);
report("session", String(sessionId));
var queryState = useMemoryState(sessionId, "view.query", function () {
return loadPref("rememberViews", false) === true ? loadPref("queryText", "") : "";
});
var query = queryState[0];
var setQuery = queryState[1];
var searchRef = react.useRef(null);
var searchTokenState = react.useState(0);
var searchToken = searchTokenState[0];
var setSearchToken = searchTokenState[1];
var exportRef = react.useRef({ sessions: [], scope: "current", query: "" });
var annotationFileRef = react.useRef(null);
var prefs = useViewPreferences(sessionId);
var usedSort = prefs.usedSort;
var setUsedSort = prefs.setUsedSort;
var createdSort = prefs.createdSort;
var setCreatedSort = prefs.setCreatedSort;
var modifiedSort = prefs.modifiedSort;
var setModifiedSort = prefs.setModifiedSort;
var splitWrites = prefs.splitWrites;
var splitOf = prefs.splitOf;
var toggleSplitOf = prefs.toggleSplitOf;
var separate = prefs.separate;
var setSeparate = prefs.setSeparate;
var scope = prefs.scope;
var setScope = prefs.setScope;
var autoState = react.useState(function () { return loadPref("autoRefresh", true) !== false; });
var autoRefresh = autoState[0];
var setAutoRefresh = autoState[1];
var autoRef = react.useRef(autoRefresh);
autoRef.current = autoRefresh;
var narrowState = react.useState(function () {
return typeof window !== "undefined" && window.innerWidth < 640;
});
var narrow = narrowState[0];
var setNarrow = narrowState[1];
react.useEffect(function () {
if (typeof window === "undefined") return undefined;
var onResize = function () { setNarrow(window.innerWidth < 640); };
window.addEventListener("resize", onResize);
return function () { window.removeEventListener("resize", onResize); };
}, []);
var hiddenState = react.useState(function () {
return typeof document !== "undefined" && document.visibilityState === "hidden";
});
var hidden = hiddenState[0];
var setHidden = hiddenState[1];
react.useEffect(function () {
if (typeof document === "undefined") return undefined;
var onVisibility = function () { setHidden(document.visibilityState === "hidden"); };
document.addEventListener("visibilitychange", onVisibility);
return function () { document.removeEventListener("visibilitychange", onVisibility); };
}, []);
var BUILD_TAG = "2026-12-17 19:54";
var themeState = react.useState(function () { return loadPref("styleTheme", "card"); });
var theme = themeState[0];
var setTheme = themeState[1];
react.useEffect(function () {
setStyleTheme(theme);
}, [theme]);
var filters = useFilterState(sessionId);
var typeFilter = filters.typeFilter;
var families = filters.families;
var selectedExts = filters.selectedExts;
var typeSet = filters.typeSet;
var extSet = filters.extSet;
var extExpanded = filters.extExpanded;
var setExtExpanded = filters.setExtExpanded;
var deletedOnly = filters.deletedOnly;
var setDeletedOnly = filters.setDeletedOnly;
var inferredOnly = filters.inferredOnly;
var setInferredOnly = filters.setInferredOnly;
var favouriteOnly = filters.favouriteOnly;
var setFavouriteOnly = filters.setFavouriteOnly;
var persistTypeFilter = function (next) {
savePref("typeFilter", familiesOf(next));
savePref("extFilterPairs", extensionsOf(next));
};
var rememberViews = filters.rememberViews;
var toggleRemember = filters.toggleRemember;
react.useEffect(function () {
if (rememberViews === true) savePref("queryText", query);
}, [query, rememberViews]);
var annotations = useAnnotations();
var favourites = annotations.favourites;
var notes = annotations.notes;
var pickerState = react.useState({ open: false, panel: null, search: "" });
var picker = pickerState[0];
var setPicker = pickerState[1];
var filterBarRef = react.useRef(null);
var typeAddRef = react.useRef(null);
var closePicker = function () {
setPicker({ open: false, panel: null, search: "" });
var node = typeAddRef.current;
if (node !== null && node !== undefined && typeof node.focus === "function") {
try { node.focus(); } catch (error) {  }
}
};
react.useEffect(function () {
if (picker.open !== true) return undefined;
var onKey = function (event) {
if (event.key !== "Escape") return;
event.preventDefault();
closePicker();
};
document.addEventListener("keydown", onKey, true);
return function () { document.removeEventListener("keydown", onKey, true); };
}, [picker.open]);
react.useEffect(function () {
if (picker.open !== true) return undefined;
var onPointerDown = function (event) {
var node = event.target;
var box = document.querySelector("[data-type-picker]");
var trigger = typeAddRef.current;
if (box !== null && typeof box.contains === "function" && box.contains(node)) return;
if (trigger !== null && typeof trigger.contains === "function" && trigger.contains(node)) return;
closePicker();
};
document.addEventListener("pointerdown", onPointerDown, true);
return function () { document.removeEventListener("pointerdown", onPointerDown, true); };
}, [picker.open]);
var limitState = react.useState(function () { return Number(loadPref("sessionLimit", 0)) || 0; });
var sessionLimit = limitState[0];
var setSessionLimit = limitState[1];
var cardOpenState = useMemoryState(sessionId, "view.cardOpen", function () {
return { current: {}, all: {} };
});
var cardOpenAll = cardOpenState[0];
var setCardOpenRaw = cardOpenState[1];
var cardOpen = cardOpenAll[scope] || {};
var setCardOpen = react.useCallback(function (updater) {
var target = scopeRef.current;
setCardOpenRaw(function (previous) {
var forScope = previous[target] || {};
var nextForScope = typeof updater === "function" ? updater(forScope) : updater;
var next = Object.assign({}, previous);
next[target] = nextForScope;
return next;
});
}, []);
var sectionOpenState = useMemoryState(sessionId, "view.sectionOpen", function () { return {}; });
var sectionOpen = sectionOpenState[0];
var setSectionOpen = sectionOpenState[1];
var previewModal = usePreviewModal({
copyText: function (text, note) { copyText(text, note); },
act: function (action) { act(action); },
hostPreviewReady: function () { return hostPreviewReady(); },
hostPreviewOpen: function (file, id) { return hostPreviewOpen(file, id); },
sessionId: sessionId,
narrow: narrow,
getDesktop: function () { return currentDesktopCapabilities(); }
});
var preview = previewModal.preview;
var previewRef = previewModal.previewRef;
var previewWasOpen = previewModal.previewWasOpen;
var usesDrawer = useUsesDrawer(function (id) { return sessionById(id); });
var uses = usesDrawer.uses;
var usesRef = usesDrawer.usesRef;
var previewApps = previewModal.previewApps;
var previewMenu = previewModal.previewMenu;
var setPreviewMenu = previewModal.setPreviewMenu;
var menuState = react.useState(null);
var menu = menuState[0];
var setMenu = menuState[1];
var toastState = react.useState(null);
var toast = toastState[0];
var setToast = toastState[1];
var syntaxHelpState = useSyntaxHelp();
var syntaxHelp = syntaxHelpState.open;
var noteEditor = useNoteEditor();
var noteInputRef = react.useRef(null);
var runtimeState = react.useState(function () { return runtimeConfigInfo(); });
var runtimeConfig = runtimeState[0];
var setRuntimeConfig = runtimeState[1];
react.useEffect(function () {
return onRuntimeConfig(function (info) { setRuntimeConfig(info); });
}, []);
react.useEffect(function () { savePref("autoRefresh", autoRefresh); }, [autoRefresh]);
react.useEffect(function () {
return function () { stopExpandJob(); };
}, []);
var notify = function (text, kind) {
setToast({ text: String(text), kind: kind === "error" ? "error" : "ok" });
};
var fallbackCopy = function (text, note) {
try {
var area = document.createElement("textarea");
area.value = text;
area.style.position = "fixed";
area.style.opacity = "0";
document.body.appendChild(area);
area.select();
document.execCommand("copy");
document.body.removeChild(area);
notify(note + t("toast.copiedChars", { n: text.length }));
} catch (error) {
notify(t("toast.copyFailed") + String(error), "error");
}
};
var copyText = function (text, note) {
try {
if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
navigator.clipboard.writeText(text).then(function () {
notify(note + t("toast.copiedChars", { n: text.length }));
}, function () {
fallbackCopy(text, note);
});
return;
}
} catch (error) {
}
fallbackCopy(text, note);
};
var downloadText = function (text, format) {
var name = exportFileName(exportRef.current && exportRef.current.scope, format);
var blob = null;
try {
blob = new Blob([text], { type: format === "csv" ? "text/csv;charset=utf-8" : "text/plain;charset=utf-8" });
} catch (error) {
blob = null;
}
if (blob === null || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
copyText(text, t("toast.copiedText"));
return;
}
var url = "";
try {
url = URL.createObjectURL(blob);
var link = document.createElement("a");
link.href = url;
link.download = name;
link.style.display = "none";
document.body.appendChild(link);
link.click();
document.body.removeChild(link);
notify(t("toast.downloaded") + name);
} catch (error) {
copyText(text, t("toast.copiedText"));
} finally {
if (url !== "") {
setTimeout(function () {
try { URL.revokeObjectURL(url); } catch (error) {  }
}, 4000);
}
}
};
var buildExport = function (format) {
return buildExportText(exportRef.current || { rows: [] }, format);
};
var onImportAnnotations = function (event) {
var input = event.currentTarget;
var file = input.files && input.files.length > 0 ? input.files[0] : null;
var reset = function () { try { input.value = ""; } catch (error) {  } };
if (file === null || typeof FileReader === "undefined") {
reset();
notify(t("annotation.pickerUnavailable"), "error");
return;
}
var reader = new FileReader();
reader.onload = function () {
reset();
var importDialect = resolveDialect();
var knownPaths = function (path) {
var key = identityKey(path, importDialect);
for (var i = 0; i < sessions.length; i += 1) {
var files = (sessions[i] && sessions[i].files) || [];
for (var j = 0; j < files.length; j += 1) {
if (identityKey((files[j] && files[j].path) || "", importDialect) === key) return true;
}
}
return false;
};
var result = annotations.importAnnotations(String(reader.result || ""), knownPaths);
if (result === null) {
notify(t("annotation.invalid"), "error");
return;
}
var msg = t("annotation.imported", { fav: result.addedFavourites, note: result.addedNotes });
if (result.unmatched > 0) msg += t("annotation.unmatched", { n: result.unmatched });
if (result.invalidPaths > 0) msg += t("annotation.invalidPaths", { n: result.invalidPaths });
notify(msg, result.unmatched > 0 || result.invalidPaths > 0 ? "error" : "ok");
};
reader.onerror = function () {
reset();
notify(t("annotation.invalid"), "error");
};
try { reader.readAsText(file); } catch (error) {
reset();
notify(t("annotation.invalid"), "error");
}
};
var openThemeMenu = function (event) {
if (menu !== null && menu !== undefined && menu.kind === "theme") { setMenu(null); return; }
var rect = event.currentTarget.getBoundingClientRect();
var panel = panelRect(event.currentTarget);
setMenu({
kind: "theme",
x: rect.left - panel.left,
y: rect.bottom - panel.top + 4,
bounds: { w: panel.width, h: panel.height },
title: t("theme.pick"),
returnFocus: event.currentTarget,
items: THEME_ORDER.map(function (id) {
return {
label: t("theme." + id),
current: theme === id,
action: { kind: "setTheme", theme: id }
};
})
});
};
var openExportMenu = function (event) {
if (menu !== null && menu !== undefined && menu.kind === "export") { setMenu(null); return; }
var rect = event.currentTarget.getBoundingClientRect();
var panel = panelRect(event.currentTarget);
var count = (exportRef.current && exportRef.current.rows ? exportRef.current.rows.length : 0);
setMenu({
kind: "export",
x: rect.left - panel.left,
y: rect.bottom - panel.top + 4,
bounds: { w: panel.width, h: panel.height },
title: t("export.currentListWithCount", { n: count }),
items: [
{ label: t("export.markdown"), action: { kind: "copyText", format: "md" } },
{ label: t("export.csv"), action: { kind: "copyText", format: "csv" } },
{ label: t("export.paths"), action: { kind: "copyText", format: "paths" } },
{ sep: true },
{ label: t("export.summary"), action: { kind: "copyText", format: "summary" } },
{ sep: true },
{ label: t("export.downloadMd"), action: { kind: "download", format: "md" } },
{ label: t("export.downloadCsv"), action: { kind: "download", format: "csv" } },
{ sep: true },
{ label: t("annotation.export"), title: t("annotation.exportTitle"), action: { kind: "exportAnnotations" } },
{ label: t("annotation.import"), title: t("annotation.importTitle"), action: { kind: "importAnnotations" } }
]
});
};
var openDefault = function (file) {
if (file !== null && file !== undefined && file.exists !== false && hostPreviewOpen(file, sessionId)) return;
if (isBinaryPreviewFile(file, resolveDialect()) && file.exists !== false) {
notify(t("toast.hostPreviewUnavailable"), "error");
return;
}
previewModal.openPreview(file);
};
var act = function (action) {
setMenu(null);
if (action === null || action === undefined) return;
var file = action.file;
if (action.kind === "sort") {
var target = action.target === "modified" ? setModifiedSort : (action.target === "created" ? setCreatedSort : setUsedSort);
var current = action.target === "modified" ? modifiedSort : (action.target === "created" ? createdSort : usedSort);
target({ key: action.key, dir: current.key === action.key ? (current.dir === "desc" ? "asc" : "desc") : defaultDir(action.key) });
return;
}
if (action.kind === "setTheme") {
if (typeof action.theme === "string" && action.theme !== "") {
setTheme(action.theme);
savePref("styleTheme", action.theme);
}
return;
}
if (action.kind === "download") {
downloadText(buildExport(action.format), action.format);
return;
}
if (action.kind === "exportAnnotations") {
var json = annotations.exportJson();
if (json.indexOf('"favourites": []') >= 0 && json.indexOf('"notes": []') >= 0) {
notify(t("annotation.empty"), "error");
return;
}
downloadText(json, "json");
return;
}
if (action.kind === "importAnnotations") {
var picker = annotationFileRef.current;
if (picker !== null && picker !== undefined && typeof picker.click === "function") picker.click();
else notify(t("annotation.pickerUnavailable"), "error");
return;
}
if (action.kind === "copyText") {
var text = buildExport(action.format);
copyText(text, action.format === "md" ? t("toast.copiedMd") : action.format === "csv" ? t("toast.copiedCsv") : action.format === "paths" ? t("toast.copiedPaths") : t("toast.copiedSummary"));
return;
}
if (action.kind === "copySessionName") {
copyText(String((action.session && action.session.title) || ""), t("toast.copiedSessionName"));
return;
}
if (action.kind === "copySessionId") {
copyText(String((action.session && action.session.sessionId) || ""), t("toast.copiedSessionId"));
return;
}
if (action.kind === "jumpSession") {
if (jumpToSession(action.session && action.session.sessionId)) {
notify(t("toast.switchedTo", { name: (action.session && action.session.title) || t("toast.thisSession") }));
} else {
notify(t("toast.jumpUnsupported"), "error");
}
return;
}
if (action.kind === "restat") {
fetchScope(scopeRef.current, function () { return true; }, { force: true, silent: true });
notify(t("toast.rechecked"));
return;
}
if (action.kind === "preview") { openDefault(file); return; }
if (action.kind === "quick") {
if (isBinaryPreviewFile(file, resolveDialect()) && file !== null && file !== undefined && file.exists !== false) {
if (hostPreviewOpen(file, sessionId) !== true) notify(t("toast.hostPreviewUnavailable"), "error");
return;
}
previewModal.openPreview(file);
return;
}
if (action.kind === "copy") { copyText(file.path, t("toast.copiedPath")); return; }
if (action.kind === "uses") { openUses(file); return; }
if (action.kind === "favourite") {
var marked = annotations.toggleFavourite(file.path);
notify(marked ? t("toast.favouriteAdded") : t("toast.favouriteRemoved"));
return;
}
if (action.kind === "note") {
var invoker = menu !== null && menu !== undefined && menu.returnFocus
? menu.returnFocus : document.activeElement;
editNote(file, invoker);
return;
}
var mode = action.kind === "reveal" || action.kind === "choose" || action.kind === "open" ? action.kind : "";
if (mode === "") return;
var desktopCaps = currentDesktopCapabilities();
var desktopActions = desktopCaps.actions || {};
var allowed = mode === "reveal" ? desktopActions.reveal === true
: mode === "choose" ? desktopActions.choose === true
: desktopActions.open === true && (!action.app || desktopActions.openWith === true);
if (!allowed) {
if (mode === "reveal") notify(t("toast.locateUnavailable"), "error");
else if (mode === "choose") notify(t("toast.chooseUnavailable"), "error");
else notify(t("toast.openUnavailable"), "error");
return;
}
var suffix = action.app ? "&app=" + encodeURIComponent(action.app) : "";
postJson("/api/open?mode=" + mode + "&path=" + encodeURIComponent(file.path) + suffix).then(function () {
notify(mode === "reveal" ? t("toast.locateRequested") : (mode === "choose" || action.app ? t("toast.openWithRequested") : t("toast.openRequested")));
}).catch(function (error) {
notify(String((error && error.message) || error), "error");
});
};
var sortKeysOf = function (target) {
if (target === "modified") return MODIFIED_KEYS;
return target === "created" ? CREATED_KEYS : USED_KEYS;
};
var sortValueOf = function (target) {
if (target === "modified") return modifiedSort;
return target === "created" ? createdSort : usedSort;
};
var sortTitleOf = function (target) {
if (target === "modified") return t("sort.modified");
return target === "created" ? t("sort.createdModified") : t("sort.used");
};
var toggleSortDir = function (target) {
var current = sortValueOf(target);
var next = { key: current.key, dir: current.dir === "desc" ? "asc" : "desc" };
if (target === "modified") setModifiedSort(next);
else if (target === "created") setCreatedSort(next);
else setUsedSort(next);
};
var openSortMenu = function (event, target) {
if (menu !== null && menu !== undefined && menu.kind === "sort" && menu.target === target) {
setMenu(null);
return;
}
var rect = event.currentTarget.getBoundingClientRect();
var panel = panelRect(event.currentTarget);
var keys = sortKeysOf(target);
var current = sortValueOf(target);
setMenu({
kind: "sort",
target: target,
x: rect.left - panel.left,
y: rect.bottom - panel.top + 4,
bounds: { w: panel.width, h: panel.height },
returnFocus: event.currentTarget,
title: sortTitleOf(target) + t("sort.directionHint"),
items: menuItemsForSort(keys, current).map(function (item) {
return Object.assign({}, item, { action: { kind: "sort", target: target, key: item.action.key } });
})
});
};
var buildFileItems = function (file, list) {
var desktop = currentDesktopCapabilities();
return menuItemsForFile(file, list, {
hostPreviewReady: hostPreviewReady,
desktop: desktop,
isFavourite: function (path) { return isFavourite(favourites, path, desktop.dialect); },
noteOf: function (path) { return noteOf(notes, path, desktop.dialect); }
});
};
var openFileMenu = function (event, file) {
var panel = panelRect(event.currentTarget);
var bounds = { w: panel.width, h: panel.height };
setMenu({
x: event.clientX - panel.left,
y: event.clientY - panel.top,
bounds: bounds,
title: file.name,
fullPath: file.path,
returnFocus: event.currentTarget,
items: buildFileItems(file, [])
});
var desktopCaps = currentDesktopCapabilities();
if (!desktopCaps.actions || desktopCaps.actions.openWith !== true || desktopCaps.actions.open !== true) return;
getJson("/api/openwith?path=" + encodeURIComponent(file.path)).then(function (payload) {
var currentCaps = currentDesktopCapabilities();
if (!currentCaps.actions || currentCaps.actions.openWith !== true || currentCaps.actions.open !== true) return;
setMenu(function (previous) {
if (previous === null || previous === undefined || previous.fullPath !== file.path) return previous;
return Object.assign({}, previous, { items: buildFileItems(file, payload.apps || []) });
});
}).catch(function (error) {
report("openwith-error", String((error && error.message) || error));
});
};
var sessionById = function (id) {
if (typeof id !== "string" || id === "") return null;
for (var index = 0; index < sessions.length; index += 1) {
if (sessions[index].sessionId === id) return sessions[index];
}
return null;
};
var childSessionsOf = function (id) {
var out = [];
for (var index = 0; index < sessions.length; index += 1) {
var candidate = sessions[index];
if (candidate.sessionId !== id && candidate.parentSessionId === id) out.push(candidate);
}
return out;
};
var buildSessionItems = function (session) {
return menuItemsForSession(session, {
canJump: canJumpToSession,
sessionById: sessionById,
childSessionsOf: childSessionsOf
});
};
var openSessionMenu = function (event, session) {
var panel = panelRect(event.currentTarget);
setMenu({
x: event.clientX - panel.left,
y: event.clientY - panel.top,
bounds: { w: panel.width, h: panel.height },
title: session.title || session.sessionId,
sessionId: session.sessionId,
returnFocus: event.currentTarget,
items: buildSessionItems(session)
});
};
var ledgerData = useLedgerData({
sessionId: sessionId,
scope: scope,
sessionLimit: sessionLimit,
previewRef: previewModal.previewRef,
previewWasOpen: previewModal.previewWasOpen,
autoRef: autoRef
});
var data = ledgerData.data;
var allData = ledgerData.allData;
var offline = ledgerData.offline;
var setOffline = ledgerData.setOffline;
var fetchScope = ledgerData.fetchScope;
var scopeRef = ledgerData.scopeRef;
var revRef = ledgerData.revRef;
var allScopeFetchedRef = react.useRef(null);
react.useEffect(function () {
if (scope !== "all") {
allScopeFetchedRef.current = null;
return;
}
var fetchKey = String(sessionId) + ":all:" + sessionLimit;
if (allScopeFetchedRef.current === fetchKey) return;
allScopeFetchedRef.current = fetchKey;
fetchScope("all", function () { return true; }, { silent: allData.payload !== null });
}, [scope, sessionLimit, sessionId]);
react.useEffect(function () {
if (preview !== null) { previewModal.previewWasOpen.current = true; return; }
if (previewModal.previewWasOpen.current !== true) return;
previewModal.previewWasOpen.current = false;
fetchScope(ledgerData.scopeRef.current, function () { return true; }, { silent: true });
}, [preview]);
react.useEffect(function () {
if (toast === null) return undefined;
var ms = toast.kind === "error" ? 8000 : 4000;
var timer = setTimeout(function () { setToast(null); }, ms);
return function () { clearTimeout(timer); };
}, [toast]);
react.useEffect(function () {
var onKey = function (event) {
var mod = event.ctrlKey || event.metaKey;
if (mod && (event.key === "k" || event.key === "K")) {
event.preventDefault();
if (searchRef.current !== null && searchRef.current !== undefined) searchRef.current.focus();
return;
}
if (event.key !== "Escape") return;
if (previewMenu === true) { setPreviewMenu(false); return; }
if (usesRef.current !== null) { usesDrawer.closeUses(); return; }
if (menu !== null && menu !== undefined) { setMenu(null); return; }
if (preview !== null) { previewModal.closePreview(); return; }
};
window.addEventListener("keydown", onKey);
return function () { window.removeEventListener("keydown", onKey); };
}, [menu, preview, previewMenu]);
var renderModal = previewModal.renderModal;
var legacyPromptNote = function (editor) {
var next = null;
try {
next = window.prompt(t("note.prompt") + "\n" + t("note.scope") + "\n" + editor.file.path, editor.existing);
} catch (error) {
notify(t("note.unavailable"), "error");
return;
}
if (next === null || next === undefined) return;
annotations.setNote(editor.file.path, next);
notify(String(next).trim() === "" ? t("toast.noteCleared") : t("toast.noteSaved"));
closeNote();
};
var closeNote = function () {
var editor = noteEditor.editor;
noteEditor.close();
if (editor !== null && editor.returnFocus !== null && typeof editor.returnFocus.focus === "function") {
try { editor.returnFocus.focus(); } catch (error) {  }
}
};
var commitNote = function (text) {
var editor = noteEditor.editor;
if (editor === null) return;
annotations.setNote(editor.file.path, text);
closeNote();
notify(String(text).trim() === "" ? t("toast.noteCleared") : t("toast.noteSaved"));
};
var editNote = function (file, returnFocus) {
var invoker = returnFocus !== null && returnFocus !== undefined
? returnFocus : document.activeElement;
noteEditor.open(file, noteOf(notes, file.path, resolveDialect()), invoker);
};
react.useEffect(function () {
if (noteEditor.editor === null) return undefined;
var editor = noteEditor.editor;
var timer = setTimeout(function () {
var node = noteInputRef.current;
if (node === null) return;
try {
node.focus();
if (document.activeElement !== node) throw new Error("focus blocked by host");
} catch (error) {
closeNote();
legacyPromptNote(editor);
}
}, 0);
return function () { clearTimeout(timer); };
}, [noteEditor.editor !== null]);
var openUses = usesDrawer.openUses;
var renderUses = usesDrawer.renderUses;
var renderNoteEditor = function () {
var editor = noteEditor.editor;
if (editor === null) return null;
var h = react.createElement;
var NOTE_LIMIT = 200;
var remaining = Math.max(0, NOTE_LIMIT - editor.value.length);
return h("div", { style: S.modal, onClick: function () { closeNote(); } },
h("div", {
style: S.modalBox,
role: "dialog",
"aria-modal": "true",
"aria-label": t("note.editorTitle"),
"data-note-editor": "1",
tabIndex: -1,
onClick: function (event) { event.stopPropagation(); },
onKeyDown: function (event) {
if (event.key === "Escape") {
event.preventDefault();
event.stopPropagation();
closeNote();
return;
}
if (event.key !== "Tab") return;
var node = event.currentTarget;
var focusable = [].slice.call(node.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"));
if (focusable.length === 0) {
event.preventDefault();
node.focus();
return;
}
var first = focusable[0];
var last = focusable[focusable.length - 1];
if (event.shiftKey && (document.activeElement === first || document.activeElement === node)) {
event.preventDefault();
last.focus();
} else if (!event.shiftKey && document.activeElement === last) {
event.preventDefault();
first.focus();
}
}
},
h("div", { style: S.modalHead }, h("span", { style: S.cardTitle }, t("note.editorTitle"))),
h("div", { style: S.modalMeta }, t("note.editorPath") + editor.file.path),
h("div", { style: S.modalMeta }, t("note.editorHint")),
h("textarea", {
ref: noteInputRef,
style: S.noteInput,
value: editor.value,
maxLength: NOTE_LIMIT,
"aria-label": t("note.editorTitle"),
"data-note-input": "1",
onChange: function (event) { noteEditor.change(event.target.value); },
onKeyDown: function (event) {
if (event.key !== "Escape") return;
event.preventDefault();
event.stopPropagation();
closeNote();
}
}),
h("div", { style: S.modalMeta },
t("note.remaining", { n: remaining }) + (editor.existing !== "" ? t("note.existing") : "")),
editor.confirmClear === true ? h("div", { style: S.modalWarn, "data-note-clear-confirm": "1" },
t("note.clearConfirm"),
h("button", { type: "button", style: S.button, onClick: function () { commitNote(""); } }, t("note.confirmClear")),
h("button", { type: "button", style: S.button, onClick: function () { noteEditor.cancelClear(); } }, t("note.cancel"))
) : null,
h("div", { style: S.headActions },
h("button", {
type: "button",
style: S.button,
"data-note-save": "1",
onClick: function () {
if (editor.value.trim() === "" && editor.existing !== "" && editor.confirmClear !== true) {
noteEditor.askClear();
return;
}
commitNote(editor.value);
}
}, t("note.save")),
h("button", { type: "button", style: S.button, onClick: function () { closeNote(); } }, t("note.cancel")),
h("button", {
type: "button",
style: S.button,
title: t("note.fallbackTitle"),
onClick: function () { legacyPromptNote(editor); }
}, t("note.fallback"))
)
)
);
};
var activeState = scope === "all" ? allData : data;
var ready = activeState.status === "ok";
var sourcePayload = activeState.payload || null;
var payload = ready ? (sourcePayload || {}) : {};
var viewDialect = resolveDialect();
var view = react.useMemo(function () {
if (ready !== true || sourcePayload === null) return { sessions: [], missingCurrent: false };
var list = hydrateSessions(Array.isArray(sourcePayload.sessions) ? sourcePayload.sessions : [], viewDialect);
if (scope === "current") {
if (sourcePayload.currentSessionId) {
var active = list.filter(function (session) { return session.sessionId === sourcePayload.currentSessionId; });
return { sessions: active, missingCurrent: active.length === 0 };
}
return { sessions: list.slice(0, 1), missingCurrent: false };
}
return { sessions: list, missingCurrent: false };
}, [ready, scope, sourcePayload, viewDialect]);
var sessions = view.sessions;
var missingCurrent = view.missingCurrent;
var filterSig = filterSignature({ query: query, typeSet: typeSet, extSet: extSet, deletedOnly: deletedOnly, inferredOnly: inferredOnly, favouriteOnly: favouriteOnly, favourites: favourites, dialect: viewDialect });
var conditions = react.useMemo(function () {
return filterConditions({ query: query, typeSet: typeSet, extSet: extSet, deletedOnly: deletedOnly, inferredOnly: inferredOnly, favouriteOnly: favouriteOnly, favourites: favourites, dialect: viewDialect });
}, [filterSig]);
var passesFilters = function (file) {
return rowPasses(file, conditions);
};
var filterActive = filterIsActive(conditions);
var stats = react.useMemo(function () {
var summary = { sessions: sessions.length, used: 0, created: 0, reads: 0, writes: 0 };
var byCategory = {};
var visible = { files: 0, sessions: 0, deleted: 0 };
sessions.forEach(function (session) {
var counts = session.counts || {};
summary.used += counts.used || 0;
summary.reads += counts.reads || 0;
summary.writes += counts.writes || 0;
var matched = 0;
(session.files || []).forEach(function (file) {
var key = String(file.category || "other");
byCategory[key] = (byCategory[key] || 0) + 1;
if (filterActive && passesFilters(file)) matched += 1;
});
visible.files += matched;
if (matched > 0) visible.sessions += 1;
});
visible.deleted = countDeleted(sessions, conditions);
var inferredCount = countInferred(sessions, conditions);
var favouriteBase = filterConditions({ query: query, typeSet: typeSet, extSet: extSet, deletedOnly: deletedOnly, inferredOnly: inferredOnly, favourites: favourites, dialect: viewDialect });
var favouriteCount = 0;
sessions.forEach(function (session) {
(session.files || []).forEach(function (file) {
if (isFavourite(favourites, file.path, viewDialect) && rowPasses(file, favouriteBase)) favouriteCount += 1;
});
});
if (!filterActive) {
visible.sessions = sessions.length;
visible.files = Object.keys(byCategory).reduce(function (total, key) { return total + byCategory[key]; }, 0);
}
var writes_ = writeBreakdown(sessions);
summary.created = writes_.created;
summary.modified = writes_.modified;
summary.written = writes_.written;
return { summary: summary, byCategory: byCategory, visible: visible, inferredCount: inferredCount, favouriteCount: favouriteCount };
}, [sessions, filterSig, conditions, filterActive, favourites, query, typeSet, extSet, deletedOnly, inferredOnly]);
var summary = stats.summary;
var byCategory = stats.byCategory;
var visible = stats.visible;
var inferredCount = stats.inferredCount;
var favouriteCount = stats.favouriteCount;
var dateTerms = dateTermsOf(query);
var invalidDates = dateTerms.filter(function (term) { return term.window === null; });
var invalidDateText = invalidDates.map(function (term) {
return (term.negated ? "-" : "") + term.field + ":" + term.value;
}).join(t("condition.sep"));
var conditionText = (function () {
var parts = [];
if (query !== "") parts.push(t("condition.queryChip", { q: query }));
families.forEach(function (family) {
parts.push(categoryLabel(family));
});
selectedExts.forEach(function (pair) {
parts.push(categoryLabel(pair.family) + "\u00b7" + (pair.ext === "" ? t("filter.noExt") : pair.ext));
});
if (deletedOnly === true) parts.push(t("row.missingTag"));
if (inferredOnly === true) parts.push(t("filter.inferred"));
if (favouriteOnly === true) parts.push(t("condition.favourite"));
if (invalidDates.length > 0) parts.push(t("condition.dateInvalid", { term: invalidDateText }));
return parts.join(t("condition.sep"));
})();
var conditionScope = t("condition.scope", { scope: scope === "all" ? t("export.scopeAll") : t("export.scopeCurrent") });
var categoryChips = Object.keys(byCategory).map(function (key) {
return { key: key, count: byCategory[key] };
}).sort(function (left, right) {
return right.count - left.count || left.key.localeCompare(right.key);
});
var view = deriveViewState({
scope: scope,
separate: separate,
autoRefresh: autoRefresh,
previewOpen: preview !== null,
hidden: hidden,
familyCount: categoryChips.length,
selectedFamilyCount: families.length,
filterActive: filterActive,
extSelectionCount: selectedExts.length,
theme: theme
});
var pauseReason = view.pauseReason;
var PAUSE_TITLE = {
manual: "toolbar.pausedManual",
preview: "toolbar.pausedPreview",
all: "toolbar.pausedAll",
hidden: "toolbar.pausedHidden"
};
var autoTitle = pauseReason === ""
? t("toolbar.autoDesc")
: t(PAUSE_TITLE[pauseReason] || PAUSE_TITLE.manual) + t("toolbar.pausedResume");
var header = h("div", { style: S.bar },
h("div", { style: S.barRow },
h("span", { style: S.title }, t("toolbar.title")),
h("button", { type: "button", style: scope === "current" ? S.buttonOn : S.button, "aria-pressed": scope === "current", onClick: function () { setScope("current"); } }, t("export.scopeCurrent")),
h("button", { type: "button", style: scope === "all" ? S.buttonOn : S.button, "aria-pressed": scope === "all", onClick: function () { setScope("all"); } }, t("export.scopeAll"))
),
h("div", { style: S.barRow },
h(SearchBox, {
inputRef: searchRef,
onQuery: setQuery,
resetToken: searchToken,
initialValue: query,
seedToken: syntaxHelpState.seedToken,
seedValue: syntaxHelpState.seedValue
}),
h("button", {
type: "button",
style: syntaxHelp === true ? S.buttonOn : S.button,
title: t("search.helpTitle"),
"aria-label": t("search.helpTitle"),
"aria-expanded": syntaxHelp === true,
onClick: function () { syntaxHelpState.toggle(); }
}, t("search.help"))
),
h("div", { style: S.barRow },
h("button", { type: "button", style: separate ? S.buttonOn : S.button, "aria-pressed": separate === true, onClick: function () { setSeparate(!separate); } }, t("toolbar.separate")),
h("button", {
type: "button",
style: autoRefresh ? S.buttonOn : S.button,
title: autoTitle,
"aria-pressed": autoRefresh === true,
onClick: function () { setAutoRefresh(!autoRefresh); }
}, autoRefresh ? t("toolbar.auto") : t("toolbar.paused")),
h("button", {
type: "button",
style: menu !== null && menu.kind === "export" ? S.buttonOn : S.button,
title: t("toolbar.export"),
"aria-haspopup": "menu",
"aria-expanded": menu !== null && menu.kind === "export",
onClick: function (event) { event.stopPropagation(); openExportMenu(event); }
}, t("toolbar.exportShort")),
h("button", {
type: "button",
"data-refresh": "1",
style: S.button,
onClick: function () {
fetchScope(scope === "all" ? "all" : "current", function () { return true; }, { force: true, silent: true });
notify(t("toast.refreshed"));
}
}, t("toolbar.refresh")),
h("button", {
style: menu !== null && menu.kind === "theme" ? S.buttonOn : S.button,
title: t("theme.title") + t("theme." + theme),
"aria-haspopup": "menu",
"aria-expanded": menu !== null && menu.kind === "theme",
onClick: function (event) { event.stopPropagation(); openThemeMenu(event); }
}, t("theme.next") + ": " + t("theme." + theme) + " ▾"),
h("span", {
style: { marginLeft: "auto", fontSize: "10px", opacity: 0.45, letterSpacing: "0.02em" },
title: runtimeConfig !== null ? "doc-ledger build · v" + ((runtimeConfig.plugin && runtimeConfig.plugin.version) || "?") : "doc-ledger build"
}, BUILD_TAG),
h("span", {
style: S.experimental,
title: runtimeConfig !== null
? t("toolbar.experimentalTitle", {
version: "v" + ((runtimeConfig.plugin && runtimeConfig.plugin.version) || "?"),
platform: (runtimeConfig.runtime && runtimeConfig.runtime.platform) || "?",
node: (runtimeConfig.runtime && runtimeConfig.runtime.node) || "?",
compat: (runtimeConfig.compatibility && runtimeConfig.compatibility.dsh) || "?"
})
: t("toolbar.experimental")
}, t("toolbar.experimental"))
)
);
var exportRows = [];
sessions.forEach(function (session) {
(session.files || []).forEach(function (file) {
if (!passesFilters(file)) return;
if (!((file.reads || 0) > 0 || file.firstUsedAt || file.createdAt || (file.writes || 0) > 0)) return;
exportRows.push({
sessionTitle: session.title || session.sessionId,
file: file,
favourite: isFavourite(favourites, file.path, viewDialect) === true,
note: noteOf(notes, file.path, viewDialect)
});
});
});
if (ready) exportRef.current = { rows: exportRows, scope: scope, query: query, conditions: conditions, generatedAt: payload.generatedAt };
var rowHandlers = useHandlers({ open: openDefault, quick: previewModal.openPreview, menu: openFileMenu, sortMenu: openSortMenu, toggleDir: toggleSortDir, sessionMenu: openSessionMenu });
var toggleCard = react.useCallback(function (id) {
var list = listRef.current;
if (list !== null && list !== undefined) {
for (var index = 0; index < list.children.length; index += 1) {
if (list.children[index].getAttribute("data-card") === id) { mountCard(index); break; }
}
}
setCardOpen(function (previous) {
var next = Object.assign({}, previous);
var current = previous[id] !== undefined ? previous[id] : (scopeRef.current === "current");
next[id] = !current;
return next;
});
}, []);
var toggleSection = react.useCallback(function (key) {
setSectionOpen(function (previous) {
var next = Object.assign({}, previous);
next[key] = previous[key] === false ? true : false;
return next;
});
}, []);
var toggleSplit = react.useCallback(function (sessionId) {
toggleSplitOf(sessionId);
}, []);
var pickFamily = filters.pickFamily;
var pickExtension = filters.pickExtension;
var removeType = filters.removeType;
var clearTypes = filters.clearTypes;
var clearFamily = filters.clearFamily;
var clearAllFilters = function () {
clearTypes();
filters.clearViews();
setQuery("");
setSearchToken(searchToken + 1);
};
var clearFiltersKeepQuery = function () {
clearTypes();
filters.clearViews();
};
var loadEarlier = function (currentMax) {
var next = Math.min(300, Math.max(currentMax + 40, 40));
setSessionLimit(next);
savePref("sessionLimit", next);
revRef.current.all = undefined;
fetchScope("all", function () { return true; }, { limit: next, force: true, silent: true });
};
var everyOpen = sessions.length > 0 && sessions.every(function (session) { return cardOpen[session.sessionId] === true; });
var mounting = useCardMounting({
sessions: sessions,
cardOpen: cardOpen,
setCardOpen: setCardOpen,
everyOpen: everyOpen,
stateKey: sessionId,
scope: scope,
measuredOn: [ready, sessionId, scope, separate, query, typeSet, deletedOnly, cardOpen, splitWrites && splitWrites.bySession, sessions.length]
});
var listRef = mounting.listRef;
var mountedRef = mounting.mountedRef;
var mountTick = mounting.mountTick;
var bulkBusy = mounting.bulkBusy;
var settleMount = mounting.settleMount;
var onListScroll = mounting.onListScroll;
var mountCard = mounting.mountCard;
var stopExpandJob = mounting.stopExpandJob;
var cancelExpandJob = mounting.cancelExpandJob;
var toggleAllCards = mounting.toggleAllCards;
var expandAllButton = scope === "all" && separate ? h("button", {
type: "button",
style: Object.assign({}, S.filterAction, { flex: "0 0 auto" }),
title: everyOpen === true || bulkBusy === true ? t("expand.collapseTitle") : t("expand.expandTitle"),
"aria-busy": bulkBusy === true,
onMouseEnter: hoverOn,
onMouseLeave: hoverOff,
onFocus: ringOn,
onBlur: ringOff,
onClick: toggleAllCards
}, everyOpen === true || bulkBusy === true ? t("expand.collapse") : t("expand.expand")) : null;
var summaryLine = ready ? h("div", {
style: S.summary,
"data-filtered-files": String(filterActive ? visible.files : -1),
"data-filtered-sessions": String(filterActive ? visible.sessions : -1)
},
h("span", { style: S.summaryText },
t("summary.line", { sessions: summary.sessions || 0, used: summary.used || 0, created: summary.created || 0, modified: summary.modified || 0, reads: summary.reads || 0, writes: summary.writes || 0 }) +
t("summary.totalScope") +
((summary.used || 0) > 0 && (summary.created || 0) > 0 ? t("section.crossShort") : "") +
(filterActive ? t("summary.filteredLine", { files: t("summary.countFiles", { n: visible.files }), sessions: t("summary.countSessions", { n: visible.sessions }) }) : "") +
(payload.truncated === true ? t("summary.onlyRecentLine", { shown: payload.maxSessions, total: payload.totalSessions }) : "")),
payload.truncated === true && scope === "all" ? h("button", {
type: "button",
style: Object.assign({}, S.button, { flex: "0 0 auto", padding: "1px 8px", fontSize: "11px" }),
onClick: function () { loadEarlier(payload.maxSessions || 40); }
}, t("summary.loadEarlier")) : null,
h(Freshness, { generatedAt: payload.generatedAt }),
expandAllButton
) : null;
var announceText = filterActive === true
? t("summary.announceFiltered", { files: visible.files, sessions: visible.sessions })
: t("summary.announceClear", { files: visible.files });
var announceLine = ready === true ? h("div", {
style: S.srOnly,
role: "status",
"aria-live": "polite",
"aria-atomic": "true",
"data-filter-announce": filterActive === true ? "1" : "0"
}, announceText) : null;
var pausedVisible = pauseReason === "all" && ready === true;
var pausedNote = h("div", {
style: pausedVisible === true ? S.summaryNote : Object.assign({}, S.summaryNote, { display: "none" }),
role: "status",
"data-dl-paused-note": pausedVisible === true ? "1" : "0"
}, pausedVisible === true ? t("summary.pausedAllNote") : "");
var coverageLine = ready ? h("div", { style: S.coverage, title: t("summary.coverage") }, t("summary.coverage")) : null;
var degradedReasons = [];
if (runtimeConfig !== null) {
var capabilityInfo = runtimeConfig.capabilities || {};
var desktopInfo = desktopCapabilities(runtimeConfig);
var desktopActions = desktopInfo.actions || {};
var hasNativeAction = desktopInfo.available === true && (desktopActions.open === true || desktopActions.reveal === true || desktopActions.openWith === true || desktopActions.choose === true);
var desktopNotice = "";
if (hasNativeAction !== true) {
if ((desktopInfo.dialect === "darwin" || desktopInfo.dialect === "linux") && capabilityInfo.desktopFiles !== true) {
desktopNotice = "desktopFiles";
degradedReasons.push(t("degraded.desktopFiles"));
} else {
desktopNotice = "desktopUnavailable";
degradedReasons.push(t("degraded.desktopUnavailable"));
}
}
if (capabilityInfo.sessionQuery === false) degradedReasons.push(t("degraded.sessionQuery"));
(Array.isArray(runtimeConfig.degraded) ? runtimeConfig.degraded : []).forEach(function (entry) {
if (entry === null || entry === undefined) return;
var code = String(entry.code || "");
if (code === "sessionQuery" && capabilityInfo.sessionQuery === false) return; 
if (desktopNotice !== "" && (code === "desktopFiles" || code === "desktopUnavailable")) return;
var detail = String(entry.detail || code);
if (detail !== "") degradedReasons.push(detail);
});
}
clientHostMissing().forEach(function (surface) {
degradedReasons.push(surface.label());
});
var degradedNotice = degradedReasons.length === 0 ? null : h("div", {
style: S.degraded,
role: "status",
"data-degraded": "1"
}, degradedReasons.map(function (reason, index) {
return h("div", { key: "d" + index }, reason);
}));
var sectionsOf = function (id) {
return {
usedOpen: sectionOpen[id + ":used"] !== false,
createdOpen: sectionOpen[id + ":created"] !== false,
modifiedOpen: sectionOpen[id + ":modified"] !== false
};
};
var cardProps = function (session, index) {
var override = cardOpen[session.sessionId];
var sections = sectionsOf(session.sessionId);
return {
index: index,
near: index === undefined || mountedRef.current.has(index) === true,
onMount: function () { mountCard(index); },
key: session.sessionId,
sessionId: session.sessionId,
stateKey: sessionId,
scope: scope,
session: session,
conditions: conditions,
usedSort: usedSort,
createdSort: createdSort,
modifiedSort: modifiedSort,
splitWrites: splitOf(session.sessionId),
usedLabel: labelOf(USED_KEYS, usedSort),
createdLabel: labelOf(CREATED_KEYS, createdSort),
modifiedLabel: labelOf(MODIFIED_KEYS, modifiedSort),
open: override !== undefined ? override : view.cardsOpenByDefault,
usedOpen: sections.usedOpen,
createdOpen: sections.createdOpen,
modifiedOpen: sections.modifiedOpen,
onToggleCard: toggleCard,
onToggleSection: toggleSection,
onToggleSplit: function () { toggleSplit(session.sessionId); },
onSortMenu: rowHandlers.sortMenu,
onToggleDir: rowHandlers.toggleDir,
onOpen: rowHandlers.open,
onQuick: rowHandlers.quick,
onMenu: rowHandlers.menu,
onSessionMenu: rowHandlers.sessionMenu,
favourites: favourites,
notes: notes,
desktop: currentDesktopCapabilities()
};
};
var hasVisibleRow = function (files) {
return hasActiveRow(files, passesFilters);
};
var cards = [];
if (separate) {
cards = sessions
.filter(function (session) { return hasVisibleRow(session.files); })
.map(function (session, index) { return h(SessionCard, cardProps(session, index)); });
} else if (sessions.length > 0) {
var merged = mergeSessions(sessions);
var flatProps = cardProps({ sessionId: "__flat__", title: t("empty.mergeAll"), files: merged });
flatProps.usedSort = usedSort;
flatProps.createdSort = createdSort;
flatProps.open = cardOpen.__flat__ !== false;
flatProps.onToggleCard = function () {
setCardOpen(function (previous) {
var next = Object.assign({}, previous);
next.__flat__ = previous.__flat__ === false ? true : false;
return next;
});
};
cards = hasVisibleRow(merged) ? [h(SessionCard, flatProps)] : [];
}
var emptyText = missingCurrent
? t("empty.noCurrent")
: (view.emptyStateNeedsConditions
? t("empty.noMatchConditions", { conditions: conditionText === "" ? t("condition.none") : conditionText })
: t("empty.noDocs"));
if (scope === "all" && query !== "" && payload.truncated === true) emptyText += t("empty.earlierNotLoaded");
var coldLoad = activeState.payload === null || activeState.payload === undefined;
var placeholder = activeState.status === "error"
? t("empty.readFailed") + activeState.message
: (coldLoad ? t("empty.loadingReplay") : t("preview.loading"));
var emptyClear = cards.length > 0 || !ready || filterActive !== true || missingCurrent
? null
: h("button", {
type: "button",
style: Object.assign({}, S.filterAction, { marginTop: "10px" }),
"data-empty-clear": "1",
title: t("filter.resetAllTitle"),
"aria-label": t("filter.resetAll"),
onMouseEnter: hoverOn,
onMouseLeave: hoverOff,
onFocus: ringOn,
onBlur: ringOff,
onClick: clearAllFilters
}, h("span", { style: S.filterActionGlyph, "aria-hidden": "true" }, "\u2715"), t("filter.resetAll"));
var body = !ready
? h("div", {
style: S.empty,
role: "status",
"aria-busy": "true",
"data-loading": coldLoad ? "replay" : "refresh"
},
h("div", null, placeholder),
coldLoad && activeState.status !== "error" ? h("div", { style: S.coverage }, t("empty.loadingReplayHint")) : null
)
: (cards.length > 0 ? cards : h("div", { style: S.empty }, emptyText, emptyClear));
var notice = offline !== null
? h("div", {
style: S.noticeError,
role: "alert",
"data-offline": "1",
title: t("toast.backgroundFailed")
},
h("span", { style: { flex: "1 1 auto", minWidth: 0 } }, t("toast.refreshFailed") + offline),
h("button", {
type: "button",
style: S.noticeRetry,
onClick: function (event) {
event.stopPropagation();
setOffline(null);
fetchScope(scopeRef.current, function () { return true; }, { force: true, silent: true });
}
}, t("toast.retry"))
)
: null;
var showFilterBar = view.showFilterBar;
var censusConditions = filterConditions({ query: query, deletedOnly: deletedOnly, inferredOnly: inferredOnly, favouriteOnly: favouriteOnly, favourites: favourites, dialect: viewDialect });
var typeTree = [];
var censusByFamily = {};
sessions.forEach(function (session) {
(session.files || []).forEach(function (file) {
if (rowPasses(file, censusConditions) !== true) return;
var family = String(file.category || "other");
censusByFamily[family] = censusByFamily[family] || [];
censusByFamily[family].push(file);
});
});
Object.keys(censusByFamily).forEach(function (family) {
var exts = extensionCensus(censusByFamily[family], null, viewDialect);
typeTree.push({
key: family,
count: censusByFamily[family].length,
exts: exts
});
});
var censusHas = {};
typeTree.forEach(function (entry) { censusHas[entry.key] = true; });
var addSelectedFamily = function (name) {
if (censusHas[name] === true) return;
censusHas[name] = true;
var exts = selectedExts.filter(function (pair) { return pair.family === name; })
.map(function (pair) { return { ext: pair.ext, count: 0 }; });
typeTree.push({ key: name, count: 0, exts: exts, selectedOnly: true });
};
families.forEach(addSelectedFamily);
selectedExts.forEach(function (pair) { addSelectedFamily(pair.family); });
typeTree.sort(function (left, right) { return categoryRank(left.key) - categoryRank(right.key) || left.key.localeCompare(right.key); });
var subExtsOf = function (key) {
return selectedExts.filter(function (pair) { return pair.family === key; })
.map(function (pair) { return pair.ext === "" ? t("filter.noExt") : pair.ext; });
};
var typeBarRow = [];
typeTree.forEach(function (family) {
var wholeFamily = typeFilter.families[family.key] === true;
var subExts = wholeFamily === true ? [] : subExtsOf(family.key);
var participates = wholeFamily === true || subExts.length > 0;
if (participates !== true) return;
var shownCount = family.count;
if (subExts.length > 0) {
var tickedBuckets = typeFilter.exts[family.key] || {};
shownCount = (family.exts || []).reduce(function (total, entry) {
return tickedBuckets[entry.ext] === true ? total + (entry.count || 0) : total;
}, 0);
}
var labelNode = subExts.length > 0
? h("span", null,
h("span", null, categoryLabel(family.key)),
h("span", { style: S.typeTokenSub }, "\u00a0\u25b8\u00a0" + subExts.join(" / ")))
: h("span", null, categoryLabel(family.key));
typeBarRow.push(h("span", {
key: "tt:" + family.key,
style: S.typeToken,
"data-type-token": family.key,
"data-family-sub": subExts.length > 0 ? "1" : "0",
title: subExts.length > 0
? t("filter.familySubTitle", { family: categoryLabel(family.key), exts: subExts.join(t("condition.sep")) })
: categoryLabel(family.key) + " \u00b7 " + t("filter.tokenRows", { n: shownCount })
},
labelNode,
h("span", { style: Object.assign({}, S.chipCountOn, { margin: "0 4px 0 5px" }) }, String(shownCount)),
h("button", {
type: "button",
style: S.typeTokenRemove,
"aria-label": t("filter.tokenRemove", { name: categoryLabel(family.key) }),
title: t("filter.tokenRemove", { name: categoryLabel(family.key) }),
onFocus: ringOn,
onBlur: ringOff,
onClick: function (event) {
event.stopPropagation();
if (subExts.length > 0) { clearFamily(family.key); return; }
pickFamily(family.key);
}
}, "\u00d7")
));
});
var typeAddNode = h("button", {
key: "tt:add",
type: "button",
ref: typeAddRef,
style: picker.open === true ? S.typeAddBtnOn : S.typeAddBtn,
"data-type-add": "1",
"aria-haspopup": "true",
"aria-expanded": picker.open === true,
title: t("filter.addTitle"),
onFocus: ringOn,
onBlur: ringOff,
onClick: function (event) {
event.stopPropagation();
if (picker.open === true) { closePicker(); return; }
setPicker({ open: true, panel: null, search: "" });
}
}, picker.open === true ? t("filter.addClose") : t("filter.add"));
typeBarRow.push(typeAddNode);
var viewRow = [];
var viewChipStyle = function (armed, count) {
if (armed === true) return S.typeChipOn;
return count === 0 ? S.typeChipDead : S.typeChip;
};
var viewChipDeadAttr = function (armed, count) {
return armed !== true && count === 0 ? "true" : null;
};
var viewChipDeadFlag = function (armed, count) {
return armed !== true && count === 0 ? "1" : "0";
};
var viewChipLabel = function (armed, count, normal, armedEmpty) {
if (viewChipDeadFlag(armed, count) === "1") {
return t("filter.chipDeadReason", { label: normal });
}
return armed === true && count === 0 ? armedEmpty : normal;
};
var deletedArmed = deletedOnly === true;
var deletedCount = visible.deleted;
viewRow.push(h("button", {
key: "tf:deleted",
type: "button",
style: viewChipStyle(deletedArmed, deletedCount),
"data-dl-hover-chip": deletedArmed === true ? "on" : "off",
"data-chip-dead": viewChipDeadFlag(deletedArmed, deletedCount),
"aria-disabled": viewChipDeadAttr(deletedArmed, deletedCount),
"aria-pressed": deletedArmed,
"aria-label": viewChipLabel(deletedArmed, deletedCount, t("filter.missingTitle"), t("filter.missingArmedEmpty")),
title: viewChipLabel(deletedArmed, deletedCount, t("filter.missingTitle"), t("filter.missingArmedEmpty")),
onFocus: ringOn,
onBlur: ringOff,
onClick: function (event) {
event.stopPropagation();
if (viewChipDeadFlag(deletedArmed, deletedCount) === "1") return;
setDeletedOnly(function (previous) { return previous !== true; });
}
},
h("span", null, t("row.missingTag")),
h("span", { style: deletedArmed === true ? S.chipCountOn : S.chipCount }, String(deletedCount))
));
var inferredArmed = inferredOnly === true;
viewRow.push(h("button", {
key: "tf:inferred",
type: "button",
style: viewChipStyle(inferredArmed, inferredCount),
"data-dl-hover-chip": inferredArmed === true ? "on" : "off",
"data-chip-dead": viewChipDeadFlag(inferredArmed, inferredCount),
"aria-disabled": viewChipDeadAttr(inferredArmed, inferredCount),
"aria-pressed": inferredArmed,
"aria-label": viewChipLabel(inferredArmed, inferredCount, t("filter.inferredTitle"), t("filter.inferredEmpty")),
title: viewChipLabel(inferredArmed, inferredCount, t("filter.inferredTitle"), t("filter.inferredEmpty")),
onFocus: ringOn,
onBlur: ringOff,
onClick: function (event) {
event.stopPropagation();
if (viewChipDeadFlag(inferredArmed, inferredCount) === "1") return;
setInferredOnly(function (previous) { return previous !== true; });
}
},
h("span", null, t("filter.inferred")),
h("span", { style: inferredArmed === true ? S.chipCountOn : S.chipCount }, String(inferredCount))
));
var favouriteArmed = favouriteOnly === true;
viewRow.push(h("button", {
key: "tf:favourite",
type: "button",
style: viewChipStyle(favouriteArmed, favouriteCount),
"data-dl-hover-chip": favouriteArmed === true ? "on" : "off",
"data-chip-dead": viewChipDeadFlag(favouriteArmed, favouriteCount),
"aria-disabled": viewChipDeadAttr(favouriteArmed, favouriteCount),
"aria-pressed": favouriteArmed,
"data-favourite-toggle": "1",
"aria-label": viewChipLabel(favouriteArmed, favouriteCount, t("filter.favouriteTitle"), t("filter.favouriteEmpty")),
title: viewChipLabel(favouriteArmed, favouriteCount, t("filter.favouriteTitle"), t("filter.favouriteEmpty")),
onFocus: ringOn,
onBlur: ringOff,
onClick: function (event) {
event.stopPropagation();
if (viewChipDeadFlag(favouriteArmed, favouriteCount) === "1") return;
setFavouriteOnly(function (previous) { return previous !== true; });
}
},
h("span", null, t("filter.favourite")),
h("span", { style: favouriteArmed === true ? S.chipCountOn : S.chipCount }, String(favouriteCount))
));
var extCandidates = [];
var extFamilyInPlay = function (key) {
if (typeFilter.families[key] === true) return true;
var bucket = typeFilter.exts[key] || {};
return Object.keys(bucket).some(function (ext) { return bucket[ext] === true; });
};
var anyTypeInPlay = families.length > 0 || selectedExts.length > 0;
typeTree.forEach(function (family) {
if (anyTypeInPlay === true && extFamilyInPlay(family.key) !== true) return;
family.exts.forEach(function (entry) {
extCandidates.push({ family: family.key, entry: entry });
});
});
var isTicked = function (candidate) {
var bucket = typeFilter.exts[candidate.family] || {};
return bucket[candidate.entry.ext] === true;
};
extCandidates.sort(function (left, right) {
var l = isTicked(left) === true ? 0 : 1;
var r = isTicked(right) === true ? 0 : 1;
if (l !== r) return l - r;
var byCount = (right.entry.count || 0) - (left.entry.count || 0);
if (byCount !== 0) return byCount;
var byFamily = categoryRank(left.family) - categoryRank(right.family);
if (byFamily !== 0) return byFamily;
return String(left.entry.ext).localeCompare(String(right.entry.ext));
});
var extFold = extensionChips(extCandidates.map(function (candidate, position) {
return { ext: candidate.entry.ext, count: candidate.entry.count, family: candidate.family, position: position };
}), EXT_CHIP_MAX);
var canFold = extFold.hidden > 0;
var shownExts = extExpanded === true ? extCandidates : extFold.shown.map(function (item) { return extCandidates[item.position]; });
var extRow = [];
shownExts.forEach(function (candidate) {
var family = candidate.family;
var entry = candidate.entry;
var bucket = typeFilter.exts[family] || {};
var on = bucket[entry.ext] === true;
var name = entry.ext === "" ? t("filter.noExt") : entry.ext;
extRow.push(h("button", {
key: "te:" + family + ":" + entry.ext,
type: "button",
style: on ? S.typeExtChipOn : S.typeExtChip,
"aria-pressed": on,
"aria-label": categoryLabel(family) + " " + name,
title: categoryLabel(family) + " \u00b7 " + name + " \u00b7 " + entry.count,
onFocus: ringOn,
onBlur: ringOff,
onClick: function (event) { event.stopPropagation(); pickExtension(family, entry.ext); }
},
h("span", { style: S.typeExtFamily }, categoryLabel(family)),
h("span", null, name),
h("span", { style: on ? S.chipCountOn : S.chipCount }, String(entry.count))
));
});
if (extExpanded !== true && canFold === true) {
extRow.push(h("button", {
key: "te:more",
type: "button",
style: S.typeExtChipMore,
title: t("filter.moreExts", { n: extFold.hidden }),
"aria-label": t("filter.moreExts", { n: extFold.hidden }),
onFocus: ringOn,
onBlur: ringOff,
onClick: function (event) { event.stopPropagation(); setExtExpanded(true); }
}, "+" + extFold.hidden));
} else if (extExpanded === true && canFold === true) {
extRow.push(h("button", {
key: "te:less",
type: "button",
style: S.typeExtChipMore,
title: t("filter.fewerExts"),
"aria-label": t("filter.fewerExts"),
onFocus: ringOn,
onBlur: ringOff,
onClick: function (event) { event.stopPropagation(); setExtExpanded(false); }
}, t("filter.fewerExts")));
}
var filterRow = function (key, visible, aria, chips) {
return h("div", { key: key, style: S.typeRowWrap, role: "group", "aria-label": aria },
h("span", { style: S.filterLabel }, visible),
h("div", { style: S.typeRowChips }, chips)
);
};
if (typeTree.length === 0) {
typeBarRow.unshift(h("span", { key: "tt:none", style: S.typeEmptyInline, "data-type-empty": "1" }, t("filter.noTypes")));
}
var barCompact = showFilterBar !== true;
var barNoTypes = barCompact === true && (ready !== true || categoryChips.length === 0);
var barTypeChips = barCompact === true ? [typeAddNode] : typeBarRow;
var filterBar = h("div", {
ref: filterBarRef,
style: barNoTypes === true
? Object.assign({}, S.filterBar, { display: "none" })
: (barCompact === true ? Object.assign({}, S.filterBar, { padding: "2px 8px" }) : S.filterBar),
"data-filter-bar": "1",
"data-filter-bar-compact": barCompact === true && barNoTypes !== true ? "1" : null
},
h("div", { style: S.typeBarRow },
h("div", { style: S.typeRowChips, role: "group", "aria-label": t("filter.typePick") }, barTypeChips),
viewRow.length === 0 || barCompact === true ? null : h("span", { style: S.filterGroupDivider, "data-view-group": "1", title: t("filter.viewGroupTitle"), "aria-hidden": "true" }),
viewRow.length === 0 ? null : h("div", { style: S.typeRowChips, role: "group", "aria-label": t("filter.viewGroupLabel") }, viewRow)
)
);
var pickerPanelFamily = picker.panel;
if (pickerPanelFamily !== null) {
var stillThere = typeTree.some(function (entry) { return entry.key === pickerPanelFamily; });
if (stillThere !== true) pickerPanelFamily = null;
}
var pickerTerm = String(picker.search || "").trim().toLowerCase();
var matchesTerm = function (text) { return pickerTerm === "" || String(text).toLowerCase().indexOf(pickerTerm) >= 0; };
var pickerFamilyChips = [];
typeTree.forEach(function (family) {
var label = categoryLabel(family.key);
var hitExtensions = (family.exts || []).filter(function (entry) {
return matchesTerm(entry.ext === "" ? t("filter.noExt") : entry.ext);
}).length;
if (matchesTerm(label) !== true && hitExtensions === 0) return;
var armed = typeFilter.families[family.key] === true || subExtsOf(family.key).length > 0;
pickerFamilyChips.push(h("button", {
key: "pk:" + family.key,
type: "button",
style: armed === true ? S.typeChipOn : S.typeChip,
"data-picker-family": family.key,
"aria-pressed": armed,
title: t("filter.pickerFamilyTitle", { family: label, n: family.count }),
onClick: function (event) {
event.stopPropagation();
setPicker(function (previous) { return { open: true, panel: family.key, search: previous.search }; });
}
},
h("span", null, label),
h("span", { style: armed === true ? S.chipCountOn : S.chipCount }, String(family.count)),
h("span", { style: S.typeTokenSub }, "\u203a")
));
});
var pickerExtChips = [];
if (pickerPanelFamily !== null) {
var panelFamily = typeTree.filter(function (entry) { return entry.key === pickerPanelFamily; })[0];
var wholeFamilyArmed = typeFilter.families[pickerPanelFamily] === true;
pickerExtChips.push(h("button", {
key: "pk:all",
type: "button",
style: wholeFamilyArmed === true ? S.typeChipOn : S.typeChip,
"data-picker-family-all": pickerPanelFamily,
"aria-pressed": wholeFamilyArmed,
title: t("filter.pickerAllTitle", { family: categoryLabel(pickerPanelFamily) }),
onClick: function (event) { event.stopPropagation(); pickFamily(pickerPanelFamily); }
}, t("filter.pickerAllFamilies")));
(panelFamily && panelFamily.exts ? panelFamily.exts : []).forEach(function (entry) {
var name = entry.ext === "" ? t("filter.noExt") : entry.ext;
if (matchesTerm(name) !== true) return;
var bucket = typeFilter.exts[pickerPanelFamily] || {};
var on = bucket[entry.ext] === true;
pickerExtChips.push(h("button", {
key: "pke:" + entry.ext,
type: "button",
style: on ? S.typeExtChipOn : S.typeExtChip,
"data-picker-ext": entry.ext,
"aria-pressed": on,
title: categoryLabel(pickerPanelFamily) + " \u00b7 " + name + " \u00b7 " + entry.count,
onClick: function (event) { event.stopPropagation(); pickExtension(pickerPanelFamily, entry.ext); }
},
h("span", null, name),
h("span", { style: on ? S.chipCountOn : S.chipCount }, String(entry.count))
));
});
}
var pickerTop = 0;
if (picker.open === true) {
var barNode = filterBarRef.current;
var rootNode = barNode !== null && barNode !== undefined ? barNode.offsetParent : null;
pickerTop = barNode !== null && barNode !== undefined && rootNode !== null
? barNode.offsetTop + barNode.offsetHeight + 4
: 120;
}
var pickerNode = picker.open !== true ? null : h("div", {
style: Object.assign({}, S.typePicker, { top: pickerTop + "px" }),
role: "group",
"aria-label": t("filter.pickerTitle"),
"data-type-picker": "1",
onClick: function (event) { event.stopPropagation(); }
},
h("input", {
type: "search",
style: S.typePickerSearch,
placeholder: t("filter.pickerSearch"),
"aria-label": t("filter.pickerSearch"),
"data-picker-search": "1",
value: picker.search,
autoFocus: true,
onFocus: ringOn,
onBlur: ringOff,
onChange: function (event) {
var value = event.target.value;
setPicker(function (previous) { return { open: true, panel: previous.panel, search: value }; });
}
}),
h("div", { style: S.typePickerHead },
pickerPanelFamily === null
? t("filter.pickerHeadFamilies", { n: typeTree.length })
: t("filter.pickerHeadExtensions", { family: categoryLabel(pickerPanelFamily) })
),
h("div", { style: S.typePickerGrid },
pickerPanelFamily === null ? pickerFamilyChips : pickerExtChips,
(pickerPanelFamily === null ? pickerFamilyChips.length : pickerExtChips.length) === 0
? h("span", { style: S.typeEmptyInline, "data-picker-empty": "1" }, t("filter.pickerNoMatch"))
: null
),
h("div", { style: S.typePickerFoot },
pickerPanelFamily === null ? null : h("button", {
type: "button",
style: S.typePickerBack,
"data-picker-back": "1",
onClick: function (event) {
event.stopPropagation();
setPicker(function (previous) { return { open: true, panel: null, search: previous.search }; });
}
}, "\u2039 " + t("filter.pickerBack")),
h("button", {
type: "button",
style: rememberViews === true ? S.typeAddBtnOn : S.typeAddBtn,
"data-remember-views": "1",
"aria-pressed": rememberViews === true,
title: t("filter.rememberTitle"),
onClick: function (event) { event.stopPropagation(); toggleRemember(); }
}, t("filter.remember")),
h("button", {
type: "button",
style: S.typePickerBack,
"data-picker-close": "1",
onClick: function (event) {
event.stopPropagation();
closePicker();
}
}, t("filter.pickerDone"))
)
);
var conditionChips = [];
if (query !== "") {
conditionChips.push(h("span", { key: "cq", style: S.conditionChip, title: t("condition.queryChip", { q: query }) },
t("condition.queryChip", { q: query }),
h("button", {
type: "button",
style: S.conditionRemove,
"aria-label": t("condition.remove"),
title: t("condition.remove"),
onClick: function (event) {
event.stopPropagation();
setQuery("");
setSearchToken(searchToken + 1);
}
}, "\u00d7")));
}
typeSelections(typeFilter).forEach(function (item) {
var label = item.ext === null ? categoryLabel(item.family) : categoryLabel(item.family) + "\u00b7" + (item.ext === "" ? t("filter.noExt") : item.ext);
conditionChips.push(h("span", { key: "ct:" + item.family + ":" + (item.ext === null ? "*" : item.ext), style: S.conditionChip, title: label },
label,
h("button", {
type: "button",
style: S.conditionRemove,
"aria-label": t("condition.remove"),
title: t("condition.remove"),
onClick: function (event) { event.stopPropagation(); removeType(item.family, item.ext); }
}, "\u00d7")));
});
if (deletedOnly === true) {
conditionChips.push(h("span", { key: "cd", style: S.conditionChip },
t("row.missingTag"),
h("button", {
type: "button",
style: S.conditionRemove,
"aria-label": t("condition.remove"),
title: t("condition.remove"),
onClick: function (event) { event.stopPropagation(); setDeletedOnly(false); }
}, "\u00d7")));
}
if (inferredOnly === true) {
conditionChips.push(h("span", { key: "ci", style: S.conditionChip },
t("filter.inferred"),
h("button", {
type: "button",
style: S.conditionRemove,
"aria-label": t("condition.remove"),
title: t("condition.remove"),
onClick: function (event) { event.stopPropagation(); setInferredOnly(false); }
}, "\u00d7")));
}
if (favouriteOnly === true) {
conditionChips.push(h("span", { key: "cf", style: S.conditionChip, "data-condition-favourite": "1" },
t("condition.favourite"),
h("button", {
type: "button",
style: S.conditionRemove,
"aria-label": t("condition.remove"),
title: t("condition.remove"),
onClick: function (event) { event.stopPropagation(); setFavouriteOnly(false); }
}, "\u00d7")));
}
if (invalidDates.length > 0) {
conditionChips.push(h("span", {
key: "badDate",
style: S.conditionChip,
"data-invalid-date": "1",
title: t("condition.dateInvalidExample")
}, t("condition.dateInvalid", { term: invalidDateText })));
}
if (filterActive) {
conditionChips.push(h("button", {
key: "clearAll",
type: "button",
style: S.filterAction,
title: t("filter.clearTitle"),
"aria-label": t("filter.clearAria"),
onMouseEnter: hoverOn,
onMouseLeave: hoverOff,
onFocus: ringOn,
onBlur: ringOff,
onClick: clearFiltersKeepQuery
}, h("span", { style: S.filterActionGlyph, "aria-hidden": "true" }, "\u2715"), t("filter.clear")));
}
var dateHint = dateTerms.length === 0 ? null : h("div", {
style: S.conditionHint,
"data-date-hint": invalidDates.length > 0 ? "invalid" : "active"
},
(invalidDates.length > 0 ? t("condition.dateInvalidExample") + t("ui.sep") : "") + t("condition.dateBasis")
);
var runtimeLine = h("div", { style: S.conditionHint, "data-runtime-info": "1" },
t("toolbar.runtimeInfo", {
version: "v" + ((runtimeConfig && runtimeConfig.plugin && runtimeConfig.plugin.version) || "?"),
platform: (runtimeConfig && runtimeConfig.runtime && runtimeConfig.runtime.platform) || "?",
compat: (runtimeConfig && runtimeConfig.compatibility && runtimeConfig.compatibility.dsh) || "?"
})
);
var applyExample = function (text) {
setQuery(text);
syntaxHelpState.applyExample(text);
if (searchRef.current !== null && typeof searchRef.current.focus === "function") searchRef.current.focus();
};
var syntaxPanel = syntaxHelp !== true ? null : (function () {
var examples = [
{ key: "field", q: t("search.helpExampleField"), title: t("search.helpExampleFieldTitle") },
{ key: "neg", q: t("search.helpExampleNeg"), title: t("search.helpExampleNegTitle") },
{ key: "date", q: t("search.helpExampleDate"), title: t("search.helpExampleDateTitle") }
];
return h("div", { style: S.helpPanel, "data-search-help": "1", role: "group", "aria-label": t("search.helpTitle") },
h("div", { style: S.conditionLabel }, t("search.helpIntro")),
examples.map(function (example) {
return h("button", {
key: example.key,
type: "button",
style: S.filterAction,
title: example.title,
onClick: function () { applyExample(example.q); }
}, example.q);
}),
h("div", { style: S.conditionHint }, t("search.helpRules")),
h("div", { style: S.conditionHint }, t("search.keyboardHint"))
);
})();
var conditionBar = h("div", { style: S.conditionBar, "data-active-conditions": conditionChips.length > 0 ? "1" : "0" },
h("span", { style: S.conditionLabel }, t("condition.title")),
h("span", { style: S.conditionLabel }, conditionScope),
conditionChips.length === 0 ? h("span", { key: "none", style: S.conditionNone }, t("condition.none")) : null,
conditionChips,
dateHint,
h("div", { style: S.conditionHint, "data-state-scope": "1" },
rememberViews === true ? t("filter.scopeRemembered") : t("filter.scopeTransient")),
syntaxPanel,
runtimeLine
);
return h("div", { "data-doc-ledger-root": "1", style: S.root, onClick: function () { if (menu !== null) setMenu(null); } },
header,
degradedNotice,
summaryLine,
announceLine,
pausedNote,
coverageLine,
notice,
filterBar,
pickerNode,
conditionBar,
h("div", { ref: listRef, style: S.list, onScroll: onListScroll, "data-dl-scroll": "1" }, body),
h(Menu, { menu: menu, desktop: currentDesktopCapabilities(), onPick: act, onClose: function () { setMenu(null); } }),
renderModal(),
renderNoteEditor(),
renderUses(),
h("input", {
ref: annotationFileRef,
type: "file",
accept: ".json,application/json",
style: { display: "none" },
"data-annotation-import": "1",
"aria-label": t("annotation.import"),
onChange: onImportAnnotations
}),
toast === null ? null : h("div", {
style: Object.assign({}, S.toast, toast.kind === "error" ? S.toastError : S.toastOk),
role: "status",
"aria-live": "polite",
title: t("toast.close"),
onClick: function () { setToast(null); }
}, (toast.kind === "error" ? "! " : "✓ ") + toast.text)
);
}
function TabTitle() {
try {
return react.createElement("span", null, t("tab.title"));
} catch (error) {
return null;
}
}
function apply(ctx) {
report("apply", "enter");
try {
return applyInner(ctx);
} catch (error) {
report("apply-error", (error && error.stack) || error);
throw error;
}
}
function enableDiagnostics() {
if (typeof window === "undefined" || typeof fetch !== "function") return;
try {
fetch(BASE + "/api/config").then(function (response) {
return response.ok ? response.json() : null;
}).then(function (payload) {
var data = payload && payload.data ? payload.data : null;
setRuntimeConfig(data);
reportEnable(data !== null && data.debug === true);
}).catch(function () {
reportEnable(false);
});
} catch (error) {
}
}
function applyInner(ctx) {
hostCtx = ctx;
enableDiagnostics();
try { installScrollbarStyles(); } catch (error) {  }
report("apply", "client-services-pending:" + (clientRequiredMissing(ctx) || "none"));
setFallback({ zh: zh, en: en });
ctx.effect(function () {
if (typeof ctx.on !== "function") return undefined;
return ctx.on("theme/change", function () {
try {
report("theme-change", JSON.stringify({ dark: readDarkScheme() }));
refreshStyles();
} catch (error) {
report("theme-change-error", String((error && error.message) || error));
}
});
}, "doc-ledger: theme change");
ctx.effect(function () {
if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
var query = window.matchMedia("(prefers-color-scheme: dark)");
var onChange = function () {
try { refreshStyles(); } catch (error) {  }
};
if (typeof query.addEventListener === "function") {
query.addEventListener("change", onChange);
return function () { query.removeEventListener("change", onChange); };
}
return undefined;
}, "doc-ledger: os scheme change");
ctx.inject(["locale"], function (scoped) {
report("apply", "client-service-ready:locale");
try {
setTranslator(scoped.locale.bind(NS), readActiveLocale(scoped));
} catch (error) {
report("locale-bind-error", (error && error.message) || error);
}
ctx.effect(function () {
return scoped.locale.register(NS, { zh: zh, en: en });
}, "doc-ledger: dictionaries");
ctx.effect(function () {
if (typeof scoped.on !== "function") return undefined;
return scoped.on("locale/change", function (snapshot) {
try {
var next = snapshot !== null && typeof snapshot === "object" ? snapshot.active : snapshot;
setTranslator(scoped.locale.bind(NS), typeof next === "string" ? next : readActiveLocale(scoped));
} catch (error) {
report("locale-change-error", (error && error.message) || error);
}
});
}, "doc-ledger: locale change");
});
function registerTab(scoped) {
var base = { id: TAB_ID, kind: KIND, title: function () { return t("tab.title"); } };
var guide = {
id: "ledger",
order: 20,
title: function () { return t("guide.title"); },
description: function () { return t("guide.description"); }
};
if (tabIcon !== null) guide.icon = tabIcon;
var attempts = [
Object.assign({}, base, { guide: [guide] }),
Object.assign({}, base, { guide: [guide], priority: "extension" }),
Object.assign({}, base, { priority: "extension" }),
base
];
var lastError = null;
for (var i = 0; i < attempts.length; i++) {
try {
return scoped.sidebarRightTabs.register(attempts[i]);
} catch (error) {
lastError = error;
}
}
throw lastError;
}
var previewAtApply = hostPreviewReady();
report("apply", "host-preview:" + (previewAtApply ? "yes" : "pending"));
if (!previewAtApply) {
ctx.inject(["sidebarRight"], function () {
report("apply", "host-preview:yes");
});
}
ctx.inject(["uiWorkspace"], function () {
ctx.effect(function () {
report("apply", "session-nav:" + (canJumpToSession() ? "yes" : "no"));
return function () {};
}, "doc-ledger: session nav");
});
ctx.inject(["sidebarRightTabs"], function (scoped) {
ctx.effect(function () {
report("apply", "client-service-ready:sidebarRightTabs");
report("apply", "before-tab");
var dispose = registerTab(scoped);
report("apply", "tab-ok");
return dispose;
}, "doc-ledger: tab type");
});
ctx.inject(["slots"], function (scoped) {
report("apply", "client-service-ready:slots");
ctx.effect(function () {
return scoped.slots.inject("sidebar.right.pane.tab", function () {
return scoped.slots.register({ name: "sidebar.right.pane.tab", key: TAB_ID, locale: NS }, Frame);
});
}, "doc-ledger: tab body");
ctx.effect(function () {
return scoped.slots.inject("sidebar.right.pane.tab.title", function () {
return scoped.slots.register({ name: "sidebar.right.pane.tab.title", key: TAB_ID }, TabTitle);
});
}, "doc-ledger: tab title");
});
ctx.inject(["shortcuts"], function (scoped) {
ctx.effect(function () {
try {
return scoped.shortcuts.register({
id: "doc-ledger.open",
label: function () { return t("guide.title"); },
aliases: ["documents", "doc ledger", "文档", "文档台账"],
run: function () {
try {
var sidebar = hostService(hostCtx, "sidebarRight");
if (sidebar !== null && typeof sidebar.openTab === "function") {
sidebar.openTab(KIND);
return;
}
report("shortcut-error", "sidebarRight.openTab unavailable");
} catch (error) {
report("shortcut-error", (error && error.message) || error);
}
}
});
} catch (error) {
return undefined;
}
}, "doc-ledger: shortcut");
});
}
report("eval", "bundle-evaluated");
exports.apply = apply;
exports.inject = [];
return module.exports;
}
});
