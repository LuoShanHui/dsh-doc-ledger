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
      var dialect = resolveDialect();
      var favouritesState = react.useState(function () { return favouriteList(loadPref("favourites", []), dialect); });
      var favourites = favouritesState[0];
      var setFavourites = favouritesState[1];
      var notesState = react.useState(function () { return canonicalNotes(loadPref("notes", {}) || {}, dialect); });
      var notes = notesState[0];
      var setNotes = notesState[1];
      // /api/config can arrive after localStorage was read (or change after a host reload).
      // Re-key in memory for the new dialect; display spellings are never rewritten.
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
        /** Add or remove one path; the star in the row menu calls this. */
        toggleFavourite: function (path) {
          var marked = isFavourite(favourites, path, dialect) === false;
          setFavourites(withFavourite(favourites, path, marked, dialect));
          return marked;
        },
        setNote: function (path, text) { setNotes(withNote(notes, path, text, dialect)); },
        isFavourite: function (path) { return isFavourite(favourites, path, dialect); },
        noteOf: function (path) { return noteOf(notes, path, dialect); },
        /** U14: portable export / import of the reader's own annotations. */
        exportJson: function () { return annotationsToJson(favourites, notes, dialect); },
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
