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
