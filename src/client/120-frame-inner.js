    function FrameInner(props) {
      var h = react.createElement;
      // Subscribe to the style theme: setStyleTheme swaps S, and this hook re-renders
      // every mounted component that reads S. The hook also pins the current S on each
      // render so a theme switch does not need a reload.
      useStyles();
      var sessionId = readSessionId(props);
      report("session", String(sessionId));

      var scopeState = react.useState("current");
      var scope = scopeState[0];
      var setScope = scopeState[1];

      var queryState = react.useState("");
      var query = queryState[0];
      var setQuery = queryState[1];
      var searchRef = react.useRef(null);
      // The search box owns its draft; clearing the query from the condition bar needs a signal,
      // otherwise the input would keep showing a term that no longer filters anything.
      var searchTokenState = react.useState(0);
      var searchToken = searchTokenState[0];
      var setSearchToken = searchTokenState[1];
      var exportRef = react.useRef({ sessions: [], scope: "current", query: "" });

      var usedSortState = react.useState(function () { return loadPref("usedSort", { key: "lastUsed", dir: "desc" }); });
      var usedSort = usedSortState[0];
      var setUsedSort = usedSortState[1];

      var createdSortState = react.useState(function () { return loadPref("createdSort", { key: "createdAt", dir: "desc" }); });
      var createdSort = createdSortState[0];
      var setCreatedSort = createdSortState[1];

      var modifiedSortState = react.useState(function () { return loadPref("modifiedSort", { key: "updatedAt", dir: "desc" }); });
      var modifiedSort = modifiedSortState[0];
      var setModifiedSort = modifiedSortState[1];

      var splitWritesState = react.useState(function () { return loadPref("splitWrites", false) === true; });
      var splitWrites = splitWritesState[0];
      var setSplitWrites = splitWritesState[1];

      var separateState = react.useState(function () { return loadPref("separate", true) !== false; });
      var separate = separateState[0];
      var setSeparate = separateState[1];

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
      var BUILD_TAG = "__DOC_LEDGER_BUILD__";

      var themeState = react.useState(function () { return loadPref("styleTheme", "card"); });
      var theme = themeState[0];
      var setTheme = themeState[1];
      react.useEffect(function () {
        setStyleTheme(theme);
      }, [theme]);

      // Both filter levels are one value, so their relationship cannot be forgotten: see
      // `typeFilterOf` in 80-core. A family and its own extensions are mutually exclusive there.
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
      var extExpandedState = react.useState(false);
      var extExpanded = extExpandedState[0];
      var setExtExpanded = extExpandedState[1];

      var families = familiesOf(typeFilter);
      var familyKey = families.join(",");
      var typeKeys = families;
      var typeKey = familyKey;
      var selectedExts = extensionsOf(typeFilter);
      var extKey = selectedExts.map(function (pair) { return pair.family + "/" + pair.ext; }).join(",");
      var persistTypeFilter = function (next) {
        savePref("typeFilter", familiesOf(next));
        savePref("extFilterPairs", extensionsOf(next));
      };
      // One stable object per selection, so memoised cards are not invalidated by a re-render.
      var typeSet = react.useMemo(function () {
        if (typeKey === "") return null;
        var set = {};
        typeKeys.forEach(function (key) { set[key] = true; });
        return set;
      }, [typeKey]);
      var extSet = react.useMemo(function () {
        if (extKey === "") return null;
        var set = {};
        selectedExts.forEach(function (pair) {
          set[pair.family] = set[pair.family] || {};
          set[pair.family][pair.ext] = true;
        });
        return set;
      }, [extKey]);

      // Which cards may build their rows: only those near the scroll position (plus
      // anything already built). Forty-three expanded cards would otherwise commit
      // ~8 000 nodes in one go, and none of them is on screen.
      var listRef = react.useRef(null);
      var mountedRef = react.useRef(new Set());
      var scrollRafRef = react.useRef(null);
      var mountTickState = react.useState(0);
      var setMountTick = mountTickState[1];
      /** The in-flight "expand every card" job, so a second click can cancel it. */
      var expandJobRef = react.useRef(null);
      /** True while a chunked expansion runs, so the button can offer "全部折叠" again. */
      var bulkState = react.useState(false);
      var bulkBusy = bulkState[0];
      var setBulkBusy = bulkState[1];

      // "只看已删除" is a transient drill-down, not a remembered preference.
      var deletedState = react.useState(false);
      var deletedOnly = deletedState[0];
      var setDeletedOnly = deletedState[1];

      // "Only inferred" is the honesty drill-down: rows whose creation the engine guessed. It is
      // a view term, counted through the same condition set the rows use (see countInferred).
      var inferredState = react.useState(false);
      var inferredOnly = inferredState[0];
      var setInferredOnly = inferredState[1];

      // Favourites and notes (#13). Stored in localStorage, keyed by absolute path: they are the
      // reader's own annotations about a document, not evidence from the log, so they never touch
      // the ledger or the cache — and they survive a refresh, a session switch and an upgrade.
      var favouritesState = react.useState(function () { return favouriteList(loadPref("favourites", [])); });
      var favourites = favouritesState[0];
      var setFavourites = favouritesState[1];
      var notesState = react.useState(function () { return loadPref("notes", {}) || {}; });
      var notes = notesState[0];
      var setNotes = notesState[1];
      // "Only favourites" is a view term like "only deleted": transient, not remembered, and it
      // narrows through the one condition set so its chip count and its rows cannot disagree.
      var favouriteOnlyState = react.useState(false);
      var favouriteOnly = favouriteOnlyState[0];
      var setFavouriteOnly = favouriteOnlyState[1];
      react.useEffect(function () { savePref("favourites", favourites); }, [favourites]);
      react.useEffect(function () { savePref("notes", notes); }, [notes]);

      // The simple/advanced filter switch (#4's low-risk subset). Simple is the default: one row of
      // families plus, at the end of that row, the "clear" action whenever anything is active.
      // Extensions expand in place only while a selection needs them, so no active condition can
      // become invisible — the defect class the whole panel was rebuilt for in 0.6.0.
      var filterModeState = react.useState(function () {
        return loadPref("filterMode", "simple") === "advanced" ? "advanced" : "simple";
      });
      var filterMode = filterModeState[0];
      var setFilterMode = filterModeState[1];
      react.useEffect(function () { savePref("filterMode", filterMode); }, [filterMode]);

      // "Load earlier" asks the host for more sessions than the default page size.
      var limitState = react.useState(function () { return Number(loadPref("sessionLimit", 0)) || 0; });
      var sessionLimit = limitState[0];
      var setSessionLimit = limitState[1];

      var cardOpenState = react.useState({});
      var cardOpen = cardOpenState[0];
      var setCardOpen = cardOpenState[1];

      var sectionOpenState = react.useState({});
      var sectionOpen = sectionOpenState[0];
      var setSectionOpen = sectionOpenState[1];

      var dataState = react.useState({ status: "loading" });
      var data = dataState[0];
      var setData = dataState[1];

      var previewState = react.useState(null);
      var preview = previewState[0];
      var setPreview = previewState[1];
      var previewRef = react.useRef(null);
      previewRef.current = preview;
      /** Monotonic id of the newest preview request; older responses are dropped. */
      var previewToken = react.useRef(0);
      var preRef = react.useRef(null);
      var modalRef = react.useRef(null);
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
      var previewWasOpen = react.useRef(false);

      // The operation drawer (#10 phase 2): null when closed, otherwise the fetched timeline of
      // one file. It is not a modal — the row it came from stays visible and interactive.
      var usesState = react.useState(null);
      var uses = usesState[0];
      var setUses = usesState[1];
      // The global key handler must see the newest drawer without re-subscribing on every fetch.
      var usesRef = react.useRef(null);
      usesRef.current = uses;

      var previewAppsState = react.useState([]);
      var previewApps = previewAppsState[0];
      var setPreviewApps = previewAppsState[1];

      var previewMenuState = react.useState(false);
      var previewMenu = previewMenuState[0];
      var setPreviewMenu = previewMenuState[1];

      var menuState = react.useState(null);
      var menu = menuState[0];
      var setMenu = menuState[1];

      var toastState = react.useState(null);
      var toast = toastState[0];
      var setToast = toastState[1];

      // Host facts and capability probes arrive from /api/config (see 30-network): the banner
      // below the header and the toolbar's experimental tag read them, and a late answer repaints.
      var runtimeState = react.useState(function () { return runtimeConfigInfo(); });
      var runtimeConfig = runtimeState[0];
      var setRuntimeConfig = runtimeState[1];
      react.useEffect(function () {
        return onRuntimeConfig(function (info) { setRuntimeConfig(info); });
      }, []);

      // Persist the view switches; they are cheap to store and annoying to lose.
      react.useEffect(function () { savePref("usedSort", usedSort); }, [usedSort.key, usedSort.dir]);
      react.useEffect(function () { savePref("createdSort", createdSort); }, [createdSort.key, createdSort.dir]);
      react.useEffect(function () { savePref("modifiedSort", modifiedSort); }, [modifiedSort.key, modifiedSort.dir]);
      react.useEffect(function () { savePref("splitWrites", splitWrites); }, [splitWrites]);
      react.useEffect(function () { savePref("separate", separate); }, [separate]);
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
       * page, and it is not guaranteed under a desktop `file://` origin. So the failure path is
       * not an error dialog: it falls back to the clipboard, which always works, and says so.
       * The filename carries the scope and the timestamp so two exports cannot overwrite silently.
       */
      var downloadText = function (text, format) {
        var stamp = fmtTime(Date.now()).replace(/[^0-9]/g, "");
        var name = "doc-ledger-" + (exportRef.current && exportRef.current.scope === "all" ? "all" : "current") + "-" + (stamp || "export") + "." + (format === "csv" ? "csv" : format === "md" ? "md" : "txt");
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

      var csvCell = function (value) {
        var text = String(value === null || value === undefined ? "" : value);
        return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
      };

      /**
       * The plain-language filter summary carried by every export format.
       *
       * #12's zero-cost half: the exported text must say which conditions produced it and that the
       * ledger is inferred, or a pasted Markdown table becomes a number nobody can reproduce.
       */
      var exportFilters = function (data) {
        var cond = data.conditions || {};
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
        return parts.length === 0 ? t("export.metaNone") : parts.join(" · ");
      };
      var exportMeta = function (data) {
        var scopeLabel = data.scope === "all" ? t("export.scopeAll") : t("export.scopeCurrent");
        return [
          t("export.metaHeader", { scope: scopeLabel, time: fmtTime(data.generatedAt) }),
          t("export.metaFilters", { filters: exportFilters(data) }),
          t("export.metaCoverage")
        ];
      };

      var buildExport = function (format) {
        var data = exportRef.current || { rows: [] };
        var rows = data.rows || [];
        var meta = exportMeta(data);
        if (format === "paths") return meta.concat(rows.map(function (row) { return row.file.path; })).join("\n");
        if (format === "summary") {
          var used = rows.filter(function (row) { return (row.file.reads || 0) > 0; }).length;
          var createdRows = rows.filter(function (row) { return row.file.created === "confirmed" || row.file.created === "inferred"; }).length;
          return meta.concat([
            t("export.titlePrefix") + (data.scope === "all" ? t("export.scopeAll") : t("export.scopeCurrent")) +
              (data.query ? t("export.query", { q: data.query }) : "") +
              t("export.lines", { lines: rows.length, used: used, created: createdRows })
          ]).join("\n");
        }
        var header = format === "csv"
          ? [t("export.colSession"), t("export.colFile"), t("export.colRel"), t("export.colAbs"), t("export.colRead"), t("export.colWrite"), t("export.colCreated"), t("export.colUpdated"), t("export.colVia"), t("export.colNote")]
          : [t("export.colSession"), t("export.colFile"), t("export.colRel"), t("export.colRead"), t("export.colWrite"), t("export.colCreatedShort"), t("export.colModified"), t("export.colVia"), t("export.colNote")];
        if (format === "csv") {
          return meta.concat([header.map(csvCell).join(",")], rows.map(function (row) {
            return [row.sessionTitle, row.file.name, row.file.rel, row.file.path, row.file.reads || 0, row.file.writes || 0, fmtTime(row.file.createdAt), fmtTime(row.file.updatedAt), row.file.via || "", (row.favourite === true ? "* " : "") + (row.note || "")].map(csvCell).join(",");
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
            row.file.via || ""
          ].join(" | ") + " |");
        });
        return lines.join("\n");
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
            { label: t("export.downloadCsv"), action: { kind: "download", format: "csv" } }
          ]
        });
      };

      /**
       * Loads (or reloads) the body of one file. `token` guards against the older
       * response of a previous file landing in the dialog that is open now, which is
       * what a fast A-then-B double click used to do.
       */
      var loadPreviewBody = function (file, token) {
        getJson("/api/file?path=" + encodeURIComponent(file.path), { cache: "default" }).then(function (payload) {
          if (previewToken.current !== token) return;
          setPreview({
            file: file,
            path: file.path,
            name: file.name,
            status: "ok",
            text: payload.text,
            truncated: payload.truncated === true,
            bytes: payload.bytes,
            shown: payload.shown,
            lines: payload.lines,
            encoding: payload.encoding,
            replacements: payload.replacements,
            binary: payload.binary === true,
            loadedAt: Date.now()
          });
        }).catch(function (error) {
          if (previewToken.current !== token) return;
          setPreview({ file: file, path: file.path, name: file.name, status: "error", text: String((error && error.message) || error) });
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
        openPreview(file);
      };

      var openPreview = function (file) {
        var token = previewToken.current + 1;
        previewToken.current = token;
        setPreview({ file: file, path: file.path, name: file.name, status: "loading" });
        setPreviewMenu(false);
        setPreviewApps([]);
        // The host caches this per extension for 10 minutes, so the split button keeps
        // its program name and icon without a registry walk on every preview.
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
        if (action.kind === "quick") { openPreview(file); return; }
        if (action.kind === "copy") { copyText(file.path, t("toast.copiedPath")); return; }
        if (action.kind === "uses") { openUses(file); return; }
        if (action.kind === "favourite") {
          var marked = isFavourite(favourites, file.path) === false;
          setFavourites(withFavourite(favourites, file.path, marked));
          notify(marked ? t("toast.favouriteAdded") : t("toast.favouriteRemoved"));
          return;
        }
        if (action.kind === "note") { editNote(file); return; }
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
          items: keys.map(function (key) {
            return {
              // The key table stores i18n KEYS, not labels: reading it directly here printed
              // "sort.lastUsed" in the menu. The pure-function tests could not see this (the table
              // was correct; the render site forgot to translate), which is exactly what the
              // headless UI regression exists to catch.
              label: t(key.label),
              current: current.key === key.key,
              action: { kind: "sort", target: target, key: key.key }
            };
          })
        });
      };

      var buildFileItems = function (file, list) {
        // A deleted file has no bytes for the host preview to read, so it keeps the
        // modal (which explains why) and the menu does not offer a dead action.
        var canHost = hostPreviewReady() && file !== null && file !== undefined && file.exists !== false;
        var items = [];
        if (canHost) items.push({ label: t("menu.previewInSidebar"), title: t("menu.previewInSidebarDetail"), action: { kind: "preview", file: file } });
        items.push({ label: canHost ? t("menu.quick") : t("menu.preview"), title: t("menu.quickDetail"), action: { kind: "quick", file: file } });
        items.push({ sep: true });
        items.push({ label: t("menu.openWith"), labelOnly: true });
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
        // The engine's per-call timeline (#10 phase 2). It is a read-only view of data the ledger
        // already had, so it sits with the other read actions rather than under "打开方式".
        items.push({ label: t("menu.uses"), title: t("menu.usesTitle"), action: { kind: "uses", file: file } });
        // The label states the action, not the state, and the star glyph carries the state: an
        // entry that says "Favourite" while the row is already starred reads as a no-op.
        items.push({
          label: (isFavourite(favourites, file.path) ? "\u2605 " : "\u2606 ") + t("menu.favourite"),
          title: t("menu.favouriteTitle"),
          action: { kind: "favourite", file: file }
        });
        items.push({
          label: t("menu.note") + (noteOf(notes, file.path) !== "" ? t("menu.noteHas") : ""),
          title: t("menu.noteTitle"),
          action: { kind: "note", file: file }
        });
        return items;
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
        var items = [
          { label: t("menu.copySessionName"), action: { kind: "copySessionName", session: session } },
          { label: t("menu.copySessionId"), action: { kind: "copySessionId", session: session } }
        ];
        if (canJumpToSession()) {
          items.push({ sep: true });
          items.push({ label: t("menu.jumpToSession"), action: { kind: "jumpSession", session: session } });
          // Subagent lineage: the parent id rides on the session payload, the children are
          // whatever else is loaded and names this session as its parent.
          var parent = sessionById(session.parentSessionId);
          if (typeof session.parentSessionId === "string" && session.parentSessionId !== "") {
            items.push({
              label: parent !== null ? t("menu.jumpToParentWith") + (parent.title || parent.sessionId) : t("menu.jumpToParent"),
              action: { kind: "jumpSession", session: parent !== null ? parent : { sessionId: session.parentSessionId, title: session.parentSessionId } }
            });
          }
          childSessionsOf(session.sessionId).slice(0, 5).forEach(function (child) {
            items.push({
              label: t("menu.jumpToChildWith") + (child.title || child.sessionId),
              action: { kind: "jumpSession", session: child }
            });
          });
        }
        return items;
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

      // The "全部会话" payload is heavy, so it is fetched only when the view needs it.
      var allDataState = react.useState({ status: "idle", payload: null });
      var allData = allDataState[0];
      var setAllData = allDataState[1];
      var scopeRef = react.useRef(scope);
      scopeRef.current = scope;

      // Last revision per view: a poll that brings the same revision must not re-render
      // the list.
      var revRef = react.useRef({});
      var offlineState = react.useState(null);
      var offline = offlineState[0];
      var setOffline = offlineState[1];

      /**
       * options.silent: keep the current payload on screen while the new one arrives.
       * Polling must always be silent — a spinner every 8 s would unmount the list
       * (and the preview modal) and throw away the scroll position.
       */
      var fetchScope = function (target, alive, options) {
        var opts = options || {};
        var query = target === "current" && sessionId
          ? "?scope=current&session=" + encodeURIComponent(sessionId)
          : "?scope=all";
        var limit = opts.limit !== undefined ? opts.limit : sessionLimit;
        if (target === "all" && limit > 0) query += "&limit=" + encodeURIComponent(limit);
        if (opts.force === true) query += "&force=1";
        var setter = target === "all" ? setAllData : setData;
        if (opts.silent !== true) {
          setter(function (previous) { return { status: "loading", payload: previous ? previous.payload : null }; });
        }
        getJson("/api/all" + query).then(function (payload) {
          if (!alive()) return;
          setOffline(null);
          var unchanged = payload.rev !== undefined && payload.rev === revRef.current[target];
          if (unchanged === true && opts.silent === true) {
            // Nothing changed: keep the existing element tree untouched.
            report("data", "unchanged " + target);
            return;
          }
          revRef.current[target] = payload.rev;
          setter({ status: "ok", payload: payload });
          report("data", target + " ok sessions=" + (payload.sessions || []).length + " partial=" + (payload.partial === true) + " rev=" + payload.rev);
        }).catch(function (error) {
          if (!alive()) return;
          // A failed background refresh keeps the last good payload; the summary line says
          // so instead of silently showing stale data.
          if (opts.silent === true) {
            setOffline((error && error.message) || String(error));
            report("data-error", "silent: " + ((error && error.stack) || error));
            return;
          }
          setter({ status: "error", message: (error && error.message) || String(error) });
          report("data-error", (error && error.stack) || error);
        });
      };

      react.useEffect(function () {
        var live = true;
        var alive = function () { return live; };
        setAllData({ status: "idle", payload: null });
        fetchScope("current", alive, {});
        // Poll the cheap scope only, never while hidden, never while a preview is open,
        // and not at all when the user turned auto-refresh off.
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
        if (scope !== "all" || allData.status !== "idle") return;
        fetchScope("all", function () { return true; }, {});
      }, [scope, allData.status]);

      // Closing the preview catches up on whatever was skipped while it was open.
      react.useEffect(function () {
        if (preview !== null) { previewWasOpen.current = true; return; }
        if (previewWasOpen.current !== true) return;
        previewWasOpen.current = false;
        fetchScope(scopeRef.current, function () { return true; }, { silent: true });
      }, [preview]);

      react.useEffect(function () {
        if (toast === null) return undefined;
        var timer = setTimeout(function () { setToast(null); }, 4000);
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
          if (usesRef.current !== null) { setUses(null); return; }
          if (menu !== null && menu !== undefined) { setMenu(null); return; }
          if (preview !== null) { setPreview(null); return; }
        };
        window.addEventListener("keydown", onKey);
        return function () { window.removeEventListener("keydown", onKey); };
      }, [menu, preview, previewMenu]);


      /**
       * The preview lives outside the data-view branch: a refresh (or a load error)
       * must never unmount the modal, otherwise the reader loses its scroll position.
       */
      var renderModal = function () {
        if (preview === null) return null;
        var defaultApp = null;
        for (var appIndex = 0; appIndex < previewApps.length; appIndex++) {
          if (previewApps[appIndex].isDefault) { defaultApp = previewApps[appIndex]; break; }
        }
        var defaultLabel = defaultApp !== null ? defaultApp.label : t("preview.defaultApp");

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

        // Truncation and undecodable bytes are shown as a notice row instead of being
        // appended to the body, where they were easy to miss and got copied along.
        var notices = [];
        if (preview.truncated === true) {
          notices.push(t("preview.truncated", { shown: fmtBytes(preview.shown), total: fmtBytes(preview.bytes) }));
        }
        if (preview.replacements > 0) notices.push(t("preview.undecodable", { n: preview.replacements }));
        var previewNotice = notices.length === 0 ? null : h("div", { style: S.modalWarn }, notices.join(t("ui.sep")));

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
                    onClick: function (event) { event.stopPropagation(); setPreviewMenu(!previewMenu); }
                  }, "▾"),
                  previewMenu === true ? h("div", { style: S.dropdown },
                    previewApps.length === 0 ? h("div", { style: S.menuLabel }, t("menu.noApps")) : null,
                    previewApps.map(function (app) {
                      return h("div", {
                        key: app.exe,
                        style: S.menuItem,
                        title: app.exe,
                        role: "menuitem",
                        tabIndex: 0,
                        onFocus: ringOn,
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
                      onFocus: ringOn,
                      onBlur: ringOff,
                      onKeyDown: onActivate(function () { setPreviewMenu(false); act({ kind: "choose", file: preview }); }),
                      onClick: function () { setPreviewMenu(false); act({ kind: "choose", file: preview }); }
                    }, t("menu.chooseOther")),
                    h("div", {
                      style: S.menuItem,
                      role: "menuitem",
                      tabIndex: 0,
                      onFocus: ringOn,
                      onBlur: ringOff,
                      onKeyDown: onActivate(function () { setPreviewMenu(false); act({ kind: "reveal", file: preview }); }),
                      onClick: function () { setPreviewMenu(false); act({ kind: "reveal", file: preview }); }
                    }, t("menu.reveal"))
                  ) : null
                ),
                // Escape hatch from the modal into the host's full preview (images,
                // PDFs, Office, rendered markdown) — never offered for a deleted file.
                hostPreviewReady() && preview.file !== null && preview.file !== undefined && preview.file.exists !== false ? h("button", {
                  style: S.button,
                  title: t("preview.sidebarTitle"),
                  onClick: function () {
                    if (hostPreviewOpen(preview.file, sessionId)) setPreview(null);
                  }
                }, t("preview.sidebar")) : null,
                h("button", {
                  style: S.button,
                  title: t("preview.reloadTitle"),
                  onClick: refreshPreview
                }, t("toolbar.refresh")),
                h("button", {
                  style: S.button,
                  title: preview.truncated === true ? t("preview.copyTruncated") : t("preview.copyContent"),
                  onClick: function () { copyText(preview.text || "", t("toast.copiedContent")); }
                }, t("preview.copy")),
                h("button", { style: S.button, onClick: function () { setPreview(null); } }, t("preview.close"))
              )
            ),
            h("div", { style: S.modalMeta, title: t("preview.modeHintTitle") }, t("preview.modeHint")),
            previewMeta,
            previewNotice,
            h("pre", { ref: preRef, style: S.pre, tabIndex: 0 },
              preview.status === "loading" ? t("preview.loading") : (preview.text || "")),
            h("div", {
              style: Object.assign({}, S.modalFoot, { cursor: "pointer" }),
              title: preview.path + t("preview.copyPathHint"),
              onClick: function () { copyText(preview.path, t("toast.copiedPath")); }
            }, preview.path + t("preview.esc"))
          )
        );
      };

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
      var editNote = function (file) {
        var existing = noteOf(notes, file.path);
        var next = null;
        try {
          next = window.prompt(t("note.prompt") + "\n" + file.path, existing);
        } catch (error) {
          notify(t("note.unavailable"), "error");
          return;
        }
        if (next === null || next === undefined) return;
        setNotes(withNote(notes, file.path, next));
        notify(String(next).trim() === "" ? t("toast.noteCleared") : t("toast.noteSaved"));
      };

      var openUses = function (file) {
        var scope = file.merged === true || !file.sessionId ? "path" : "session";
        var query = "?path=" + encodeURIComponent(file.path) + (scope === "session" ? "&session=" + encodeURIComponent(file.sessionId) : "");
        setUses({ file: file, scope: scope, status: "loading", groups: [], error: "" });
        getJson("/api/file-uses" + query).then(function (payload) {
          setUses({ file: file, scope: scope, status: "ok", groups: payload.groups || [], truncated: payload.truncated === true, error: "" });
        }).catch(function (error) {
          setUses({ file: file, scope: scope, status: "error", groups: [], error: String((error && error.message) || error) });
        });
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

      /** At most this many timeline rows are drawn; the engine can hold hundreds for one file. */
      var USES_DRAW_LIMIT = 60;

      var renderUses = function () {
        if (uses === null) return null;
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
        if (totalUses > 0) metaBits.push(t("uses.count", { n: totalUses }));

        var rows = [];
        var drawn = 0;
        groups.forEach(function (group) {
          if (groups.length > 1) {
            // Attribution (item #11): in the merged view the reader's first question is *where*,
            // so each group is introduced by the session that produced it.
            var known = sessionById(group.sessionId);
            rows.push(h("li", { key: "g:" + group.sessionId, style: Object.assign({}, S.usesMeta, { borderTop: "none", paddingTop: "6px" }), "data-uses-group": group.sessionId },
              (known !== null ? (known.title || known.sessionId) : group.sessionId) + " · " + t("uses.meta", { reads: group.reads || 0, writes: group.writes || 0 })
            ));
          }
          (group.uses || []).forEach(function (use, index) {
            if (drawn >= USES_DRAW_LIMIT) return;
            drawn += 1;
            var bits = [t("uses.turn", { turn: use.turn === null || use.turn === undefined ? "?" : use.turn })];
            if (use.seq !== null && use.seq !== undefined) bits.push(t("uses.seq", { seq: use.seq }));
            rows.push(h("li", { key: "u:" + group.sessionId + ":" + index, style: S.useRow, "data-use": use.op || "other" },
              h("span", { style: S.useTime, title: use.time ? new Date(use.time).toLocaleString() : "" }, fmtTime(use.time)),
              h("span", { style: Object.assign({}, S.useOp, use.op === "read" ? { background: S.tag.background, color: S.tag.color } : { background: S.conditionChip.background, color: S.conditionChip.color }) }, opLabel(use.op)),
              h("span", { style: S.useTurn }, bits.join(t("ui.sep")))
            ));
          });
        });

        var more = totalUses > drawn
          ? h("li", { style: Object.assign({}, S.usesMeta, { borderTop: "none" }) }, t("uses.more", { n: totalUses - drawn }))
          : null;

        var body = null;
        if (uses.status === "loading") {
          body = h("div", { style: S.usesMeta }, t("uses.loading"));
        } else if (uses.status === "error") {
          body = h("div", { style: Object.assign({}, S.usesMeta, { color: S.conditionChip.color }) }, t("uses.error") + uses.error);
        } else if (rows.length === 0) {
          body = h("div", { style: S.usesMeta }, t("uses.empty"));
        } else {
          body = h("ul", { style: S.usesList }, rows, more);
        }

        return h("div", {
          style: S.usesBox,
          role: "dialog",
          "aria-modal": "false",
          "aria-label": t("uses.title") + t("ui.sep") + title,
          "data-uses-scope": uses.scope,
          "data-uses-status": uses.status,
          onClick: function (event) { event.stopPropagation(); }
        },
          h("div", { style: S.usesHead },
            h("span", { style: S.usesTitle, title: file.path || "" }, title),
            uses.status === "ok" ? h("button", {
              type: "button",
              style: S.useBadge,
              title: t("uses.title"),
              "data-uses-scope-toggle": uses.scope === "session" ? "path" : "session",
              onClick: function () { toggleUsesScope(); }
            }, viaLabel(groups.length === 1 ? (groups[0].via || "dispatch") : "dispatch")) : null,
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

      /**
       * Flip the drawer between "this session" and "every session that touched the file".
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
        var query = "?path=" + encodeURIComponent(file.path) + (next === "session" ? "&session=" + encodeURIComponent(file.sessionId) : "");
        setUses({ file: file, scope: next, status: "loading", groups: [], error: "" });
        getJson("/api/file-uses" + query).then(function (payload) {
          setUses({ file: file, scope: next, status: "ok", groups: payload.groups || [], truncated: payload.truncated === true, error: "" });
        }).catch(function (error) {
          setUses({ file: file, scope: next, status: "error", groups: [], error: String((error && error.message) || error) });
        });
      };

      var activeState = scope === "all" ? allData : data;
      // Every branch renders the same child list (header, summary, list, menu, modal, toast)
      // so React keeps nodes mounted; the modal must never be re-created by a reload.
      var ready = activeState.status === "ok";
      var payload = ready ? (activeState.payload || {}) : {};
      var sessions = ready ? (payload.sessions || []) : [];
      var missingCurrent = false;
      if (ready && scope === "current") {
        if (payload.currentSessionId) {
          var active = sessions.filter(function (session) { return session.sessionId === payload.currentSessionId; });
          missingCurrent = active.length === 0;
          sessions = active;
        } else {
          sessions = sessions.slice(0, 1);
        }
      }

      var summary = { sessions: sessions.length, used: 0, created: 0, reads: 0, writes: 0 };
      var byCategory = {};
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
      var visible = { files: 0, sessions: 0, deleted: 0 };
      sessions.forEach(function (session) {
        var counts = session.counts || {};
        summary.used += counts.used || 0;
        summary.created += counts.created || 0;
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
        filterMode: filterMode,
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
          h("button", { style: scope === "current" ? S.buttonOn : S.button, onClick: function () { setScope("current"); } }, t("export.scopeCurrent")),
          h("button", { style: scope === "all" ? S.buttonOn : S.button, onClick: function () { setScope("all"); } }, t("export.scopeAll"))
        ),
        h("div", { style: S.barRow },
          h(SearchBox, { inputRef: searchRef, onQuery: setQuery, resetToken: searchToken })
        ),
        h("div", { style: S.barRow },
          h("button", { style: separate ? S.buttonOn : S.button, onClick: function () { setSeparate(!separate); } }, t("toolbar.separate")),
          h("button", {
            style: autoRefresh ? S.buttonOn : S.button,
            title: autoTitle,
            onClick: function () { setAutoRefresh(!autoRefresh); }
          }, autoRefresh ? t("toolbar.auto") : t("toolbar.paused")),
          h("button", {
            style: menu !== null && menu.kind === "export" ? S.buttonOn : S.button,
            title: t("toolbar.export"),
            onClick: function (event) { event.stopPropagation(); openExportMenu(event); }
          }, t("toolbar.exportShort")),
          h("button", {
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
      var rowHandlers = useHandlers({ open: openDefault, quick: openPreview, menu: openFileMenu, sortMenu: openSortMenu, sessionMenu: openSessionMenu });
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

      var toggleSplit = react.useCallback(function () {
        setSplitWrites(function (previous) { return previous !== true; });
      }, []);

      /** Tick a family on the first row. Its own extensions are dropped by `withFamilyToggled`. */
      var pickFamily = function (key) {
        var next = withFamilyToggled(typeFilter, key);
        setTypeFilter(next);
        persistTypeFilter(next);
      };

      /** Tick an extension on the second row; other families keep their ticks. */
      var pickExtension = function (family, ext) {
        var next = withExtensionToggled(typeFilter, family, ext);
        setTypeFilter(next);
        persistTypeFilter(next);
      };

      /** The × on the "selected" row: remove exactly that one tick. */
      var removeType = function (family, ext) {
        var next = withoutType(typeFilter, family, ext);
        setTypeFilter(next);
        persistTypeFilter(next);
      };

      /** Clear both levels. Lives on the "selected" row, where the ticks are listed. */
      var clearTypes = function () {
        var cleared = typeFilterOf(null, null);
        setTypeFilter(cleared);
        persistTypeFilter(cleared);
      };

      /** Widen the all-sessions page and refetch it, keeping the current scroll target. */
      var loadEarlier = function (currentMax) {
        var next = Math.min(300, Math.max(currentMax + 40, 40));
        setSessionLimit(next);
        savePref("sessionLimit", next);
        revRef.current.all = undefined;
        fetchScope("all", function () { return true; }, { limit: next, force: true, silent: true });
      };

      /**
       * Mount the cards that are within one screen of the viewport, and never unmount:
       * a body that disappears would change the list height under the pointer.
       */
      var mountNear = function () {
        var list = listRef.current;
        if (list === null || list === undefined) return;
        var mounted = mountedRef.current;
        var before = mounted.size;
        var base = list.getBoundingClientRect().top - list.scrollTop;
        // At most a few new cards per pass: mounting one changes every offset below it, so
        // filling the whole window at once would be the eager render again.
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
       * Mounting a card moves everything below it, so a jump (scrollbar, End, click) needs a
       * few passes to fill the viewport. Bounded: each pass mounts at most a few cards.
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
          settleMount();
        });
      };
      // Re-measure when the list itself changes (data, filter, a card or all cards toggled).
      // Deliberately not on every render: a sync cascade would mount the whole list again.
      react.useEffect(function () { settleMount(); }, [ready, scope, separate, query, typeSet, deletedOnly, cardOpen, splitWrites, sessions.length]);
      var mountCard = function (index) {
        if (index === undefined || index === null) return;
        if (mountedRef.current.has(index)) return;
        mountedRef.current.add(index);
        setMountTick(function (tick) { return tick + 1; });
      };

      var everyOpen = sessions.length > 0 && sessions.every(function (session) { return cardOpen[session.sessionId] === true; });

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
       * Expand every card, but a few per task.
       *
       * Collapsing is cheap (rows disappear), so it stays one synchronous update. Expanding
       * is the expensive direction: forty already-mounted cards rebuild ~3 700 nodes, and
       * committing that in a single task blocks the main thread for ~85 ms — measured as two
       * long tasks of 85 ms each, 98 ms to the next painted frame. A chunked pass turns the
       * same work into a handful of short tasks, and the first chunk shows up right away.
       *
       * The scheduler is a 0 ms timer, not requestAnimationFrame: frames are throttled to
       * ~1 Hz when the window is not being composited, which would stretch the pass to
       * seconds, while a timer keeps the chunk loop close to its per-task cost.
       */
      var toggleAllCards = function () {
        var expand = everyOpen !== true && bulkBusy !== true;
        cancelExpandJob();
        if (!expand) {
          var collapsed = Object.assign({}, cardOpen);
          sessions.forEach(function (session) { collapsed[session.sessionId] = false; });
          setCardOpen(collapsed);
          // A collapsed card builds no rows, so forgetting which cards were mounted is
          // invisible — and it stops the next "expand all" from rebuilding every row that
          // was mounted while the cards were still 42 px tall (the prefetch band is sized
          // for collapsed heights, so that was most of the list).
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
          if (job.ids.length > 0) job.timer = setTimeout(step, 0);
          else {
            expandJobRef.current = null;
            setBulkBusy(false);
          }
        };
        step();
      };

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

      var summaryLine = ready ? h("div", { style: S.summary },
        h("span", { style: S.summaryText },
          t("summary.line", { sessions: summary.sessions || 0, used: summary.used || 0, created: summary.created || 0, reads: summary.reads || 0, writes: summary.writes || 0 }) +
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
      var degradedNotice = degradedReasons.length === 0 ? null : h("div", {
        style: S.degraded,
        role: "status",
        "data-degraded": "1",
        title: degradedReasons.join(" ")
      }, degradedReasons.join(" "));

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
          session: session,
          // The whole condition set, not four loose fields: a new term reaches every card
          // automatically.
          // `conditions` carries the query too, so highlighting reads it from there instead of a
          // second prop. The separate `query:` that used to sit here was the channel that broke.
          conditions: conditions,
          usedSort: usedSort,
          createdSort: createdSort,
          modifiedSort: modifiedSort,
          splitWrites: splitWrites,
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
          onToggleSplit: toggleSplit,
          onSortMenu: rowHandlers.sortMenu,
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
      var placeholder = activeState.status === "error"
        ? t("empty.readFailed") + activeState.message
        : t("preview.loading");
      var body = !ready
        ? h("div", { style: S.empty }, placeholder)
        : (cards.length > 0 ? cards : h("div", { style: S.empty }, emptyText));

      // One slot that is always present in the tree: offline and "served from cache" notes
      // must not shift the list to another child index (that would remount it).
      var notice = offline !== null
        ? h("div", {
          style: S.notice,
          role: "status",
          title: t("toast.backgroundFailed"),
          onClick: function () {
            setOffline(null);
            fetchScope(scopeRef.current, function () { return true; }, { force: true, silent: true });
          }
        }, t("toast.refreshFailed") + offline + t("toast.clickRetry"))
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
      var typeTree = [];
      var censusByFamily = {};
      sessions.forEach(function (session) {
        (session.files || []).forEach(function (file) {
          if (deletedOnly === true && file.exists !== false) return;
          if (inferredOnly === true && file.created !== "inferred") return;
          if (!matches(file, query)) return;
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
      typeTree.sort(function (left, right) { return right.count - left.count || left.key.localeCompare(right.key); });

      // --- three inline rows -------------------------------------------------
      // Row 1: every family present in the data, wrapped, multi-select.
      // Row 2: the extensions of the families that can still be narrowed, wrapped, multi-select.
      // Row 3: the ticks themselves, each removable, with "clear" living here.
      //
      // This replaced a pop-up tree. The pop-up kept the toolbar still, but it also hid the
      // second level behind a click and made the whole feature look like a single dropdown;
      // three flat rows show the state continuously and cost no extra interaction.
      var familyRow = [];
      typeTree.forEach(function (family) {
        var on = typeFilter.families[family.key] === true;
        familyRow.push(h("button", {
          key: "tf:" + family.key,
          type: "button",
          style: on ? S.typeChipOn : S.typeChip,
          "aria-pressed": on,
          title: categoryLabel(family.key) + " \u00b7 " + family.count,
          onFocus: ringOn,
          onBlur: ringOff,
          onClick: function (event) { event.stopPropagation(); pickFamily(family.key); }
        },
          h("span", null, categoryLabel(family.key)),
          h("span", { style: on ? S.chipCountOn : S.chipCount }, String(family.count))
        ));
      });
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
      familyRow.push(h("button", {
        key: "tf:deleted",
        type: "button",
        style: deletedArmed === true ? S.typeChipOn : S.typeChip,
        "aria-pressed": deletedArmed,
        // Only the armed-and-empty combination gets the longer wording; an armed toggle that
        // does have matches keeps its normal label, or the tooltip would claim an empty result
        // while rows are on screen.
        "aria-label": deletedArmed === true && deletedCount === 0
          ? t("filter.missingArmedEmpty")
          : t("filter.missingTitle"),
        title: deletedArmed === true && deletedCount === 0
          ? t("filter.missingArmedEmpty")
          : t("filter.missingTitle"),
        onFocus: ringOn,
        onBlur: ringOff,
        onClick: function (event) {
          event.stopPropagation();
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
      familyRow.push(h("button", {
        key: "tf:inferred",
        type: "button",
        style: inferredArmed === true ? S.typeChipOn : S.typeChip,
        "aria-pressed": inferredArmed,
        "aria-label": inferredArmed === true && inferredCount === 0 ? t("filter.inferredEmpty") : t("filter.inferredTitle"),
        title: inferredArmed === true && inferredCount === 0 ? t("filter.inferredEmpty") : t("filter.inferredTitle"),
        onFocus: ringOn,
        onBlur: ringOff,
        onClick: function (event) {
          event.stopPropagation();
          setInferredOnly(function (previous) { return previous !== true; });
        }
      },
        h("span", null, t("filter.inferred")),
        h("span", { style: inferredArmed === true ? S.chipCountOn : S.chipCount }, String(inferredCount))
      ));
      // "Favourites only" (#13) rides beside the other two view toggles. It is a view, not a type,
      // and it reads its tint from its own state exactly like the other two.
      var favouriteArmed = favouriteOnly === true;
      familyRow.push(h("button", {
        key: "tf:favourite",
        type: "button",
        style: favouriteArmed === true ? S.typeChipOn : S.typeChip,
        "aria-pressed": favouriteArmed,
        "data-favourite-toggle": "1",
        "aria-label": favouriteArmed === true && favouriteCount === 0 ? t("filter.favouriteEmpty") : t("filter.favouriteTitle"),
        title: favouriteArmed === true && favouriteCount === 0 ? t("filter.favouriteEmpty") : t("filter.favouriteTitle"),
        onFocus: ringOn,
        onBlur: ringOff,
        onClick: function (event) {
          event.stopPropagation();
          setFavouriteOnly(function (previous) { return previous !== true; });
        }
      },
        h("span", null, t("filter.favourite")),
        h("span", { style: favouriteArmed === true ? S.chipCountOn : S.chipCount }, String(favouriteCount))
      ));

      // The simple/advanced switch lives at the end of row 1: that row is the one control that can
      // never be hidden by the state it switches, so the toggle itself cannot disappear.
      var filterModeAdvanced = filterMode === "advanced";
      familyRow.push(h("button", {
        key: "tf:mode",
        type: "button",
        style: filterModeAdvanced ? S.typeChipOn : S.typeChip,
        "aria-pressed": filterModeAdvanced,
        "data-filter-mode": filterMode,
        title: t("filter.modeTitle"),
        onFocus: ringOn,
        onBlur: ringOff,
        onClick: function (event) {
          event.stopPropagation();
          setFilterMode(filterModeAdvanced ? "simple" : "advanced");
        }
      }, filterModeAdvanced ? t("filter.modeSwitchAdvanced") : t("filter.modeSwitchSimple")));

      // Row 2 shows the extensions of whichever families are ticked on row 1 — ticking a family is
      // what asks for its breakdown. The two levels stay mutually exclusive, but that is enforced
      // on click (`withExtensionToggled` un-ticks the family) rather than by hiding the row: hiding
      // it made a selected family look like a dead end and put the extensions out of reach entirely.
      // The row is capped. An inline row has no natural ceiling, and a polyglot ledger breaks the
      // layout without one: 43 extensions at 325px wide wrapped into 13 rows and consumed 332px —
      // 44% of the panel, leaving almost nothing for the list. Everything past the cap folds behind
      // one counter, which expands in place.
      var extCandidates = [];
      typeTree.forEach(function (family) {
        var familyOn = typeFilter.families[family.key] === true;
        // A ticked family always lists its extensions; an unticked one only when it has a real
        // choice to offer (one extension is not a choice).
        if (familyOn !== true && (family.exts || []).length < 2) return;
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
      // Order matters twice over. Ticked first (a live filter must stay visible), then by count
      // descending: candidates arrive in family order, so without the count the visible 8 were all
      // one-extension families while the largest family was folded away entirely — the chips most
      // likely to be wanted were the ones you had to expand to reach.
      extCandidates.sort(function (left, right) {
        var l = isTicked(left) === true ? 0 : 1;
        var r = isTicked(right) === true ? 0 : 1;
        if (l !== r) return l - r;
        return (right.entry.count || 0) - (left.entry.count || 0);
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

      // Simple mode shows row 2 only when a selection makes it meaningful (a ticked family or a
      // ticked extension), so an active extension filter can never become invisible. Advanced mode
      // keeps the full three-row model.
      var extRowVisible = extRow.length > 0 && view.showExtRow;
      var filterBar = h("div", {
        style: showFilterBar ? S.filterBar : Object.assign({}, S.filterBar, { display: "none" }),
        "data-filter-mode": filterMode
      },
        filterRow("type", t("sort.type"), t("filter.typePick"),
          familyRow.length === 0
            ? [h("span", { key: "none", style: S.typeEmptyInline }, t("filter.noTypes"))]
            : familyRow
        ),
        extRowVisible ? filterRow("ext", t("filter.extLevel"), t("filter.extPick"), extRow) : null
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
          onClick: function () {
            var cleared = typeFilterOf(null, null);
            setTypeFilter(cleared);
            persistTypeFilter(cleared);
            setDeletedOnly(false);
            setInferredOnly(false);
            setFavouriteOnly(false);
            setQuery("");
            setSearchToken(searchToken + 1);
          }
        }, h("span", { style: S.filterActionGlyph, "aria-hidden": "true" }, "\u2715"), t("filter.clear")));
      }
      var conditionBar = h("div", { style: S.conditionBar, "data-active-conditions": conditionChips.length > 0 ? "1" : "0" },
        h("span", { style: S.conditionLabel }, t("condition.title")),
        h("span", { style: S.conditionLabel }, conditionScope),
        conditionChips.length === 0 ? h("span", { key: "none", style: S.conditionNone }, t("condition.none")) : null,
        conditionChips
      );

      return h("div", { "data-doc-ledger-root": "1", style: S.root, onClick: function () { if (menu !== null) setMenu(null); } },
        header,
        degradedNotice,
        summaryLine,
        coverageLine,
        notice,
        filterBar,
        conditionBar,
        h("div", { ref: listRef, style: S.list, onScroll: onListScroll }, body),
        h(Menu, { menu: menu, onPick: act, onClose: function () { setMenu(null); } }),
        renderModal(),
        renderUses(),
        toast === null ? null : h("div", {
          style: Object.assign({}, S.toast, toast.kind === "error" ? S.toastError : S.toastOk),
          role: "status",
          "aria-live": "polite",
          title: t("toast.close"),
          onClick: function () { setToast(null); }
        }, (toast.kind === "error" ? "! " : "✓ ") + toast.text)
      );
    }

