    /**
     * Menu models (O06 slice 5).
     *
     * The three popups — row context menu, sort picker, session card menu — were built inline in
     * FrameInner as closures over a dozen pieces of panel state. They produce plain data (labels
     * plus action descriptors), which is exactly the shape a pure function can own and a test can
     * assert: "the row menu always ends with copy-path", "a deleted file gets the recheck entry and
     * no host-preview entry", "the download entries exist", "the jump entries only appear when the
     * host exposes openSession".
     *
     * The panel keeps the parts that are genuinely stateful: the popup's position, its
     * `returnFocus`, and the async refresh of the "open with" list.
     */

    /**
     * Row context menu.
     *
     * @param file      the row's file (or a file-like object from the preview modal)
     * @param apps      programs from /api/openwith (empty while that request is in flight)
     * @param options   { hostPreviewReady, isFavourite, noteOf }
     */
    function menuItemsForFile(file, apps, options) {
      var opts = options || {};
      var list = Array.isArray(apps) ? apps : [];
      // A deleted file has no bytes for the host preview to read, so it keeps the modal (which
      // explains why) and the menu does not offer a dead action.
      var canHost = opts.hostPreviewReady() === true && file !== null && file !== undefined && file.exists !== false;
      var items = [];
      if (canHost) items.push({ label: t("menu.previewInSidebar"), title: t("menu.previewInSidebarDetail"), action: { kind: "preview", file: file } });
      items.push({ label: canHost ? t("menu.quick") : t("menu.preview"), title: t("menu.quickDetail"), action: { kind: "quick", file: file } });
      items.push({ sep: true });
      items.push({ label: t("menu.openWith"), labelOnly: true });
      if (list.length === 0) {
        items.push({ label: t("menu.noApps"), labelOnly: true });
      }
      list.forEach(function (app) {
        items.push({
          label: app.label + (app.isDefault ? t("menu.default") : ""),
          iconLabel: app.label,
          iconExe: app.exe,
          action: { kind: "open", file: file, app: app.exe }
        });
      });
      if (file.exists === false) {
        items.push({ sep: true });
        items.push({ label: t("menu.recheck"), title: t("menu.recheckDetail"), action: { kind: "restat", file: file } });
      }
      items.push({ sep: true });
      items.push({ label: t("menu.chooseOther"), action: { kind: "choose", file: file } });
      items.push({ label: t("menu.reveal"), action: { kind: "reveal", file: file } });
      items.push({ label: t("menu.copyFullPath"), action: { kind: "copy", file: file } });
      // The engine's per-call timeline (#10 phase 2). It is a read-only view of data the ledger
      // already had, so it sits with the other read actions rather than under "open with".
      items.push({ label: t("menu.uses"), title: t("menu.usesTitle"), action: { kind: "uses", file: file } });
      // The label states the action, not the state, and the star glyph carries the state: an entry
      // that says "Favourite" while the row is already starred reads as a no-op.
      items.push({
        label: (opts.isFavourite(file.path) ? "\u2605 " : "\u2606 ") + t("menu.favourite"),
        title: t("menu.favouriteTitle"),
        action: { kind: "favourite", file: file }
      });
      items.push({
        label: t("menu.note") + (opts.noteOf(file.path) !== "" ? t("menu.noteHas") : ""),
        title: t("menu.noteTitle"),
        action: { kind: "note", file: file }
      });
      return items;
    }

    /** Sort picker: one entry per key, with the current one ticked. */
    function menuItemsForSort(keys, current) {
      return keys.map(function (key) {
        return {
          // The key table stores i18n KEYS, not labels: reading it directly here printed
          // "sort.lastUsed" in the menu once. The pure-function tests could not see that (the table
          // was right; the render site forgot to translate) — the headless UI regression caught it.
          label: t(key.label),
          current: current.key === key.key,
          action: { kind: "sort", key: key.key }
        };
      });
    }

    /**
     * Session card menu: copying a session's name is the common way to tell two look-alike cards
     * apart, and the jump entries appear only when this DSH build exposes uiWorkspace.openSession.
     */
    function menuItemsForSession(session, options) {
      var opts = options || {};
      var items = [
        { label: t("menu.copySessionName"), action: { kind: "copySessionName", session: session } },
        { label: t("menu.copySessionId"), action: { kind: "copySessionId", session: session } }
      ];
      if (opts.canJump() !== true) return items;
      items.push({ sep: true });
      items.push({ label: t("menu.jumpToSession"), action: { kind: "jumpSession", session: session } });
      // Subagent lineage: the parent id rides on the session payload, the children are whatever
      // else is loaded and names this session as its parent.
      var parent = opts.sessionById(session.parentSessionId);
      if (typeof session.parentSessionId === "string" && session.parentSessionId !== "") {
        items.push({
          label: parent !== null ? t("menu.jumpToParentWith") + (parent.title || parent.sessionId) : t("menu.jumpToParent"),
          action: { kind: "jumpSession", session: parent !== null ? parent : { sessionId: session.parentSessionId, title: session.parentSessionId } }
        });
      }
      opts.childSessionsOf(session.sessionId).slice(0, 5).forEach(function (child) {
        items.push({
          label: t("menu.jumpToChildWith") + (child.title || child.sessionId),
          action: { kind: "jumpSession", session: child }
        });
      });
      return items;
    }
