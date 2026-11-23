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
        noteOf: function (path) { return noteOf(notes, path); }
      };
    }

    /** At most this many timeline rows are drawn; the engine can hold hundreds for one file. */
    var USES_DRAW_LIMIT = 60;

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

      /** Fetch one shape of the timeline and store it; `scope` is "session" or "path". */
      var load = function (file, scope) {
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

      return {
        uses: uses,
        usesRef: { current: uses },
        openUses: openUses,
        toggleUsesScope: toggleUsesScope,
        renderUses: renderUses,
        closeUses: function () { setUses(null); }
      };
    }
