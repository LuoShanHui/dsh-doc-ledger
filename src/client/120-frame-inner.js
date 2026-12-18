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
      var BUILD_TAG = "__DOC_LEDGER_BUILD__";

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
        narrow: narrow,
        getDesktop: function () { return currentDesktopCapabilities(); }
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
          // Keep the row (the menu invoker) as the editor's focus target: the menu item itself is
          // gone before the editor closes, so focusing it would be a silent no-op.
          var invoker = menu !== null && menu !== undefined && menu.returnFocus
            ? menu.returnFocus : document.activeElement;
          editNote(file, invoker);
          return;
        }
        // Native requests are issued only when the runtime advertised that exact action. The
        // response proves the host accepted the request, not that another window appeared.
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
        noteEditor.open(file, noteOf(notes, file.path, resolveDialect()), invoker);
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

      /**
       * One immutable value describing every active filter.
       *
       * Built once here and handed down whole: the counts, the card-visibility test and the rows
       * inside each card all read the same object, so a term cannot be added to one viewer of the
       * list and forgotten by another. Memoised on the signature so a re-render does not
       * invalidate every card.
       */
      var filterSig = filterSignature({ query: query, typeSet: typeSet, extSet: extSet, deletedOnly: deletedOnly, inferredOnly: inferredOnly, favouriteOnly: favouriteOnly, favourites: favourites, dialect: viewDialect });
      var conditions = react.useMemo(function () {
        return filterConditions({ query: query, typeSet: typeSet, extSet: extSet, deletedOnly: deletedOnly, inferredOnly: inferredOnly, favouriteOnly: favouriteOnly, favourites: favourites, dialect: viewDialect });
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
            favourite: isFavourite(favourites, file.path, viewDialect) === true,
            note: noteOf(notes, file.path, viewDialect)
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
          if (code === "sessionQuery" && capabilityInfo.sessionQuery === false) return; // already listed
          // The localized desktop notice above already covers these two host codes.
          if (desktopNotice !== "" && (code === "desktopFiles" || code === "desktopUnavailable")) return;
          var detail = String(entry.detail || code);
          if (detail !== "") degradedReasons.push(detail);
        });
      }
      // The optional host CLIENT services come from the same declaration the accessors read
      // (CLIENT_HOST_SURFACES in 50-host.js), so a new optional service cannot gain a probe
      // without gaining its banner line. Add the surface there, not here.
      clientHostMissing().forEach(function (surface) {
        degradedReasons.push(surface.label());
      });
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
          notes: notes,
          desktop: currentDesktopCapabilities()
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
        h(Menu, { menu: menu, desktop: currentDesktopCapabilities(), onPick: act, onClose: function () { setMenu(null); } }),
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
