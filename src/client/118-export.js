    /**
     * Export text builders (extracted from FrameInner: O06 slice 2).
     *
     * These were inside the component as five closures whose only state was `exportRef.current`,
     * which made them untestable — and that is exactly where a real defect lived: the Markdown
     * table's header gained the "star / note" column while its data rows did not, so every
     * Markdown export produced a table one cell short per row. A pure function plus an assertion
     * on column counts is what makes that impossible now.
     *
     * Everything here is pure: it reads the export snapshot object it is handed and returns a
     * string. The component keeps the small wrapper that reads its ref.
     */

    /** CSV field escaping: quote only when needed, and double the embedded quotes. */
    function exportCsvCell(value) {
      var text = String(value === null || value === undefined ? "" : value);
      return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    }

    /**
     * The plain-language filter summary carried by every export format.
     *
     * #12's zero-cost half: the exported text must say which conditions produced it and that the
     * ledger is inferred, or a pasted Markdown table becomes a number nobody can reproduce.
     */
    function exportFilterSummary(conditions) {
      var cond = conditions || {};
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
      // A date token that the parser rejected never narrowed the rows. The export must not present
      // it as an effective filter: someone pasting this header into an audit would otherwise trust
      // a list that was never filtered (U1).
      var dateTerms = dateTermsOf(cond.query);
      var invalidDates = dateTerms.filter(function (term) { return term.window === null; });
      if (invalidDates.length > 0) {
        var raw = invalidDates.map(function (term) {
          return (term.negated ? "-" : "") + term.field + ":" + term.value;
        }).join(" ");
        parts.push(t("export.metaDateInvalid", { terms: raw }));
      }
      if (dateTerms.length > 0) parts.push(t("export.metaDateBasis"));
      return parts.length === 0 ? t("export.metaNone") : parts.join(" · ");
    }

    /** Generation time, scope, the active filters and the coverage disclaimer. */
    function exportMetaLines(data) {
      var scopeLabel = data.scope === "all" ? t("export.scopeAll") : t("export.scopeCurrent");
      return [
        t("export.metaHeader", { scope: scopeLabel, time: fmtTime(data.generatedAt) }),
        t("export.metaFilters", { filters: exportFilterSummary(data.conditions) }),
        t("export.metaCoverage")
      ];
    }

    /**
     * The column headers, in the exact order the row builders below emit values.
     *
     * Literal t() calls with full keys rather than a table of key strings, on purpose: the i18n checker proves every
     * dictionary key is referenced by scanning literals, and a table of strings would either fail
     * that scan or need a permanent exemption. Literal calls cost a few lines and keep the check
     * meaningful.
     */
    function exportColumns(format) {
      if (format === "csv") {
        return [
          t("export.colSession"), t("export.colFile"), t("export.colRel"), t("export.colAbs"),
          t("export.colRead"), t("export.colWrite"), t("export.colCreated"), t("export.colUpdated"),
          t("export.colVia"), t("export.colNote")
        ];
      }
      return [
        t("export.colSession"), t("export.colFile"), t("export.colRel"), t("export.colRead"),
        t("export.colWrite"), t("export.colCreatedShort"), t("export.colModified"),
        t("export.colVia"), t("export.colNote")
      ];
    }

    /** The star marker plus the note, as one cell: "#13: a note travels with the export". */
    function exportNoteCell(row) {
      return (row && row.favourite === true ? "\u2605 " : "") + String((row && row.note) || "");
    }

    /**
     * One export, as text.
     *
     * @param data   `{ rows: [{ sessionTitle, file, favourite, note }], scope, query, conditions, generatedAt }`
     * @param format `md` | `csv` | `paths` | `summary`
     */
    function buildExportText(data, format) {
      var snapshot = data || { rows: [] };
      var rows = snapshot.rows || [];
      var meta = exportMetaLines(snapshot);
      if (format === "paths") return meta.concat(rows.map(function (row) { return row.file.path; })).join("\n");
      if (format === "summary") {
        var used = rows.filter(function (row) { return (row.file.reads || 0) > 0; }).length;
        var createdRows = rows.filter(function (row) { return row.file.created === "confirmed" || row.file.created === "inferred"; }).length;
        return meta.concat([
          t("export.titlePrefix") + (snapshot.scope === "all" ? t("export.scopeAll") : t("export.scopeCurrent")) +
            (snapshot.query ? t("export.query", { q: snapshot.query }) : "") +
            t("export.lines", { lines: rows.length, used: used, created: createdRows })
        ]).join("\n");
      }
      var header = exportColumns(format);
      if (format === "csv") {
        return meta.concat([header.map(exportCsvCell).join(",")], rows.map(function (row) {
          return [row.sessionTitle, row.file.name, row.file.rel, row.file.path, row.file.reads || 0, row.file.writes || 0,
            fmtTime(row.file.createdAt), fmtTime(row.file.updatedAt), row.file.via || "", exportNoteCell(row)].map(exportCsvCell).join(",");
        })).join("\n");
      }
      var lines = meta.concat(["| " + header.join(" | ") + " |", "|" + header.map(function () { return " --- "; }).join("|") + "|"]);
      rows.forEach(function (row) {
        // Same column count as the header, in the same order — the bug this function replaced
        // dropped the note cell from the Markdown rows only.
        lines.push("| " + [
          row.sessionTitle.replace(/\|/g, "\\|"),
          row.file.name.replace(/\|/g, "\\|"),
          String(row.file.rel || "").replace(/\|/g, "\\|"),
          row.file.reads || 0,
          row.file.writes || 0,
          fmtTime(row.file.createdAt),
          fmtTime(row.file.updatedAt),
          row.file.via || "",
          exportNoteCell(row).replace(/\|/g, "\\|")
        ].join(" | ") + " |");
      });
      return lines.join("\n");
    }

    /** The file name a download gets: scope + minute stamp, so two exports cannot overwrite. */
    function exportFileName(scope, format, now) {
      var stamp = fmtTime(now || Date.now()).replace(/[^0-9]/g, "");
      var ext = format === "csv" ? "csv" : format === "md" ? "md" : format === "json" ? "json" : "txt";
      return "doc-ledger-" + (scope === "all" ? "all" : "current") + "-" + (stamp || "export") + "." + ext;
    }

    /**
     * U14: serialize the reader's own annotations (favourites + notes, keyed by absolute path)
     * into a portable JSON text. A device change or a rename used to make every star vanish
     * silently; this is the way out — the JSON carries the paths and the note text so they can be
     * brought back on another machine or after a move.
     *
     * @param favourites  array of lower-case paths (favouriteList shape)
     * @param notes       object path -> text (withNote shape)
     */
    function annotationsToJson(favourites, notes, dialect) {
      var resolved = resolveDialect(dialect);
      var favs = favouriteList(favourites, resolved);
      var pairs = [];
      var source = canonicalNotes(notes, resolved);
      Object.keys(source).forEach(function (path) {
        if (typeof source[path] !== "string" || source[path] === "") return;
        pairs.push({ path: path, text: source[path] });
      });
      favs.sort();
      pairs.sort(function (a, b) { return a.path < b.path ? -1 : a.path > b.path ? 1 : 0; });
      return JSON.stringify({ version: 1, favourites: favs, notes: pairs }, null, 2) + "\n";
    }

    /**
     * U14: parse an annotations JSON back into the hook's shapes. Tolerant of the two shapes a
     * reader might paste: `{notes:[{path,text}]}` (our export) or `{notes:{path:text}}` (someone's
     * own file). Bad JSON / wrong shape returns null so the caller can say "无法导入" rather than
     * silently dropping everything.
     *
     * @returns null | { favourites: string[], notes: object, invalidPaths: number }
     */
    function annotationsFromJson(text, dialect) {
      var resolved = resolveDialect(dialect);
      var parsed = null;
      try {
        parsed = JSON.parse(String(text === null || text === undefined ? "" : text));
      } catch (error) {
        return null;
      }
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
      var favs = favouriteList(parsed.favourites, resolved);
      var notes = {};
      var invalid = 0;
      var rawNotes = parsed.notes;
      var addNote = function (path, value) {
        if (typeof path !== "string" || path === "" || typeof value !== "string" || value.trim() === "") return;
        notes[identityKey(path, resolved)] = value;
      };
      if (Array.isArray(rawNotes)) {
        rawNotes.forEach(function (pair) {
          if (pair === null || typeof pair !== "object") { invalid += 1; return; }
          addNote(pair.path, pair.text);
        });
      } else if (rawNotes !== null && typeof rawNotes === "object") {
        Object.keys(rawNotes).forEach(function (path) { addNote(path, rawNotes[path]); });
      } else if (rawNotes !== undefined && rawNotes !== null) {
        invalid += 1;
      }
      return { favourites: favs, notes: notes, invalidPaths: invalid };
    }
