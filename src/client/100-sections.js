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
        var rowDialect = props.desktop ? props.desktop.dialect : undefined;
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
            desktop: props.desktop,
            // The reader's own annotations (#13). They come from props, not from the row object:
            // they live in localStorage, so the row stays a pure projection of the session log.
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
