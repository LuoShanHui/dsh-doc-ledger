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
