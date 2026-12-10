/**
 * dsh-doc-ledger client plugin: the document ledger sidebar tab, rendered
 * natively in React from the host projection endpoint.
 */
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

    /**
     * Translator installed by apply() once the host's locale service exists.
     *
     * The client is one factory closure: components are declared at evaluation time but
     * only rendered after apply(), so `t` cannot be imported as a module. Instead the
     * whole bundle calls this single `t(key, params)`; apply() swaps the underlying
     * function to `ctx.locale.bind(NS)`. Before that (and in the harness / static report,
     * which have no real locale service) it falls back to the Chinese source strings, so
     * a raw "a.b.c" key is never shown and evaluation-time constants stay readable.
     *
     * `{name}` placeholders are substituted here rather than relying on the host's
     * translator, so dictionaries and call sites do not depend on host interpolation.
     *
     * PLURALS: a caller may pass `count`. The dictionary then supplies variants under
     * `<key>_one` / `<key>_other` (plus `_few` / `_many` / `_zero` where a language needs
     * them), chosen with Intl.PluralRules. Chinese has one form, so its `_other` entry is
     * used for every count; English gets `1 file` / `2 files` without the call sites
     * knowing which language is active.
     */
    var ZH_FALLBACK = {};
    var EN_FALLBACK = {};
    var rawT = null;
    var currentLocale = "zh";
    var pluralRules = null;

    /**
     * Which dictionary our own strings actually come from.
     *
     * The host walks `<active> → its fallback chain → common` and only then shows the key,
     * so a language we do not translate (ja, ko, ru…) resolves to **English** — every
     * `addLanguage` fallback chain has to terminate there. The plural form must agree with
     * the language the *text* is in, not with the language the user picked: otherwise a
     * Japanese user gets English sentences with Japanese plural rules ("1 files").
     *
     * zh and en are the only dictionaries we ship, so everything else behaves like en.
     */
    function pluralLocale() {
      return currentLocale === "zh" ? "zh" : "en";
    }

    function lookup(key) {
      var text = rawT !== null ? rawT(key) : undefined;
      if (text === undefined || text === null || text === "" || text === key) {
        // The host answered with the key itself, so it has no entry for the active
        // language and no fallback hit: use our own dictionary for the same language
        // rather than dropping to Chinese under an English/Japanese UI.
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
        /* an old runtime without Intl falls through to the _other form */
      }
      return "other";
    }

    /**
     * The number a plural variant should agree with: `count`, or the first numeric
     * param the call site supplied. Dictionary keys stay language-neutral, so a
     * caller that says `{ n: 3 }` or `{ files: 2 }` gets `_one` / `_other` selected
     * without declaring which of its params drives the plural.
     */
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
    /**
     * Offline fallbacks, used when the host translator cannot answer (no locale service,
     * a key we never registered, or a dictionary that has not arrived yet).
     *
     * `zh` backs `currentLocale === "zh"`; everything else falls back to `en`, matching
     * the host's own fallback chain. Passing both keeps the degraded path in the same
     * language as the sentences it sits next to.
     */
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

    /**
     * The active language tag, read from the host's locale service.
     *
     * `getLocale()` returns a LocaleSnapshot — `{ active, locales, revision }` — not a
     * string, so it must be unwrapped through `.active`. (Passing the object straight to
     * Intl.PluralRules throws RangeError, which silently degrades every English plural to
     * the `_other` form: "1 files".) Anything unexpected falls back to zh, whose
     * dictionary has a single form.
     */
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
    /**
     * UI dictionaries. Every user-visible string in the panel goes through t().
     * Grouped by surface; `docs/i18n-strings.md` lists the original literals and
     * `tools/i18n-check.mjs` asserts zh/en key sets, references and placeholders.
     */
    var zh = {
      // tab / guide
      "tab.title": "文档台账",
      "guide.title": "文档台账",
      "guide.description": "按会话查看用过与创建/修改过的文档",

      // categories (also used by CATEGORY_LABEL)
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

      // encoding
      "encoding.gb18030Mixed": "GB18030 混合解码",

      // search box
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

      // row (file)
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

      // section heads / chips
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

      // sort menu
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

      // frame error boundary
      "frame.errorPrefix": "文档台账面板出错：",

      // toast / copy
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
      "toast.located": "已在资源管理器中定位",
      "toast.openWith": "已打开「打开方式」对话框",
      "toast.opened": "已交给系统打开",
      "toast.refreshed": "已刷新",
      "toast.refreshFailed": "刷新失败：",
      "ui.sep": "　·　",
            "toast.backgroundFailed": "后台刷新失败，显示的是上次成功的数据",
      "toast.retry": "重试",
      "toast.copiedContent": "已复制内容",
      "toast.hostPreviewUnavailable": "当前宿主没有文档预览能力，无法查看这类文件",

      // export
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

      // toolbar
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

      // file menu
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
      "menu.reveal": "在资源管理器中显示",
      "menu.copyFullPath": "复制完整路径",
      // operation timeline (item #10 phase 2)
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

      // favourites / notes (item #13)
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

      // The active-conditions bar needs the favourite term too, or a narrowed list would look
      // unexplained while its chip is on another row.
      "condition.favourite": "仅收藏",
      "menu.copySessionName": "复制会话名称",
      "menu.copySessionId": "复制会话 ID",
      "menu.jumpToSession": "跳转到这个会话",
      "menu.jumpToParentWith": "跳到父会话：",
      "menu.jumpToParent": "跳到父会话",
      "menu.jumpToChildWith": "跳到子会话：",

      // quick-look modal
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

      // summary line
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
      // P0-③ The screen-reader announcement of the result count. Written as a full sentence, not a
      // fragment, because a live region is read in isolation with no visual context around it.
      "summary.announceFiltered": "筛选后 {files} 个文件，{sessions} 个会话",
      "summary.announceClear": "筛选已清除，共 {files} 个文件",
      "summary.onlyRecentLine_one": "　（仅最近 {shown} 个会话，共 {total}）",
      "summary.onlyRecentLine_other": "　（仅最近 {shown} 个会话，共 {total}）",
      "summary.loadEarlier": "加载更早的会话",

      // empty / filter / expand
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
      // P1-② A family that is only partly ticked (its extensions are) is still in the filter; the
      // chip says which part. The tooltip spells out what clicking it would do.
      "filter.familySubTitle": "{family}：只筛了 {exts}（点一下改为整个{family}）",
      // P2 type picker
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
      // U8: view state vs filter conditions, and the explicit "remember views" switch.
      "filter.viewGroupLabel": "视图",
      "filter.viewGroupTitle": "下面是视图开关（已删除 / 仅推断 / 仅收藏），它们与类型筛选分开显示",
      "filter.remember": "记住视图",
      "filter.rememberTitle": "开启后，重开面板会恢复这三个视图开关与搜索词；关闭时它们是临时的，每次重开重置",
      "filter.scopeRemembered": "筛选口径：类型筛选会记住；视图开关与搜索词因「记住视图」已开启也会保留，重开面板后恢复",
      "filter.scopeTransient": "筛选口径：类型筛选会记住；视图开关与搜索词是临时的，重开面板后重置（点「记住视图」可保留）",
      // U15: paginated operation history.
      "uses.showEarlier": "显示更早的 {n} 条",
      "uses.showEarlier_one": "显示更早的 {n} 条",
      "uses.showEarlier_other": "显示更早的 {n} 条",
      "uses.showEarlierTitle": "点击加载更早的操作记录（每次 60 条）",
      // U14: portable annotations JSON (favourites + notes).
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

      // created provenance / deletion freshness / coverage (#1, #2)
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
      "toolbar.experimentalTitle": "实验性插件 · 仅 Windows · 仅 DSH 0.2.x rc 区间。插件 {version} · 平台 {platform} · Node {node} · 兼容声明 {compat}",
      "toolbar.runtimeInfo": "插件 {version} · 平台 {platform} · 兼容 DSH {compat} · 实验性",
      "degraded.platform": "缺什么：当前平台是 {platform}，不是 Windows。对你意味着什么：打开方式 / 程序图标 / 资源管理器定位不可用。你可以怎么办：换到 Windows，或用「导出」生成静态报告离线查看。",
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
      "toast.located": "Revealed in Explorer",
      "toast.openWith": "Open-with dialog shown",
      "toast.opened": "Handed to the system",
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
      "menu.reveal": "Reveal in Explorer",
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
      // U8: view state vs filter conditions, and the explicit "remember views" switch.
      "filter.viewGroupLabel": "Views",
      "filter.viewGroupTitle": "These are view toggles (deleted / inferred / favourites), shown apart from the type filters",
      "filter.remember": "Remember views",
      "filter.rememberTitle": "When on, reopening the panel restores these three view toggles and the query; when off they are temporary and reset on every open",
      "filter.scopeRemembered": "Scope: type filters are remembered; with Remember views on, the view toggles and query are kept and restored on reopen",
      "filter.scopeTransient": "Scope: type filters are remembered; view toggles and query are temporary and reset on reopen (turn on Remember views to keep them)",
      // U15: paginated operation history.
      "uses.showEarlier": "Show {n} earlier",
      "uses.showEarlier_one": "Show {n} earlier entry",
      "uses.showEarlier_other": "Show {n} earlier entries",
      "uses.showEarlierTitle": "Click to load earlier operations (60 at a time)",
      // U14: portable annotations JSON (favourites + notes).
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
      "toolbar.experimentalTitle": "Experimental plugin · Windows only · DSH 0.2.x rc range only. Plugin {version} · platform {platform} · Node {node} · compatibility {compat}",
      "toolbar.runtimeInfo": "Plugin {version} · platform {platform} · compatible with DSH {compat} · experimental",
      "degraded.platform": "Missing: this platform is {platform}, not Windows. What it means: open-with, program icons and Explorer reveal are unavailable. What you can do: switch to Windows, or export a static report to read the data offline.",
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

    /** App icons reuse the shell's own probe so the menu matches the workspace menus. */
    /** Shell icon ids differ from our own: the host serves "intellij" and "gitbash". */
    var APP_ICON = { explorer: "explorer", vscode: "vscode", idea: "intellij", "git-bash": "gitbash", finder: "finder" };

    /**
     * Client diagnostics.
     *
     * Everything is opt-in through the host's `debug: true`, because a normal session should not
     * pay a POST per lifecycle step. The flag arrives asynchronously (see enableDiagnostics in
     * 130-apply), so reports are queued while it is still unknown and flushed once it resolves:
     * the most interesting ones — bundle evaluation, apply, tab registration — happen before the
     * answer arrives, and dropping them made the log look empty even with debug on.
     */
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
        /* diagnostics must never throw */
      }
    }

    /** Called once the host answers /api/config: true enables, false discards the queue. */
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
      // Undecided: buffer until the flag resolves.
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

    /**
     * `cache` defaults to "no-store" because the list is polled and must never be
     * served stale; the preview passes "no-cache" so the browser revalidates with the
     * host's ETag and an unchanged file costs a 304 instead of a full body.
     */
    function getJson(path, init) {
      var options = { headers: { accept: "application/json" }, cache: "no-store" };
      if (init !== null && typeof init === "object") {
        for (var key in init) {
          if (Object.prototype.hasOwnProperty.call(init, key)) options[key] = init[key];
        }
      }
      return fetch(BASE + path, options).then(decodeJson);
    }

    /**
     * Launching is a POST: the host refuses a GET there so a cross-site <img> cannot run a
     * program on the user's machine.
     */
    function postJson(path) {
      return fetch(BASE + path, { method: "POST", headers: { accept: "application/json" }, cache: "no-store" }).then(decodeJson);
    }

    /**
     * Host runtime facts from GET /api/config: plugin version, platform, capability probe
     * results and the host's own degraded list. Fetched once by apply(); the panel subscribes so
     * a late answer still repaints the notice instead of requiring a reload.
     */
    var RUNTIME_CONFIG = null;
    var runtimeConfigListeners = new Set();

    function setRuntimeConfig(data) {
      RUNTIME_CONFIG = data !== null && typeof data === "object" ? data : null;
      runtimeConfigListeners.forEach(function (listener) {
        try { listener(RUNTIME_CONFIG); } catch (error) { /* a subscriber must not break startup */ }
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

    /**
     * The active session id. Slot bodies receive it directly as the standard
     * "sessionId" prop; the snapshot selector is only a fallback.
     */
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

    // Keys, not literals: this table is built at factory-evaluation time, before the
    // host translator is installed. categoryLabel() resolves through t() at render time.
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

    /**
     * The order the type chips are drawn in, everywhere.
     *
     * P1: it replaced "sort by how many files are in it", which is useful for spotting the largest
     * family but actively hostile for the second click — every keystroke in the search box re-ranked
     * the chips, so the one you were about to un-tick slid out from under the pointer. A filter is a
     * stable set of switches, not a leaderboard; the counts are still there for anyone who wants to
     * find the big family, and a fixed order means muscle memory works.
     *
     * Derived from `CATEGORY_LABEL` so a new family cannot be added to the dictionary and forgotten
     * here — the same reason the colour table and the label table are keyed alike.
     */
    var CATEGORY_ORDER = Object.keys(CATEGORY_LABEL);
    var CATEGORY_RANK = {};
    CATEGORY_ORDER.forEach(function (name, position) { CATEGORY_RANK[name] = position; });

    /** Sort position for a family; unknown families go last rather than scattering. */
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

    /**
     * Recent stamps stay short; anything from another year keeps its year.
     *
     * The current year is read per call, not captured at module evaluation. A panel left open
     * across New Year (or a long-lived window) kept the old year: every January stamp lost its
     * year and every December one gained a year it did not need.
     */
    function fmtTime(ms) {
      if (!ms || !isFinite(ms)) return "--";
      var date = new Date(ms);
      if (isNaN(date.getTime())) return "--";
      var stamp = pad(date.getMonth() + 1) + "-" + pad(date.getDate()) + " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
      return date.getFullYear() === new Date().getFullYear() ? stamp : date.getFullYear() + "-" + stamp;
    }

    /** "76.8 KB" / "1.2 MB" for the preview header; bare bytes below 1 KB. */
    function fmtBytes(bytes) {
      if (typeof bytes !== "number" || !isFinite(bytes) || bytes < 0) return "";
      if (bytes < 1024) return bytes + " B";
      if (bytes < 1024 * 1024) {
        var kb = bytes / 1024;
        return (kb < 10 ? kb.toFixed(1) : Math.round(kb)) + " KB";
      }
      return (bytes / 1024 / 1024).toFixed(1) + " MB";
    }

    /** Short label for how the preview bytes were decoded; null when it is plain UTF-8. */
    function encodingLabel(encoding) {
      if (encoding === "utf-8+gb18030") return t("encoding.gb18030Mixed");
      if (encoding === "utf-16le") return "UTF-16LE";
      if (encoding === "utf-16be") return "UTF-16BE";
      return null;
    }

    /**
     * DSH's workspace/navigation service, captured in apply() when the build has one.
     * `openSession(sessionId)` is exactly "select that session and show its conversation",
     * which is what jumping from a ledger card uses; without it the menu simply omits the
     * entry instead of failing.
     */
    var workspaceNav = null;

    /** Whether this build can switch the conversation from a ledger card. */
    function canJumpToSession() {
      return workspaceNav !== null && typeof workspaceNav.openSession === "function";
    }

    /**
     * Switch the GUI to a session.
     * @returns true when the navigation was handed off.
     */
    function jumpToSession(sessionId) {
      if (!canJumpToSession()) return false;
      if (typeof sessionId !== "string" || sessionId === "") return false;
      try {
        workspaceNav.openSession(sessionId);
        return true;
      } catch (error) {
        report("session-jump-error", (error && error.message) || error);
        return false;
      }
    }

    /**
     * DSH's own right-sidebar service, captured in apply(). `openResource` opens the
     * host's document-preview tab by resource address, and that tab already renders
     * text / markdown / html / image / pdf / office / excel / code — which is why this
     * plugin ships no image or markdown rendering of its own.
     */
    var hostSidebar = null;

    /**
     * `dsh-resource://file/session/<id>/<path>`, spelled exactly like DSH's own
     * address grammar: backslashes normalize to `/`, every segment is
     * component-encoded, and `:` stays literal so a Windows drive letter survives.
     */
    function hostFileAddress(sessionId, path) {
      var encodeSegment = function (segment) {
        return encodeURIComponent(segment).replace(/%3A/gi, ":");
      };
      var normalized = String(path).replace(/\\/g, "/").replace(/^(?:\.\/)+/, "");
      return "dsh-resource://file/session/" + encodeSegment(String(sessionId)) + "/" +
        normalized.split("/").map(encodeSegment).join("/");
    }

    /** Whether this DSH build can open a file in its own document preview. */
    function hostPreviewReady() {
      return hostSidebar !== null && typeof hostSidebar.openResource === "function";
    }

    /**
     * Open a file in the host's document preview.
     * @param file - the ledger row (its `path` is the payload).
     * @param sessionId - the session whose sidebar is on screen: the address is scoped
     *   to it so the tab lands where the reader is looking, even for a row that came
     *   from another session in the "all sessions" view. Absolute paths resolve the
     *   same way against any session's root.
     * @returns true when the host took it; false leaves the caller on the in-panel modal.
     */
    function hostPreviewOpen(file, sessionId) {
      if (file === null || file === undefined || file.path === undefined) return false;
      if (!hostPreviewReady()) return false;
      try {
        hostSidebar.openResource(hostFileAddress(sessionId || file.sessionId, file.path));
        return true;
      } catch (error) {
        report("host-preview-error", (error && error.message) || error);
        return false;
      }
    }

    /**
     * A lowercased copy of `text`, plus the map from every lowered index back to the original.
     *
     * `String.prototype.toLowerCase` is **not** length-preserving. "İ" (U+0130) lowercases to
     * "i" + U+0307, two code units; "ẞ" expands the same way. Searching the lowered copy and then
     * slicing the original with those offsets therefore marks the wrong characters — measured:
     * searching "notes" in "doc-İstanbul-notes.md" produced the match "otes." instead of "notes".
     *
     * Each code point is folded on its own (a surrogate pair as one unit) and contributes one
     * entry per code unit it produced, so `map[lowerIndex]` always names the code point that
     * generated it. For text whose folds are 1:1 this is an identity map and nothing changes.
     */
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

    /**
     * Wrap every search-term match so a multi-word query explains itself. Ranges are
     * merged before rendering, so overlapping terms (`ord` + `order`) mark one span
     * instead of nesting a <mark> inside another.
     */
    function highlight(text, query) {
      var value = String(text === null || text === undefined ? "" : text);
      var terms = termsOf(query);
      if (terms.length === 0) return value;
      // Search the folded copy, but report every range in the *original* string's coordinates:
      // the two coordinate systems differ wherever a character expanded when lowercased.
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

    /**
     * Style system: one shared shape `S`, generated per theme.
     *
     * The panel used to hand-write one `var S = { ... }`; every component reads `S.xxx`,
     * so the lookup surface (58 keys, ~330 references) stays unchanged and the whole
     * visual language swaps when the theme changes. `setStyleTheme(id)` rebuilds `S` and
     * notifies subscribers; components read `S` through the `useStyles()` hook so a theme
     * switch re-renders without reloading the panel.
     *
     * Themes:
     *   - "compact"  the original look (kept as the safe default and the fallback)
     *   - "airy"     more whitespace, fewer hairlines, weight instead of borders (Notion/Linear)
     *   - "table"    grid rows, zebra stripes, tabular numbers (data-dense, VS Code-ish)
     *   - "card"     floating cards with soft shadows and accent bars (Apple/Things-ish)
     *
     * All colors prefer the host's theme tokens (`--dsw-alias-*`) and fall back to neutral
     * grey, so every theme still reads in light and dark mode.
     */

    /**
     * Colours, self-contained.
     *
     * The host token route was measured and rejected: in this build the DSH theme declares
     * `--dsw-alias-brand-primary: #0f1115` (ink, not an accent) and `--dsw-alias-bg-layer-1`
     * and `-layer-2` are **both #fff**. Every distinction this panel draws — an accent rail, a
     * tinted backdrop behind white cards, a warn tint — collapsed into one flat white with a
     * black rail. The tokens are also only defined for the shell's own subtree, so half of them
     * resolved and half fell back to literals.
     *
     * So the palette is defined here instead: one light and one dark set, chosen by
     * prefers-color-scheme. That is a real trade — the panel no longer follows a custom host
     * theme — but it is honest, and it is the only way four looks can actually differ.
     */
    /**
     * The colour scheme, read from the host's own signal.
     *
     * `prefers-color-scheme` is the OS setting, and the panel used it — so choosing Dark inside
     * DSH (with a light OS) kept the panel white forever. Measured on a live window, DSH marks
     * the scheme with BOTH of these:
     *
     *   <html data-ds-theme-source="dark">
     *   <body data-ds-dark-theme>
     *
     * Either one is authoritative; the attribute is present only in dark mode, which makes
     * "attribute present" the whole test. The media query stays as the last resort for the
     * harness and the static report, which have no host.
     */
    function readDarkScheme() {
      try {
        if (typeof document !== "undefined") {
          var html = document.documentElement;
          var body = document.body;
          if (html !== null && html.getAttribute("data-ds-theme-source") === "dark") return true;
          if (html !== null && html.getAttribute("data-ds-theme-source") === "light") return false;
          if (body !== null && body.hasAttribute("data-ds-dark-theme")) return true;
          // `color-scheme` follows the host's own computed value in both schemes.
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
        /* an unreadable document only costs the dark palette */
      }
      return false;
    }

    /**
     * The host's real colours, taken from the custom properties DSH defines on <body>.
     *
     * These are the values the rest of the UI uses, including a user's own theme, so reading
     * them is what "follow the DSH theme" actually means. Each one keeps a literal fallback for
     * the harness, where no host defines them — and those fallbacks are the only reason the
     * light/dark tables below still exist.
     */
    /**
     * Does this engine understand `color-mix()`?
     *
     * Measured 2026-12-09 in CI: an unsupported colour function does not fall back — the browser
     * drops the entire declaration, so `box-shadow: 0 0 0 2px color-mix(...)` yields no ring at all.
     * A JS `value || fallback` cannot help, because the string is non-empty and the rejection happens
     * inside the CSS engine. Probe once at module scope; `CSS.supports` exists in every context this
     * runs in (Chromium, the headless harness, and the static report's own page).
     */
    var COLOR_MIX_SUPPORTED = (function () {
      try {
        if (typeof CSS === "undefined" || CSS === null || typeof CSS.supports !== "function") return false;
        return CSS.supports("color", "color-mix(in oklab, red 50%, transparent)") === true;
      } catch (error) {
        return false;
      }
    })();
    /** True when `color-mix()` produces a usable colour here. */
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

    /** Re-read on every rebuild: the host flips a DOM attribute, not a media query. */
    var prefersDark = readDarkScheme();

    function schemeIsDark() {
      prefersDark = readDarkScheme();
      return prefersDark;
    }

    /**
     * Fallback literals, used only where no host token exists. `DARK` exists so the harness and
     * the static report can be previewed in a dark scheme; the host path never needs it.
     */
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

    /** Theme tokens first (which is what follows DSH); literals are only a fallback. */
    var TOKEN = HOST;

    /**
     * The rail and the selected state.
     *
     * Deliberately NOT the host accent: DSH's default theme declares
     * `--dsw-alias-brand-primary: #0f1115` (ink), so a rail drawn from it is a black bar on a
     * white card — which is what the first attempt produced. A fixed brand blue is legible on
     * both surfaces; a host theme with a real accent still drives everything else.
     */
    function accentFor(dark) {
      return dark ? "#6b93ff" : "#3b6fe0";
    }

    var ACCENT = accentFor(prefersDark);

    /**
     * The palette: follow the host where it is trustworthy, derive where it is not.
     *
     * Measured in the live window (light scheme), DSH declares
     *   --dsw-alias-brand-primary: #0f1115   (ink, not an accent)
     *   --dsw-alias-bg-layer-1:    #fff
     *   --dsw-alias-bg-layer-2:    #fff      (identical to layer-1)
     * so a "faithful" palette gives white cards on a white backdrop with a black rail: the card
     * theme becomes invisible, which is exactly what the screenshot showed.
     *
     * The split that works:
     *   - text, borders, danger/success/warn  -> host tokens (a custom theme's typography and
     *     state colours are worth honouring, and they read correctly in both schemes);
     *   - the backdrop and the accent -> derived locally, because the host gives no usable
     *     second surface level and no usable accent.
     *
     * The backdrop is a tint of the surface actually behind the panel: light mode darkens it a
     * little, dark mode lightens it, so white (or near-black) cards always have separation.
     */
    function palette() {
      var dark = schemeIsDark();
      // A backdrop derived from the surface: one step away from it, in the direction that
      // creates contrast for the cards drawn on top.
      var backdrop = dark
        ? "color-mix(in oklab, " + TOKEN.bg + " 72%, #000)"
        : "color-mix(in oklab, " + TOKEN.bg + " 94%, #000)";
      // The host's accent is ink in the default theme, so it cannot carry an accent rail.
      // A fixed brand blue stays legible on white and on near-black, and the fallback chain
      // still lets a theme with a real accent win.
      var accent = ACCENT;
      return {
        text: TOKEN.text,
        textDim: TOKEN.textDim,
        textFaint: TOKEN.textFaint,
        bg: TOKEN.bg,
        // The second surface level: derived, since the host's own is identical to the first.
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
        // Deeper in dark mode: a 6% black shadow on a near-black backdrop reads as nothing.
        shadowCard: dark
          ? "0 1px 2px rgba(0,0,0,0.4), 0 8px 24px rgba(0,0,0,0.28)"
          : "0 1px 3px rgba(0,0,0,0.08), 0 8px 24px rgba(0,0,0,0.06)",
        onAccent: "#ffffff"
      };
    }

    /**
     * Four presets, each built from one reference system rather than from taste.
     *
     * The references were read, not remembered:
     *  - shadcn/ui `globals.css`: one `--radius` expanded into a five-step scale, and every
     *    translucent value mixed in `oklab` (perceptually even, so a 6% wash looks like 6%
     *    on both a white and a near-black surface). Both are adopted below.
     *  - VS Code `explorerviewlet.css`: dense rows are a fixed 22px with `line-height` equal
     *    to the row height, `flex-wrap: nowrap`, `min-width: 0` and ellipsis on the label.
     *    That is the whole trick behind a list that stays legible at 380px wide.
     *
     * Each theme therefore has a different *structure*, not a different tint:
     *   compact   VS Code density — 22px rows, hairlines, no decoration
     *   airy      generous rhythm — no hairlines, bigger type, weight carries the hierarchy
     *   table     a real grid — monospace, zebra stripes, right-aligned tabular numbers
     *   card      floating surfaces — accent rail, shadow, satisfying gutters
     */

    /** VS Code's row metric, in one place: every dense theme uses it. */
    var ROW_H = 22;

    /**
     * N1: a scrollbar is a pseudo-element, which React inline styles cannot express. One static
     * <style> tag carries the ::-webkit-* rules; the colours are inherited from CSS custom
     * properties set inline on each scroll container, so a theme / light-dark switch repaints the
     * scrollbar with the rest of the panel — there is no second CSS to regenerate. The standard
     * `scrollbar-color` / `scrollbar-width` are the fallback for engines without the pseudo-
     * elements. No colour is hardcoded here: every value is a var() resolved from the container.
     */
    var SCROLLBAR_CSS = [
      "[data-dl-scroll] { scrollbar-color: var(--dl-scroll-thumb) var(--dl-scroll-track); scrollbar-width: thin; }",
      "[data-dl-scroll]::-webkit-scrollbar { width: 8px; height: 8px; }",
      "[data-dl-scroll]::-webkit-scrollbar-track { background: var(--dl-scroll-track); }",
      "[data-dl-scroll]::-webkit-scrollbar-thumb { background: var(--dl-scroll-thumb); border-radius: 4px; }",
      "[data-dl-scroll]::-webkit-scrollbar-thumb:hover { background: var(--dl-scroll-thumb-hover); }",
      "[data-dl-scroll]::-webkit-scrollbar-corner { background: transparent; }"
    ].join("\n");

    /**
     * N3: hover feedback for the three dense interactive surfaces (file row, card head, type
     * chip). React writes their backgrounds inline, and an inline declaration beats a plain
     * stylesheet rule — so these `:hover` rules carry `!important` (React never emits important
     * declarations, hence the wash reliably shows). Colours are read from custom properties set
     * by hoverStyle(c) on the panel root: they inherit down and are rebuilt on every theme /
     * light-dark switch, the same mechanism N1 uses for scrollbars.
     *   - row / card / unselected chip: a neutral textDim wash, never accent, so a hovered chip
     *     can't be mistaken for the accent-coloured selected state;
     *   - selected chip: a brighter accent wash, staying in the accent family.
     */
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

    /**
     * Install the one injected <style> tag (N1 scrollbars + N3 hover), idempotently. Best effort
     * on odd hosts. The name is kept from N1 — it already owns the tag and its theme-check guard.
     */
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

    /**
     * Inline custom properties + standard fallback for a scroll container, all derived from the
     * theme palette `c`: thumb uses textDim (legible on both schemes), track uses bgSoft, hover
     * uses text. Kept as one helper so every scroll container stays in sync across themes.
     */
    function scrollbarStyle(c) {
      return {
        scrollbarColor: c.textDim + " " + c.bgSoft,
        scrollbarWidth: "thin",
        "--dl-scroll-thumb": c.textDim,
        "--dl-scroll-track": c.bgSoft,
        "--dl-scroll-thumb-hover": c.text
      };
    }

    /**
     * Inline custom properties for the N3 hover washes, set on the panel root so they inherit to
     * every row / card head / chip and are rebuilt with the palette on a theme or scheme switch.
     * All colours are derived from `c`: neutral textDim for row / card / unselected chip (so a
     * hover is never confused with the accent-coloured selected state), a brighter accent for the
     * selected chip's hover. Kept beside scrollbarStyle so both injection helpers stay together.
     */
    function hoverStyle(c) {
      return {
        "--dl-hover-row": "color-mix(in oklab, " + c.textDim + " 28%, transparent)",
        "--dl-hover-card": "color-mix(in oklab, " + c.textDim + " 24%, " + c.bg + ")",
        "--dl-hover-chip": "color-mix(in oklab, " + c.textDim + " 28%, transparent)",
        "--dl-hover-chip-text": c.text,
        "--dl-hover-chip-on": "color-mix(in oklab, " + c.accent + " 32%, transparent)"
      };
    }

    /**
     * "compact": the densest of the four. Modelled on VS Code's explorer — fixed 22px rows,
     * hairline separators, no radius except where a control needs one, and the label doing all
     * the work through weight instead of colour.
     */
    function compactStyles() {
      var c = palette();
      return {
        // N3: hover washes are CSS custom properties on the root, inherited by every row / card
        // head / chip; a theme or scheme switch rebuilds them with the new palette.
        root: Object.assign({ display: "flex", flexDirection: "column", height: "100%", minHeight: "320px", fontSize: "12px", color: c.text, background: c.bg, overflow: "hidden", position: "relative" }, hoverStyle(c)),
        bar: { display: "flex", flexDirection: "column", gap: "4px", padding: "6px 8px", borderBottom: "1px solid " + c.borderSoft },
        barRow: { display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap", minWidth: 0 },
        buttonBase: { minWidth: 0, flexShrink: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
        title: { fontWeight: 600, fontSize: "12px", marginRight: "2px" },
        input: { flex: "1 1 120px", minWidth: "80px", height: "22px", padding: "0 7px", borderRadius: c.radius.sm, border: "1px solid " + c.border, background: "transparent", color: "inherit", fontSize: "12px" },
        noteInput: { width: "100%", minHeight: "72px", resize: "vertical", boxSizing: "border-box", padding: "6px 8px", borderRadius: c.radius.sm, border: "1px solid " + c.border, background: c.bgSoft, color: "inherit", fontFamily: "inherit", fontSize: "12px", lineHeight: "17px" },
        // Expandable search grammar help: examples are real buttons, not a prose tooltip (U7).
        helpPanel: { flexBasis: "100%", display: "flex", flexDirection: "column", gap: "4px", padding: "6px", borderRadius: c.radius.sm, background: c.bgSoft, border: "1px solid " + c.borderSoft, color: c.textDim, fontSize: "11px", lineHeight: "15px" },
        button: { height: "22px", padding: "0 8px", borderRadius: c.radius.sm, border: "1px solid transparent", background: "transparent", color: c.textDim, fontSize: "12px", cursor: "pointer", minWidth: 0, flexShrink: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
        buttonOn: { height: "22px", padding: "0 8px", borderRadius: c.radius.sm, border: "1px solid transparent", background: c.accentSoft, color: c.accent, fontWeight: 600, fontSize: "12px", cursor: "pointer", minWidth: 0, flexShrink: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
        // A flex row that never wraps: the "expand all" control sits at its right end, and a
        // wrapping row would push that control onto another line (that was the layout shift).
        summary: { display: "flex", alignItems: "center", gap: "6px", padding: "4px 8px", color: c.textDim, fontSize: "11px", borderBottom: "1px solid " + c.borderSoft },
        // The text is the only flexible cell, so a long summary ellipsises instead of pushing the
        // control off the row.
        summaryText: { flex: "1 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
        // N6: the all-sessions "not auto-refreshed" note gets its own wrapping line. The summary
        // above must stay a single ellipsised line; appending prose there hid the note entirely in
        // a narrow sidebar. Colours come from the theme palette (both density themes inherit this).
        summaryNote: { padding: "4px 8px", fontSize: "11px", lineHeight: "15px", color: c.warn, background: c.warnSoft, borderBottom: "1px solid " + c.borderSoft },
        notice: { padding: "4px 8px", fontSize: "11px", color: c.warn, background: c.warnSoft, cursor: "pointer" },
        // P0-③: the offline / read-failure notice is an ERROR, not a warning: it gets the danger
        // tint and a real, focusable retry button instead of a clickable text tail. The warn
        // notice above stays for capability / degraded notes (info-class).
        noticeError: { padding: "4px 8px", fontSize: "11px", lineHeight: "15px", color: c.danger, background: c.dangerSoft, display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" },
        noticeRetry: { border: "1px solid " + c.danger, borderRadius: c.radius.sm, background: "transparent", color: c.danger, fontSize: "11px", lineHeight: 1, height: "20px", padding: "0 8px", cursor: "pointer", fontFamily: "inherit", flex: "0 0 auto", whiteSpace: "nowrap" },
        // N1: scroll containers opt into the theme-aware scrollbar. The inline custom
        // properties come from scrollbarStyle(c); the pseudo-element rules that read them
        // are installed once by installScrollbarStyles() (see above).
        list: Object.assign({ flex: 1, overflowY: "auto", padding: "2px 4px 12px" }, scrollbarStyle(c)),
        card: { border: "1px solid " + c.borderSoft, borderRadius: c.radius.sm, marginBottom: "6px", overflow: "hidden", background: c.bg },
        cardHead: { display: "flex", alignItems: "center", gap: "6px", height: "26px", padding: "0 8px", cursor: "pointer", background: c.bgSoft },
        cardTitle: { fontWeight: 600, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
        cardMeta: { color: c.textFaint, fontSize: "11px", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" },
        sectionHead: { display: "flex", alignItems: "center", gap: "6px", height: "24px", padding: "0 8px", color: c.textDim, fontSize: "11px", fontWeight: 600, userSelect: "none" },
        sectionHint: { padding: "0 8px 4px", color: c.textFaint, fontSize: "10px", lineHeight: "13px" },
        sectionTitle: { cursor: "pointer", flex: 1, background: "transparent", border: "none", padding: 0, margin: 0, fontFamily: "inherit", color: "inherit", textAlign: "left", fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
        sortChip: { display: "inline-flex", alignItems: "center", gap: "3px", height: "18px", padding: "0 7px", borderRadius: "999px", border: "1px solid " + c.borderSoft, background: "transparent", cursor: "pointer", fontWeight: 400, whiteSpace: "nowrap", color: c.textDim, fontSize: "11px", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease", flex: "0 0 auto" },
        // A fixed row: height plus matching line-height is what keeps a dense list from
        // wobbling when one cell wraps (the VS Code trick).
        row: { display: "flex", alignItems: "center", gap: "6px", height: ROW_H + "px", lineHeight: ROW_H + "px", padding: "0 7px", cursor: "pointer", borderRadius: c.radius.sm, flexWrap: "nowrap", minWidth: 0 },
        rowAlt: { background: "transparent" },
        rowMissing: { opacity: 0.5 },
        mark: { background: c.mark, color: "inherit", borderRadius: "2px", padding: "0 1px" },
        // P0-④: the row-tail "⋯" affordance. Every row capability (quick look, open-with,
        // reveal, copy, favourite, note, jump) lived only in right-click / Shift+F10 — a
        // discoverability trap for mouse users. A real button in the row, visually quiet
        // until hover; it does not create a second Tab stop (see FileRow tabIndex).
        rowMenuBtn: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: "18px", height: "18px", marginLeft: "auto", marginRight: "-2px", flex: "0 0 auto", border: "none", borderRadius: c.radius.sm, background: "transparent", color: c.textFaint, fontSize: "13px", lineHeight: 1, cursor: "pointer", fontFamily: "inherit", padding: 0, opacity: 0.55, transition: "opacity 110ms ease, background 110ms ease" },
        tagMissing: { padding: "0 4px", borderRadius: "3px", background: c.dangerSoft, color: c.danger, whiteSpace: "nowrap", flex: "0 0 auto", fontSize: "10px", lineHeight: "14px" },
        filterBar: { display: "flex", alignItems: "center", gap: "4px", padding: "4px 8px", borderBottom: "1px solid " + c.borderSoft, flexWrap: "wrap" },
        // --- P2 type picker --------------------------------------------------------------
        //
        // The type filter is the one condition with a SECOND level, and it used to spend two
        // always-visible rows on that fact (families + extensions, up to 102px). The picker moves
        // the browsing into an overlay: the bar keeps only what is armed, and the list underneath
        // never moves. These are deliberately separate keys from typeChip so the popover can be
        // restyled without touching the bar.
        typeBarRow: { display: "flex", alignItems: "center", gap: "6px", width: "100%", minWidth: 0, flexWrap: "wrap" },
        // Separates the type tokens from the view toggles without spending a word on it. aria-hidden
        // because the two role=group containers already name themselves; a visible "视图" label at
        // 380px cost the row its single line and added nothing a reader could not already hear.
        filterGroupDivider: { width: "1px", height: "16px", flex: "0 0 auto", background: c.border, opacity: 0.7 },
        typeToken: { display: "inline-flex", alignItems: "center", height: "24px", maxWidth: "100%", padding: "0 2px 0 9px", borderRadius: "999px", border: "1px solid " + c.accentBorder, background: c.accentSoft, color: c.accent, fontSize: "11px", fontWeight: 600, whiteSpace: "nowrap", fontFamily: "inherit" },
        // The breadcrumb half of a narrowed token (the part after the arrow): present but secondary,
        // so a whole family and a narrowed family are one shape with two readings, not two chips.
        typeTokenSub: { color: c.accent, opacity: 0.85, fontWeight: 600 },
        typeTokenRemove: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: "18px", height: "18px", marginLeft: "4px", border: "none", borderRadius: "999px", background: "transparent", color: "inherit", fontSize: "11px", lineHeight: "18px", cursor: "pointer", fontFamily: "inherit", padding: 0 },
        typeAddBtn: { display: "inline-flex", alignItems: "center", gap: "4px", height: "24px", padding: "0 9px", borderRadius: "999px", border: "1px dashed " + c.borderSoft, background: "transparent", color: c.textDim, fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit" },
        typeAddBtnOn: { display: "inline-flex", alignItems: "center", gap: "4px", height: "24px", padding: "0 9px", borderRadius: "999px", border: "1px solid " + c.accentBorder, background: c.accentSoft, color: c.accent, fontSize: "11px", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit" },
        // The overlay lives inside the panel root (which is position:relative), so it cannot escape
        // the sidebar. maxHeight keeps a 43-extension project from covering the whole list; the
        // scroll happens inside it.
        // O-02: the maxHeight the comment above always promised. Without it a 43-extension project
        // made the overlay cover the whole column (the panel is one scrolling column), so its own
        // "完成" foot slid out of reach and the only exit was to close and reopen the picker. The
        // cap is viewport-relative and then absolute, so a short window keeps the foot reachable;
        // the scroll happens INSIDE the overlay and the bar/list underneath never move.
        typePicker: Object.assign({ position: "absolute", zIndex: 78, left: "8px", right: "8px", padding: "8px", borderRadius: c.radius.md, background: c.bg, border: "1px solid " + c.border, boxShadow: c.shadowMenu, maxHeight: "min(60vh, 420px)", overflowY: "auto" }, scrollbarStyle(c)),
        // outline:none suppresses the UA's heavy 2px box, which reads as an error state on a
        // popover. P1-05: focus is now drawn by ringOn/ringOff in 120-frame-inner.js using the
        // theme-derived S.focusRing, so the field has a visible focus state without that box.
        typePickerSearch: { display: "block", width: "100%", boxSizing: "border-box", height: "26px", padding: "0 8px", marginBottom: "7px", borderRadius: c.radius.sm, border: "1px solid " + c.accentBorder, background: c.bgBase, color: c.text, fontSize: "11px", fontFamily: "inherit", outline: "none" },
        typePickerHead: { display: "flex", alignItems: "center", gap: "6px", padding: "0 2px 5px", color: c.textFaint, fontSize: "10px" },
        typePickerGrid: { display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap", minWidth: 0 },
        typePickerFoot: { display: "flex", alignItems: "center", gap: "6px", marginTop: "8px", paddingTop: "7px", borderTop: "1px solid " + c.borderSoft },
        typePickerBack: { display: "inline-flex", alignItems: "center", gap: "4px", height: "22px", padding: "0 8px", border: "1px solid " + c.borderSoft, borderRadius: c.radius.sm, background: "transparent", color: c.textDim, fontSize: "11px", cursor: "pointer", fontFamily: "inherit" },
        typePickerNote: { color: c.textFaint, fontSize: "10px", marginLeft: "auto" },
        // Level 2 refines level 1, so it is drawn as a nested row instead of a second peer filter
        // row: a left rail plus an indent ties it to the family above it. Without that, two
        // wrapping rows look like two independent filter bars.
        extBar: { display: "flex", alignItems: "center", gap: "4px", padding: "4px 8px 4px 10px", flexWrap: "wrap", marginLeft: "8px", borderLeft: "2px solid " + c.accentSoft },
        // Three inline rows replace the old pop-up tree: families, then the extensions that can
        // still be narrowed, then the ticks themselves. Each row wraps, so a wide ledger and a
        // narrow sidebar both stay readable without a scroll container of their own.
        // A two-column grid, not flex-wrap: with flex the label only occupied the first line and
        // every wrapped line started at x:0, so the chips below it were indented inconsistently
        // and the "deleted" chip stuck out to the left of everything else. The label now owns a
        // fixed column and the chips wrap inside the second one, so every line lines up.
        typeRowWrap: { display: "grid", gridTemplateColumns: "auto 1fr", alignItems: "start", columnGap: "6px", rowGap: "4px", width: "100%" },
        // The chips live in their own wrapping flex box inside column 2.
        typeRowChips: { display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap", rowGap: "4px", minWidth: 0 },
        // Level 1: the family itself. A chip reads "label + count", the same shape as the sort pill.
        // O12/UI-2: 24px tall, not 20px. WCAG 2.2 SC 2.5.8 asks for a 24x24 targeting area, and these
        // chips sit in a wrapping row inside a 380px sidebar — the one place where a near-miss hits
        // the neighbour instead of doing nothing. The height is the hit target; the visual weight is
        // still carried by the border (solid vs dashed) and the font size, so the family row and the
        // extension row stay distinguishable without a second size.
        typeChip: { display: "inline-flex", alignItems: "center", gap: "4px", height: "24px", padding: "0 9px", borderRadius: "999px", border: "1px solid " + c.borderSoft, background: "transparent", color: c.textDim, fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
        typeChipOn: { display: "inline-flex", alignItems: "center", gap: "4px", height: "24px", padding: "0 9px", borderRadius: "999px", border: "1px solid " + c.accentBorder, background: c.accentSoft, color: c.accent, fontWeight: 600, fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
        // O9: a chip that would leave nothing to look at, and is not armed, is not an action. It keeps
        // its place (so the row does not reflow) and its aria-pressed="false", but it stops looking
        // clickable — the old row painted "no rows" and "plenty of rows" identically, and the reader
        // had to press one to find out. An ARMED chip is never given this style: pressing it again is
        // how you disarm it, so it must stay a live control even at 0.
        typeChipDead: { display: "inline-flex", alignItems: "center", gap: "4px", height: "24px", padding: "0 9px", borderRadius: "999px", border: "1px dashed " + c.borderSoft, background: "transparent", color: c.textFaint, fontSize: "11px", cursor: "not-allowed", whiteSpace: "nowrap", fontFamily: "inherit", opacity: 0.55 },
        // Level 2: a narrower chip, prefixed with its family so the pairing survives a wrapped row.
        typeExtChip: { display: "inline-flex", alignItems: "center", gap: "4px", height: "22px", padding: "0 8px", borderRadius: "999px", border: "1px dashed " + c.borderSoft, background: "transparent", color: c.textFaint, fontSize: "10px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
        typeExtChipOn: { display: "inline-flex", alignItems: "center", gap: "4px", height: "22px", padding: "0 8px", borderRadius: "999px", border: "1px solid " + c.accentBorder, background: c.accentSoft, color: c.accent, fontWeight: 600, fontSize: "10px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
        typeExtFamily: { color: "inherit", opacity: 0.7, fontSize: "10px" },
        // The "+N" counter: same footprint as an extension chip so the row keeps one rhythm.
        typeExtChipMore: { display: "inline-flex", alignItems: "center", height: "22px", padding: "0 8px", borderRadius: "999px", border: "1px solid " + c.borderSoft, background: "transparent", color: c.textDim, fontSize: "10px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", fontVariantNumeric: "tabular-nums" },
        typeEmptyInline: { color: c.textFaint, fontSize: "11px" },
        // P0-③ A live region that is announced but never seen: the result count changes on every
        // keystroke and on every chip press, and a screen reader had no way to hear it. The visual
        // summary is a nowrap/ellipsis line, so its text is not a reliable announcement source.
        // This box is 1x1 and clipped rather than display:none, because a hidden node is not
        // announced at all.
        srOnly: { position: "absolute", width: "1px", height: "1px", margin: "-1px", padding: 0, border: 0, overflow: "hidden", clip: "rect(0 0 0 0)", clipPath: "inset(50%)", whiteSpace: "nowrap" },
        // Level 3: a tick, shown with its own remove control. Deliberately looks like a chip with a
        // button inside rather than a chip that is a button, so "remove one" is an obvious target.
        typeSelectedChip: { display: "inline-flex", alignItems: "center", gap: "2px", maxWidth: "160px", height: "18px", padding: "0 2px 0 7px", borderRadius: "999px", background: c.accentSoft, color: c.accent, fontSize: "10px", fontWeight: 600, border: "1px solid " + c.accentBorder },
        typeSelectedClear: { border: "none", background: "transparent", color: c.accent, cursor: "pointer", fontSize: "12px", lineHeight: 1, padding: "0 4px", fontFamily: "inherit", opacity: 0.75 },
        // Sits in the grid's first column. lineHeight matches the chip height so the label and the
        // first row of chips share a baseline instead of the label floating above them.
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
        // Present in every theme (the parity check compares key sets); only "card" gives it a
        // visible value, the rest leave it null so the head renders no rail.
        cardRail: null,
        fileBadge: { display: "inline-block", flex: "0 0 auto", borderRadius: "3px", color: c.onAccent, fontWeight: 700, textAlign: "center", textTransform: "uppercase", letterSpacing: "0.02em", overflow: "hidden" },
        // Three tiers, and only three: name is the anchor, path is context, counters are metadata.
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
        // N1: the row / sort menu becomes scrollable via an inline overflowY at long lists; give
        // it the same theme-aware scrollbar as the other scroll containers.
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
        // 0.7.0 honesty additions: created provenance tags, the fixed coverage line, the degraded
        // capability notice, the freshness stamp and the lazy-card skeleton. All are structural
        // keys, so both themes inherit the same shapes.
        createdTag: { padding: "0 4px", borderRadius: "3px", background: c.successSoft, color: c.success, whiteSpace: "nowrap", flex: "0 0 auto", fontSize: "10px", lineHeight: "14px" },
        inferredTag: { padding: "0 4px", borderRadius: "3px", background: c.warnSoft, color: c.warn, whiteSpace: "nowrap", flex: "0 0 auto", fontSize: "10px", lineHeight: "14px" },
        freshness: { color: c.textFaint, fontSize: "11px", whiteSpace: "nowrap", flex: "0 0 auto", fontVariantNumeric: "tabular-nums" },
        coverage: { padding: "3px 8px 4px", color: c.textFaint, fontSize: "11px", lineHeight: "14px", borderBottom: "1px solid " + c.borderSoft },
        // P0-③: capability notes are informational (the panel still works), not warnings.
        // Separate them from real errors / warnings by tone.
        degraded: { padding: "5px 8px", fontSize: "11px", lineHeight: "15px", color: c.info, background: c.infoSoft, borderBottom: "1px solid " + c.infoBorder },
        skeleton: { padding: "4px 10px 8px", color: c.textFaint, fontSize: "10px", lineHeight: "16px" },
        // U18: the placeholder rows now match the real row height / density (ROW_H), so a lazy
        // card that fills in does not jump the content under the pointer.
        skeletonRow: { height: ROW_H + "px", margin: "1px 0", borderRadius: c.radius.sm, background: c.hairline, opacity: 0.75, display: "flex", alignItems: "center", gap: "6px" },
        skeletonGlyph: { width: "16px", height: "16px", borderRadius: "3px", background: c.hairline, flex: "0 0 auto" },
        skeletonBar: { height: "8px", borderRadius: c.radius.sm, background: c.hairline },
        experimental: { color: c.textFaint, fontSize: "10px", whiteSpace: "nowrap", opacity: 0.8 },
        // The single active-conditions bar (#5): one removable chip per condition, scope as text.
        conditionBar: { display: "flex", alignItems: "center", gap: "4px", padding: "3px 8px 4px", borderBottom: "1px solid " + c.borderSoft, flexWrap: "wrap", rowGap: "3px" },
        conditionLabel: { color: c.textFaint, fontSize: "10px", whiteSpace: "nowrap" },
        conditionNone: { color: c.textFaint, fontSize: "10px", fontStyle: "italic" },
        conditionChip: { display: "inline-flex", alignItems: "center", gap: "2px", maxWidth: "190px", height: "18px", padding: "0 2px 0 7px", borderRadius: "999px", background: c.accentSoft, color: c.accent, fontSize: "10px", fontWeight: 600, border: "1px solid " + c.accentBorder, whiteSpace: "nowrap" },
        // Full-width explanation under the condition chips (date basis / "not in effect" fix).
        conditionHint: { flexBasis: "100%", color: c.textFaint, fontSize: "10px", lineHeight: "14px" },
        // U8: a small caption that visually separates remembered filter chips from the transient
        // view toggles, so a reader can tell "筛选条件" from "视图状态" at a glance.
        viewGroupLabel: { alignSelf: "center", padding: "0 3px", marginLeft: "2px", color: c.textFaint, fontSize: "10px", whiteSpace: "nowrap", borderLeft: "1px solid " + c.border, opacity: 0.85 },
        conditionRemove: { border: "none", background: "transparent", color: c.accent, cursor: "pointer", fontSize: "12px", lineHeight: 1, padding: "0 4px", fontFamily: "inherit", opacity: 0.75 },
        // The per-file operation timeline (item #10 phase 2): a right-hand drawer over the panel,
        // not a modal, so the row it came from stays visible while the reader scrolls the history.
        // N4: border-box makes the persisted width the exact rendered width (the 1px left border
        // is included), so the lower/upper clamps hold even at the panel edge.
        usesBox: { position: "absolute", top: 0, right: 0, bottom: 0, width: "min(340px, 100%)", boxSizing: "border-box", display: "flex", flexDirection: "column", background: c.bg, borderLeft: "1px solid " + c.border, boxShadow: c.shadowMenu, zIndex: 55 },
        // N4: the left-edge resize grip. A wide invisible hit strip (cursor: col-resize) with a
        // thin visible bar centred on it; both colours come from the theme palette. Kept absolute
        // inside usesBox so it never participates in the drawer's flex column layout.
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
        // An unsupported colour function makes the WHOLE declaration invalid: a focus ring written as
        // `box-shadow: 0 0 0 2px color-mix(...)` becomes NO ring at all, and the JS-side
        // `S.focusRing || fallback` in 90-widgets cannot catch it because the string is non-empty —
        // the failure happens in the CSS engine. Emit the mixed colour only where the engine supports
        // it and otherwise degrade to a solid accent. (CI caught this on a Windows runner whose Edge
        // predates `color-mix`: every focus-ring contract failed there while passing locally.)
        focusRing: supportsColorMix() ? "color-mix(in oklab, " + TOKEN.accent + " 55%, transparent)" : TOKEN.accent,
        // N3: the ghost-action hover wash (hoverOn in 90-widgets) was 12% and nearly invisible;
        // raise to 22% while staying a neutral textDim tint, below the accent selected state.
        hoverWash: "color-mix(in oklab, " + TOKEN.textDim + " 22%, transparent)",
        ghostLabel: TOKEN.textDim,
        menuHover: c.rowHover,
        checkMark: TOKEN.accent
      };
    }

    /**
     * "card": surfaces that float.
     *
     * A tinted backdrop with white cards on it and a 3px accent rail down each card's left edge.
     * The rail lives on the card's own border box, not inside the head: two earlier attempts
     * failed for the same geometric reason — the card clips at a 14px radius, and a 3px strip
     * drawn inside that corner is removed almost entirely (a border was clipped to a sliver, an
     * inset shadow was clipped the same way, and a 3px absolute strip inside the head was
     * clipped too). A left border on the card paints in the unclipped border box, so the radius
     * is applied to the right side only and the left edge stays square — the shape a rail needs.
     */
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
        // All four corners are set individually and the inherited shorthand is dropped, because
        // React warns (and skips the update) when a rerender mixes `borderRadius` with
        // `borderTopRightRadius` and friends: the shorthand would win the cascade inconsistently
        // and the card could keep the previous theme's radius after a switch.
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
        // U18 fix: the compact base derives skeletonRow from ROW_H (22px), but this theme's
        // real rows are 28px, so lazy fill-ins jumped 6px under the pointer. The placeholder
        // must copy the row height it is standing in for; one source: this theme's own row.
        skeletonRow: Object.assign({}, base.skeletonRow, { height: "28px" }),
        moreRow: Object.assign({}, base.moreRow, { height: "30px" }),
        empty: Object.assign({}, base.empty, { padding: "40px 16px" })
      });
    }

    var STYLE_THEMES = {
      compact: compactStyles,
      card: cardStyles
    };

    /** Order shown in the picker; the first entry is the fallback and the default. */
    var THEME_ORDER = ["card", "compact"];

    var currentTheme = "card";
    var S = cardStyles();
    var styleListeners = new Set();

    function styleTheme() {
      return currentTheme;
    }

    /**
     * Rebuild the active table in place after the host switched light/dark.
     *
     * The theme id did not change — only the scheme did — so `setStyleTheme` would early-return.
     * The palette itself is live CSS (`var(--dsw-alias-…)`) so colours already follow; what this
     * refreshes is everything derived from `readDarkScheme()` (there is nothing scheme-specific
     * left in the tables, but rebuilding is what tells subscribers to repaint).
     */
    function refreshStyles() {
      if (S === null) return;
      prefersDark = readDarkScheme();
      ACCENT = accentFor(prefersDark);
      S = STYLE_THEMES[currentTheme]();
      styleListeners.forEach(function (fn) {
        try { fn(S); } catch (error) { /* a subscriber must not break a theme switch */ }
      });
    }

    function setStyleTheme(id) {
      var next = Object.prototype.hasOwnProperty.call(STYLE_THEMES, id) ? id : "card";
      if (next === currentTheme && S !== null) return;
      currentTheme = next;
      S = STYLE_THEMES[next]();
      // Handlers write hover/focus to element.style, which React never reconciles: without
      // this, a control the pointer had touched keeps the previous theme's fill.
      if (typeof clearHoverArtifacts === "function") clearHoverArtifacts();
      styleListeners.forEach(function (fn) {
        try { fn(S); } catch (error) { /* a subscriber must not break a theme switch */ }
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
    /** One sort axis: key plus direction. */
    function defaultDir(key) {
      return key === "type" || key === "path" || key === "exists" ? "asc" : "desc";
    }

    /**
     * The three section-level decisions, isolated so they can be tested without React.
     *
     * `rowsOf` used to inline all three inside a hook-heavy component, which put the roving
     * index arithmetic — the part that actually broke twice — out of reach of any test.
     */

    /** Section prefixes used by SessionCard: used / created / created-split / modified-split. */
    var SECTION_PREFIXES = ["u", "c", "cs", "ms"];

    /**
     * Which sort spec drives a section. The split views (`cs` / `ms`) share the created
     * sort because they are the two halves of the same "Created / Modified" column.
     */
    function sortSpecOf(prefix, usedSort, createdSort, modifiedSort) {
      if (prefix === "u") return usedSort;
      if (prefix === "ms") return modifiedSort;
      return createdSort;
    }

    /** Which timestamp a section's rows show (see rowTime). */
    function rowModeOf(prefix) {
      if (prefix === "u") return "used";
      if (prefix === "ms") return "modified";
      return "created";
    }

    /**
     * Whether a section's rows take part in the card's roving tab order.
     *
     * Both conditions matter and both have caused bugs: a collapsed section builds no DOM,
     * and the merged view computes the split arrays without rendering them. Counting either
     * kind would offset every index past the last focusable row.
     */
    function rowsReachable(open, rendered) {
      return open !== false && rendered !== false;
    }

    /** Rows a section shows: its own page limit, or the default. */
    function rowLimitOf(prefix, limits, defaultLimit) {
      var value = limits === null || limits === undefined ? 0 : Number(limits[prefix]);
      return value > 0 ? value : defaultLimit;
    }

    /**
     * The next active index for ArrowUp/ArrowDown inside one card.
     * Clamped, not wrapped: stepping past the end should stay put rather than jump to the
     * other end, which is what a list of rows means.
     */
    function clampRowIndex(from, delta, total) {
      if (total <= 0) return 0;
      return Math.min(total - 1, Math.max(0, from + delta));
    }

    /**
     * The filter condition set: one immutable value that every layer passes around whole.
     *
     * Two rounds of the same bug came from wiring this by hand. First the extension term was added
     * to the frame's copy of the predicate but not the card's, so a chosen extension narrowed the
     * counts while the rows stayed put. Then, even after the predicate was shared, each caller still
     * assembled `{ deletedOnly, typeSet, extFilter, query }` itself — so the next added term would
     * again have to be threaded through every call site by hand, and any site that forgot it would
     * silently filter differently from the others.
     *
     * A condition set removes that step: callers build it once (in the frame) and hand the whole
     * object down, and `rowPasses` reads only from it. Adding a term means changing this file, not
     * every caller — and `filterSignature` lets the UI detect a change without comparing fields.
     */
    function filterConditions(input) {
      var source = input || {};
      var query = String(source.query === null || source.query === undefined ? "" : source.query);
      var typeSet = source.typeSet === null || source.typeSet === undefined ? null : source.typeSet;
      // `{ [family]: { [ext]: true } }`; an absent family means "no extension ticked in it".
      // This replaced a single `extFilter` string when the second level became multi-select.
      var extSet = source.extSet === null || source.extSet === undefined ? null : source.extSet;
      return Object.freeze({
        query: query,
        typeSet: typeSet,
        extSet: extSet,
        deletedOnly: source.deletedOnly === true,
        inferredOnly: source.inferredOnly === true,
        // "Favourites only" needs the reader's own list, so the condition set carries it: the
        // predicate then reads everything from one object like every other term (#13).
        favouriteOnly: source.favouriteOnly === true,
        favourites: Object.freeze(favouriteList(source.favourites))
      });
    }

    /** True when nothing in the condition set narrows the list. */
    function filterIsActive(conditions) {
      if (conditions === null || conditions === undefined) return false;
      return conditions.query !== ""
        || conditions.deletedOnly === true
        || conditions.inferredOnly === true
        || conditions.favouriteOnly === true
        || (conditions.typeSet !== null && conditions.typeSet !== undefined && Object.keys(conditions.typeSet).length > 0)
        || (conditions.extSet !== null && conditions.extSet !== undefined && Object.keys(conditions.extSet).length > 0);
    }

    /**
     * A stable string for one condition set.
     *
     * Memoised cards need to know whether the conditions changed. Comparing the object identity is
     * not enough (a new object is built every render) and comparing fields by hand is exactly the
     * maintenance this refactor is removing, so the comparison is derived here too.
     */
    function filterSignature(conditions) {
      if (conditions === null || conditions === undefined) return "";
      var families = conditions.typeSet === null || conditions.typeSet === undefined
        ? []
        : Object.keys(conditions.typeSet).filter(function (name) { return conditions.typeSet[name] === true; }).sort();
      // Extensions are flattened to `family/ext` strings and sorted, so two different insertion
      // orders produce the same signature (a tick order difference must not invalidate the memo).
      var extensions = [];
      var extSet = conditions.extSet || {};
      var owners = Object.keys(extSet).sort();
      for (var i = 0; i < owners.length; i += 1) {
        var bucket = extSet[owners[i]] || {};
        var keys = Object.keys(bucket).filter(function (name) { return bucket[name] === true; }).sort();
        for (var k = 0; k < keys.length; k += 1) extensions.push(owners[i] + "/" + keys[k]);
      }
      return JSON.stringify([conditions.query, families, extensions, conditions.deletedOnly, conditions.inferredOnly === true, conditions.favouriteOnly === true]);
    }

    /**
     * The derived view state (O06's feasible core).
     *
     * The review's complaint is not "there are many useState calls" — it is that the *legal
     * combinations* of them were maintained by hand, and the panel's worst defects came from a
     * combination nobody had thought about: a theme switch leaving a card collapsed in a way the
     * new layout cannot render, "only deleted" armed while the type filter excluded everything,
     * a paused poll whose reason contradicted the toolbar label. Those are not component bugs;
     * they are the same bug — several independent booleans each deciding a piece of one answer.
     *
     * `deriveViewState()` answers the questions the render tree actually asks, from one input
     * object, in one place:
     *   - is the filter bar mounted at all, and is the extension row visible?
     *   - which pause reason applies (and in which precedence)?
     *   - is the list in a "narrowed" state, and does the empty state have to explain it?
     *   - is a card open by default (current-session view) or by remembered state?
     *
     * It is a pure function so the combinations can be enumerated in tests, which is the only
     * way "every legal combination renders" becomes checkable instead of remembered.
     */
    function deriveViewState(input) {
      var source = input || {};
      var scope = source.scope === "all" ? "all" : "current";
      var separate = source.separate === true;
      var autoRefresh = source.autoRefresh !== false;
      var previewOpen = source.previewOpen === true;
      var hidden = source.hidden === true;
      // Two different counts, and conflating them was a real defect while this was inline:
      // `familyCount` is how many families the DATA has (does the filter bar make sense at all),
      // `selectedFamilyCount` is how many the READER ticked (does the extension row have something
      // to say). Using the first for the second showed the extension row on a fresh panel.
      var familyCount = Number(source.familyCount) || 0;
      var selectedFamilyCount = Number(source.selectedFamilyCount) || 0;
      var filterActive = source.filterActive === true;
      var extSelectionCount = Number(source.extSelectionCount) || 0;

      var theme = typeof source.theme === "string" && source.theme !== "" ? source.theme : "card";

      // Precedence matters and is user-visible: the toolbar label must name the reason that is
      // actually in effect. Manual off wins over everything (the user turned it off), then an open
      // quick look, then the all-sessions view, then a hidden panel.
      var pauseReason = "";
      if (autoRefresh !== true) pauseReason = "manual";
      else if (previewOpen === true) pauseReason = "preview";
      else if (scope !== "current") pauseReason = "all";
      else if (hidden === true) pauseReason = "hidden";

      // The filter bar stays mounted whenever there is more than one family to choose between, or
      // when the all-sessions view is split into cards (where the bar is the only way to narrow).
      //
      // O-01: it also stays mounted when something is ALREADY narrowing the list. A single-family
      // ledger used to hide the bar outright, and the bar is where the view toggles (favourites /
      // deleted / inferred) and the "+ 添加类型" entry live — so on such a ledger those controls
      // were unreachable, and an armed (or remembered) condition had nowhere to show itself. The
      // default look of a clean single-family panel is unchanged (`filterActive` is false when
      // nothing is armed), and the multi-family behaviour is untouched.
      var showFilterBar = familyCount >= 2
        || (scope === "all" && separate === true)
        || filterActive === true
        || selectedFamilyCount > 0
        || extSelectionCount > 0;
      // The extension row appears only when it can say something: a selection exists, so an active
      // condition can never become invisible. (The former "advanced mode" term is gone: browsing
      // full extension lists is now the picker overlay's job, which is not a layout state at all.)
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
        // The current-session view is one card, open by default; the all-sessions view honours the
        // remembered per-card state. Encoding it here means a scope switch cannot leave a card in a
        // state its layout cannot render.
        cardsOpenByDefault: scope === "current",
        emptyStateNeedsConditions: filterActive === true
      });
    }

    /**
     * The one predicate a file must pass to be listed.
     *
     * Callers pass the whole condition set; there are no per-term options to forget.
     */
    /**
     * Whether a file passes the type filter.
     *
     * The rows are a **union**: a ticked family admits every file of that family, a ticked
     * extension admits the files with that extension, and a file needs to match only one of them.
     * Tick "code" and "doc" and you get both, which is the only reading that makes multi-select
     * useful — an intersection would be empty the moment two families were ticked.
     *
     * No ticks at all means "no type filter", so everything passes. A family and its own
     * extensions cannot both be ticked (`typeFilterOf` enforces it), so the two levels never
     * contradict each other, and they are checked independently here.
     */
    function passesTypeFilter(file, conditions) {
      var c = conditions || {};
      var category = String(file.category || "other");
      var ext = extOf(file.name || file.path || "");
      var typeSet = c.typeSet;
      var familyWanted = typeSet !== null && typeSet !== undefined && typeSet[category] === true;
      var bucket = (c.extSet || {})[category];
      // "" is the no-extension bucket and is a real key, so this must test the key, not truthiness.
      var extWanted = bucket !== null && bucket !== undefined && bucket[ext] === true;
      var filtersTypes = (typeSet !== null && typeSet !== undefined && Object.keys(typeSet).length > 0)
        || (c.extSet !== null && c.extSet !== undefined && Object.keys(c.extSet).length > 0);
      if (filtersTypes === false) return true;
      return familyWanted === true || extWanted === true;
    }

    function rowPasses(file, conditions) {
      var c = conditions || {};
      if (c.deletedOnly === true && file.exists !== false) return false;
      // "Inferred only" is the honesty view: it leaves exactly the rows whose creation the engine
      // guessed rather than confirmed. It composes with the other terms like any other filter.
      if (c.inferredOnly === true && file.created !== "inferred") return false;
      if (c.favouriteOnly === true && isFavourite(c.favourites, file.path) === false) return false;
      if (passesTypeFilter(file, c) === false) return false;
      return matches(file, c.query);
    }

    /**
     * Whether a row is a candidate for the "only deleted" toggle: it must be gone from disk and
     * survive the search, both levels of the type filter, and every OTHER view term.
     *
     * Deliberately ignores `deletedOnly` itself. The chip that calls this is the control that
     * turns that term on and off, so letting the term narrow its own count would make the number
     * read 0 while the toggle is armed — the count would answer "how many pass the filter I just
     * applied" instead of "how many the filter would leave me".
     *
     * It does NOT ignore `inferredOnly`. This was a real defect (2026-11-25): the two view toggles
     * were asymmetric — `inferredPasses` honoured `deletedOnly` but this one ignored
     * `inferredOnly`, so with "inferred only" armed the deleted chip read 2 while clicking it
     * produced 1 row. The rule is symmetric: each chip reports the rows you get if you also arm
     * it, so each must apply the sibling term and only skip its own.
     */
    function deletedPasses(file, conditions) {
      if (file === null || file === undefined) return false;
      if (file.exists !== false) return false;
      var c = conditions || {};
      if (c.inferredOnly === true && file.created !== "inferred") return false;
      if (c.favouriteOnly === true && isFavourite(c.favourites, file.path) === false) return false;
      if (passesTypeFilter(file, c) === false) return false;
      return matches(file, c.query);
    }

    /**
     * The number on the "only deleted" chip.
     *
     * This used to be incremented for every `exists === false` row while the list beside it was
     * built through `rowPasses`, so the two disagreed the moment any other term was active: with
     * the "code" family ticked the chip still read "deleted 1", and clicking it produced an empty
     * list under "no documents". A counter and the list it describes must share one predicate, so
     * both go through the condition set — this function is the single place that decides it.
     *
     * @param sessions    the sessions in scope, each with a `files` array
     * @param conditions  the same condition set `rowPasses` takes
     */
    function countDeleted(sessions, conditions) {
      var total = 0;
      (sessions || []).forEach(function (session) {
        (session && session.files ? session.files : []).forEach(function (file) {
          if (deletedPasses(file, conditions)) total += 1;
        });
      });
      return total;
    }

    /**
     * Whether a row is an inferred one: the engine's "created" is the heuristic state, or the row
     * only has createdAt and no positive evidence (no read, no write, no present).
     *
     * The "inferred only" toggle counts what it would leave, and the list uses the same predicate,
     * so the chip and the rows cannot disagree (the same defect class as the deleted chip).
     */
    function inferredPasses(file, conditions) {
      if (file === null || file === undefined) return false;
      if (file.created !== "inferred") return false;
      var c = conditions || {};
      if (c.deletedOnly === true && file.exists !== false) return false;
      if (c.favouriteOnly === true && isFavourite(c.favourites, file.path) === false) return false;
      if (passesTypeFilter(file, c) === false) return false;
      return matches(file, c.query);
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
    /**
     * The type filter, as one value covering both levels.
     *
     * Shape: `{ families: { [family]: true }, exts: { [family]: { [ext]: true } } }`.
     *
     * Three rules have to hold at all times, and putting them in one constructor is what makes
     * them impossible to forget (the two-level filter has already shipped twice with a state
     * split across `useState` calls, leaving an invisible filter narrowing the list):
     *
     * 1. **A family and its own extensions are mutually exclusive.** Ticking `code` clears every
     *    extension filed under `code`; ticking `code/java` un-ticks the `code` family. The two
     *    levels mean different things — "all of it" and "part of it" — so holding both at once
     *    would be a filter that can never be explained to the reader. Other families are
     *    untouched: the exclusivity is per family, not global, which is what lets
     *    `code/java` and `config/yml` be ticked together.
     * 2. **Extensions are not nested under a selected family.** `exts` only ever has entries for
     *    families that are *not* selected, so the second row can show a family's extensions
     *    exactly when that family is a candidate for being narrowed.
     * 3. **An extension belongs to a real family.** `""` is a legal extension value (files with
     *    no extension at all) and is kept as itself, not treated as "nothing chosen".
     *
     * The rows are a union, not an intersection: any ticked family or extension lets a file in.
     */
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
          // Rule 1: a selected family owns no extensions, so nothing can be filed under it.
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

    /**
     * Tick or untick one family.
     *
     * Selecting a family is what "I want all of this kind" means, so it supersedes any extension
     * already ticked inside it (rule 1). Un-ticking leaves the family with no extensions either:
     * clearing a selection must not silently promote the narrower one back.
     */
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

    /**
     * Tick or untick one extension inside one family.
     *
     * Ticking `code/java` un-ticks the `code` family (rule 1, the mirror of the previous
     * function) and leaves every other family alone, so `code/java` + `config/yml` can coexist.
     * `ext === ""` is the no-extension bucket and is a real choice, not a clear.
     */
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

    /** Remove one tick, whichever level it was on. Drives the × on the "selected" row. */
    function withoutType(state, family, ext) {
      if (ext === null || ext === undefined) return withFamilyToggled(state, family);
      return withExtensionToggled(state, family, ext);
    }

    /** The selected family names, sorted, so a stable key can be derived from them. */
    function familiesOf(state) {
      if (state === null || state === undefined) return [];
      return Object.keys(state.families || {}).filter(function (name) {
        return state.families[name] === true;
      }).sort();
    }

    /**
     * Every ticked extension as `[{ family, ext }]`, families then extensions sorted.
     *
     * `ext` may be "" (the no-extension bucket), which is why the array form is used instead of
     * a joined string: an empty string must survive as itself.
     */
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
    /**
     * Extensions inside one family, counted from the live data.
     *
     * This is the second filter level, and it is deliberately derived rather than declared: a
     * language table would be biased toward whatever the current project uses (one real ledger
     * was 44% `.java`, so a fixed "Code" chip filtered nothing), while a derived census is
     * correct for every project and needs no maintenance when a new extension appears.
     *
     * @param files  the files to census
     * @param family the family to restrict to, or null for every family
     * @returns `[{ ext, count }]`, most frequent first; `ext` is "" for extension-less files
     */
    function extensionCensus(files, family) {
      var counts = {};
      (files || []).forEach(function (file) {
        if (family !== null && family !== undefined && String(file.category || "other") !== family) return;
        var ext = extOf(file.name || file.path || "");
        counts[ext] = (counts[ext] || 0) + 1;
      });
      return Object.keys(counts).map(function (ext) {
        return { ext: ext, count: counts[ext] };
      }).sort(function (left, right) {
        // Most frequent first; ties alphabetical so the order is stable between renders.
        return right.count - left.count || left.ext.localeCompare(right.ext);
      });
    }

    /**
     * How many extension chips to show before folding the rest into a counter.
     * Kept small because this is a second row under an already busy first one.
     */
    var EXT_CHIP_MAX = 8;

    /**
     * Split a census into the chips to show and the remainder, folded behind one counter.
     *
     * This exists because the extension row is inline: a polyglot ledger is 43 extensions, and at
     * 325px wide they wrapped into 13 rows and took 332px — 44% of the panel, leaving the list
     * almost invisible. The row has to have a ceiling that does not depend on how many extensions
     * the project happens to use.
     *
     * `rest` is returned alongside the totals so "N more" can expand in place and show the folded
     * chips, rather than only reporting a number.
     */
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

    /**
     * A row that counts as "activity": the engine records a file the moment it sees a read
     * or a write, but a file can also arrive with only a timestamp and no counters. A card
     * with none of these must not claim a slot in the merged view.
     */
    function isActiveRow(file) {
      if (file === null || file === undefined) return false;
      return (file.reads || 0) > 0 || Boolean(file.firstUsedAt) || Boolean(file.createdAt) || (file.writes || 0) > 0;
    }

    /** Whether any file of a session survives the active filters and counts as activity. */
    function hasActiveRow(files, passes) {
      var list = files || [];
      for (var i = 0; i < list.length; i += 1) {
        if (typeof passes === "function" && !passes(list[i])) continue;
        if (isActiveRow(list[i])) return true;
      }
      return false;
    }

    /**
     * The page size after "show more": one more page, seeded from the default when the
     * section has never been widened. Kept pure so the arithmetic is not buried in a setState.
     */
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

    /**
     * One parsed query: free terms, field-scoped groups, and negations.
     *
     * The v0.8.0 search grammar is deliberately small and predictable:
     *   - free words are ANDed and search the whole row (as before);
     *   - `ext:java` / `type:code` / `session:<id-or-title-fragment>` scope one field, and multiple
     *     values inside one field are a **union** (listing `ext:md ext:txt` means either);
     *   - a leading `-` negates a free word or a field term (`-ext:md`, `-vendor`);
     *   - anything with an unrecognised prefix stays a free word, so `C:\\work` is still searchable.
     *
     * Parsing is memoised on the query string because `matches()` runs for every row, several
     * times per render (filtering, counting, the type census). Re-parsing 900 rows per render
     * would turn a syntax feature into a hot-path cost.
     */
    var QUERY_CACHE = { query: null, plan: null };

    /** The date-range fields, kept as a table so a new one cannot be added to the parser only. */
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
          // A date field keeps its raw form: it is parsed per file, not string-compared, and
          // lowercasing it would be harmless but obscures the intent.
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

    /** Positive free-text terms, used for highlighting (field/scoped tokens are not highlighted). */
    function termsOf(query) {
      return queryPlan(query).free.slice();
    }

    /**
     * Parse one date token: `2026-11-20`, `11-20` (this year), `2026-11` (whole month) or
     * `2026` (whole year). Returns { from, to } in ms, or null when the token is not a date.
     *
     * Deliberately hand-rolled and dependency-free: the grammar is a filter aid, not a date
     * parser, and `new Date("11-20")` would silently mean 2001-11-20 in V8. A malformed token
     * returns null and the caller treats it as "no constraint" rather than matching nothing —
     * a typo in a filter should not look like "there are no files".
     */
    function parseDateToken(raw) {
      var text = String(raw === null || raw === undefined ? "" : raw).trim();
      if (text === "") return null;
      var year = new Date().getFullYear();
      // A `Date` silently rolls an out-of-range component over (month 13 becomes January of the
      // next year), so every component is range-checked AND the constructed date is read back:
      // "2026-13-40" must be a typo, not a window in 2027.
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

    /**
     * The file's own most recent activity, for `before:` / `after:`.
     *
     * Uses the latest of the three stamps the row carries: a date filter that only looked at
     * `lastUsedAt` would hide a file created yesterday but not read since.
     */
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

    /** Whether a date term holds. A file with no stamps at all fails a date filter honestly. */
    function dateTermMatches(file, term) {
      var window = parseDateToken(term.value);
      if (window === null) return true;
      var stamp = activityStamp(file);
      if (stamp === null) return false;
      if (term.field === "before") return stamp <= window.to;
      return stamp >= window.from;
    }

    /**
     * Every `before:` / `after:` token in one query, valid or not.
     *
     * `matches()` deliberately keeps an unparseable date as "no constraint" (a typo must not look
     * like an empty ledger). That is honest to the rows but silent to the reader: the condition
     * bar and the export header used to claim "筛选已生效" for a token that never filtered
     * anything. This helper is the shared source for the "未生效" warning — it reports the raw
     * token AND whether the parser understood it, so every surface says the same thing.
     *
     * @returns {Array<{field: string, value: string, negated: boolean, window: ?object}>}
     */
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

    /** Whether one field-scoped value matches; fields are the grammar's three scopes. */
    function fieldValueMatches(file, field, value) {
      if (field === "ext") return extOf(file.name || file.path || "") === value;
      if (field === "type") return String(file.category || "other").toLowerCase() === value;
      if (field === "session") {
        var id = String(file.sessionId || "").toLowerCase();
        var title = String(file.sessionTitle || "").toLowerCase();
        return id.indexOf(value) >= 0 || title.indexOf(value) >= 0;
      }
      return false;
    }

    function matches(file, query) {
      var plan = queryPlan(query);
      var free = plan.free;
      var negated = plan.negated;
      var hasFieldTerm = plan.fields.ext.length > 0 || plan.fields.type.length > 0 || plan.fields.session.length > 0
        || plan.fields.before.length > 0 || plan.fields.after.length > 0;
      if (free.length === 0 && negated.length === 0 && hasFieldTerm === false) return true;
      // `sessionId` is part of the haystack because it is the one identifier a reader can copy
      // from the session menu or from a log, and searching it previously matched nothing.
      var haystack = (
        String(file.name) + " " + String(file.rel) + " " + String(file.path) + " " +
        String(file.category) + " " + String(file.sessionTitle || "") + " " +
        String(file.sessionId || "") + " " +
        // A pasted id may carry the `session-` prefix or not, so both spellings match.
        String(file.sessionId || "").replace(/^session-/, "")
      ).toLowerCase();
      for (var index = 0; index < free.length; index += 1) {
        if (haystack.indexOf(free[index]) === -1) return false;
      }
      // Within a field the values are a union ("either extension"); across fields they are ANDed.
      var fields = ["ext", "type", "session"];
      for (var f = 0; f < fields.length; f += 1) {
        var wanted = plan.fields[fields[f]];
        if (wanted.length === 0) continue;
        var found = false;
        for (var v = 0; v < wanted.length && found === false; v += 1) {
          found = fieldValueMatches(file, fields[f], wanted[v]);
        }
        if (found === false) return false;
      }
      // Date fields: every `after:` is a lower bound and every `before:` an upper bound, so
      // several of them compose as an interval instead of a union.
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
          // "-after:2026-11" means "everything not in that window", i.e. the inverse interval.
          if (dateTermMatches(file, term) === true) return false;
          continue;
        }
        if (term.field === null) {
          if (haystack.indexOf(term.value) >= 0) return false;
        } else if (fieldValueMatches(file, term.field, term.value)) {
          return false;
        }
      }
      return true;
    }

    /**
     * Timestamp helpers for merging: null/undefined stay null instead of becoming Infinity.
     *
     * `Math.min(a || Infinity, b || Infinity)` looks defensive but produces Infinity when both
     * sides are missing, and Infinity is truthy — so it silently turned "never read" into
     * "was read". These two keep a missing stamp missing.
     */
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

    // --- favourites and notes (item #13, the part that does not need multi-select) -------
    //
    // Both are personal annotations about a path, not properties of a session: the same file read
    // in five sessions is "the same document" to the reader. They therefore live in localStorage
    // (via loadPref / savePref) keyed by absolute path, and never in the ledger — the ledger is
    // evidence from the log, while a star and a sentence are the user's own opinion.

    /** Normalise whatever was stored into a lowercase path list, dropping junk entries. */
    function favouriteList(raw) {
      var out = [];
      if (!raw) return out;
      var source = typeof raw === "string" ? [raw] : (raw.length === undefined ? [] : raw);
      for (var i = 0; i < source.length; i += 1) {
        var entry = source[i];
        if (typeof entry !== "string" || entry === "") continue;
        var key = entry.toLowerCase();
        if (out.indexOf(key) < 0) out.push(key);
      }
      return out;
    }

    function isFavourite(list, path) {
      if (typeof path !== "string" || path === "") return false;
      var key = path.toLowerCase();
      var normalized = favouriteList(list);
      for (var i = 0; i < normalized.length; i += 1) {
        if (normalized[i] === key) return true;
      }
      return false;
    }

    /**
     * Add or remove one path, returning a NEW list (the caller stores it).
     *
     * A toggle rather than separate add/remove entry points: the menu item is one entry whose
     * label depends on the current state, and two functions would let that pair drift.
     */
    function withFavourite(list, path, on) {
      if (typeof path !== "string" || path === "") return favouriteList(list);
      var key = path.toLowerCase();
      var normalized = favouriteList(list).filter(function (entry) { return entry !== key; });
      if (on === true) normalized.unshift(key);
      return normalized;
    }

    /** Notes: a plain object path -> text. Empty text deletes the entry instead of storing "". */
    function noteOf(notes, path) {
      if (!notes || typeof notes !== "object" || typeof path !== "string" || path === "") return "";
      var key = path.toLowerCase();
      var text = notes[key];
      return typeof text === "string" ? text : "";
    }

    function withNote(notes, path, text) {
      var next = {};
      var key = typeof path === "string" ? path.toLowerCase() : "";
      var source = notes && typeof notes === "object" ? notes : {};
      for (var name in source) {
        if (!Object.prototype.hasOwnProperty.call(source, name)) continue;
        if (typeof source[name] !== "string" || source[name] === "") continue;
        // Existing keys are re-normalised, not copied verbatim: a note stored under an
        // upper-case path by an older build would be unreachable through the lower-case lookup
        // in `noteOf`, and would silently come back as "no note" while still occupying the key.
        next[name.toLowerCase()] = source[name];
      }
      if (key !== "") {
        var trimmed = typeof text === "string" ? text.replace(/\s+$/, "") : "";
        if (trimmed === "") delete next[key];
        else next[key] = trimmed;
      }
      return next;
    }

    /**
     * Re-derive the row fields the host stopped sending (§4.2 payload slimming).
     *
     * 2026-12-04 measured the real ledger (83 sessions / 3 167 rows / 1 559 457 B): `name`, `rel`
     * and `sessionId` were 38.8% of the raw body and 28.5% of the gzipped one, and all three are
     * plain functions of data the row already carries or the session around it already carries:
     *
     *   name      = the last path segment
     *   rel       = the path relative to that session's cwd, when it is inside it
     *   sessionId = the enclosing session's id
     *
     * `category` is NOT derived here on purpose: it comes from a ~200-entry classifier table plus
     * a whole-filename map and a dotfile rule, and a second implementation in the client is exactly
     * the "two sources of truth for what a chip filters" defect this project keeps closing.
     *
     * Runs once per payload (inside the sessions memo), not per render, so the cost is one pass
     * over the rows that the payload no longer pays for in bytes. Fields already present are left
     * alone, which keeps the function idempotent and lets an older host keep working unchanged.
     */
    function hydrateSessions(sessions) {
      var list = Array.isArray(sessions) ? sessions : [];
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
          if (row.name === undefined || row.name === "") row.name = baseOf(path);
          if (row.rel === undefined || row.rel === null) row.rel = relOf(path, cwd);
          if (row.sessionId === undefined || row.sessionId === "") row.sessionId = sessionId;
        }
      }
      return list;
    }

    /** Final path segment — the same rule the host's `baseName` uses. */
    function baseOf(path) {
      var text = String(path || "");
      var cut = Math.max(text.lastIndexOf("\\"), text.lastIndexOf("/"));
      return cut >= 0 ? text.slice(cut + 1) : text;
    }

    /**
     * Path relative to the session working directory when it lives inside it, else absolute.
     *
     * Mirrors the host's `relativeTo` including the Windows case-insensitive prefix test, because
     * a row that reads `src\\a.md` in one view and `C:\\work\\src\\a.md` in another is the kind of
     * inconsistency the ledger must not have.
     */
    function relOf(path, cwd) {
      var text = String(path || "");
      if (cwd === "") return text;
      var prefix = cwd.charAt(cwd.length - 1) === "\\" ? cwd : cwd + "\\";
      return text.toLowerCase().indexOf(prefix.toLowerCase()) === 0 ? text.slice(prefix.length) : text;
    }

    /**
     * Is this row one the session CREATED (per the engine's three-value `created`)?
     *
     * Moved here from `100-sections.js` on 2026-12-04 so the card head, the split sections and
     * the global summary line all answer it with ONE function. They used to answer it with three:
     * the engine's `counts.created` in the summary, `isCreated` in the split view, and a plain
     * `createdAt || writes > 0` union in the merged view — so toggling a pure VIEW switch changed
     * which bucket a file appeared in (14 vs 12 on one fixture session) and the summary never
     * matched either card head.
     *
     * The three-value rule: `confirmed` / `inferred` are creations; `null` is explicitly
     * 'modified, not created'; a missing value (an older ledger) falls back to "has a creation
     * time and was never read", which is the engine's own inference.
     */
    function isCreatedRow(file) {
      if (file === null || file === undefined) return false;
      if (file.created === "confirmed" || file.created === "inferred") return true;
      if (file.created === null) return false;
      return Boolean(file.createdAt) && (file.reads || 0) === 0;
    }

    /** A written row the session did NOT create: the engine's "modified only" bucket. */
    function isModifiedRow(file) {
      return (file.writes || 0) > 0 && isCreatedRow(file) !== true;
    }

    /**
     * The merged "Created / Modified" section's membership: everything this session wrote.
     *
     * This is a UNION of created and modified, which is why the section is titled
     * `创建 / 修改` and must never be counted under the short `创建` label — reporting a union as
     * "created" is the defect this function's callers were fixed for.
     */
    function isWrittenRow(file) {
      return Boolean(file.createdAt) || (file.writes || 0) > 0;
    }

    /**
     * The per-session write breakdown the card head and the summary line both display.
     *
     * `written` is the union (the merged section's size), `created` and `modified` partition it.
     * Callers take all three from here so a view toggle cannot change any of them: 拆开 / 合并 is
     * a layout choice, not a filter.
     */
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
            // `merged: true` marks a row that stands for several sessions' use of one path. The
            // operation drawer reads it: a merged row cannot ask "this session's timeline", it has
            // to ask by path and get every session that touched the file (the #11 attribution).
            byPath.set(file.path, Object.assign({}, file, { sessionTitle: session.title || session.sessionId, sessionId: session.sessionId, merged: true }));
            return;
          }
          existing.reads = (existing.reads || 0) + (file.reads || 0);
          existing.writes = (existing.writes || 0) + (file.writes || 0);
          // A missing timestamp must stay missing. `|| Infinity` used to win the Math.min and
          // leave Infinity on the row: `fmtTime` then printed "NaN-NaN-NaN NaN:NaN", the sort
          // key became Infinity, and — because Infinity is truthy — a write-only file landed
          // in the "Used" section with reads 0 (25 such rows on this machine's data).
          existing.firstUsedAt = minStamp(existing.firstUsedAt, file.firstUsedAt);
          existing.lastUsedAt = maxStamp(existing.lastUsedAt, file.lastUsedAt);
          existing.createdAt = minStamp(existing.createdAt, file.createdAt);
          existing.updatedAt = maxStamp(existing.updatedAt, file.updatedAt);
        });
      });
      return Array.from(byPath.values());
    }

    var APP_BADGE = ["#f5a623", "#0f9ce8", "#fe315d", "#1f9d55", "#a855f7", "#ef4444"];

    /** The executable's real icon, served and cached by the host. */
    function iconUrl(exe) {
      return BASE + "/icon?path=" + encodeURIComponent(String(exe));
    }

    /**
     * The platform's association icon for an extension (tier B of FileGlyph).
     * A 404 is the normal answer for an extension Windows does not know, and the client then
     * draws its own badge instead.
     */
    function fileIconUrl(ext) {
      return BASE + "/fileicon?ext=" + encodeURIComponent(String(ext || "").toLowerCase());
    }

    /**
     * How stale a rendered payload is, in the coarsest unit that stays honest.
     *
     * The panel polls silently, so "the data has not changed" and "the refresh failed" look the
     * same; this is what turns the generated-at stamp already present in the response into a
     * visible answer. Pure so the thresholds can be asserted without a clock.
     */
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

    /** The extension of a path, lowercased, without the dot. "" when there is none. */
    function extOf(path) {
      var name = String(path || "");
      var slash = Math.max(name.lastIndexOf("/"), name.lastIndexOf("\\"));
      var base = slash >= 0 ? name.slice(slash + 1) : name;
      var dot = base.lastIndexOf(".");
      if (dot <= 0 || dot === base.length - 1) return "";
      return base.slice(dot + 1).toLowerCase();
    }

    /**
     * Extensions whose bytes are not text, even when the ledger files them under doc/sheet/slide.
     *
     * The category table groups `.md` and `.docx` together as "docs" because that is a useful
     * intent filter, but the quick-look dialog reads `/api/file` as text. Feeding it a PDF or an
     * `.xlsx` produced a wall of replacement characters (U10), so preview routing needs a finer
     * test than the category alone. `image` / `media` / `archive` / `binary` are binary wholesale.
     */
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

    /** Whether the plugin's raw-text quick look would show gibberish for this file. */
    function isBinaryPreviewFile(file) {
      if (file === null || file === undefined) return false;
      var category = String(file.category || "").toLowerCase();
      if (category === "image" || category === "media" || category === "archive" || category === "binary") return true;
      var ext = extOf(file.path || file.name || "");
      return BINARY_PREVIEW_EXTS[ext] === true;
    }

    /**
     * The host only serves rows backed by exact dispatch or program-text evidence. Keep this
     * predicate in one place so the row menu and preview guards cannot drift from
     * `ledgerPathGate()`.
     */
    function isPreviewableVia(via) {
      return via === "dispatch" || via === "code";
    }

    /**
     * The program's own icon with a colour-coded initial as the fallback: an
     * executable whose icon cannot be extracted still gets a distinguishable mark.
     */
    function AppIcon(props) {
      var label = String(props.label || "?");
      var sum = 0;
      for (var i = 0; i < label.length; i++) sum = (sum + label.charCodeAt(i)) % APP_BADGE.length;
      var badge = react.createElement("span", {
        style: {
          position: "absolute", inset: 0, borderRadius: "3px", background: APP_BADGE[sum], color: "#fff",
          fontSize: "10px", lineHeight: "16px", textAlign: "center", fontWeight: 600,
          display: props.exe ? "none" : "block"
        }
      }, label.slice(0, 1));
      if (!props.exe) return react.createElement("span", { style: S.appIcon }, badge);
      var image = react.createElement("img", {
        src: iconUrl(props.exe),
        alt: "",
        width: 16,
        height: 16,
        style: { position: "relative", width: "16px", height: "16px", objectFit: "contain", display: "block" },
        onError: function (event) {
          event.currentTarget.style.display = "none";
          var previous = event.currentTarget.previousSibling;
          if (previous !== null) previous.style.display = "block";
        }
      });
      return react.createElement("span", { style: S.appIcon }, badge, image);
    }

    /**
     * Stable dispatchers for memoised children: the real handlers are recreated on every
     * render (they close over current state), so the child gets one permanent wrapper that
     * always calls the newest handler through a ref.
     */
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

    /**
     * The search box owns its draft text and debounces the query. Keeping the draft here
     * means a keystroke re-renders one input instead of every card and row on screen.
     */
    function SearchBox(props) {
      var h = react.createElement;
      // U8: a remembered view seeds the draft from the restored query. Normally this is "".
      var draftState = react.useState(function () { return typeof props.initialValue === "string" ? props.initialValue : ""; });
      var draft = draftState[0];
      var setDraft = draftState[1];
      var timer = react.useRef(null);
      var firstReset = react.useRef(true);
      var firstSeed = react.useRef(true);
      react.useEffect(function () {
        return function () { if (timer.current !== null) clearTimeout(timer.current); };
      }, []);
      // Clear the visible draft when the query is cleared elsewhere (the active-conditions bar).
      // Without this the input would keep a term that no longer narrows the list. The very first
      // run must NOT clear it, or a restored query (U8) would vanish on mount.
      react.useEffect(function () {
        if (firstReset.current === true) { firstReset.current = false; return; }
        setDraft("");
      }, [props.resetToken]);
      // N5: a separate channel for "put this example into the box". It must NOT ride on resetToken
      // — that token clears the draft, which is why clicking a syntax example filtered the list
      // but left the input blank (U7 × U8 regression). firstSeed keeps the very first run from
      // overwriting a query restored by U8. Any pending debounce is cancelled so keystrokes typed
      // just before the click cannot land after the seed and replace it.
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

    /**
     * "updated 12s ago", kept live without re-rendering the list.
     *
     * The panel polls silently and skips the setState when `rev` is unchanged, which is what
     * makes polling cheap — but it also means a stale payload and a healthy one look identical.
     * This component owns its own timer, so only this one span re-renders every few seconds;
     * the rows and the scroll position stay untouched. The absolute stamp is in the tooltip.
     */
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
      // A table of literal keys, not string concatenation: the i18n checker can only prove that a
      // key exists when it is written literally somewhere (dynamic prefixes are a known blind spot).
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

    /**
     * Rows are the bulk of the DOM (a wide "all sessions" view is ~900 of them), so they
     * are memoised: a row only re-renders when its own file object changes. The two
     * callbacks are stable wrappers (see useHandlers) so they never invalidate the memo.
     */
    /**
     * The per-file glyph, with a three-tier fallback (A > B > C).
     *
     * A — DSH's own `FileTypeIcon` from `@deepseek-ai/dsh-client-ui-primitives`
     *     (`{ path | kind, size, className }`). Probed exactly like 20-assets.js probes its tab
     *     artwork: a try/catch around `require`, because the plugin's `require` only resolves
     *     `react` and this package is inlined into the DSH bundles at build time rather than
     *     registered as a client module. In DSH 0.2.2-rc.1 the probe therefore misses, but it
     *     costs nothing, needs no reload to start working, and would pick the host icon up
     *     automatically if a build ever registers it.
     * B — the real Windows association icon, extracted per extension by the host half
     *     (`/fileicon?ext=md`). `app.getFileIcon` is not reachable from the plugin process, so
     *     the host drives shell32's SHGetFileInfo instead. This is the tier that actually
     *     renders today: IntelliJ's Java icon, the JSON braces, Markdown's M, the image glyph.
     * C — a drawn badge: the extension's first characters on a per-type tint. It always works,
     *     sits underneath the tier-B image (so it doubles as the loading placeholder), and is
     *     what a 404 from tier B falls back to.
     *
     * The module probe is memoised: once tier A is known to be missing, nothing pays again.
     */
    var primitivesModule;
    var primitivesProbed = false;
    function dshPrimitives() {
      if (primitivesProbed === true) return primitivesModule;
      primitivesProbed = true;
      primitivesModule = null;
      var failure = "";
      try {
        var loaded = require("@deepseek-ai/dsh-client-ui-primitives");
        // Accept the icon under any name the package might use: the bundle's own call sites read
        // `FileTypeIcon`, but a future build could rename it and the others cost one OR each.
        var icon = loaded ? (loaded.FileTypeIcon || loaded.FileIcon || loaded.FileGlyph) : null;
        if (typeof icon === "function") primitivesModule = { FileTypeIcon: icon };
        else failure = loaded ? "no icon export" : "empty module";
      } catch (error) {
        failure = String((error && error.message) || error).slice(0, 200);
      }
      // One line per page load, so a real session can be diagnosed from the host log alone.
      report("primitives", failure === "" ? "tier-A: ok" : "tier-A: miss (" + failure + ")");
      return primitivesModule;
    }

    /** Tier C: the drawn badge. Two letters for long extensions so "yaml" reads as "ya". */
    function fileBadgeText(ext) {
      var value = String(ext || "").toLowerCase();
      if (value === "") return "";
      if (value.length <= 3) return value;
      return value.slice(0, 2);
    }

    function FileGlyph(props) {
      useStyles();
      var ext = String(props.ext || "").toLowerCase();
      var size = props.size || 16;
      var primitives = dshPrimitives();
      // Every hook runs before the tier branch. Returning early on tier A while useState sat
      // further down would change the hook count between renders, which React rejects.
      var state = react.useState(ext === "" ? "fallback" : "image");
      var mode = state[0];
      var setMode = state[1];
      // Tier A: the host's own icon. Nothing else is evaluated or fetched for it.
      if (primitives !== null) {
        return react.createElement(primitives.FileTypeIcon, {
          path: props.path || props.name || "",
          size: size
        });
      }
      // Tier B renders the host-extracted image; on error it hides itself and reveals tier C.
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
      // Theme-aware: the row is memoised, so without this hook a theme switch would
      // leave it frozen on the previous style table.
      useStyles();
      var file = props.file;
      var open = function () { props.onOpen(file); };
      var missing = file.exists === false;
      // Zebra striping for the "table" theme: an odd row gets the faint fill. It is applied
      // through the style table so every theme inherits the same mechanism (only "table"
      // defines a visible value; the rest map it to transparent).
      var rowStyle = props.parity === 1 ? Object.assign({}, S.row, S.rowAlt) : S.row;
      return react.createElement("div", {
        style: missing ? Object.assign({}, rowStyle, S.rowMissing) : rowStyle,
        // Roving tabindex: the card keeps ONE tabbable row (see SessionCard), so Tab enters
        // the list once instead of stopping on all ~900 rows of an expanded panel.
        tabIndex: props.active === true ? 0 : -1,
        // Rows of a collapsed section are not part of the roving order (index -1): without the
        // attribute they cannot be mistaken for a DOM position by focusRow().
        "data-row-index": props.index >= 0 ? props.index : undefined,
        // N3: the row's own hover wash is a CSS :hover rule (via injected stylesheet) — rows have
        // no inline hover handler, and the rule derives its colour from the root's theme vars.
        "data-dl-hover-row": "1",
        role: "button",
        "aria-label": file.name + (missing ? t("row.missingSuffix") : "") + t("row.ariaSuffix"),
        onFocus: function (event) {
          // P1-03: roving tabindex leaves exactly one Tab stop per card, but without a focus
          // ring the reader cannot tell WHICH of ~900 rows it stopped on (WCAG 2.4.7 / A).
          // ringOn writes the theme-derived S.focusRing to box-shadow; no colour literal here.
          ringOn(event);
          if (typeof props.onFocusIndex === "function") props.onFocusIndex(props.index);
        },
        onBlur: ringOff,
        onClick: open,
        onKeyDown: function (event) {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            // Shift+Enter is the quick look: the modal is the fallback, not the default.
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
        // U6 / U11: the row is dense by necessity in a 380px sidebar. The full path, the copy
        // action and both preview entry points go in the hover text so they are discoverable
        // without spending another pixel of row width.
        title: file.path + (missing ? t("row.missingSuffix") : "") + t("row.hoverHint") + t("row.keyboardHint")
      },
        react.createElement(FileGlyph, { ext: extOf(file.name || file.path), path: file.path, name: file.name, category: file.category, size: 16 }),
        react.createElement("span", { style: S.name, title: file.name }, highlight(file.name, props.query)),
        // "created" has three states and the reader can only trust the list if the guessed ones
        // say so. Confirmed = written in this session AND presented as a deliverable; inferred =
        // first contact was a whole-file write with no prior read (see README's data model).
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
        // The data channel (O03-A): exact tool/dispatch evidence needs no badge; a row built from
        // program-text scanning or an absolute-path guess is marked so the reader can discount it.
        file.via === "code" || file.via === "literal" ? react.createElement("span", {
          style: S.inferredTag,
          "data-via": file.via,
          title: t(file.via === "code" ? "row.viaCodeTitle" : "row.viaLiteralTitle")
        }, t(file.via === "code" ? "row.viaCode" : "row.viaLiteral")) : null,
        missing ? react.createElement("span", { style: S.tagMissing, title: t("row.missingTitle"), "data-missing": "1" }, t("row.missingTag")) : null,
        // A star and a note marker are the reader's own annotations (#13). They are props rather
        // than fields on the row because they live in localStorage, not in the ledger: the row
        // object stays a pure projection of the session log.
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
        // Size rides in the same cell as the counters instead of taking a column of its own:
        // at 380px the row is already at its width budget, and "R2/W1 \u00b7 4.2 KB" is one fact
        // about the file's footprint rather than two unrelated ones.
        react.createElement("span", { style: S.io }, t("row.read") + (file.reads || 0) + t("row.writeSlash") + (file.writes || 0) + rowSize(file)),
        react.createElement("span", { style: S.times }, rowTime(file, props.mode)),
        // P0-④: one visible, mouse-discoverable entry to the row menu. tabIndex=-1 keeps the
        // card's single roving Tab stop intact; Shift+F10 / right-click / this button all open
        // the same menu via the same props.onMenu(event, file) dispatcher.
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
        // Without these two the star / note marker would freeze on the first render: the row is
        // memoised, and marking a favourite does not change the file object at all.
        && prev.favourite === next.favourite && prev.note === next.note;
    });

    /**
     * One time per row, not two.
     *
     * A row used to print "created 11-06 16:00 · updated 11-06 16:30" no matter which
     * section it sat in. The two stamps are usually minutes apart — and in the "Used"
     * section neither is what the reader is scanning for. The section already tells you
     * which dimension matters, so the row echoes it: last-used in Used, updated in
     * Modified, created in Created. That halves the widest cell and removes the wrap
     * that pushed rows to two lines.
     */
    function rowTime(file, mode) {
      if (mode === "created") {
        return file.createdAt ? t("row.onlyCreated", { time: fmtTime(file.createdAt) }) : "";
      }
      if (mode === "modified") {
        return file.updatedAt ? t("row.onlyUpdated", { time: fmtTime(file.updatedAt) }) : "";
      }
      return t("row.onlyUsed", { time: fmtTime(file.lastUsedAt || file.updatedAt) });
    }

    /**
     * The size suffix for a row, or "" when there is nothing honest to show.
     *
     * A deleted file has no size on disk, and printing the last known one would invite the
     * reader to trust a number about a file that no longer exists. The separator is the same
     * middot the time cells use, so the two metadata cells read as one family.
     */
    function rowSize(file, enabled) {
      if (enabled === false) return "";
      var bytes = file.bytes;
      if (typeof bytes !== "number" || !isFinite(bytes) || bytes < 0) return "";
      var text = fmtBytes(bytes);
      return text === "" ? "" : t("ui.sep") + text;
    }

    /**
     * Keyboard focus ring and ghost-action hover.
     *
     * These are imperative because inline styles have no `:focus-visible` / `:hover`, so the
     * handler writes the property directly. Two consequences had to be handled:
     *
     * 1. the colors must come from the active style table, not from a literal — a hardcoded
     *    `rgba(118,118,126,0.98)` on hoverOff painted dark grey text on a dark theme, so the
     *    label vanished as soon as the pointer left it;
     * 2. whatever a handler writes outlives a theme switch, because React only reconciles
     *    props it knows about. `collectNode` remembers those nodes and `clearHoverArtifacts`
     *    drops the overrides when the theme changes.
     */
    var HOVER_NODES = new Set();
    function track(node) {
      if (node !== null && node !== undefined) HOVER_NODES.add(node);
      return node;
    }
    function ringOn(event) {
      var node = track(event.currentTarget);
      node.style.boxShadow = "0 0 0 2px " + (S.focusRing || "rgba(79,124,247,0.55)");
    }
    // T9-F2: transient menu items are unmounted when their popup closes; tracking them in
    // HOVER_NODES would keep detached nodes alive until the next theme switch. Draw the same
    // focus ring but never register the node — the ring is cleared by the item's own onBlur.
    function ringOnEphemeral(event) {
      var node = event.currentTarget;
      node.style.boxShadow = "0 0 0 2px " + (S.focusRing || "rgba(79,124,247,0.55)");
    }
    function ringOff(event) {
      event.currentTarget.style.boxShadow = "";
    }
    /**
     * Hover for the ghost actions only: the chip pills carry their own tint, and a
     * hover wash on top of it would read as a second, unrelated state.
     */
    function hoverOn(event) {
      var node = track(event.currentTarget);
      node.style.background = S.hoverWash || "rgba(128,128,128,0.14)";
      node.style.color = "inherit";
    }
    function hoverOff(event) {
      var node = event.currentTarget;
      node.style.background = "transparent";
      // Restore the label to the theme's own dim color instead of a literal grey.
      node.style.color = S.ghostLabel || "inherit";
    }
    /** Drop every imperatively written override so a new theme starts clean. */
    function clearHoverArtifacts() {
      HOVER_NODES.forEach(function (node) {
        try {
          node.style.boxShadow = "";
          node.style.background = "";
          node.style.color = "";
        } catch (error) {
          /* a detached node is already gone */
        }
      });
      HOVER_NODES.clear();
    }
    /** Enter/Space activate anything that only looks like a button. */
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
          // U9: direction is a real control, not a hidden side effect of clicking the current
          // item again. It names the CURRENT direction so the next click's effect is predictable.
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
        // U5: the two section predicates overlap by design. A note under the head says so where
        // the duplicate row is seen — the predicates and the two-section layout stay untouched.
        props.hint ? h("div", { style: S.sectionHint, "data-section-hint": "1" }, props.hint) : null,
        props.open ? props.rows : null
      );
    }

    /** How many rows one section shows before it offers "显示更多". */
    var ROW_PAGE = 100;

    /**
     * One session. Memoised on purpose: typing in the search box or opening another card
     * must not re-render every row of every card. All callbacks are stable dispatchers.
     */
    var SessionCard = react.memo(function SessionCard(props) {
      var h = react.createElement;
      // Subscribe to the style theme so a memoised card re-renders when S is swapped.
      // The hook also returns the current S; the component reads it through the local
      // binding below instead of the module global, so the memo gate cannot freeze an
      // old theme in place.
      useStyles();
      var session = props.session;
      var files = session.files || [];
      // Every hook runs before the early return: a card that starts out empty and later
      // matches must not change the hook order.
      var limitState = useMemoryState(props.stateKey, "card.limits:" + props.scope + ":" + props.sessionId, function () { return {}; });
      var limits = limitState[0];
      var setLimits = limitState[1];
      // Roving tabindex for the rows of THIS card: exactly one row is Tab-reachable, and
      // ArrowUp/Down/Home/End move between rows. Without it, an expanded "all sessions" view
      // puts ~900 tab stops between the search box and the next control.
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
      // A filter that shrinks the list can leave the active index past the end; put it back
      // to the first row after the render that shrank it.
      react.useEffect(function () {
        var box = cardRef.current;
        if (box === null || box === undefined || activeRow === null) return;
        var total = box.querySelectorAll("[data-row-index]").length;
        if (activeRow >= total) setActiveRow(null);
      });
      // The predicate lives in 80-core now, so the card head, the split sections AND the global
      // summary line cannot answer "did this session create it" differently (see isCreatedRow).
      var isCreated = isCreatedRow;
      // The same condition object the frame used for its counts, so the rows and the numbers
      // cannot disagree.
      var matchesQuery = function (file) {
        return rowPasses(file, props.conditions);
      };
      // Highlighting reads the query from that same object rather than from a second prop.
      // The two-channel version is what broke: `props.query` was never passed, so search hid rows
      // without ever wrapping a match, and no pure-function test could see it. One object means one
      // place for the term to live, which is the reason `filterConditions` exists at all.
      var highlightQuery = function () {
        return props.conditions ? props.conditions.query : "";
      };
      // "Used" means a read happened. `|| file.firstUsedAt` looked equivalent and was not:
      // a merged row whose stamp had gone bad (Infinity) put a write-only file into this list.
      var usedAll = files.filter(function (file) { return (file.reads || 0) > 0; });
      // Merged view: everything written, created or not. Split view: the engine's
      // own distinction — files this session created vs files it only modified.
      var createdAll = files.filter(isWrittenRow);
      var createdOnly = files.filter(isCreatedRow);
      var modifiedOnly = files.filter(isModifiedRow);

      // Filtering is cheap and the head needs the counts; sorting and building hundreds
      // of row elements is not, so that only happens for a card that is actually open.
      var used = usedAll.filter(matchesQuery);
      var created = createdAll.filter(matchesQuery);
      var createdSplit = createdOnly.filter(matchesQuery);
      var modifiedSplit = modifiedOnly.filter(matchesQuery);
      if (used.length === 0 && created.length === 0) return null;
      var split = props.splitWrites === true;
      var showBody = props.open === true && props.near !== false;

      // Sections show ROW_PAGE rows at a time; the rest are one click away instead of
      // being dropped silently (the old code cut every section at 400 with no hint).
      var showMore = function (prefix) {
        setLimits(function (previous) {
          var next = Object.assign({}, previous);
          next[prefix] = nextRowLimit(previous[prefix], ROW_PAGE);
          return next;
        });
      };

      var rowsOf = function (prefix, list, open, rendered) {
        // The three decisions live in 80-core so they are testable without React: whether a
        // section joins the roving order, which sort drives it, and which timestamp its rows
        // show. Both reachability conditions have caused real bugs (collapsed sections build
        // no DOM; the merged view computes split arrays without rendering them).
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
            // Alternate-row tint for the "table" theme; the row is memoised, so this has to
            // be a prop rather than a CSS class (there is no stylesheet to hang one on).
            parity: ordinal % 2,
            active: reachable === true && index === (activeRow === null ? 0 : activeRow),
            query: highlightQuery(),
            onOpen: props.onOpen,
            onQuick: props.onQuick,
            onMenu: props.onMenu,
            onFocusIndex: setActiveRow,
            onMove: moveRow,
            onEdge: edgeRow,
            // The reader's own annotations (#13). They come from props, not from the row object:
            // they live in localStorage, so the row stays a pure projection of the session log.
            favourite: isFavourite(props.favourites, file.path),
            note: noteOf(props.notes, file.path)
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
        // Focus (keyboard or click) mounts the card, so Tab never lands on a blank body.
        onFocusCapture: function () { props.onMount(); }
      },
        react.createElement("div", (function () {
          // The head is a control: clicking it collapses or expands the card.
          var head = {
            style: S.cardHead,
            // N3: card head hover feedback via injected CSS :hover rule (theme-derived wash).
            "data-dl-hover-card": "1",
            onContextMenu: function (event) {
              // Right-click on the header is the session menu; the rows keep their own.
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
          // O-07: the keyboard spelling of this header's right-click menu. The menu model is
          // positioned from a clientX/clientY pair and needs the head as `currentTarget` (it is
          // also the focus-return target), so the synthetic event carries the head's own rect —
          // no extra state, no second code path. Enter/Space keep collapsing the card exactly as
          // before; only the two dedicated menu keys branch off.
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
          // The accent rail is a real element, not a border or an inset shadow: both of those
          // were clipped by the card's 14px radius plus overflow:hidden and never appeared.
          S.cardRail ? react.createElement("span", { style: S.cardRail, "aria-hidden": "true" }) : null,
          react.createElement("span", { style: S.cardTitle, title: session.title },
            (props.open ? "▾ " : "▸ ") + (session.title || session.sessionId)),
          // The card head reports the SAME numbers in both modes: 拆开 / 合并 is a layout choice,
          // not a filter. It used to print the union ("createdAt || writes > 0") under the short
          // "created" label when merged, so toggling the switch moved files between buckets and the
          // head disagreed with both the split view and the global summary (2026-12-04 user report).
          // Now the head always shows the true creation/modification split, and the merged section
          // below carries the honest "创建 / 修改" title for the union it renders.
          react.createElement("span", { style: S.cardMeta },
            t("section.usedShort") + used.length +
            t("section.createdShort") + createdOnly.length +
            (modifiedOnly.length > 0 ? t("section.modifiedShort") + modifiedOnly.length : "") +
            // Both predicates are inclusive: a read-then-write file appears in both "used" and
            // "created/modified", so the two counts do not add up to the number of distinct rows.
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
              // The union, honestly titled: this section renders created OR modified rows, so its
              // count must not be labelled (or counted as) "created". The card head carries the
              // true split; this title describes what is actually in the list.
              title: t("section.createdModified"), count: created.length, open: props.createdOpen, rows: createdRows,
              hint: t("section.crossHint"),
              sortLabel: props.createdLabel, dir: props.createdSort.dir,
              onToggle: function () { props.onToggleSection(props.sessionId + ":created"); },
              onSort: function (event) { props.onSortMenu(event, "created"); },
              onToggleDir: function () { props.onToggleDir("created"); },
              extra: splitChip
            }) : null)
        ) : (props.open === true ? react.createElement("div", { style: S.skeleton, "data-skeleton": "1", "aria-hidden": "true" },
          // U18: each placeholder row is now ROW_H tall with a glyph + two text bars, matching a
          // real row's height and density so filling in does not shift the content under the
          // pointer. A read-only "… N 行" hint still tells the reader what is coming.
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
      // Every prop that changes what this card *does* has to be compared, not only the ones that
      // change what it looks like. `onToggleCard` was missing once: React reuses the element by
      // `key`, so a card could keep an old handler while the comparator saw "no change" and
      // skipped the update. `index` is compared because `onMount` closes over it (comparing the
      // closure itself would defeat memoisation for every card).
      return prev.session === next.session
        && prev.sessionId === next.sessionId
        && prev.index === next.index
        && prev.onToggleCard === next.onToggleCard
        // The frame memoises the condition set, so identity is the right comparison here.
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
        // The annotations (#13) change what a row shows without changing the session object, so
        // leaving them out of the comparator would freeze the star on the first render.
        && prev.favourites === next.favourites
        && prev.notes === next.notes;
    });

    /** One popup for both the row context menu and the sort picker. */
    function Menu(props) {
      var h = react.createElement;
      var boxRef = react.useRef(null);
      var open = props.menu !== null;
      // Hooks must run every render, so the effect guards on `open` instead of the
      // component returning early. Focus moves into the popup and back to the trigger.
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
            try { trigger.focus(); } catch (error) { /* the row may be gone after a refresh */ }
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
        // A labelOnly row is still a real explanation the reader can see; pass through the
        // diagnostics a menu model attached to it so a headless check can tell the disabled
        // "preview unavailable" explanation apart from a genuine menuitem.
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
          // O-05: ArrowDown moves DOM focus between these items, but without a focus style a
          // keyboard reader was pressing Enter blind (WCAG 2.4.7). ringOnEphemeral/ringOff paint
          // the same theme-derived S.focusRing every other control uses, except they do NOT
          // register the node in HOVER_NODES: these menu items are short-lived, so tracking them
          // would grow the set for the whole session. Persistent controls above keep ringOn, whose
          // registration is what the theme-switch clean-up clears. The blur reset is the same
          // imperative clear (React cannot reconcile an inline style it never wrote).
          onFocus: ringOnEphemeral,
          onBlur: ringOff,
          onClick: function (event) {
            event.stopPropagation();
            props.onPick(entry.action);
          },
          // P1-04: an item that only answers the mouse is a keyboard dead end — Shift+F10 opened
          // the menu but Enter/Space selected nothing. onActivate is the same helper the preview
          // dropdown already uses; it stops propagation so the menu container does not re-handle
          // the key. act() closes the menu and the Menu effect returns focus to the trigger.
          onKeyDown: onActivate(function () { props.onPick(entry.action); })
        },
          entry.iconLabel ? h(AppIcon, { label: entry.iconLabel, exe: entry.iconExe }) : null,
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
            // P1-04: the old handler swallowed Tab with no exit, so a keyboard reader could not
            // leave the menu except by Esc. WAI-ARIA menu pattern: Tab/Shift+Tab closes the menu;
            // the effect cleanup above hands focus back to the trigger (the row / "⋯" button).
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

    /** The panel's own box: popups are absolute inside it, so a clipping sidebar cannot cut them. */
    function panelRect(node) {
      try {
        var root = node && node.closest ? node.closest("[data-doc-ledger-root]") : null;
        if (root !== null) return root.getBoundingClientRect();
      } catch (error) {
        /* fall through to the default box */
      }
      return { left: 0, top: 0, width: 420, height: 640 };
    }

    function labelOf(keys, spec) {
      for (var i = 0; i < keys.length; i++) {
        if (keys[i].key === spec.key) return t(keys[i].label);
      }
      return spec.key;
    }

    /**
     * Bounded in-memory state for panel interactions that should survive a tab unmount.
     *
     * This is deliberately not localStorage: these values are valid for the current DSH process,
     * while a reload should start from the persisted long-term preferences. Four sessions cover
     * normal back-and-forth switching without retaining an unbounded map of card/filter objects.
     */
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

    /**
     * useState variant backed by the bounded process memory. The value effect is intentionally
     * cheap: it stores a reference, never clones the object. Session changes flush the previous
     * value under its old key before loading the new session's value.
     */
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

    /** Small, failure-tolerant preference store: sorting and view switches survive a reload. */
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
        /* private mode or a full quota: preferences are optional */
      }
    }

    /**
     * Lazy card mounting and the chunked "expand all" job (O06 slice 8).
     *
     * This is the last large cluster in FrameInner and the one with the tightest timing
     * constraints: rows are built on demand as cards approach the viewport (43 expanded cards
     * would otherwise commit ~8 000 nodes at once), and expanding all of them runs in 0 ms-timer
     * chunks because a single commit was measured at ~85 ms of blocked main thread.
     *
     * Extracted with those rules intact — including the one that looks like an oversight and is
     * not: `mountedRef` is cleared when everything collapses, because a collapsed card builds no
     * rows and the prefetch band is sized for collapsed heights.
     *
     * @param options.sessions      the sessions in scope (their ids drive the expand-all job)
     * @param options.cardOpen      the per-card open map
     * @param options.setCardOpen   setter for it
     * @param options.everyOpen     whether every card is already open (label flips to "collapse")
     * @param options.measuredOn    values that change the list geometry; a change re-measures
     */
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
      /** The in-flight "expand every card" job, so a second click can cancel it. */
      var expandJobRef = react.useRef(null);
      var pendingScrollRef = react.useRef(uiMemoryRead(stateKey, scrollKey, null));
      var restoreRafRef = react.useRef(null);
      var lastScopeRef = react.useRef(scope);
      var lastStateKeyRef = react.useRef(stateKey);
      /** True while a chunked expansion runs, so the button can offer "全部折叠" again. */
      var bulkState = react.useState(false);
      var bulkBusy = bulkState[0];
      var setBulkBusy = bulkState[1];

      /**
       * Mount the cards within one screen of the viewport, and never unmount: a body that
       * disappears would change the list height under the pointer.
       */
      var mountNear = function () {
        var list = listRef.current;
        if (list === null || list === undefined) return;
        var mounted = mountedRef.current;
        var before = mounted.size;
        var base = list.getBoundingClientRect().top - list.scrollTop;
        // At most a few new cards per pass: mounting one changes every offset below it, so filling
        // the whole window at once would be the eager render again.
        var budget = 6;
        for (var index = 0; index < list.children.length; index += 1) {
          var child = list.children[index];
          var top = child.getBoundingClientRect().top - base;
          var bottom = top + (child.offsetHeight || 0);
          if (mounted.has(index) === true) continue;
          if (bottom < list.scrollTop - 600 || top > list.scrollTop + list.clientHeight + 1000) continue;
          // Whatever is actually on screen always mounts; the budget only limits prefetch.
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

      /**
       * Mounting a card moves everything below it, so a jump (scrollbar, End, click) needs a few
       * passes to fill the viewport. Bounded: each pass mounts at most a few cards.
       */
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

      // Re-measure when the list itself changes (data, filter, a card or all cards toggled).
      // Deliberately not on every render: a sync cascade would mount the whole list again.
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

      /** Stop an in-flight expand-all job without touching React state (safe on unmount). */
      var stopExpandJob = function () {
        var job = expandJobRef.current;
        if (job === null) return false;
        job.cancelled = true;
        if (job.timer !== 0) clearTimeout(job.timer);
        expandJobRef.current = null;
        return true;
      };
      /** Stop the job and put the bulk button back to its idle label. */
      var cancelExpandJob = function () {
        if (stopExpandJob() === true) setBulkBusy(false);
      };

      /**
       * Expand every card, a few per task.
       *
       * Collapsing is cheap (rows disappear), so it stays one synchronous update. Expanding is the
       * expensive direction: forty already-mounted cards rebuild ~3 700 nodes, and committing that
       * in a single task blocks the main thread for ~85 ms — measured as two long tasks of 85 ms
       * each, 98 ms to the next painted frame. A chunked pass turns the same work into a handful of
       * short tasks, and the first chunk shows up right away.
       *
       * The scheduler is a 0 ms timer, not requestAnimationFrame: frames are throttled to ~1 Hz
       * when the window is not being composited, which would stretch the pass to seconds.
       */
      var toggleAllCards = function () {
        var expand = everyOpen !== true && bulkBusy !== true;
        cancelExpandJob();
        if (!expand) {
          var collapsed = Object.assign({}, cardOpen);
          sessions.forEach(function (session) { collapsed[session.sessionId] = false; });
          setCardOpen(collapsed);
          // A collapsed card builds no rows, so forgetting which cards were mounted is invisible —
          // and it stops the next "expand all" from rebuilding every row that was mounted while the
          // cards were still 42 px tall (the prefetch band is sized for collapsed heights).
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
          // U18: an explicit "expand all" is a known target — pre-mount those cards so their rows
          // are built with the expansion, instead of flashing skeleton until a later scroll pass.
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
    /**
     * One current-scope and one all-scope payload are enough to make tab switching feel stable.
     * Keeping only two entries is the performance boundary: ledger payloads can be hundreds of
     * kilobytes, and an unbounded per-session client cache would duplicate the host's cache in
     * the renderer. The payload object is stored by reference and never cloned.
     */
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

    /**
     * The snapshot data layer: fetching, the two view caches, the revision skip and the poll loop
     * (O06 slice 7).
     *
     * Extracted because it is the one cluster whose correctness is a set of *reasons* rather than a
     * rendering decision: only a silent poll may skip a re-render, only a changed `channelRev` may
     * replace the payload without moving `rev`, only the current scope is polled, never while a
     * preview is open. Those rules were spread across one 120-line function and four effects in
     * the component; here they sit next to the state they govern.
     *
     * @param options.sessionId        the active session (changing it resets both caches)
     * @param options.scope            "current" | "all" — which view the fetch targets
     * @param options.sessionLimit     page size for the all-sessions view (0 = server default)
     * @param options.previewRef       the modal's ref: an open dialog pauses polling
     * @param options.previewWasOpen   set by this hook when a poll was skipped, so closing the
     *                                 dialog can catch up exactly once
     * @param options.autoRef          the auto-refresh switch (read at poll time, not captured)
     */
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
      // Last revision per view: a poll that brings the same revision must not re-render the list.
      var revRef = react.useRef({
        current: initialCurrentMemory?.payload?.rev,
        all: initialAllMemory?.payload?.rev
      });
      // Fingerprint of the data-channel column only (see index.js channelRev): kept apart from
      // revRef so "a row became exact" does not look like "the whole table changed".
      var channelRevRef = react.useRef({
        current: initialCurrentMemory?.payload?.channelRev,
        all: initialAllMemory?.payload?.channelRev
      });
      // A slow response from an older refresh must never overwrite the newer one. Each target has
      // its own monotonic fence and in-flight abort handle; the session id is part of the guard
      // because a manual fetch can outlive the effect that started it.
      var requestSeqRef = react.useRef({ current: 0, all: 0 });
      var requestAbortRef = react.useRef({ current: null, all: null });
      var sessionRef = react.useRef(sessionId);
      sessionRef.current = sessionId;

      var cancelRequest = function (target) {
        var pending = requestAbortRef.current[target];
        requestAbortRef.current[target] = null;
        if (pending !== null && pending !== undefined) {
          try { pending.abort(); } catch (error) { /* already settled */ }
        }
      };

      /**
       * options.silent: keep the current payload on screen while the new one arrives. Polling must
       * always be silent — a spinner every 8 s would unmount the list (and the preview modal) and
       * throw away the scroll position.
       */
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
            // Nothing changed: keep the existing element tree untouched.
            report("data", "unchanged " + target);
            // ...except the data channel, which has its own fingerprint precisely so it does not
            // have to drag the whole table through a re-render. A via-only change replaces the
            // payload (rows are memoised per file object, so only affected cards repaint) but
            // never the rev, which stays the "did the table change" contract.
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
          // A failed background refresh keeps the last good payload; the summary line says so
          // instead of silently showing stale data.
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
        // Poll the cheap scope only, never while hidden, never while a preview is open, and not at
        // all when the user turned auto-refresh off.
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
        /** Forget the cached revision of a view, so the next fetch cannot skip as "unchanged". */
        invalidateRev: function (target) { revRef.current[target] = undefined; }
      };
    }
    /**
     * Panel overlays and personal annotations, extracted from FrameInner (O06's first slice).
     *
     * The review's P1-A: the state machine's root cause is that 35 free `useState` calls live in
     * one 2 200-line component, so every new view dimension adds a legal combination nobody
     * enumerates. The fix cannot be one big rewrite (that is the risk the review flags), so it is
     * a sequence of slices, each one moving a self-contained cluster out behind a hook with the
     * same inputs and outputs. This is the first slice: the two things that are NOT part of the
     * list's filter/scope state at all —
     *
     *   - `useAnnotations()`: favourites and notes, which live in localStorage keyed by absolute
     *     path and never touch the ledger;
     *   - `useUsesDrawer(sessionById)`: the per-file operation timeline, which owns its own fetch,
     *     its own cache-free lifecycle and its own scope toggle.
     *
     * Both are pure additions to the closure: no fragment may require another at runtime, so this
     * file only uses helpers declared earlier in the manifest (t, getJson, fmtTime, S, h).
     */

    /**
     * Favourites and notes (#13). Stored in localStorage keyed by absolute path: they are the
     * reader's own annotations about a document, not evidence from the log, so they never touch
     * the ledger or the cache — and they survive a refresh, a session switch and an upgrade.
     */
    function useAnnotations() {
      var favouritesState = react.useState(function () { return favouriteList(loadPref("favourites", [])); });
      var favourites = favouritesState[0];
      var setFavourites = favouritesState[1];
      var notesState = react.useState(function () { return loadPref("notes", {}) || {}; });
      var notes = notesState[0];
      var setNotes = notesState[1];
      react.useEffect(function () { savePref("favourites", favourites); }, [favourites]);
      react.useEffect(function () { savePref("notes", notes); }, [notes]);
      /**
       * U14: import annotations from a portable JSON text. Paths that do not match any file in
       * the current ledger are still imported (never silently dropped) but counted as `unmatched`
       * so the caller can tell the reader "these stars may be from another device / an old name".
       *
       * @param text       the annotations JSON (see annotationsFromJson)
       * @param knownPaths function(path) -> boolean, whether the path is in the current ledger
       * @returns null on bad input, else { addedFavourites, addedNotes, unmatched, invalidPaths }
       */
      var importAnnotations = function (text, knownPaths) {
        var data = annotationsFromJson(text);
        if (data === null) return null;
        var known = typeof knownPaths === "function" ? knownPaths : function () { return true; };
        var unmatched = 0;
        var nextFavourites = favourites.slice();
        data.favourites.forEach(function (path) {
          if (known(path) === false) unmatched += 1;
          nextFavourites = withFavourite(nextFavourites, path, true);
        });
        var nextNotes = {};
        Object.keys(notes).forEach(function (path) { if (notes[path] !== "") nextNotes[path] = notes[path]; });
        Object.keys(data.notes).forEach(function (path) {
          if (known(path) === false) unmatched += 1;
          nextNotes = withNote(nextNotes, path, data.notes[path]);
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
        /** Add or remove one path; the star in the row menu calls this. */
        toggleFavourite: function (path) {
          var marked = isFavourite(favourites, path) === false;
          setFavourites(withFavourite(favourites, path, marked));
          return marked;
        },
        setNote: function (path, text) { setNotes(withNote(notes, path, text)); },
        isFavourite: function (path) { return isFavourite(favourites, path); },
        noteOf: function (path) { return noteOf(notes, path); },
        /** U14: portable export / import of the reader's own annotations. */
        exportJson: function () { return annotationsToJson(favourites, notes); },
        importAnnotations: importAnnotations
      };
    }

    /**
     * Transient search-grammar help (U7). It sits with the other overlays: the panel's own
     * `useState` count is capped by a structural check, and a popup that opens over the list is
     * exactly the state this slice owns.
     */
    function useSyntaxHelp() {
      var state = react.useState(false);
      // N5: the example backfill is a second, independent signal from the "clear draft" token.
      // It lives here (not in FrameInner, which is at its 14-useState ceiling) and carries both
      // the value and a monotonically increasing token: SearchBox only reacts when the token
      // changes, so a re-render with the same value never fights the reader's typing.
      var seedState = react.useState({ token: 0, value: "" });
      return {
        open: state[0],
        toggle: function () { state[1](state[0] !== true); },
        close: function () { state[1](false); },
        seedToken: seedState[0].token,
        seedValue: seedState[0].value,
        /** Close the popup and publish one example as the next draft seed. */
        applyExample: function (text) {
          state[1](false);
          seedState[1](function (previous) { return { token: previous.token + 1, value: text }; });
        }
      };
    }

    /**
     * The in-panel note editor (U12). One transient object: the file, the draft, whether the
     * reader asked to clear an existing note, and the node focus must return to. Kept here rather
     * than in FrameInner because the panel's free `useState` count is capped at 14 by the
     * structural regression.
     */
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

    /** At most this many timeline rows are drawn; the engine can hold hundreds for one file. */
    var USES_DRAW_LIMIT = 60;

    /**
     * N4: resizable operation-history drawer. The width is a persisted preference (like the sort
     * keys) but is kept in a ref rather than state: a drag writes the width imperatively at frame
     * rate, and re-rendering the whole panel on every mousemove would stall it. React renders the
     * same `min(Npx, 100%)` string from the ref, so a poll / theme re-render never fights the drag.
     * The hard lower bound keeps the row text readable; the upper bound is the measured panel
     * width (CSS `100%` is the visual backstop for a stale value).
     */
    var USES_WIDTH_PREF = "usesWidth";
    var USES_WIDTH_DEFAULT = 340;
    var USES_WIDTH_MIN = 280;
    var USES_WIDTH_STEP = 20;
    var USES_WIDTH_MAX = 1020; // generous ceiling; the live cap is the measured panel width

    /**
     * The operation drawer (#10 phase 2): every read / write / hand-off one ledger made to a file.
     *
     * `uses[]` is the engine's per-call timeline. It was always computed and then dropped twice on
     * the way out (`slimFile` and `ledgerForDisk`), so nothing in the panel could show it;
     * `/api/file-uses` replays one session's log on demand and this hook renders the answer.
     *
     * @param sessionById  lookup used to print a session NAME instead of a bare id in the
     *                     cross-session view (the frame already has the list, so it is passed in
     *                     rather than duplicated here).
     */
    function useUsesDrawer(sessionById) {
      var usesState = react.useState(null);
      var uses = usesState[0];
      var setUses = usesState[1];

      // U15: at most this many timeline rows are drawn per page. The static "还有 N 次" used to be
      // a dead end for a file with hundreds of operations; it is now a real "显示更早" action that
      // grows this limit. Kept in the hook (not FrameInner, whose free-state count is capped).
      var drawLimitState = react.useState(USES_DRAW_LIMIT);
      var drawLimit = drawLimitState[0];
      var setDrawLimit = drawLimitState[1];

      // N4: the drawer width lives in a ref, not state — see the constants above. Initialised from
      // the persisted preference once; a bad / stale value falls back to the 340px default.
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

      /** Clamp to [min, panel width]; the panel element is the drawer's parent (root). */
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

      /**
       * Apply a width to both the ref and the live DOM. Writing `element.style.width` directly is
       * what keeps the drag smooth (no React render per mousemove); React's rendered style is the
       * same `min(Npx, 100%)` string read from the ref, so a later React render is a no-op here.
       */
      var applyUsesWidth = function (value) {
        var next = clampUsesWidth(value);
        widthRef.current = next;
        var box = boxRef.current;
        if (box !== null && box !== undefined) box.style.width = "min(" + next + "px, 100%)";
        var grip = gripRef.current;
        if (grip !== null && grip !== undefined) grip.setAttribute("aria-valuenow", String(next));
        // Keep the observable attribute in sync too: a drag writes no React render, so without
        // this the data hook would stay at the pre-drag width until the next unrelated render.
        if (box !== null && box !== undefined) box.setAttribute("data-uses-width", String(next));
        return next;
      };

      /** Persist the committed width using the same store as the other UI preferences. */
      var commitUsesWidth = function () { savePref(USES_WIDTH_PREF, widthRef.current); };

      /**
       * Begin a resize from the left-edge grip. The drawer is right-docked, so dragging LEFT
       * (clientX decreasing) widens it: next = start + (startX - clientX). Mousemove is coalesced
       * into one rAF per frame; mouseup commits the preference and detaches the listeners.
       */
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

      /** Keyboard resize: Left widens, Right narrows (same direction as the drag), ±20px. */
      var onResizeKey = function (event) {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        event.stopPropagation();
        var step = event.key === "ArrowLeft" ? USES_WIDTH_STEP : -USES_WIDTH_STEP;
        applyUsesWidth(widthRef.current + step);
        commitUsesWidth();
      };

      /** Fetch one shape of the timeline and store it; `scope` is "session" or "path". */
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

      /** U15: reveal one more page of operations without refetching. */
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

      /**
       * Open the drawer for one row.
       *
       * Scope follows the row: a row of a real session card asks for that session (the host checks
       * that the path belongs to it), while a row of the merged card stands for several sessions
       * and asks by path — which is what gives the "which sessions touched this file" attribution
       * the merged view could not show.
       */
      var openUses = function (file) {
        load(file, file.merged === true || !file.sessionId ? "path" : "session");
      };

      /**
       * Flip between "this session" and "every session that touched the file".
       *
       * The host answers both shapes from one handler, and the scope is the whole point of the
       * merged view: the row's own `sessionId` is one attribution among several, so a reader who
       * wants to know *which* sessions edited a file has to be able to widen the question.
       */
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
        // The data-channel label used to live on the scope button, where it read like the button's
        // purpose (U13). It belongs with the other file facts in this meta line.
        if (groups.length === 1) metaBits.push(viaLabel(groups[0].via || "dispatch"));
        if (totalUses > 0) metaBits.push(t("uses.count", { n: totalUses }));

        var rows = [];
        var drawn = 0;
        groups.forEach(function (group) {
          if (groups.length > 1) {
            // Attribution (item #11): in the merged view the reader's first question is *where*,
            // so each group is introduced by the session that produced it.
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
            // N2: only show facts that actually exist. A record without a turn used to render the
            // literal "第?轮" ("turn ?"), so the turn segment is now pushed only when present; if
            // neither turn nor seq exists the whole third span is omitted — time and op are still
            // in the first two columns, so no information is lost.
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

        // U15: the remainder is a real button now, not static text. Each click reveals another
        // page; the label counts what is still hidden after this page.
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
          // N4: width comes from the ref so a poll / theme re-render reproduces the exact string
          // the drag wrote imperatively; `min(..., 100%)` is the CSS upper bound.
          style: Object.assign({}, S.usesBox, { width: "min(" + widthRef.current + "px, 100%)" }),
          role: "dialog",
          "aria-modal": "false",
          "aria-label": t("uses.title") + t("ui.sep") + title,
          "data-uses-scope": uses.scope,
          "data-uses-status": uses.status,
          "data-uses-width": widthRef.current,
          onClick: function (event) { event.stopPropagation(); }
        },
          // N4: left-edge resize handle. A focusable vertical separator: pointer drag or
          // Left/Right arrow keys (±20px). The bar colours come from the theme style table.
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
              // The label names the state the button switches TO, not the data-channel badge it
              // used to print. The `data-uses-scope-toggle` hook stays for the UI regression (U13).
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
    /**
     * The type filter, its two levels, the three view toggles and their persistence (O06 slice 6).
     *
     * The optimization review's own next step after the sort/preview slices: "筛选条件" as its own
     * hook. The state and the mutations belong together — the old shape had the state in five
     * `useState` calls in the component and the mutations forty lines away, which is how the
     * "family ticked but its extension filter left behind" class of bug survived two releases
     * until `typeFilterOf` / `withFamilyToggled` made the invariant structural. Keeping the
     * invariant helpers and the state in one place means a new term cannot be wired to one and
     * forgotten by the other.
     *
     * Everything derived (families, extensions, the memoised `typeSet` / `extSet`) is returned too:
     * the panel should not re-derive the same three shapes at its own call site.
     */
    function useFilterState(sessionId) {
      var typeFilterState = react.useState(function () {
        var savedFamilies = loadPref("typeFilter", []);
        var families = {};
        if (Array.isArray(savedFamilies)) {
          savedFamilies.forEach(function (key) { if (typeof key === "string" && key !== "") families[key] = true; });
        }
        // Stored as `[{ family, ext }]`; "" survives because it is a real extension value.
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
      // Whether the extension row is showing everything. Transient on purpose: it answers "let me
      // look at the rest", not "remember this view", so it resets with the panel.
      var extExpandedState = useMemoryState(sessionId, "filter.extExpanded", false);
      var extExpanded = extExpandedState[0];
      var setExtExpanded = extExpandedState[1];

      // U8: the three view toggles are transient by default — a remembered drill-down would reopen
      // the panel already narrowed, which is the invisibility the 0.6.0 filter rework removed. But
      // "transient" used to be invisible, so a reader could not tell a changed filter from changed
      // data on the next open. Now they may opt in to remembering these views ("记住视图"): when on,
      // the last state is restored instead of silently resetting. Type/extension filters and the
      // remember flag itself stay persistent as before.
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
      // Persist the three view toggles only while the reader has asked to remember them. The
      // effect keeps the existing stable setters untouched (the chips call them functionally).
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
      // One stable object per selection, so memoised cards are not invalidated by a re-render.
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
        /** U8: whether the three view toggles are remembered across panel opens. */
        rememberViews: rememberViews,
        toggleRemember: function () {
          var next = rememberViews !== true;
          rememberState[1](next);
          savePref("rememberViews", next);
        },
        /** Tick a family on the first row. Its own extensions are dropped by withFamilyToggled. */
        pickFamily: function (key) { apply(withFamilyToggled(typeFilter, key)); },
        /** Tick an extension on the second row; other families keep their ticks. */
        pickExtension: function (family, ext) { apply(withExtensionToggled(typeFilter, family, ext)); },
        /** The × on a chip: remove exactly that one tick. */
        removeType: function (family, ext) { apply(withoutType(typeFilter, family, ext)); },
        /** Clear both levels — the same reset the "clear filters" action uses for types. */
        clearTypes: function () { apply(typeFilterOf(null, null)); },
        /** Drop one family AND every extension ticked under it. */
        clearFamily: function (family) {
          var families = {};
          familiesOf(typeFilter).forEach(function (key) { if (key !== family) families[key] = true; });
          var exts = {};
          Object.keys(typeFilter.exts || {}).forEach(function (key) {
            if (key !== family) exts[key] = Object.assign({}, typeFilter.exts[key]);
          });
          apply(typeFilterOf(families, exts));
        },
        /** Clear the three view toggles (used by "clear filters"). */
        clearViews: function () {
          deletedState[1](false);
          inferredState[1](false);
          favouriteOnlyState[1](false);
        }
      };
    }
    /**
     * Persisted view preferences: the three sort keys and the two layout switches.
     *
     * Extracted from FrameInner (O06 slice 3). These are not "derived view state" — they are the
     * reader's remembered choices, and they were five separate `useState` calls each paired with
     * its own save effect, which is exactly the "no single source" shape the optimization review
     * named. One hook keeps the defaults, the persistence and the shapes together; the panel keeps
     * reading plain values, so no render branch had to change.
     *
     * SORT_DEFAULTS is exported through the closure's scope (this fragment is evaluated before the
     * frame), so both the hook and the sort menu label helper agree on the same default directions.
     */
    var SORT_DEFAULTS = {
      used: { key: "lastUsed", dir: "desc" },
      created: { key: "createdAt", dir: "desc" },
      modified: { key: "updatedAt", dir: "desc" }
    };

    function useViewPreferences(sessionId) {
      var usedSortState = react.useState(function () { return loadPref("usedSort", SORT_DEFAULTS.used); });
      var createdSortState = react.useState(function () { return loadPref("createdSort", SORT_DEFAULTS.created); });
      var modifiedSortState = react.useState(function () { return loadPref("modifiedSort", SORT_DEFAULTS.modified); });
      /**
       * Per-session "split created / modified" state, NOT one global boolean.
       *
       * It used to be a single boolean, so the toggle was a panel-wide layout switch: clicking
       * 拆开 on one card split every card's section — and, because the button's LABEL follows the
       * flag while its section follows the per-card rows, all three buttons flipped to 合并 at once
       * while only the clicked card actually changed. Measured on the harness: three cards, one
       * click, three buttons relabelled. The reader's mental model (and the product rule) is that
       * each session is independent, so the state is keyed by session id like `cardOpen` already is.
       *
       * The stored shape migrates: an old boolean preference is applied as the DEFAULT for sessions
       * that have no entry yet, so an existing reader keeps the layout they last chose instead of
       * being reset to merged on upgrade.
       */
      var storedSplit = loadPref("splitWrites", false);
      var splitDefault = typeof storedSplit === "boolean" ? storedSplit : false;
      var splitWritesState = useMemoryState(sessionId, "view.splitWrites", function () {
        return { bySession: Object.create(null), fallback: splitDefault };
      });
      var separateState = react.useState(function () { return loadPref("separate", true) !== false; });
      // N6: the session scope is a deliberate reader choice, not derived view state. Remember it
      // unconditionally (the reader asked for "always remember"), validating the stored value so a
      // stale / hand-edited localStorage entry cannot put the panel into an unknown scope.
      var scopeState = react.useState(function () { return loadPref("scope", "current") === "all" ? "all" : "current"; });

      var usedSort = usedSortState[0];
      var createdSort = createdSortState[0];
      var modifiedSort = modifiedSortState[0];
      var splitWrites = splitWritesState[0];
      /**
       * Is THIS session's "created / modified" split on?
       *
       * Per-session on purpose: 拆开 is a per-card layout choice, and the cards stand for
       * independent sessions. `fallback` is the whole-panel preference read from the old
       * boolean key, used only for a session that has never been toggled.
       */
      var splitOf = function (sessionId) {
        var map = splitWrites && splitWrites.bySession ? splitWrites.bySession : null;
        if (map !== null && sessionId in map) return map[sessionId] === true;
        return splitWrites && splitWrites.fallback === true;
      };
      /** Flip one session's split state; every other card is untouched. */
      var toggleSplitOf = function (sessionId) {
        splitWritesState[1](function (previous) {
          var map = Object.assign(Object.create(null), previous && previous.bySession ? previous.bySession : null);
          var current = sessionId in map ? map[sessionId] === true : (previous && previous.fallback === true);
          map[sessionId] = current !== true;
          return { bySession: map, fallback: previous && previous.fallback === true };
        });
      };
      /** "Expand all" in a scope that shares one split layout (the merged all-sessions card). */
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
      // Persist the whole-panel default only; per-session toggles are session state, not a
      // preference (a session id is transient, and storing thousands of them would leak storage).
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
    /**
     * Export text builders (extracted from FrameInner: O06 slice 2).
     *
     * These were inside the component as five closures whose only state was `exportRef.current`,
     * which made them untestable — and that is exactly where a real defect lived: the Markdown
     * table's header gained the "star / note" column while its data rows did not, so every
     * Markdown export produced a table one cell short per row. A pure function plus an assertion
     * on column counts is what makes that impossible now.
     *
     * Everything here is pure: it reads the export snapshot object it is handed and returns a
     * string. The component keeps the small wrapper that reads its ref.
     */

    /** CSV field escaping: quote only when needed, and double the embedded quotes. */
    function exportCsvCell(value) {
      var text = String(value === null || value === undefined ? "" : value);
      return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    }

    /**
     * The plain-language filter summary carried by every export format.
     *
     * #12's zero-cost half: the exported text must say which conditions produced it and that the
     * ledger is inferred, or a pasted Markdown table becomes a number nobody can reproduce.
     */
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
      // A date token that the parser rejected never narrowed the rows. The export must not present
      // it as an effective filter: someone pasting this header into an audit would otherwise trust
      // a list that was never filtered (U1).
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

    /** Generation time, scope, the active filters and the coverage disclaimer. */
    function exportMetaLines(data) {
      var scopeLabel = data.scope === "all" ? t("export.scopeAll") : t("export.scopeCurrent");
      return [
        t("export.metaHeader", { scope: scopeLabel, time: fmtTime(data.generatedAt) }),
        t("export.metaFilters", { filters: exportFilterSummary(data.conditions) }),
        t("export.metaCoverage")
      ];
    }

    /**
     * The column headers, in the exact order the row builders below emit values.
     *
     * Literal t() calls with full keys rather than a table of key strings, on purpose: the i18n checker proves every
     * dictionary key is referenced by scanning literals, and a table of strings would either fail
     * that scan or need a permanent exemption. Literal calls cost a few lines and keep the check
     * meaningful.
     */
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

    /** The star marker plus the note, as one cell: "#13: a note travels with the export". */
    function exportNoteCell(row) {
      return (row && row.favourite === true ? "\u2605 " : "") + String((row && row.note) || "");
    }

    /**
     * One export, as text.
     *
     * @param data   `{ rows: [{ sessionTitle, file, favourite, note }], scope, query, conditions, generatedAt }`
     * @param format `md` | `csv` | `paths` | `summary`
     */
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
        // Same column count as the header, in the same order — the bug this function replaced
        // dropped the note cell from the Markdown rows only.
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

    /** The file name a download gets: scope + minute stamp, so two exports cannot overwrite. */
    function exportFileName(scope, format, now) {
      var stamp = fmtTime(now || Date.now()).replace(/[^0-9]/g, "");
      var ext = format === "csv" ? "csv" : format === "md" ? "md" : format === "json" ? "json" : "txt";
      return "doc-ledger-" + (scope === "all" ? "all" : "current") + "-" + (stamp || "export") + "." + ext;
    }

    /**
     * U14: serialize the reader's own annotations (favourites + notes, keyed by absolute path)
     * into a portable JSON text. A device change or a rename used to make every star vanish
     * silently; this is the way out — the JSON carries the paths and the note text so they can be
     * brought back on another machine or after a move.
     *
     * @param favourites  array of lower-case paths (favouriteList shape)
     * @param notes       object path -> text (withNote shape)
     */
    function annotationsToJson(favourites, notes) {
      var favs = favouriteList(favourites);
      var pairs = [];
      var source = notes && typeof notes === "object" ? notes : {};
      Object.keys(source).forEach(function (path) {
        if (typeof source[path] !== "string" || source[path] === "") return;
        pairs.push({ path: path, text: source[path] });
      });
      favs.sort();
      pairs.sort(function (a, b) { return a.path < b.path ? -1 : a.path > b.path ? 1 : 0; });
      return JSON.stringify({ version: 1, favourites: favs, notes: pairs }, null, 2) + "\n";
    }

    /**
     * U14: parse an annotations JSON back into the hook's shapes. Tolerant of the two shapes a
     * reader might paste: `{notes:[{path,text}]}` (our export) or `{notes:{path:text}}` (someone's
     * own file). Bad JSON / wrong shape returns null so the caller can say "无法导入" rather than
     * silently dropping everything.
     *
     * @returns null | { favourites: string[], notes: object, invalidPaths: number }
     */
    function annotationsFromJson(text) {
      var parsed = null;
      try {
        parsed = JSON.parse(String(text === null || text === undefined ? "" : text));
      } catch (error) {
        return null;
      }
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
      var favs = favouriteList(parsed.favourites);
      var notes = {};
      var invalid = 0;
      var rawNotes = parsed.notes;
      var addNote = function (path, value) {
        if (typeof path !== "string" || path === "" || typeof value !== "string" || value.trim() === "") return;
        notes[path.toLowerCase()] = value;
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
    /**
     * The quick-look modal (O06 slice 4: the largest remaining cluster in FrameInner).
     *
     * State, loaders, focus trap and the whole dialog tree move here together. The split is along
     * a real seam: everything the modal needs from the panel is a callback (`act` for the open /
     * choose / reveal actions, `copyText` for the copy buttons) plus the host preview bridge. The
     * panel keeps only the two decisions it owns — which action a row click means, and whether the
     * modal counts as "a preview is open" for polling.
     *
     * @param options.copyText        clipboard helper (falls back inside the panel)
     * @param options.act             the panel's action dispatcher (open / choose / reveal)
     * @param options.hostPreviewReady  capability probe for the host's document preview
     * @param options.hostPreviewOpen   "open this file in the host preview" bridge
     * @param options.sessionId       needed by that bridge
     */
    function usePreviewModal(options) {
      var copyText = options.copyText;
      var act = options.act;
      var hostPreviewReady = options.hostPreviewReady;
      var hostPreviewOpen = options.hostPreviewOpen;
      var sessionId = options.sessionId;
      // `narrow` is the panel's own responsive flag (its state, not the modal's) — the split button
      // hides its label below ~640 px. Passed in rather than duplicated so both stay in step.
      var narrow = options.narrow === true;

      var previewState = react.useState(null);
      var preview = previewState[0];
      var setPreview = previewState[1];
      var previewRef = react.useRef(null);
      previewRef.current = preview;
      /** Monotonic id of the newest preview request; older responses are dropped. */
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

      // Focus moves into the dialog when it opens and back to the row that opened it.
      var modalOpen = preview !== null;
      react.useEffect(function () {
        if (modalOpen !== true) return undefined;
        var previous = document.activeElement;
        var box = modalRef.current;
        if (box !== null) box.focus();
        return function () {
          if (previous !== null && typeof previous.focus === "function") {
            try { previous.focus(); } catch (error) { /* the row may be gone after a refresh */ }
          }
        };
      }, [modalOpen]);

      /**
       * Loads (or reloads) the body of one file. `token` guards against the older response of a
       * previous file landing in the dialog that is open now, which is what a fast A-then-B double
       * click used to do.
       */
      var loadPreviewBody = function (file, token) {
        getJson("/api/file?path=" + encodeURIComponent(file.path), { cache: "default" }).then(function (payload) {
          if (previewToken.current !== token) return;
          // P2-09: `nextOffset` / `truncated` are contract-v1.1 fields from a REAL file read.
          // `shown` on the first response is the host's page size; keep it so every continuation
          // asks for the same honest limit instead of inventing one here.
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
            // How much of the file has actually been read. nextOffset is the byte position after
            // the chunk, which is the honest "已读" number; the last chunk has no nextOffset.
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

      /**
       * P2-09: append the next real chunk instead of telling the reader to use another entry
       * point. The host re-runs the same previewable gate (ledger whitelist + literal exclusion)
       * on every offset, so a continuation can never smuggle bytes the first page refused.
       * `token` is deliberately NOT bumped: this is the same dialog, same file, same request
       * series; a newer openPreview() still invalidates it through previewToken.current.
       */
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

      /** Open the modal for one file (Shift+Enter, the row menu, or the fallback path). */
      var openPreview = function (file) {
        var token = previewToken.current + 1;
        previewToken.current = token;
        setPreview({ file: file, path: file.path, name: file.name, status: "loading" });
        setPreviewMenu(false);
        setPreviewApps([]);
        // The host caches this per extension for 10 minutes, so the split button keeps its program
        // name and icon without a registry walk on every preview.
        getJson("/api/openwith?path=" + encodeURIComponent(file.path)).then(function (payload) {
          if (previewToken.current !== token) return;
          setPreviewApps(payload.apps || []);
        }).catch(function () {
          if (previewToken.current !== token) return;
          setPreviewApps([]);
        });
        loadPreviewBody(file, token);
      };

      /** Re-reads the dialog's file; the host answers 304 when nothing changed. */
      var refreshPreview = function () {
        if (preview === null || preview.file === null || preview.file === undefined) return;
        var box = preRef.current;
        var scrollTop = box === null ? 0 : box.scrollTop;
        var token = previewToken.current + 1;
        previewToken.current = token;
        loadPreviewBody(preview.file, token);
        // Restore the reading position once the new body is committed.
        if (scrollTop > 0) {
          setTimeout(function () {
            var node = preRef.current;
            if (node !== null) node.scrollTop = scrollTop;
          }, 60);
        }
      };

      /**
       * The preview lives outside the data-view branch: a refresh (or a load error) must never
       * unmount the modal, otherwise the reader loses its scroll position.
       */
      var renderModal = function () {
        if (preview === null) return null;
        var h = react.createElement;
        var defaultApp = null;
        for (var appIndex = 0; appIndex < previewApps.length; appIndex++) {
          if (previewApps[appIndex].isDefault) { defaultApp = previewApps[appIndex]; break; }
        }
        var defaultLabel = defaultApp !== null ? defaultApp.label : t("preview.defaultApp");
        // The host's `binary` flag is authoritative once the body has loaded; the path-based
        // classifier covers the loading state and the row menu, before that response arrives.
        var binary = preview.binary === true || isBinaryPreviewFile(preview.file || {});
        var binaryFamily = preview.file && preview.file.category
          ? categoryLabel(preview.file.category) : t("category.binary");

        // One line of context above the body. File facts come first: in a narrow window
        // the row ellipsizes, and "how big / how decoded" matters more than the counters.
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

        // Truncation and undecodable bytes are shown as a notice row instead of being appended to
        // the body, where they were easy to miss and got copied along.
        var notices = [];
        if (binary === true) {
          // Truncation / decode counts are meaningless for a file that was never text.
          notices.push(t("preview.binaryTitle", { family: binaryFamily }));
          if (hostPreviewReady() === false) notices.push(t("preview.hostUnavailable"));
        } else {
          if (preview.truncated === true) {
            notices.push(t("preview.truncated", { shown: fmtBytes(preview.shown), total: fmtBytes(preview.bytes) }));
          }
          if (preview.replacements > 0) notices.push(t("preview.undecodable", { n: preview.replacements }));
        }
        var previewNotice = notices.length === 0 ? null : h("div", { style: S.modalWarn }, notices.join(t("ui.sep")));

        // P2-09: the truncation notice is a real control, not prose. It consumes the host's
        // `nextOffset` and appends the next chunk to the same <pre>; the progress numbers come
        // from the bytes actually read, never from a canned value. Data attributes make the
        // progression assertable without parsing prose.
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
              // Escape closes the dialog: the overlay's click-to-dismiss is unreachable from the
              // keyboard, and the note editor (120-frame-inner.js) already closes on Escape.
              // The focus is moved into this box when the dialog opens, so the event lands here.
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                setPreview(null);
                return;
              }
              if (event.key !== "Tab") return;
              // Keep Tab inside the dialog: a preview must not move focus behind the overlay.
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
                h("div", { style: S.split },
                  h("button", {
                    style: S.splitMain,
                    title: t("preview.openWith", { app: defaultLabel }),
                    "aria-label": t("preview.openWith", { app: defaultLabel }),
                    onClick: function () { act({ kind: "open", file: preview, app: "" }); }
                  },
                    defaultApp !== null ? h(AppIcon, { label: defaultApp.label, exe: defaultApp.exe }) : null,
                    narrow === true ? null : h("span", null, t("preview.openWith", { app: defaultLabel }))
                  ),
                  h("button", {
                    style: S.splitArrow,
                    title: t("preview.chooseOther"),
                    // P2-07: "▾" alone is not an accessible name, and the open/closed state was
                    // invisible to a screen reader. Same three attributes the sort button has.
                    "aria-label": t("preview.chooseOther"),
                    "aria-haspopup": "menu",
                    "aria-expanded": previewMenu === true,
                    onClick: function (event) { event.stopPropagation(); setPreviewMenu(!previewMenu); }
                  }, "\u25be"),
                  previewMenu === true ? h("div", { style: S.dropdown, "data-dl-scroll": "1" },
                    previewApps.length === 0 ? h("div", { style: S.menuLabel }, t("menu.noApps")) : null,
                    previewApps.map(function (app) {
                      return h("div", {
                        key: app.exe,
                        style: S.menuItem,
                        title: app.exe,
                        role: "menuitem",
                        tabIndex: 0,
                        onFocus: ringOnEphemeral,
                        onBlur: ringOff,
                        onKeyDown: onActivate(function () { setPreviewMenu(false); act({ kind: "open", file: preview, app: app.exe }); }),
                        onClick: function () { setPreviewMenu(false); act({ kind: "open", file: preview, app: app.exe }); }
                      },
                        h(AppIcon, { label: app.label, exe: app.exe }),
                        h("span", { style: { flex: 1 } }, app.label + (app.isDefault ? t("menu.default") : ""))
                      );
                    }),
                    h("div", { style: S.menuSep }),
                    h("div", {
                      style: S.menuItem,
                      role: "menuitem",
                      tabIndex: 0,
                      onFocus: ringOnEphemeral,
                      onBlur: ringOff,
                      onKeyDown: onActivate(function () { setPreviewMenu(false); act({ kind: "choose", file: preview }); }),
                      onClick: function () { setPreviewMenu(false); act({ kind: "choose", file: preview }); }
                    }, t("menu.chooseOther")),
                    h("div", {
                      style: S.menuItem,
                      role: "menuitem",
                      tabIndex: 0,
                      onFocus: ringOnEphemeral,
                      onBlur: ringOff,
                      onKeyDown: onActivate(function () { setPreviewMenu(false); act({ kind: "reveal", file: preview }); }),
                      onClick: function () { setPreviewMenu(false); act({ kind: "reveal", file: preview }); }
                    }, t("menu.reveal"))
                  ) : null
                ),
                // Escape hatch from the modal into the host's full preview (images, PDFs, Office,
                // rendered markdown) — never offered for a deleted file.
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
                // No content-copy button for binary files: the only thing it could copy is the
                // undecodable character stream the reader complained about (U10).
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
            // U11: the two preview entry points are only discoverable in the README otherwise.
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
    /**
     * Menu models (O06 slice 5).
     *
     * The three popups — row context menu, sort picker, session card menu — were built inline in
     * FrameInner as closures over a dozen pieces of panel state. They produce plain data (labels
     * plus action descriptors), which is exactly the shape a pure function can own and a test can
     * assert: "the row menu always ends with copy-path", "a deleted file gets the recheck entry and
     * no host-preview entry", "the download entries exist", "the jump entries only appear when the
     * host exposes openSession".
     *
     * The panel keeps the parts that are genuinely stateful: the popup's position, its
     * `returnFocus`, and the async refresh of the "open with" list.
     */

    /**
     * Row context menu.
     *
     * @param file      the row's file (or a file-like object from the preview modal)
     * @param apps      programs from /api/openwith (empty while that request is in flight)
     * @param options   { hostPreviewReady, isFavourite, noteOf }
     */
    function menuItemsForFile(file, apps, options) {
      var opts = options || {};
      var list = Array.isArray(apps) ? apps : [];
      // A deleted file has no bytes for the host preview to read, so it keeps the modal (which
      // explains why) and the menu does not offer a dead action.
      // Only dispatch/code rows carry evidence that the file was actually used. Literal guesses
      // and rows whose channel is missing/unknown are refused by /api/file, so the menu must not
      // offer an action that can only answer 403; "open with" and reveal stay available.
      var verified = file !== null && file !== undefined && isPreviewableVia(file.via);
      var canHost = opts.hostPreviewReady() === true && file !== null && file !== undefined && file.exists !== false && verified === true;
      // A deleted file has no bytes for the host to render; it keeps the modal route even when
      // its extension is binary, so the menu never offers a dead action.
      var binary = isBinaryPreviewFile(file) && file !== null && file !== undefined && file.exists !== false;
      var items = [];
      if (canHost && binary === false) {
        items.push({ label: t("menu.previewInSidebar"), title: t("menu.previewInSidebarDetail"), action: { kind: "preview", file: file } });
      } else if (file !== null && file !== undefined && file.exists !== false && verified !== true) {
        // Not a dead entry: a disabled row that explains WHY the preview is unavailable, so the
        // reader learns the row lacks evidence rather than assuming the plugin is broken.
        items.push({ label: t("menu.previewGuessed"), title: t("menu.previewGuessedDetail"), labelOnly: true, "data-preview-guessed": "1" });
      }
      // A binary file has no readable raw text. Keep the "quick" action kind (the dispatcher
      // routes it) but name what it now does and why — the old label promised a text view and
      // delivered gibberish, and even offered to copy it (U10).
      // A non-verified row is excluded from the /api/file preview whitelist. Offering a `quick`
      // action here produced a menu item that could only ever answer 403 — the exact "looks
      // usable, is dead" defect the labelOnly row above explains. "Open with" remains available.
      if (verified === true || (file !== null && file !== undefined && file.exists === false)) {
        items.push({
          label: binary ? t("menu.hostPreview") : (canHost ? t("menu.quick") : t("menu.preview")),
          title: binary ? t("menu.hostPreviewBinaryDetail") : t("menu.quickDetail"),
          "data-binary-preview": binary === true ? "1" : "0",
          action: { kind: "quick", file: file }
        });
      }
      // U16: the three actions introduced in 0.8.0 used to sit below a long, scrolling program
      // list. Put them immediately after the two read actions — the first two slots stay exactly
      // as the UI contract requires, and every action kind / label is preserved.
      items.push({ sep: true });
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
      items.push({ sep: true });
      items.push({ label: t("menu.openWith"), title: t("menu.openWithGroupTitle"), labelOnly: true });
      if (list.length === 0) {
        items.push({ label: t("menu.noApps"), labelOnly: true });
      }
      list.forEach(function (app) {
        items.push({
          label: app.label + (app.isDefault ? t("menu.default") : ""),
          iconLabel: app.label,
          iconExe: app.exe,
          action: { kind: "open", file: file, app: app.exe }
        });
      });
      if (file.exists === false) {
        items.push({ sep: true });
        items.push({ label: t("menu.recheck"), title: t("menu.recheckDetail"), action: { kind: "restat", file: file } });
      }
      items.push({ sep: true });
      items.push({ label: t("menu.chooseOther"), action: { kind: "choose", file: file } });
      items.push({ label: t("menu.reveal"), action: { kind: "reveal", file: file } });
      items.push({ label: t("menu.copyFullPath"), action: { kind: "copy", file: file } });
      return items;
    }

    /** Sort picker: one entry per key, with the current one ticked. */
    function menuItemsForSort(keys, current) {
      return keys.map(function (key) {
        return {
          // The key table stores i18n KEYS, not labels: reading it directly here printed
          // "sort.lastUsed" in the menu once. The pure-function tests could not see that (the table
          // was right; the render site forgot to translate) — the headless UI regression caught it.
          label: t(key.label),
          // U9: say what the row does before the reader has to discover it by trial. The title
          // does not add a menu item, so the six-key sort contract stays intact.
          title: t(key.label) + t("sort.directionHint"),
          current: current.key === key.key,
          action: { kind: "sort", key: key.key }
        };
      });
    }

    /**
     * Session card menu: copying a session's name is the common way to tell two look-alike cards
     * apart, and the jump entries appear only when this DSH build exposes uiWorkspace.openSession.
     */
    function menuItemsForSession(session, options) {
      var opts = options || {};
      var items = [
        { label: t("menu.copySessionName"), action: { kind: "copySessionName", session: session } },
        { label: t("menu.copySessionId"), action: { kind: "copySessionId", session: session } }
      ];
      if (opts.canJump() !== true) return items;
      items.push({ sep: true });
      items.push({ label: t("menu.jumpToSession"), action: { kind: "jumpSession", session: session } });
      // Subagent lineage: the parent id rides on the session payload, the children are whatever
      // else is loaded and names this session as its parent.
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
      // Subscribe to the style theme: setStyleTheme swaps S, and this hook re-renders
      // every mounted component that reads S. The hook also pins the current S on each
      // render so a theme switch does not need a reload.
      useStyles();
      var sessionId = readSessionId(props);
      report("session", String(sessionId));


      // U8: the search text is a condition-bar term like any other. It is transient by default
      // (a remembered drill-down would reopen the panel already narrowed), but when the reader
      // opts in with "记住视图" it is restored alongside the view toggles (see the effect below).
      var queryState = useMemoryState(sessionId, "view.query", function () {
        return loadPref("rememberViews", false) === true ? loadPref("queryText", "") : "";
      });
      var query = queryState[0];
      var setQuery = queryState[1];
      var searchRef = react.useRef(null);
      // The search box owns its draft; clearing the query from the condition bar needs a signal,
      // otherwise the input would keep showing a term that no longer filters anything.
      var searchTokenState = react.useState(0);
      var searchToken = searchTokenState[0];
      var setSearchToken = searchTokenState[1];
      var exportRef = react.useRef({ sessions: [], scope: "current", query: "" });
      // U14: the hidden file input for importing annotations JSON, plus the reader's current
      // ledger paths so an import can warn about favourites/notes that no longer match a file.
      var annotationFileRef = react.useRef(null);

      // Sort + layout preferences live in 117-prefs.js (O06 slice 3): one hook owns the defaults,
      // the persistence and the shapes, instead of five useState calls and five save effects here.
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
      // N6: scope now lives in the persisted preference hook (declared above). Every consumer
      // below — including scopeRef, which is created later from ledgerData — reads these two.
      var scope = prefs.scope;
      var setScope = prefs.setScope;

      var autoState = react.useState(function () { return loadPref("autoRefresh", true) !== false; });
      var autoRefresh = autoState[0];
      var setAutoRefresh = autoState[1];
      var autoRef = react.useRef(autoRefresh);
      autoRef.current = autoRefresh;

      // The quick-look dialog is `min(900px, 100%)` wide: in a narrow window the head's
      // buttons squeeze the file name down to a few characters, so below ~640 px the split
      // button drops its label and keeps only the program icon (its title stays).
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

      // Pause reasons are shown to the reader ("paused because ..."), so visibility has to be a
      // state: document.hidden alone changes without a re-render and the reason would go stale.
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

      // Visual theme: card (default) / compact. Persisted like the other preferences;
      // setStyleTheme rebuilds S and re-renders via useStyles().
      /** Stamped by tools/build-client.mjs as an ISO minute so a stale bundle is obvious. */
      var BUILD_TAG = "2026-12-10 10:19";

      var themeState = react.useState(function () { return loadPref("styleTheme", "card"); });
      var theme = themeState[0];
      var setTheme = themeState[1];
      react.useEffect(function () {
        setStyleTheme(theme);
      }, [theme]);

      // The type filter (both levels), the extension expansion and the three view toggles live in
      // 116-filter.js (O06 slice 6). Everything derived comes back with the state, so the panel
      // does not re-derive the same shapes at its own call site.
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
      // U8: only mirror the search text to storage while the reader asked to remember the view.
      // The SearchBox owns its visible draft; the restored value seeds it on the first render.
      react.useEffect(function () {
        if (rememberViews === true) savePref("queryText", query);
      }, [query, rememberViews]);

      // Lazy row mounting and the chunked "expand all" job live in 113-mounting.js (O06 slice 8).
      // They need this render's sessions / card map, so the hook is called after those exist.

      // The deleted / inferred view toggles are part of useFilterState() (116-filter.js).

      // Favourites and notes (#13) live in their own hook (115-overlays): they are the reader's
      // annotations, not list state, so keeping them out of FrameInner is the first slice of the
      // O06 re-cut rather than another four states in a 2 200-line component.
      var annotations = useAnnotations();
      var favourites = annotations.favourites;
      var notes = annotations.notes;
      // "Only favourites" is a view term too; the hook owns it alongside the other two.

      // P2: the type picker overlay's own state. Three values, all transient — "which tab/level am
      // I browsing" is a gesture, not a preference, so it resets whenever the overlay closes.
      //
      //   open      whether the overlay is mounted
      //   panel     null = the 12-family grid, a family key = that family's extensions
      //   search    the filter inside the overlay
      //
      // The old simple/advanced switch is GONE: it existed to decide whether the extension row was
      // shown, and the overlay answers that question structurally (one level at a time) instead of
      // with a mode the reader has to keep in their head.
      var pickerState = react.useState({ open: false, panel: null, search: "" });
      var picker = pickerState[0];
      var setPicker = pickerState[1];
      // The overlay is positioned under the bar, so it needs the bar's geometry. A ref, not a
      // hard-coded offset: the bar's height changes with the theme with how many rows are armed.
      var filterBarRef = react.useRef(null);
      // The trigger, so closing can hand focus back to it (see closePicker).
      var typeAddRef = react.useRef(null);
      /**
       * Close the overlay and return focus to the button that opened it.
       *
       * QA (2026-12-04) measured the bug this fixes: after Esc or "Done" `document.activeElement`
       * was `<body>`, so the next Tab restarted from the top of the page — very obvious in a
       * 380 px column. WAI-ARIA requires a dialog/popover to restore focus to its invoker, and the
       * quick-look modal already did it; the picker was the one that did not.
       *
       * All three close paths (Esc, "Done", the trigger's own toggle) go through here, so a new
       * exit cannot quietly skip the restore. The focus call is guarded because the trigger can be
       * gone after a data refresh, and focus loss must never break the close itself.
       */
      var closePicker = function () {
        setPicker({ open: false, panel: null, search: "" });
        var node = typeAddRef.current;
        if (node !== null && node !== undefined && typeof node.focus === "function") {
          try { node.focus(); } catch (error) { /* the trigger may have been unmounted */ }
        }
      };
      // Closing on Escape is the expected way out of an overlay; the handler is registered only
      // while it is open, so it cannot swallow keys elsewhere in the panel.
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
      // P2-06: a non-modal popover that only closes on Esc / Done / trigger stays open when the
      // reader clicks the main search box or anywhere else in the panel. pointerdown (capture)
      // is used so the close happens before a click on another control can be swallowed by the
      // popover's own onClick stopPropagation. Both the popover and its trigger are excluded so
      // clicking inside either keeps the current browsing state. The same closePicker() is used
      // for every exit, so focus still returns to the trigger.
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
      // NOTE: "the overlay is browsing a family that no longer exists" is handled at render time,
      // not with an effect — the family list is derived later in this function, and an effect that
      // corrected the state after painting would flash an empty panel first.

      // "Load earlier" asks the host for more sessions than the default page size.
      var limitState = react.useState(function () { return Number(loadPref("sessionLimit", 0)) || 0; });
      var sessionLimit = limitState[0];
      var setSessionLimit = limitState[1];

      /**
       * Per-card expand state, SCOPED BY VIEW.
       *
       * It used to be one `{ [sessionId]: boolean }` map shared by both scopes, so collapsing the
       * current-session card made the same session's card collapsed in the all-sessions view too —
       * and "expand all" over 40 cards then fed back into the current-session view. Measured:
       * current card collapsed -> switch to 全部会话 -> that card came up collapsed, although the
       * all-sessions view has its own documented default ("all sessions default collapsed", which
       * is a property of THAT view).
       *
       * The two views are different browsing contexts with different defaults, so the map is now
       * keyed by scope first: `{ current: {...}, all: {...} }`. A session id is only meaningful
       * inside the scope that listed it, so nothing can leak across.
       */
      var cardOpenState = useMemoryState(sessionId, "view.cardOpen", function () {
        return { current: {}, all: {} };
      });
      var cardOpenAll = cardOpenState[0];
      var setCardOpenRaw = cardOpenState[1];
      var cardOpen = cardOpenAll[scope] || {};
      /**
       * Scope-aware setter: the updater receives and returns the map for the ACTIVE scope only, so
       * a write in one view can never touch the other view's entries.
       */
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

      // The quick-look dialog (state, loaders, focus trap, whole tree) lives in 119-preview.js
      // (O06 slice 4). It needs the panel's dispatcher and clipboard helper; both are late-bound
      // through wrappers because `act` and `copyText` are defined further down this function and
      // are only ever called from event handlers, never during the hook call.
      var previewModal = usePreviewModal({
        copyText: function (text, note) { copyText(text, note); },
        act: function (action) { act(action); },
        hostPreviewReady: function () { return hostPreviewReady(); },
        hostPreviewOpen: function (file, id) { return hostPreviewOpen(file, id); },
        sessionId: sessionId,
        narrow: narrow
      });
      var preview = previewModal.preview;
      var previewRef = previewModal.previewRef;
      var previewWasOpen = previewModal.previewWasOpen;

      // The operation drawer (#10 phase 2) owns its own fetch and lifecycle in 115-overlays. It
      // needs the session list to print session names, so the lookup is handed in — the hook does
      // not duplicate state the frame already has.
      // `sessionById` is assigned further down this function (the session list is parsed after the
      // data view state), so the hook gets a lazy lookup instead of the value: it is only called
      // while rendering the drawer, long after the assignment.
      var usesDrawer = useUsesDrawer(function (id) { return sessionById(id); });
      var uses = usesDrawer.uses;
      // The global key handler must see the newest drawer without re-subscribing on every fetch.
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

      // The search grammar was only ever described in the placeholder, which the sidebar truncates
      // (U7). One expandable help panel with three clickable examples makes it learnable in place.
      // The state lives in the overlays hook so FrameInner keeps its sliced state baseline.
      var syntaxHelpState = useSyntaxHelp();
      var syntaxHelp = syntaxHelpState.open;

      // In-panel note editor (U12): state lives in the overlays hook; this ref only drives focus.
      var noteEditor = useNoteEditor();
      var noteInputRef = react.useRef(null);

      // Host facts and capability probes arrive from /api/config (see 30-network): the banner
      // below the header and the toolbar's experimental tag read them, and a late answer repaints.
      var runtimeState = react.useState(function () { return runtimeConfigInfo(); });
      var runtimeConfig = runtimeState[0];
      var setRuntimeConfig = runtimeState[1];
      react.useEffect(function () {
        return onRuntimeConfig(function (info) { setRuntimeConfig(info); });
      }, []);

      // Sort / layout persistence now happens inside useViewPreferences(); only auto-refresh,
      // which is a poll switch rather than a view preference, is saved here.
      react.useEffect(function () { savePref("autoRefresh", autoRefresh); }, [autoRefresh]);

      // A chunked expand-all must not keep setting state on an unmounted panel.
      react.useEffect(function () {
        return function () { stopExpandJob(); };
      }, []);

      /** Toasts carry a mood: 'ok' for "copied / refreshed", 'error' for failures. */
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
          /* fall through to the textarea path */
        }
        fallbackCopy(text, note);
      };

      /**
       * Save one export as a file (#12's "download instead of copy" half).
       *
       * A Blob + `<a download>` is the only dependency-free way to produce a file from a plugin
       * page, and it is not guaranteed under the desktop's `dsh-app://app/` origin. So the failure path is
       * not an error dialog: it falls back to the clipboard, which always works, and says so.
       */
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
          // A sandboxed origin refuses the download; the content is still worth having.
          copyText(text, t("toast.copiedText"));
        } finally {
          if (url !== "") {
            setTimeout(function () {
              try { URL.revokeObjectURL(url); } catch (error) { /* already gone */ }
            }, 4000);
          }
        }
      };

      /** The export builders are pure functions in 118-export.js; this wrapper only supplies the
       *  current snapshot, which is the one piece of state they used to close over. */
      var buildExport = function (format) {
        return buildExportText(exportRef.current || { rows: [] }, format);
      };

      /**
       * U14: read a picked annotations JSON and merge it into the reader's favourites / notes.
       * `knownPaths` is built from the sessions currently in scope: a path absent here may simply
       * belong to an unloaded session, so the warning says "may not match", never "discarded".
       */
      var onImportAnnotations = function (event) {
        var input = event.currentTarget;
        var file = input.files && input.files.length > 0 ? input.files[0] : null;
        var reset = function () { try { input.value = ""; } catch (error) { /* keep going */ } };
        if (file === null || typeof FileReader === "undefined") {
          reset();
          notify(t("annotation.pickerUnavailable"), "error");
          return;
        }
        var reader = new FileReader();
        reader.onload = function () {
          reset();
          var knownPaths = function (path) {
            var key = String(path).toLowerCase();
            for (var i = 0; i < sessions.length; i += 1) {
              var files = (sessions[i] && sessions[i].files) || [];
              for (var j = 0; j < files.length; j += 1) {
                if (String((files[j] && files[j].path) || "").toLowerCase() === key) return true;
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

      /**
       * Theme picker: a dropdown, not a cycling button.
       *
       * Cycling was a dead end — the reader had to click up to four times to reach the look
       * they wanted, and with four themes the label alone never told them what was on offer.
       * The list shows every theme with a check next to the active one.
       */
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
            // #12: the same content as a file. Copy is the default because it works everywhere;
            // this is for "keep it", and it degrades to copy when the origin refuses a download.
            { label: t("export.downloadMd"), action: { kind: "download", format: "md" } },
            { label: t("export.downloadCsv"), action: { kind: "download", format: "csv" } },
            { sep: true },
            // U14: the reader's own stars and notes are not in the ledger, so they need their own
            // portable JSON to survive a device change or a project rename.
            { label: t("annotation.export"), title: t("annotation.exportTitle"), action: { kind: "exportAnnotations" } },
            { label: t("annotation.import"), title: t("annotation.importTitle"), action: { kind: "importAnnotations" } }
          ]
        });
      };

      /**
       * Default activation: hand the file to the host's document preview, which
       * renders markdown, images, PDFs, Office files and highlighted code. The
       * in-panel modal is the fallback — an older build without `openResource`, or a
       * file that no longer exists (only the modal can explain that).
       */
      var openDefault = function (file) {
        if (file !== null && file !== undefined && file.exists !== false && hostPreviewOpen(file, sessionId)) return;
        // Same rule for a plain row click: a binary file with no host preview has no useful
        // in-panel fallback, so explain that instead of rendering replacement characters.
        if (isBinaryPreviewFile(file) && file.exists !== false) {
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
        // U14: annotations are the reader's own data, portable as JSON. Export downloads a file;
        // import opens the hidden picker. A mismatch never discards an entry — it is imported and
        // counted so the reader is told which stars/notes may be from another device or an old name.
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
          // force=1 also drops the host's 20 s exists cache (index.js), so the re-check is honest
          // instead of answering from the same stale stat the row was rendered from.
          fetchScope(scopeRef.current, function () { return true; }, { force: true, silent: true });
          notify(t("toast.rechecked"));
          return;
        }
        if (action.kind === "preview") { openDefault(file); return; }
        if (action.kind === "quick") {
          // Binary families cannot be read as text: hand them to the host instead of opening a
          // dialog full of replacement characters (U10). A host without openResource is told so
          // rather than silently shown the same gibberish.
          if (isBinaryPreviewFile(file) && file !== null && file !== undefined && file.exists !== false) {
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
          // Keep the row (the menu invoker) as the editor's focus target: the menu item itself is
          // gone before the editor closes, so focusing it would be a silent no-op.
          var invoker = menu !== null && menu !== undefined && menu.returnFocus
            ? menu.returnFocus : document.activeElement;
          editNote(file, invoker);
          return;
        }
        var mode = action.kind === "reveal" ? "reveal" : (action.kind === "choose" ? "choose" : "open");
        var suffix = action.app ? "&app=" + encodeURIComponent(action.app) : "";
        postJson("/api/open?mode=" + mode + "&path=" + encodeURIComponent(file.path) + suffix).then(function () {
          notify(mode === "reveal" ? t("toast.located") : (mode === "choose" ? t("toast.openWith") : t("toast.opened")));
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
      // U9: a visible direction control needs an explicit setter. The old route (click the
      // current item in the picker) stays available; both paths go through this one flip.
      var toggleSortDir = function (target) {
        var current = sortValueOf(target);
        var next = { key: current.key, dir: current.dir === "desc" ? "asc" : "desc" };
        if (target === "modified") setModifiedSort(next);
        else if (target === "created") setCreatedSort(next);
        else setUsedSort(next);
      };

      var openSortMenu = function (event, target) {
        // Second click on the same sort chip closes the menu instead of re-opening it.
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
            // The pure model supplies label / current / key; the target is the panel's knowledge.
            return Object.assign({}, item, { action: { kind: "sort", target: target, key: item.action.key } });
          })
        });
      };

      /** Menu models are pure functions in 121-menus.js; these wrappers supply the panel's state. */
      var buildFileItems = function (file, list) {
        return menuItemsForFile(file, list, {
          hostPreviewReady: hostPreviewReady,
          isFavourite: function (path) { return isFavourite(favourites, path); },
          noteOf: function (path) { return noteOf(notes, path); }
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
        getJson("/api/openwith?path=" + encodeURIComponent(file.path)).then(function (payload) {
          setMenu(function (previous) {
            if (previous === null || previous === undefined || previous.fullPath !== file.path) return previous;
            return Object.assign({}, previous, { items: buildFileItems(file, payload.apps || []) });
          });
        }).catch(function (error) {
          report("openwith-error", String((error && error.message) || error));
        });
      };

      /**
       * Card-head menu for the all-sessions view: copying a session's name is the common
       * way to tell two look-alike cards apart, and the jump entry appears only when this
       * DSH build exposes `uiWorkspace.openSession`.
       */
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

      // The snapshot data layer (fetching, the two view caches, the revision skip and the poll
      // loop) lives in 114-data.js (O06 slice 7). The panel passes the pieces it owns: the active
      // session, the view scope, the page size, and the refs that gate polling.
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

      // The all-sessions payload is only fetched when the view asks for it.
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

      // Closing the preview catches up on whatever the poll skipped while it was open.
      react.useEffect(function () {
        if (preview !== null) { previewModal.previewWasOpen.current = true; return; }
        if (previewModal.previewWasOpen.current !== true) return;
        previewModal.previewWasOpen.current = false;
        fetchScope(ledgerData.scopeRef.current, function () { return true; }, { silent: true });
      }, [preview]);

      react.useEffect(function () {
        if (toast === null) return undefined;
        // P0-③: an error toast must outlive a success toast — 4s was long enough to miss it,
        // yet the message carried the reason a copy / refresh failed.
        var ms = toast.kind === "error" ? 8000 : 4000;
        var timer = setTimeout(function () { setToast(null); }, ms);
        return function () { clearTimeout(timer); };
      }, [toast]);

      // Keyboard: Esc unwinds (dropdown -> menu -> preview), Ctrl/Cmd+K focuses search.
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


      /** The dialog tree itself lives in 119-preview.js; the panel only mounts it. */
      var renderModal = previewModal.renderModal;

      /**
       * The operation drawer (item #10 phase 2): every read / write / hand-off this ledger made to
       * one file, in order.
       *
       * `uses[]` is the engine's per-call timeline. It was always computed and then dropped twice
       * on the way out (`slimFile` and `ledgerForDisk`), so nothing in the panel could show it;
       * `/api/file-uses` replays one session's log on demand and the drawer renders the answer.
       *
       * Scope follows the row: a row of a real session card asks for that session (the host checks
       * that the path belongs to it), while a row of the merged card asks by path, which is what
       * gives the "which sessions touched this file" attribution the merged view could not show.
       */
      /**
       * The note editor (#13): one prompt, no dialog framework.
       *
       * A note is a sentence the reader wants next to a path ("这个版本的接口还没定"), so the cost of
       * a full modal is not worth it — and the prompt is the one control that cannot fail to
       * mount. Cancelling leaves the note untouched; submitting an empty string deletes it, which
       * is how `withNote` distinguishes "cleared" from "never written".
       */
      /**
       * The host-iframe fallback: the original prompt path, kept verbatim in behaviour. If the
       * in-panel editor cannot take focus (a host that blocks textarea focus), the reader still
       * gets a usable input — or a readable error toast instead of a silently dead action (U12).
       */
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

      /**
       * P2-05: every way out of the note editor goes through here.
       *
       * Before this, only the submit path restored focus; the scrim click, both Esc handlers and
       * "cancel" all left focus on the node React was about to remove, so it fell to <body> and the
       * next Tab restarted at the top of the panel. Reading returnFocus BEFORE close() matters:
       * close() clears the editor object the focus node lives on.
       */
      var closeNote = function () {
        var editor = noteEditor.editor;
        noteEditor.close();
        if (editor !== null && editor.returnFocus !== null && typeof editor.returnFocus.focus === "function") {
          try { editor.returnFocus.focus(); } catch (error) { /* the row may be gone after a refresh */ }
        }
      };

      var commitNote = function (text) {
        var editor = noteEditor.editor;
        if (editor === null) return;
        annotations.setNote(editor.file.path, text);
        closeNote();
        notify(String(text).trim() === "" ? t("toast.noteCleared") : t("toast.noteSaved"));
      };

      /** Opening the note action now builds an in-panel editor, not a native prompt (U12). */
      var editNote = function (file, returnFocus) {
        // The row menu's first item is focused when its action fires and is unmounted the same
        // commit; the menu's returnFocus is the row that actually stays in the DOM. Prefer it.
        var invoker = returnFocus !== null && returnFocus !== undefined
          ? returnFocus : document.activeElement;
        noteEditor.open(file, noteOf(notes, file.path), invoker);
      };

      // Auto-focus, with the iframe guard. Focus is deferred one tick so the row menu's own
      // focus-return effect cannot steal it on the same commit. A blocked focus falls back to
      // the original prompt instead of leaving an unfocusable dialog on screen.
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

      /**
       * The note dialog: same focus trap and Esc semantics as the other overlays, but a textarea
       * instead of a browser prompt. Clearing an existing note asks once, with a cancel button —
       * the old "清空即删除" had no undo at all (U12).
       */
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
              // O-06: the same trap the preview dialog uses (119-preview.js). A note must not
              // hand Tab to the page behind the overlay: from the last control it wraps to the
              // first, and Shift+Tab from the first (or from the dialog box itself, which is the
              // initial landing spot when the textarea cannot take focus) wraps to the last.
              // The textarea is reached by the auto-focus effect below, so no extra state.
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
      // Every branch renders the same child list (header, summary, list, menu, modal, toast)
      // so React keeps nodes mounted; the modal must never be re-created by a reload.
      var ready = activeState.status === "ok";
      var sourcePayload = activeState.payload || null;
      var payload = ready ? (sourcePayload || {}) : {};
      /**
       * Keep the visible session list referentially STABLE. It used to be re-sliced on every
       * render (a toast, a menu, a drawer, a drag), so a memo keyed on `sessions` could never hit.
       * Scoping it here is what lets the derived-statistics memo below reuse its 2 908-row walk.
       */
      var view = react.useMemo(function () {
        if (ready !== true || sourcePayload === null) return { sessions: [], missingCurrent: false };
        var list = hydrateSessions(Array.isArray(sourcePayload.sessions) ? sourcePayload.sessions : []);
        if (scope === "current") {
          if (sourcePayload.currentSessionId) {
            var active = list.filter(function (session) { return session.sessionId === sourcePayload.currentSessionId; });
            return { sessions: active, missingCurrent: active.length === 0 };
          }
          return { sessions: list.slice(0, 1), missingCurrent: false };
        }
        return { sessions: list, missingCurrent: false };
      }, [ready, scope, sourcePayload]);
      var sessions = view.sessions;
      var missingCurrent = view.missingCurrent;

      /**
       * One immutable value describing every active filter.
       *
       * Built once here and handed down whole: the counts, the card-visibility test and the rows
       * inside each card all read the same object, so a term cannot be added to one viewer of the
       * list and forgotten by another. Memoised on the signature so a re-render does not
       * invalidate every card.
       */
      var filterSig = filterSignature({ query: query, typeSet: typeSet, extSet: extSet, deletedOnly: deletedOnly, inferredOnly: inferredOnly, favouriteOnly: favouriteOnly, favourites: favourites });
      var conditions = react.useMemo(function () {
        return filterConditions({ query: query, typeSet: typeSet, extSet: extSet, deletedOnly: deletedOnly, inferredOnly: inferredOnly, favouriteOnly: favouriteOnly, favourites: favourites });
      }, [filterSig]);
      var passesFilters = function (file) {
        return rowPasses(file, conditions);
      };
      var filterActive = filterIsActive(conditions);
      /**
       * All five full-table walks in ONE memo. They used to run on every render over
       * sessions × files (2 908 rows on the measured ledger) — including renders caused by a
       * toast, a menu or a drawer. Every value the block reads is in the dependency array, so a
       * change recomputes the whole object together: the chip and the rows it opens can never be
       * built from two different predicates (the old "chip says 1, click shows 0" defect class).
       * `passesFilters` is deliberately NOT listed: it is a fresh closure over `conditions` on
       * every render, and listing a fresh function identity would defeat the memo completely.
       */
      var stats = react.useMemo(function () {
        var summary = { sessions: sessions.length, used: 0, created: 0, reads: 0, writes: 0 };
        var byCategory = {};
        var visible = { files: 0, sessions: 0, deleted: 0 };
        sessions.forEach(function (session) {
          var counts = session.counts || {};
          summary.used += counts.used || 0;
          // `created` comes from the SAME predicate the card heads use (writeBreakdown below),
          // not from the engine's counts field. The engine number and the card head disagreed on
          // 42 of 83 real sessions because the merged view counts a union; one derived source makes
          // "summary == sum of card heads" an assertable invariant instead of two algorithms.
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
        // Counted through the same condition set the rows use, so the chip and the list it opens
        // can never disagree. It used to be incremented per `exists === false` row regardless of
        // the other terms, which read "deleted 1" under a "code" filter that matched no rows.
        visible.deleted = countDeleted(sessions, conditions);
        var inferredCount = countInferred(sessions, conditions);
        // How many starred rows the favourite toggle would leave. Counted through the SAME predicate
        // as its rows, with only its own term left out (the chip/row disagreement class fixed for the
        // deleted chip): "how many would this filter leave me", not "how many pass the filter I
        // just applied".
        // One line on purpose: the structural guard in client-core-check forbids a bare `query: query`
        // line in this file, because that is the shape of the second channel that once broke highlighting.
        var favouriteBase = filterConditions({ query: query, typeSet: typeSet, extSet: extSet, deletedOnly: deletedOnly, inferredOnly: inferredOnly, favourites: favourites });
        var favouriteCount = 0;
        sessions.forEach(function (session) {
          (session.files || []).forEach(function (file) {
            if (isFavourite(favourites, file.path) && rowPasses(file, favouriteBase)) favouriteCount += 1;
          });
        });
        if (!filterActive) {
          visible.sessions = sessions.length;
          visible.files = Object.keys(byCategory).reduce(function (total, key) { return total + byCategory[key]; }, 0);
        }
        // The write breakdown the card heads show, derived once from the same predicates.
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

      // Date tokens need a second channel next to the row predicate: `matches()` intentionally
      // treats an unparseable date as "no constraint", so without this the bar, the empty state and
      // the export header would all describe a date filter that never ran (U1).
      var dateTerms = dateTermsOf(query);
      var invalidDates = dateTerms.filter(function (term) { return term.window === null; });
      var invalidDateText = invalidDates.map(function (term) {
        return (term.negated ? "-" : "") + term.field + ":" + term.value;
      }).join(t("condition.sep"));

      // The single list of active conditions (#5): the bar below the filter rows, the empty state
      // and the export header all read these labels, so "what is narrowing the list" has one source.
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

      // The view state every later branch reads (O06): scope, theme, pause reason, whether the
      // filter bar / extension row is mounted, and whether the empty state must explain a filter.
      // Derived from one input object so a combination cannot be half-updated — the defect class
      // that produced "paused" labels contradicting the poll gate, and a scope switch leaving a
      // card collapsed in a way the new layout cannot render.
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

      // Why auto-refresh is (or is not) running. The tooltip names the exact reason, so "paused"
      // never leaves the reader guessing: manual off, all-sessions view, an open quick look, or a
      // hidden panel. Ordering is the derived precedence, not a second copy of it.
      var pauseReason = view.pauseReason;
      // Literal keys in a table (the i18n checker proves existence from literals; concatenation
      // would show up as a dangling reference and the variants as dead entries).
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
          // O-03: the scope pair is a pressed/not-pressed pair, and a screen reader must be able
          // to tell which one is in effect without clicking to find out. `type: "button"` also
          // keeps them out of a form submit path, like every other toolbar control.
          h("button", { type: "button", style: scope === "current" ? S.buttonOn : S.button, "aria-pressed": scope === "current", onClick: function () { setScope("current"); } }, t("export.scopeCurrent")),
          h("button", { type: "button", style: scope === "all" ? S.buttonOn : S.button, "aria-pressed": scope === "all", onClick: function () { setScope("all"); } }, t("export.scopeAll"))
        ),
        h("div", { style: S.barRow },
          h(SearchBox, {
            inputRef: searchRef,
            onQuery: setQuery,
            resetToken: searchToken,
            initialValue: query,
            // N5: example backfill has its own channel; resetToken is reserved for clearing.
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
          // O-03: `separate` defaults to true, so the state must be bound to the LIVE value and
          // never to the default's negated form. Same attribute shape as the other two toggles.
          h("button", { type: "button", style: separate ? S.buttonOn : S.button, "aria-pressed": separate === true, onClick: function () { setSeparate(!separate); } }, t("toolbar.separate")),
          h("button", {
            type: "button",
            style: autoRefresh ? S.buttonOn : S.button,
            title: autoTitle,
            "aria-pressed": autoRefresh === true,
            onClick: function () { setAutoRefresh(!autoRefresh); }
          }, autoRefresh ? t("toolbar.auto") : t("toolbar.paused")),
          // O-04: the export control opens a menu, so it declares that (haspopup) and whether the
          // menu is open right now. `menu.kind` is the single source of that answer — a widened
          // condition would also report "expanded" for the sort or the row menu.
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
          // A build tag on the toolbar. Without it there is no way to tell a stale bundle from a
          // broken layout: the DSH window keeps its client bundle until the process restarts, so
          // "I fixed it" and "you are looking at the old code" look identical from both sides.
          h("span", {
            style: { marginLeft: "auto", fontSize: "10px", opacity: 0.45, letterSpacing: "0.02em" },
            title: runtimeConfig !== null ? "doc-ledger build · v" + ((runtimeConfig.plugin && runtimeConfig.plugin.version) || "?") : "doc-ledger build"
          }, BUILD_TAG),
          // The review's #14: "experimental / Windows-only / narrow compatibility" must be visible
          // in the product itself, not only in the README. This tag is always present; its tooltip
          // carries the exact plugin version, platform, Node and the declared compatibility range.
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

      // What the export actions copy: the rows currently visible after scope + search.
      var exportRows = [];
      sessions.forEach(function (session) {
        (session.files || []).forEach(function (file) {
          if (!passesFilters(file)) return;
          if (!((file.reads || 0) > 0 || file.firstUsedAt || file.createdAt || (file.writes || 0) > 0)) return;
          exportRows.push({
            sessionTitle: session.title || session.sessionId,
            file: file,
            // #13: a note travels with the export (that is the point of writing one), and the star
            // travels as a column so a reader can see which rows were marked.
            favourite: isFavourite(favourites, file.path) === true,
            note: noteOf(notes, file.path)
          });
        });
      });
      // Keep the last good export content while a new payload is loading.
      if (ready) exportRef.current = { rows: exportRows, scope: scope, query: query, conditions: conditions, generatedAt: payload.generatedAt };
      // Stable dispatchers: memoised cards must not see a new callback on every render.
      var rowHandlers = useHandlers({ open: openDefault, quick: previewModal.openPreview, menu: openFileMenu, sortMenu: openSortMenu, toggleDir: toggleSortDir, sessionMenu: openSessionMenu });
      var toggleCard = react.useCallback(function (id) {
        // Clicking a card always mounts it, even when it is far below the fold.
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

      /**
       * Split / merge is PER CARD. The old single callback flipped one panel-wide boolean, so
       * clicking 拆开 on one session relabelled every card's button (measured: 3 cards, 1 click,
       * 3 buttons changed) while only the clicked card's sections actually split. Each session is
       * independent, so the card passes its own id.
       */
      var toggleSplit = react.useCallback(function (sessionId) {
        toggleSplitOf(sessionId);
      }, []);

      // Filter mutations live in the hook (116-filter.js); the panel binds them for its chips.
      var pickFamily = filters.pickFamily;
      var pickExtension = filters.pickExtension;
      var removeType = filters.removeType;
      var clearTypes = filters.clearTypes;
      var clearFamily = filters.clearFamily;

      /**
       * Full reset — every filter plus the search term (T9-F4).
       *
       * The type levels and the three view toggles are one gesture from the reader's point of
       * view, so they reset through the hook rather than through five separate setters that could
       * drift apart; the applied query is cleared and the search box's draft is invalidated in the
       * same step. Only the empty state's "reset all" button calls THIS: a 0-row list can be caused
       * by the search term alone, so that exit must clear everything. The condition bar's own ×
       * uses `clearFiltersKeepQuery` below and leaves the search term (and its draft) alone.
       */
      var clearAllFilters = function () {
        clearTypes();
        filters.clearViews();
        setQuery("");
        setSearchToken(searchToken + 1);
      };

      // T9-F4: the condition bar's × only removes what the bar itself lists (the type levels and
      // the three view toggles); the search term has its own chip, so it is left alone. This is
      // what `filter.clearTitle` ("keeps the search text") already promised.
      var clearFiltersKeepQuery = function () {
        clearTypes();
        filters.clearViews();
      };

      /** Widen the all-sessions page and refetch it, keeping the current scroll target. */
      var loadEarlier = function (currentMax) {
        var next = Math.min(300, Math.max(currentMax + 40, 40));
        setSessionLimit(next);
        savePref("sessionLimit", next);
        revRef.current.all = undefined;
        fetchScope("all", function () { return true; }, { limit: next, force: true, silent: true });
      };

      var everyOpen = sessions.length > 0 && sessions.every(function (session) { return cardOpen[session.sessionId] === true; });

      // Row mounting and the chunked expand-all job live in 113-mounting.js (O06 slice 8). The hook
      // is called here because it needs this render's sessions, card map and the "all open" flag.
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
      // Built here, after `everyOpen` and `toggleAllCards`, because this row carries the
      // "expand all" control and both of those are declared below the data summary.
      //
      // That control used to end the filter row. The filter row wraps, so an auto-margined last
      // child lands on whatever line the chips finish on: measured, the row grew 32px -> 56px and
      // the control moved to a second line, shifting everything below it. This row does not wrap.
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

      // `data-filtered-files` is a test hook, in the same spirit as `data-active-conditions` and
      // `data-row-index`: the summary text is prose, so a regression test that parses it would break
      // on wording changes. The number the filter chips promise must be readable exactly.
      var summaryLine = ready ? h("div", {
        style: S.summary,
        "data-filtered-files": String(filterActive ? visible.files : -1),
        "data-filtered-sessions": String(filterActive ? visible.sessions : -1)
      },
        h("span", { style: S.summaryText },
          t("summary.line", { sessions: summary.sessions || 0, used: summary.used || 0, created: summary.created || 0, modified: summary.modified || 0, reads: summary.reads || 0, writes: summary.writes || 0 }) +
          // P2-10: the numbers above come from writeBreakdown(sessions) over the FULL scope and
          // deliberately do not follow the filter. 主理人裁决 2026-12-04: keep the statistic and
          // say so, rather than making the summary agree with the filtered card heads (which
          // would break the merged/split invariant fixed in P1-5).
          t("summary.totalScope") +
          ((summary.used || 0) > 0 && (summary.created || 0) > 0 ? t("section.crossShort") : "") +
          (filterActive ? t("summary.filteredLine", { files: t("summary.countFiles", { n: visible.files }), sessions: t("summary.countSessions", { n: visible.sessions }) }) : "") +
          // U17: the "not auto-refreshed" note used to be appended here, but summaryText is a
          // nowrap/ellipsis span — in a narrow sidebar the note was always the part cut off.
          // It now has its own always-mounted slot next to summaryLine (see pausedNote).
          (payload.truncated === true ? t("summary.onlyRecentLine", { shown: payload.maxSessions, total: payload.totalSessions }) : "")),
        payload.truncated === true && scope === "all" ? h("button", {
          type: "button",
          style: Object.assign({}, S.button, { flex: "0 0 auto", padding: "1px 8px", fontSize: "11px" }),
          onClick: function () { loadEarlier(payload.maxSessions || 40); }
        }, t("summary.loadEarlier")) : null,
        h(Freshness, { generatedAt: payload.generatedAt }),
        expandAllButton
      ) : null;

      // P0-③ The result count, announced exactly once per change.
      //
      // The visual count lives inside a nowrap/ellipsis summary line, so a screen reader either reads
      // a truncated string or (past the ellipsis) nothing at all. This region carries one complete
      // sentence and is always mounted: a live region must exist before its text changes, or the
      // change is not announced. The number is derived from the same `visible.files` the chips
      // promise, so the announcement and the list cannot disagree.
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

      // U17: always in the tree, only display-toggled. A conditional node here would shift every
      // later child index and remount the list (see the stability note above the list body).
      // A narrow sidebar can truncate a nowrap summary, but this note has its own wrapping line.
      var pausedVisible = pauseReason === "all" && ready === true;
      var pausedNote = h("div", {
        style: pausedVisible === true ? S.summaryNote : Object.assign({}, S.summaryNote, { display: "none" }),
        role: "status",
        "data-dl-paused-note": pausedVisible === true ? "1" : "0"
      }, pausedVisible === true ? t("summary.pausedAllNote") : "");

      // The honesty note is fixed, not a tooltip: the whole point of #1 is that a reader cannot
      // mistake an inferred list for a complete record.
      var coverageLine = ready ? h("div", { style: S.coverage, title: t("summary.coverage") }, t("summary.coverage")) : null;

      // Capability degradation, collected from the host's /api/config probe and from this build's
      // own optional services. The point is that a missing capability is *visible* (#14 / O01),
      // instead of showing as "the menu is a bit shorter" or "the list is empty".
      var degradedReasons = [];
      if (runtimeConfig !== null) {
        var runtimeInfo = runtimeConfig.runtime || {};
        var capabilityInfo = runtimeConfig.capabilities || {};
        if (typeof runtimeInfo.platform === "string" && runtimeInfo.platform !== "" && runtimeInfo.platform !== "win32") {
          degradedReasons.push(t("degraded.platform", { platform: runtimeInfo.platform }));
        }
        if (capabilityInfo.sessionQuery === false) degradedReasons.push(t("degraded.sessionQuery"));
        (runtimeConfig.degraded || []).forEach(function (entry) {
          if (entry === null || entry === undefined) return;
          var code = String(entry.code || "");
          if (code === "sessionQuery" && capabilityInfo.sessionQuery === false) return; // already listed
          if (code === "platform") return; // covered by runtime.platform above
          var detail = String(entry.detail || code);
          if (detail !== "") degradedReasons.push(detail);
        });
      }
      if (hostPreviewReady() === false) degradedReasons.push(t("degraded.openResource"));
      if (canJumpToSession() === false) degradedReasons.push(t("degraded.uiWorkspace"));
      // Each reason gets its own line: one long "缺什么 / 意味着什么 / 怎么办" paragraph per
      // capability is readable in a 380px sidebar, while a single joined blob was not (U4).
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
          // The whole condition set, not four loose fields: a new term reaches every card
          // automatically.
          // `conditions` carries the query too, so highlighting reads it from there instead of a
          // second prop. The separate `query:` that used to sit here was the channel that broke.
          conditions: conditions,
          usedSort: usedSort,
          createdSort: createdSort,
          modifiedSort: modifiedSort,
          splitWrites: splitOf(session.sessionId),
          usedLabel: labelOf(USED_KEYS, usedSort),
          createdLabel: labelOf(CREATED_KEYS, createdSort),
          modifiedLabel: labelOf(MODIFIED_KEYS, modifiedSort),
          // The current-session view is a single card, open by default; any other view honours the
          // per-card collapse state.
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
          // The annotations themselves, not a lookup function: an inline closure would be a new
          // identity on every render and defeat the card's memo. These two references only change
          // when the reader actually stars something or edits a note, which is when a repaint is due.
          favourites: favourites,
          notes: notes
        };
      };

      // A collapsed/empty card must not swallow the "no match" message: decide here
      // which sessions still have a row before creating any element.
      // The "counts as activity" rule lives in 80-core so it can be tested directly.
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
      // U19: "全部会话" is a page, not a complete set. When a search finds nothing the reader
      // must be told the earlier sessions were never loaded, or "没找到" reads as "不存在".
      if (scope === "all" && query !== "" && payload.truncated === true) emptyText += t("empty.earlierNotLoaded");
      // A cold load after an engine change replays every log (~4.5 s on an 82-session profile).
      // The old generic "加载中…" gave no reason to wait, so readers refreshed or gave up (U3).
      // A warm refresh keeps the terse label: it never blanks the list in the first place.
      var coldLoad = activeState.payload === null || activeState.payload === undefined;
      var placeholder = activeState.status === "error"
        ? t("empty.readFailed") + activeState.message
        : (coldLoad ? t("empty.loadingReplay") : t("preview.loading"));
      // O-09: a 0-row list under an active filter used to offer no way out except hunting for the
      // × at the far right of the condition bar. The empty state keeps its explanation verbatim
      // and gains a FULL reset (`clearAllFilters`): one click clears the type levels, the three
      // view toggles, the query AND the search draft. T9-F4: this exit is the "reset all" one, so
      // its copy says so — the condition bar's × is the narrower "clear filters, keep the term".
      // `missingCurrent` is excluded — there the list is empty for a reason filters cannot fix.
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

      // One slot that is always present in the tree: offline and "served from cache" notes
      // must not shift the list to another child index (that would remount it).
      // P0-③: a failed refresh is an error, not a warning. Give it the danger tint, an assertive
      // live region, and a REAL button (keyboard-reachable) — the old clickable text tail offered
      // no focus target and no obvious retry affordance.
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

      // Kept in the tree even when hidden: a new child index would remount the list.
      var showFilterBar = view.showFilterBar;
      // The second level appears only when a single family is selected AND that family actually
      // has more than one extension in the current data. Otherwise it would be a row of one chip
      // repeating the family the reader just clicked.
      /**
       * The tree the type panel renders: every family that still has a matching file, with its
       * extensions underneath.
       *
       * Counts are computed with the same predicate as the list, minus the type and extension
       * terms, so a number in the panel is the number of rows the reader gets after ticking it.
       */
      // Drives the reset control: either level of the type filter counts, plus "only deleted".
      //
      // P0-① The census goes through the SAME condition set as the rows, minus the two type terms:
      // a family's number is "how many rows ticking this family would add". It used to hand-filter
      // four booleans here, and that hand-written copy never learned about `favouriteOnly` — with
      // "favourites only" armed a starred .java row left the doc chip advertising 6 while clicking
      // it produced 0 rows. That is the third channel of the same defect class the deleted/inferred
      // chips were fixed for on 2026-11-25; the fix is to stop hand-assembling the predicate, so a
      // sixth term cannot drift here either.
      var censusConditions = filterConditions({ query: query, deletedOnly: deletedOnly, inferredOnly: inferredOnly, favouriteOnly: favouriteOnly, favourites: favourites });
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
        var exts = extensionCensus(censusByFamily[family], null);
        typeTree.push({
          key: family,
          count: censusByFamily[family].length,
          exts: exts
        });
      });
      // P0-② A ticked condition must never disappear from the row that owns it.
      //
      // The census answers "how many rows would this tick add", so a query or a view toggle can
      // legitimately drive a family — or one of its extensions — to 0. Pushing only census results
      // meant the chip vanished while the filter stayed armed: the panel showed a clean type row
      // and an empty list with nothing naming the culprit, and if focus was on that chip it fell
      // back to <body>, dropping keyboard readers out of the filter entirely.
      //
      // Selected families and selected extensions are therefore re-added with count 0 when the
      // census dropped them. "0 and ticked" reads as "armed but nothing left", which is exactly
      // what the empty state is about to explain.
      var censusHas = {};
      typeTree.forEach(function (entry) { censusHas[entry.key] = true; });
      var addSelectedFamily = function (name) {
        if (censusHas[name] === true) return;
        censusHas[name] = true;
        // Its ticked extensions travel with it, so the second row can still show what is armed.
        var exts = selectedExts.filter(function (pair) { return pair.family === name; })
          .map(function (pair) { return { ext: pair.ext, count: 0 }; });
        typeTree.push({ key: name, count: 0, exts: exts, selectedOnly: true });
      };
      families.forEach(addSelectedFamily);
      selectedExts.forEach(function (pair) { addSelectedFamily(pair.family); });
      // P1-③ A fixed order, not the count order. The count is still printed on every chip and still
      // drives the extension row, but the CHIP POSITIONS must not move when the data narrows: with
      // count ordering, typing one character into the search box re-ranked the row, so the chip the
      // reader was reaching for slid away mid-gesture. Selected families stay visible because
      // P0-② re-added them, and they keep their canonical position for the same reason.
      typeTree.sort(function (left, right) { return categoryRank(left.key) - categoryRank(right.key) || left.key.localeCompare(right.key); });

      // --- three inline rows -------------------------------------------------
      // Row 1: every family present in the data, wrapped, multi-select.
      // Row 2: the extensions of the families that can still be narrowed, wrapped, multi-select.
      // Row 3: the ticks themselves, each removable, with "clear" living here.
      //
      // This replaced a pop-up tree. The pop-up kept the toolbar still, but it also hid the
      // second level behind a click and made the whole feature look like a single dropdown;
      // three flat rows show the state continuously and cost no extra interaction.
      // --- P2: armed tokens, not a permanent chip grid ------------------------------
      //
      // The bar used to carry EVERY family as a chip, always. Two rows and up to 102px of vertical
      // space were spent on a control most readers touch once and then forget, and the list below
      // paid for it. What the bar has to answer instantly is "what is narrowing me right now" — that
      // is a list of armed tokens, and it is usually empty.
      //
      // Browsing (all 12 families, then one family's extensions) moved into an overlay opened by
      // "+ 添加类型". The overlay floats: opening it must not move the first file row, which is the
      // whole point of not drawing the grid inline.
      var subExtsOf = function (key) {
        return selectedExts.filter(function (pair) { return pair.family === key; })
          .map(function (pair) { return pair.ext === "" ? t("filter.noExt") : pair.ext; });
      };
      var typeBarRow = [];
      typeTree.forEach(function (family) {
        var wholeFamily = typeFilter.families[family.key] === true;
        var subExts = wholeFamily === true ? [] : subExtsOf(family.key);
        var participates = wholeFamily === true || subExts.length > 0;
        // ONLY armed conditions are tokens. This is the whole change: an unarmed family is not a
        // control in the bar any more — it lives in the picker. A bar that lists every family is a
        // bar that spends height on things the reader did not choose.
        if (participates !== true) return;
        // The number has to describe the state the chip is IN, not the family it belongs to. A
        // breadcrumb reading "doc ▸ md 6" while the list holds 5 is the same lie T1 was about, one
        // level down: with a subset ticked the count is the union of those extensions' census rows.
        var shownCount = family.count;
        if (subExts.length > 0) {
          var tickedBuckets = typeFilter.exts[family.key] || {};
          shownCount = (family.exts || []).reduce(function (total, entry) {
            return tickedBuckets[entry.ext] === true ? total + (entry.count || 0) : total;
          }, 0);
        }
        // An armed token: the family name, and — when narrowed — a breadcrumb half naming the
        // extensions, then an × that clears the condition. One shape for both states; "code" and
        // "code ▸ java" differ by a suffix, not by being different widgets.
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
          // The number describes the state the token is IN: with a subset armed it is the sum of
          // those extensions, never the whole family. A token reading 6 beside a list of 5 is the
          // exact dishonesty this rework started from.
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
              // Clearing a narrowed token clears its extensions too: "remove this condition" must
              // not leave a narrower one behind (the same rule withoutType/clearTypes holds).
              if (subExts.length > 0) { clearFamily(family.key); return; }
              pickFamily(family.key);
            }
          }, "\u00d7")
        ));
      });
      // "+ 添加类型": the only way into the overlay, and the only thing in this row when nothing is
      // armed. aria-haspopup/aria-expanded so the overlay is announced as such, not as a plain button.
      // Kept in its own variable so the compact bar below can render just this entry.
      var typeAddNode = h("button", {
        key: "tt:add",
        type: "button",
        ref: typeAddRef,
        style: picker.open === true ? S.typeAddBtnOn : S.typeAddBtn,
        "data-type-add": "1",
        // A non-modal popover, not a dialog: it does not trap focus (Tab can still leave it, which
        // is correct for a list of toggles) and declaring role="dialog" made screen readers
        // announce a modal dialog. `role="group"` + aria-expanded is the honest pair.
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
      // P2: the three view toggles move to their own row and their own role=group. They answer a
      // different question than the type tokens ("which slice am I looking at" vs "what kind of
      // file"), have a different lifetime (transient by default vs remembered), and used to be
      // announced inside the "type" group — so a screen reader read "类型" and then eleven buttons,
      // five of which were not types. The "记住视图" preference leaves this row entirely and lives in
      // the picker footer: it is set once a year, and it was taking the scarcest space in the panel.
      var viewRow = [];
      // O9 extended to the three view toggles: "0 rows and not armed" is not an action here either.
      // It looked identical to a usable toggle, so the reader pressed it to find out and got an empty
      // list. An ARMED toggle keeps the live style at 0 — pressing it is how you turn it off.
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
      /**
       * P2-08: `aria-disabled="true"` on a 0-and-unarmed chip must say WHY in its accessible
       * name, or a screen reader announces "unavailable" with no reason. Armed-and-empty keeps
       * its own, more specific wording; every other state keeps the normal label.
       */
      var viewChipLabel = function (armed, count, normal, armedEmpty) {
        if (viewChipDeadFlag(armed, count) === "1") {
          return t("filter.chipDeadReason", { label: normal });
        }
        return armed === true && count === 0 ? armedEmpty : normal;
      };

      // "Deleted only" rides at the end of the family row: it is a view over the whole list rather
      // than a type, but it belongs to the same "what am I looking at" question, and giving it a
      // row of its own made the filter bar four rows tall for a single toggle.
      // The toggle owns its own state: `aria-pressed` and the tinted background follow `deletedOnly`
      // alone, never the count. The number is information — how many rows the filter would leave —
      // so a count of 0 means "armed, but the rest of the filter excludes everything", not
      // "switched off". Binding the look to the count made the toggle appear to switch itself off
      // as soon as a type filter left no deleted rows.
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
        // Only the armed-and-empty combination gets the longer wording; an armed toggle that
        // does have matches keeps its normal label, or the tooltip would claim an empty result
        // while rows are on screen. A dead (0 and unarmed) chip explains its disabled state.
        "aria-label": viewChipLabel(deletedArmed, deletedCount, t("filter.missingTitle"), t("filter.missingArmedEmpty")),
        title: viewChipLabel(deletedArmed, deletedCount, t("filter.missingTitle"), t("filter.missingArmedEmpty")),
        onFocus: ringOn,
        onBlur: ringOff,
        onClick: function (event) {
          event.stopPropagation();
          // O9: a 0-and-unarmed toggle is a no-op — arming it can only produce an empty list. It stays
          // focusable (a real `disabled` button would silently shorten the Tab order), so the guard
          // lives here. Once armed it is live again: that is how the reader turns it back off.
          if (viewChipDeadFlag(deletedArmed, deletedCount) === "1") return;
          setDeletedOnly(function (previous) { return previous !== true; });
        }
      },
        h("span", null, t("row.missingTag")),
        // Armed with nothing to show: keep the selected tint (it IS on) and let the number say 0.
        h("span", { style: deletedArmed === true ? S.chipCountOn : S.chipCount }, String(deletedCount))
      ));

      // "Inferred only" rides beside "deleted": both are views over the whole list rather than
      // types, and both keep their tint from their own state, never from the count.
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
      // "Favourites only" (#13) rides beside the other two view toggles. It is a view, not a type,
      // and it reads its tint from its own state exactly like the other two.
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
      // (The simple/advanced switch is gone. It existed only to decide whether the extension row was
      // shown, and the overlay answers that structurally: it shows one level at a time. Keeping a
      // mode the reader has to track, to control a row they can no longer see, would be pure
      // overhead. `filterMode` is no longer read anywhere in the render tree.)
      // what asks for its breakdown. The two levels stay mutually exclusive, but that is enforced
      // on click (`withExtensionToggled` un-ticks the family) rather than by hiding the row: hiding
      // it made a selected family look like a dead end and put the extensions out of reach entirely.
      // The row is capped. An inline row has no natural ceiling, and a polyglot ledger breaks the
      // layout without one: 43 extensions at 325px wide wrapped into 13 rows and consumed 332px —
      // 44% of the panel, leaving almost nothing for the list. Everything past the cap folds behind
      // one counter, which expands in place.
      // P1-① The second row is the SUBSET of the first, so it may only offer a family that is
      // actually in play: ticked itself, or already narrowed to one of its extensions.
      //
      // It used to offer every family with 2+ extensions, and the reader could tick a foreign one —
      // "doc" ticked, click "code/java" — which UNIONs the two levels, so the list went from 6 files
      // to 8. A control labelled "narrow" that widens is the single most counter-intuitive thing
      // this area did. Restricting the row removes the affordance instead of explaining it.
      var extCandidates = [];
      var extFamilyInPlay = function (key) {
        if (typeFilter.families[key] === true) return true;
        var bucket = typeFilter.exts[key] || {};
        return Object.keys(bucket).some(function (ext) { return bucket[ext] === true; });
      };
      // The rule has a second half: when NOTHING is narrowing yet, every family's extensions are
      // offered. That is what the advanced mode promises (a full model to browse), and there is no
      // filter to widen because there is no filter. The moment one family IS narrowing, the row
      // shrinks to that family — which is exactly the state in which a foreign chip used to make the
      // list grow instead of shrink.
      var anyTypeInPlay = families.length > 0 || selectedExts.length > 0;
      typeTree.forEach(function (family) {
        if (anyTypeInPlay === true && extFamilyInPlay(family.key) !== true) return;
        family.exts.forEach(function (entry) {
          extCandidates.push({ family: family.key, entry: entry });
        });
      });
      // A ticked extension must never be hidden by the cap, or the reader could lose sight of a
      // filter that is narrowing the list: those are promoted to the front before the slice.
      var isTicked = function (candidate) {
        var bucket = typeFilter.exts[candidate.family] || {};
        return bucket[candidate.entry.ext] === true;
      };
      // Order matters three times over, and the family row's rule does NOT transfer here.
      //
      // The family row is uncapped, so a fixed order is free and it is what stops chips sliding under
      // the pointer. This row is CAPPED at 8 of a possible 43, which makes frequency ordering load-
      // bearing: alphabetical order would show "a.xxx, b.xxx" and fold the extension the project
      // actually uses. So: ticked first (a live filter must never be folded away), then most
      // frequent, then family rank and name as deterministic tie-breaks — before this, equal counts
      // fell back to arrival order, which shifted when the query changed.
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
      // Fold against the real cap always. Passing a larger limit while expanded made `hidden` 0,
      // which silently killed the "collapse" branch below — expanding was a one-way door that only
      // a page reload could undo.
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

      // Each row is a two-column grid: the label owns column 1, the chips wrap inside column 2.
      // Wrapping them as one flex row put every continuation line at x:0, misaligned with the
      // first line and leaving the "deleted" chip hanging out to the left.
      // `visible` is the text a sighted reader sees; `aria` is the group's accessibility name.
      // They differ on the first row: the label says "类型" while the group is announced as the
      // fuller "类型" (typePick) — keeping both lets the visible label stay short without the
      // region name degrading to a single ambiguous word.
      var filterRow = function (key, visible, aria, chips) {
        return h("div", { key: key, style: S.typeRowWrap, role: "group", "aria-label": aria },
          h("span", { style: S.filterLabel }, visible),
          h("div", { style: S.typeRowChips }, chips)
        );
      };

      // P2: the bar keeps ONE line in the common case — the armed tokens (often none) plus the
      // "+ 添加类型" entry — and the view toggles get their own row. Everything that used to need
      // vertical space to browse (12 families, up to 8 extensions, the mode switch) moved into the
      // overlay below, which floats and therefore never pushes the file list down.
      if (typeTree.length === 0) {
        typeBarRow.unshift(h("span", { key: "tt:none", style: S.typeEmptyInline, "data-type-empty": "1" }, t("filter.noTypes")));
      }
      // T9-F1 / O-01: the bar is the ONLY place the three view toggles (收藏 / 已删除 / 仅推断) and
      // the "+ 添加类型" entry live. Hiding the whole bar with `display:none` therefore made those
      // controls UNREACHABLE on a clean single-family ledger (`showFilterBar === false`), which is a
      // functional dead end, not a cosmetic one. `deriveViewState` must keep its contract
      // (`client-core-check:1317`: "只有一类时不必占一行"), so the fix is here in the render layer
      // only: when the bar would be hidden, draw a COMPACT single row instead — just the
      // "+ 添加类型" entry plus the view toggles (the armed-token area is empty in this state, so it
      // has nothing to show and is omitted, along with the divider). Styles stay on S.filterBar with
      // a slightly tighter padding; no new style token is introduced.
      var barCompact = showFilterBar !== true;
      // T9R2-1: the compact row exists only to keep "+ 添加类型" and the three view toggles
      // reachable. Before data arrives (cold load) or on an empty ledger there is no type to add
      // and every count is 0 — three dead chips are noise, not reachability. Mirror the pre-T7
      // behaviour: keep the node at the same child index (so the list is never remounted) and hide
      // it with display:none; `filterBarRef` stays valid for the picker's positioning.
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
        // ONE row, two groups. Type tokens and the view toggles answer different questions, so they
        // keep separate role=group containers (a screen reader names each), but they share a line:
        // at rest that line is "类型 ＋添加类型 · 视图 已删除 仅推断 收藏" and it costs 24px, where the
        // old model cost 56px for the same information.
        //
        // The labels are inline spans inside the row rather than a fixed first column: with a shared
        // grid the row would be as wide as the longest label, and "视图" alone would indent every
        // token by the width of "类型".
        h("div", { style: S.typeBarRow },
          h("div", { style: S.typeRowChips, role: "group", "aria-label": t("filter.typePick") }, barTypeChips),
          // A hairline, not the word "视图". At 380px the two labels were what pushed the row into
          // a second line, and neither made anything clearer: the group's accessible name already
          // says "视图", and the only control in the type half says "添加类型" in full. The rule
          // marks the boundary visually; the two role=group containers carry it semantically.
          // In the compact row the two halves are already tight, so the rule is dropped.
          viewRow.length === 0 || barCompact === true ? null : h("span", { style: S.filterGroupDivider, "data-view-group": "1", title: t("filter.viewGroupTitle"), "aria-hidden": "true" }),
          viewRow.length === 0 ? null : h("div", { style: S.typeRowChips, role: "group", "aria-label": t("filter.viewGroupLabel") }, viewRow)
        )
      );

      /**
       * The type picker overlay (P2).
       *
       * Two levels in one container, one at a time: the 12-family grid, or the extensions of the
       * family the reader just opened. That is the whole reason the old two-row model existed, and
       * an overlay answers it without spending any height on the panel — "which extensions does
       * Markdown have" is a question you ask once, while "what is filtering me" is asked constantly.
       *
       * Level state is `picker.panel`; when the family it names is no longer in the census the
       * render falls back to the grid (derived, not corrected in an effect, so there is no flash).
       */
      var pickerPanelFamily = picker.panel;
      if (pickerPanelFamily !== null) {
        var stillThere = typeTree.some(function (entry) { return entry.key === pickerPanelFamily; });
        if (stillThere !== true) pickerPanelFamily = null;
      }
      // The term the reader typed, matched against both the family label and its extension names, so
      // "yml" finds the config family and "java" finds the code family — the two ways people look.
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
        // "All of this family" is a real choice at this level: without it the only way back from
        // "code/java" to "code" would be to leave the overlay and click the token in the bar.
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
      // Where the overlay sits: right under the filter bar, so it reads as "opened from that row".
      // Measured from the render tree rather than guessed, because the bar's height depends on the
      // theme (compact vs card) and on how many rows are armed.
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
        // role="group", not role="dialog": this is a non-modal popover with no focus trap, and a
        // dialog role made screen readers announce a modal that does not exist. Escape still
        // closes it and focus still returns to the trigger (see closePicker).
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
          // P1-05: S.typePickerSearch deliberately suppresses the UA outline (it reads as an
          // error box on a popover), but it had no replacement — Tab back into the field left
          // no visible focus at all. ringOn/ringOff write the theme-derived focus ring.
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
          // "记住视图" lives here: it is a preference about reopening the panel, not a filter, and it
          // was taking one of the two most contended slots in the bar.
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

      /**
       * The one always-present "active conditions" bar (#5). Every condition that narrows the list
       * appears as its own chip with an ×; the scope is stated as plain text; "clear" is the single
       * reset. Nothing can narrow the list without being visible here — the defect class that made
       * the filter panel churn for two releases.
       */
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
      // An unrecognised date never narrows the list, but it must not look as if it did (U1).
      // The chip sits AFTER the query chip so the first × in the bar still clears the whole query.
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
      // Date basis and the copyable fix sit on their own full-width line. It is present whenever a
      // date token exists — a correct filter also needs the "最近活动, not 创建时间" explanation,
      // and a broken one needs a visible example rather than a tooltip nobody opens (U1).
      var dateHint = dateTerms.length === 0 ? null : h("div", {
        style: S.conditionHint,
        "data-date-hint": invalidDates.length > 0 ? "invalid" : "active"
      },
        (invalidDates.length > 0 ? t("condition.dateInvalidExample") + t("ui.sep") : "") + t("condition.dateBasis")
      );
      // Version / platform / compatibility are printed in the panel, not only in a tooltip: a
      // reader on an unsupported host must be able to name the exact build in a bug report (U4).
      var runtimeLine = h("div", { style: S.conditionHint, "data-runtime-info": "1" },
        t("toolbar.runtimeInfo", {
          version: "v" + ((runtimeConfig && runtimeConfig.plugin && runtimeConfig.plugin.version) || "?"),
          platform: (runtimeConfig && runtimeConfig.runtime && runtimeConfig.runtime.platform) || "?",
          compat: (runtimeConfig && runtimeConfig.compatibility && runtimeConfig.compatibility.dsh) || "?"
        })
      );
      // U7: three real examples teach field prefixes, negation and dates in one click. Keeping the
      // panel inside the condition bar means the top-level child order (and its remount-sensitive
      // list slot) never changes when the help opens.
      var applyExample = function (text) {
        // N5: setQuery narrows the list; the hook's seed channel puts the SAME text into the
        // visible input. This must NOT touch searchToken — that token means "clear the draft"
        // and used to wipe the backfill immediately (the U7 × U8 regression).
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
        // U8: state which terms survive a reopen, so a changed filter is never mistaken for
        // changed data. Plain text, not a button — the condition bar's button count is a UI
        // contract (no clear action when nothing is active).
        h("div", { style: S.conditionHint, "data-state-scope": "1" },
          rememberViews === true ? t("filter.scopeRemembered") : t("filter.scopeTransient")),
        syntaxPanel,
        runtimeLine
      );

      return h("div", { "data-doc-ledger-root": "1", style: S.root, onClick: function () { if (menu !== null) setMenu(null); } },
        header,
        degradedNotice,
        summaryLine,
        // Sits immediately after the visual summary it mirrors, and flips ready/not-ready in the
        // same step, so the child-index contract below is untouched.
        announceLine,
        pausedNote,
        coverageLine,
        notice,
        filterBar,
        // Rendered as a sibling of the bar rather than inside it: it is absolutely positioned
        // within the panel root, and being outside the bar keeps the bar's own child indexes stable.
        pickerNode,
        conditionBar,
        h("div", { ref: listRef, style: S.list, onScroll: onListScroll, "data-dl-scroll": "1" }, body),
        h(Menu, { menu: menu, onPick: act, onClose: function () { setMenu(null); } }),
        renderModal(),
        renderNoteEditor(),
        renderUses(),
        // U14: hidden picker for annotations JSON. Kept AFTER the search input in the DOM so the
        // first `input` in the panel remains the search box (a headless UI contract).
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

    /**
     * Turn on the client diagnostics channel when the plugin runs with `debug: true`.
     *
     * `report()` gates on `window.__DOC_LEDGER_DEBUG__`, but nothing in the bundle can read the
     * host config: the client is evaluated in the browser against a Loader entry it cannot see.
     * Before this, all seventeen report() call sites were dead and the host's client log only
     * ever held stale lines. The host now answers `/api/config`, and this is the one place that
     * sets the flag, early enough for the startup reports that follow.
     *
     * Fire-and-forget on purpose: diagnostics must not delay (or be able to block) mounting.
     */
    function enableDiagnostics() {
      if (typeof window === "undefined" || typeof fetch !== "function") return;
      try {
        fetch(BASE + "/api/config").then(function (response) {
          return response.ok ? response.json() : null;
        }).then(function (payload) {
          var data = payload && payload.data ? payload.data : null;
          // The same answer also carries the runtime facts the degraded banner needs, so it is
          // stored here once instead of each component fetching /api/config on its own.
          setRuntimeConfig(data);
          // Resolves the queue either way: true flushes it, false discards it. Leaving the
          // flag undefined would keep buffering forever.
          reportEnable(data !== null && data.debug === true);
        }).catch(function () {
          /* a missing endpoint only costs the diagnostics channel */
          reportEnable(false);
        });
      } catch (error) {
        /* diagnostics must never break apply */
      }
    }

    function applyInner(ctx) {
      enableDiagnostics();
      // N1: install the single scrollbar <style> tag before the panel renders. The rules are
      // static and read colours from CSS custom properties set inline on each scroll container,
      // so one tag serves every theme and both light/dark schemes; idempotent by id.
      try { installScrollbarStyles(); } catch (error) { /* cosmetic: never block mounting */ }
      // Install the host translator BEFORE any dictionary registration / render, so
      // evaluation-time constants (category labels, sort labels) and TabTitle all see it.
      setFallback({ zh: zh, en: en });
      setTranslator(ctx.locale.bind(NS), readActiveLocale(ctx));
      // Follow the host's appearance. DSH marks the scheme on <html>/<body> and emits
      // `theme/change`; the CSS variables the palette reads update by themselves, and this
      // listener repaints the panel so a derived value cannot lag behind.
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

      // A user can also flip the OS scheme while DSH follows `system`; that never emits
      // theme/change, so the media query is watched as well.
      ctx.effect(function () {
        if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
        var query = window.matchMedia("(prefers-color-scheme: dark)");
        var onChange = function () {
          try { refreshStyles(); } catch (error) { /* repaint is best effort */ }
        };
        if (typeof query.addEventListener === "function") {
          query.addEventListener("change", onChange);
          return function () { query.removeEventListener("change", onChange); };
        }
        return undefined;
      }, "doc-ledger: os scheme change");

      ctx.effect(function () {
        return ctx.locale.register(NS, { zh: zh, en: en });
      }, "doc-ledger: dictionaries");

      // Follow language switches at runtime. Registering dictionaries does NOT emit
      // locale/change (boot does that once per package), so listening here only reacts to a
      // real switch; Intl.PluralRules is rebuilt for the new tag on the next t() call.
      ctx.effect(function () {
        if (typeof ctx.on !== "function") return undefined;
        return ctx.on("locale/change", function (snapshot) {
          try {
            var next = snapshot !== null && typeof snapshot === "object" ? snapshot.active : snapshot;
            setTranslator(ctx.locale.bind(NS), typeof next === "string" ? next : readActiveLocale(ctx));
          } catch (error) {
            report("locale-change-error", (error && error.message) || error);
          }
        });
      }, "doc-ledger: locale change");

      function registerTab() {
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
            return ctx.sidebarRightTabs.register(attempts[i]);
          } catch (error) {
            lastError = error;
          }
        }
        throw lastError;
      }

      // `openResource` is the host's own "open this file in the document preview"
      // door; capturing the service here keeps the component free of service lookups
      // (and of the cordis guard that a bare `ctx.get` inside a render path can trip).
      try {
        hostSidebar = ctx.sidebarRight ?? null;
      } catch (error) {
        hostSidebar = null;
      }
      report("apply", "host-preview:" + (hostPreviewReady() ? "yes" : "no"));

      // Session jumping is optional: `uiWorkspace` is a host client service this plugin
      // may not have on older builds, and `ctx.inject` keeps the plugin mounted either way.
      ctx.inject(["uiWorkspace"], function (injected) {
        ctx.effect(function () {
          try {
            workspaceNav = injected.uiWorkspace ?? null;
          } catch (error) {
            workspaceNav = null;
          }
          report("apply", "session-nav:" + (canJumpToSession() ? "yes" : "no"));
          return function () { workspaceNav = null; };
        }, "doc-ledger: session nav");
      });

      ctx.effect(function () {
        report("apply", "before-tab");
        var dispose = registerTab();
        report("apply", "tab-ok");
        return dispose;
      }, "doc-ledger: tab type");

      ctx.effect(function () {
        return ctx.slots.inject("sidebar.right.pane.tab", function () {
          return ctx.slots.register({ name: "sidebar.right.pane.tab", key: TAB_ID, locale: NS }, Frame);
        });
      }, "doc-ledger: tab body");

      ctx.effect(function () {
        return ctx.slots.inject("sidebar.right.pane.tab.title", function () {
          return ctx.slots.register({ name: "sidebar.right.pane.tab.title", key: TAB_ID }, TabTitle);
        });
      }, "doc-ledger: tab title");

      ctx.inject(["shortcuts"], function (ctx) {
        ctx.effect(function () {
          try {
            return ctx.shortcuts.register({
              id: "doc-ledger.open",
              label: function () { return t("guide.title"); },
              aliases: ["documents", "doc ledger", "文档", "文档台账"],
              run: function () { ctx.sidebarRight.openTab(KIND); }
            });
          } catch (error) {
            return undefined;
          }
        }, "doc-ledger: shortcut");
      });
    }

    report("eval", "bundle-evaluated");
    exports.apply = apply;
    exports.inject = ["slots", "locale", "sidebarRightTabs", "sidebarRight"];
    return module.exports;
  }
});
