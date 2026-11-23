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
    function useFilterState() {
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

      // The three "view" terms are transient like the deleted/inferred toggles they sit beside:
      // a remembered drill-down would reopen the panel already narrowed, which is the invisibility
      // the 0.6.0 filter rework removed.
      var deletedState = react.useState(false);
      var inferredState = react.useState(false);
      var favouriteOnlyState = react.useState(false);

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
        /** Tick a family on the first row. Its own extensions are dropped by withFamilyToggled. */
        pickFamily: function (key) { apply(withFamilyToggled(typeFilter, key)); },
        /** Tick an extension on the second row; other families keep their ticks. */
        pickExtension: function (family, ext) { apply(withExtensionToggled(typeFilter, family, ext)); },
        /** The × on a chip: remove exactly that one tick. */
        removeType: function (family, ext) { apply(withoutType(typeFilter, family, ext)); },
        /** Clear both levels — the same reset the "clear filters" action uses for types. */
        clearTypes: function () { apply(typeFilterOf(null, null)); },
        /** Clear the three view toggles (used by "clear filters"). */
        clearViews: function () {
          deletedState[1](false);
          inferredState[1](false);
          favouriteOnlyState[1](false);
        }
      };
    }
