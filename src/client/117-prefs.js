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

    function useViewPreferences() {
      var usedSortState = react.useState(function () { return loadPref("usedSort", SORT_DEFAULTS.used); });
      var createdSortState = react.useState(function () { return loadPref("createdSort", SORT_DEFAULTS.created); });
      var modifiedSortState = react.useState(function () { return loadPref("modifiedSort", SORT_DEFAULTS.modified); });
      var splitWritesState = react.useState(function () { return loadPref("splitWrites", false) === true; });
      var separateState = react.useState(function () { return loadPref("separate", true) !== false; });
      // N6: the session scope is a deliberate reader choice, not derived view state. Remember it
      // unconditionally (the reader asked for "always remember"), validating the stored value so a
      // stale / hand-edited localStorage entry cannot put the panel into an unknown scope.
      var scopeState = react.useState(function () { return loadPref("scope", "current") === "all" ? "all" : "current"; });

      var usedSort = usedSortState[0];
      var createdSort = createdSortState[0];
      var modifiedSort = modifiedSortState[0];
      var splitWrites = splitWritesState[0];
      var separate = separateState[0];
      var scope = scopeState[0];

      react.useEffect(function () { savePref("usedSort", usedSort); }, [usedSort.key, usedSort.dir]);
      react.useEffect(function () { savePref("createdSort", createdSort); }, [createdSort.key, createdSort.dir]);
      react.useEffect(function () { savePref("modifiedSort", modifiedSort); }, [modifiedSort.key, modifiedSort.dir]);
      react.useEffect(function () { savePref("splitWrites", splitWrites); }, [splitWrites]);
      react.useEffect(function () { savePref("separate", separate); }, [separate]);
      react.useEffect(function () { savePref("scope", scope); }, [scope]);

      return {
        usedSort: usedSort, setUsedSort: usedSortState[1],
        createdSort: createdSort, setCreatedSort: createdSortState[1],
        modifiedSort: modifiedSort, setModifiedSort: modifiedSortState[1],
        splitWrites: splitWrites, setSplitWrites: splitWritesState[1],
        separate: separate, setSeparate: separateState[1],
        scope: scope, setScope: scopeState[1]
      };
    }
