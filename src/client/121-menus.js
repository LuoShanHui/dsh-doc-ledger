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
      var desktop = desktopCapabilityValue(opts.desktop);
      var actions = desktop.actions || {};
      // A deleted file has no bytes for the host preview to read, so it keeps the modal (which
      // explains why) and the menu does not offer a dead action.
      // Only dispatch/code rows carry evidence that the file was actually used. Literal guesses
      // and rows whose channel is missing/unknown are refused by /api/file, so the menu must not
      // offer an action that can only answer 403; "open with" and reveal stay available.
      var verified = file !== null && file !== undefined && isPreviewableVia(file.via);
      var canHost = opts.hostPreviewReady() === true && file !== null && file !== undefined && file.exists !== false && verified === true;
      // A deleted file has no bytes for the host to render; it keeps the modal route even when
      // its extension is binary, so the menu never offers a dead action.
      var binary = isBinaryPreviewFile(file, desktop.dialect || undefined) && file !== null && file !== undefined && file.exists !== false;
      var items = [];
      var addSep = function () {
        if (items.length > 0 && items[items.length - 1].sep !== true) items.push({ sep: true });
      };
      if (canHost && binary === false) {
        items.push({ label: t("menu.previewInSidebar"), title: t("menu.previewInSidebarDetail"), action: { kind: "preview", file: file } });
      } else if (file !== null && file !== undefined && file.exists !== false && verified !== true) {
        // Not a dead entry: a disabled row that explains WHY the preview is unavailable, so the
        // reader learns the row lacks evidence rather than assuming the plugin is broken.
        items.push({ label: t("menu.previewGuessed"), title: t("menu.previewGuessedDetail"), labelOnly: true, "data-preview-guessed": "1" });
      }
      // A binary file has no readable raw text. Keep the "quick" action kind (the dispatcher
      // routes it) but name what it now does and why — the old label promised a text view and
      // delivered gibberish, and even offered to copy it (U10).
      // A non-verified row is excluded from the /api/file preview whitelist. Offering a `quick`
      // action here produced a menu item that could only ever answer 403 — the exact "looks
      // usable, is dead" defect the labelOnly row above explains. "Open with" remains available.
      if (verified === true || (file !== null && file !== undefined && file.exists === false)) {
        items.push({
          label: binary ? t("menu.hostPreview") : (canHost ? t("menu.quick") : t("menu.preview")),
          title: binary ? t("menu.hostPreviewBinaryDetail") : t("menu.quickDetail"),
          "data-binary-preview": binary === true ? "1" : "0",
          action: { kind: "quick", file: file }
        });
      }
      // U16: the three actions introduced in 0.8.0 used to sit below a long, scrolling program
      // list. Put them immediately after the two read actions — the first two slots stay exactly
      // as the UI contract requires, and every action kind / label is preserved.
      addSep();
      items.push({ label: t("menu.uses"), title: t("menu.usesTitle"), action: { kind: "uses", file: file } });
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
      // Native actions exist only when the host advertised both the backend and that action.
      // In particular macOS/Linux never have a choose dialog and may have no applications.
      var canOpen = actions.open === true;
      if (actions.openWith === true) {
        addSep();
        items.push({ label: t("menu.openWith"), title: t("menu.openWithGroupTitle"), labelOnly: true });
        var offeredApps = [];
        if (canOpen) {
          list.forEach(function (app) {
            if (app === null || typeof app !== "object") return;
            var appId = typeof app.id === "string" && app.id !== "" ? app.id : (typeof app.exe === "string" && app.exe !== "" ? app.exe : "");
            if (appId === "") return;
            offeredApps.push({ app: app, id: appId, label: typeof app.label === "string" && app.label !== "" ? app.label : appId });
          });
        }
        if (offeredApps.length === 0) {
          items.push({ label: t("menu.noApps"), labelOnly: true });
        }
        offeredApps.forEach(function (entry) {
          var app = entry.app;
          var item = {
            label: entry.label + (app.isDefault ? t("menu.default") : ""),
            iconLabel: entry.label,
            iconExe: typeof app.exe === "string" && app.exe !== "" ? app.exe : entry.id,
            action: { kind: "open", file: file, app: entry.id }
          };
          // Only a validated host PNG is carried into the view; Win32 keeps its /icon request.
          if (desktop.icons.app === "host" && validHostAppIcon(app.icon) !== "") item.icon = app.icon;
          items.push(item);
        });
      }
      if (file.exists === false) {
        addSep();
        items.push({ label: t("menu.recheck"), title: t("menu.recheckDetail"), action: { kind: "restat", file: file } });
      }
      if (actions.choose === true || actions.reveal === true) {
        addSep();
        if (actions.choose === true) items.push({ label: t("menu.chooseOther"), action: { kind: "choose", file: file } });
        if (actions.reveal === true) items.push({ label: t("menu.reveal"), action: { kind: "reveal", file: file } });
      }
      addSep();
      items.push({ label: t("menu.copyFullPath"), action: { kind: "copy", file: file } });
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
          // U9: say what the row does before the reader has to discover it by trial. The title
          // does not add a menu item, so the six-key sort contract stays intact.
          title: t(key.label) + t("sort.directionHint"),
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
