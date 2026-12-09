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

