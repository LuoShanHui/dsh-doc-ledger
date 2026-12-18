    /**
     * DSH's workspace/navigation service and right-sidebar service are resolved from the host
     * context on demand, never cached at apply().
     *
     * WHY LIVE LOOKUP (2026-12-15):
     *   DSH applies client entries concurrently and only orders a fiber against the services named
     *   in its `inject`; `doc-ledger` mounts with `exports.inject = []` on purpose (a host missing
     *   one service must degrade one capability, not hide the whole panel). Core providers such as
     *   `slots`, `locale`, `sidebarRightTabs` and `sidebarRight` can therefore arrive AFTER apply()
     *   — on every cold boot, measured 1–3 ms late on DSH 0.3.0-rc.1 and rc.2. A service captured
     *   once in apply() froze that transient absence into a permanent "host has no openResource"
     *   banner and disabled host preview until the page reloaded. With live lookups a late arrival
     *   turns the capability on; only a service that is still absent at the moment of use counts
     *   as missing.
     */

    /**
     * Every host client service this plugin touches, declared exactly once.
     *
     * WHY A TABLE (2026-12-14):
     *   `hostPreviewReady()` and `canJumpToSession()` each answered the same question in their own
     *   way, and the degraded banner in 120-frame-inner.js asked a THIRD time with its own
     *   `=== false` comparisons. Three copies of "which host services do we have" is how a new
     *   optional service gets a probe but no banner, or a banner with no probe. The table below is
     *   now the only place the question is answered: the accessors read it, the banner reads it,
     *   and `tools/compat-check.mjs` asserts the banner does not go back to ad-hoc checks.
     *
     * REQUIRED vs OPTIONAL:
     *   `required: true` entries used to be named in `exports.inject`, so a host missing any one of
     *   them left this fiber PENDING — the plugin never mounted, no tab appeared, and the reason
     *   was nowhere in the log. They are probed here instead, and each capability wires itself
     *   through `ctx.inject([...])`: an absent service means that one capability is not wired while
     *   the rest still works. "Mounted but degraded" beats "silently gone".
     *
     *   Only the optional entries carry a `label()`: when `slots` or `sidebarRightTabs` is missing
     *   nothing renders, so there is no banner to put a line in — their evidence is the report()
     *   line below and `clientRequiredMissing()`.
     *
     *   `label()` returns the translator call directly rather than a key STRING: the i18n gate
     *   asserts every dictionary key is reached by a literal call site, and a table of key strings
     *   would either fail it or force an allowlist entry that hides the next dangling key.
     */
    var CLIENT_SURFACES = [
      {
        id: "sidebarRight",
        required: false,
        label: function () { return t("degraded.openResource"); },
        available: function (ctx) {
          var sidebar = hostService(ctx || hostCtx, "sidebarRight");
          return sidebar !== null && typeof sidebar.openResource === "function";
        }
      },
      {
        id: "uiWorkspace",
        required: false,
        label: function () { return t("degraded.uiWorkspace"); },
        available: function (ctx) {
          var workspace = hostService(ctx || hostCtx, "uiWorkspace");
          return workspace !== null && typeof workspace.openSession === "function";
        }
      },
      {
        id: "locale",
        required: true,
        available: function (ctx) { return hostService(ctx, "locale") !== null; }
      },
      {
        id: "sidebarRightTabs",
        required: true,
        available: function (ctx) { return hostService(ctx, "sidebarRightTabs") !== null; }
      },
      {
        id: "slots",
        required: true,
        available: function (ctx) { return hostService(ctx, "slots") !== null; }
      }
    ];

    /** The context the plugin was applied with, for the probes that must read a service. */
    var hostCtx = null;

    /**
     * Read one service without letting a missing one throw.
     *
     * `ctx.get(name)` is the guarded accessor; a bare `ctx[name]` throws when the service is not
     * provided, which is why every probe goes through here. Test doubles without `get` still work
     * through the property arm.
     *
     * @param ctx - the plugin (or a scoped) context
     * @param name - service name
     * @returns the service, or null
     */
    function hostService(ctx, name) {
      if (ctx === null || ctx === undefined) return null;
      try {
        if (typeof ctx.get === "function") {
          var viaGet = ctx.get(name);
          if (viaGet !== undefined && viaGet !== null) return viaGet;
        }
      } catch (error) {
        return null;
      }
      try {
        var direct = ctx[name];
        return direct === undefined || direct === null ? null : direct;
      } catch (error) {
        return null;
      }
    }

    /**
     * Is one declared surface available in this build?
     * @param id - the surface id from CLIENT_SURFACES
     * @returns true only when the probe answers true
     */
    function clientSurfaceAvailable(entry) {
      if (entry === null || entry === undefined) return false;
      try {
        return entry.available(hostCtx) === true;
      } catch (error) {
        return false;
      }
    }

    /**
     * Look one declared surface up by id.
     * @param id - the surface id
     * @returns the entry, or null
     */
    function clientSurfaceOf(id) {
      for (var i = 0; i < CLIENT_SURFACES.length; i++) {
        if (CLIENT_SURFACES[i].id === id) return CLIENT_SURFACES[i];
      }
      return null;
    }

    /**
     * Is one declared surface available in this build?
     * @param id - the surface id from CLIENT_SURFACES
     * @returns true only when the probe answers true
     */
    function clientHostSurface(id) {
      return clientSurfaceAvailable(clientSurfaceOf(id));
    }

    /**
     * Every declared surface this build does NOT have, in declaration order.
     *
     * The banner renders one line per entry via `label()`; an unknown id cannot reach it because
     * the list is the declaration. Required entries have no label and are skipped here on purpose
     * (see the table comment) — use `clientRequiredMissing()` for those.
     * @returns array of { id, label }
     */
    function clientHostMissing() {
      var missing = [];
      for (var i = 0; i < CLIENT_SURFACES.length; i++) {
        var surface = CLIENT_SURFACES[i];
        if (surface.required === true || typeof surface.label !== "function") continue;
        if (clientSurfaceAvailable(surface)) continue;
        missing.push({ id: surface.id, label: surface.label });
      }
      return missing;
    }

    /**
     * Ids of the REQUIRED host services this build does not have.
     *
     * These cannot all be shown in the panel (a missing `slots` means nothing renders), so they are
     * written to the client diagnostics log by apply() and by every capability that had to skip
     * itself. Format: `locale,slots` (declaration order), empty string when nothing is missing.
     * @returns string
     */
    function clientRequiredMissing(ctx) {
      var missing = [];
      for (var i = 0; i < CLIENT_SURFACES.length; i++) {
        var surface = CLIENT_SURFACES[i];
        if (surface.required !== true) continue;
        var present = false;
        try {
          present = surface.available(ctx) === true;
        } catch (error) {
          present = false;
        }
        if (!present) missing.push(surface.id);
      }
      return missing.join(",");
    }

    /** Whether this build can switch the conversation from a ledger card. */
    function canJumpToSession() {
      return clientHostSurface("uiWorkspace");
    }

    /**
     * Switch the GUI to a session.
     * @returns true when the navigation was handed off.
     */
    function jumpToSession(sessionId) {
      if (!canJumpToSession()) return false;
      if (typeof sessionId !== "string" || sessionId === "") return false;
      var workspace = hostService(hostCtx, "uiWorkspace");
      if (workspace === null || typeof workspace.openSession !== "function") return false;
      try {
        workspace.openSession(sessionId);
        return true;
      } catch (error) {
        report("session-jump-error", (error && error.message) || error);
        return false;
      }
    }

    /**
     * DSH's own right-sidebar service, resolved on demand by `hostService(hostCtx, "sidebarRight")`.
     * `openResource` opens the
     * host's document-preview tab by resource address, and that tab already renders
     * text / markdown / html / image / pdf / office / excel / code — which is why this
     * plugin ships no image or markdown rendering of its own. There is deliberately no cached
     * copy: see the module comment at the top of this file.
     */

    /**
     * `dsh-resource://file/session/<id>/<path>`, spelled exactly like DSH's own
     * address grammar. Windows normalizes backslashes and keeps the drive's literal
     * colon; POSIX keeps literal backslashes (encoded as part of a filename) and its
     * leading absolute slash, so `.../session/s//etc/hosts` is intentionally double.
     */
    function hostFileAddress(sessionId, path, dialect) {
      var encodeSegment = function (segment) {
        return encodeURIComponent(segment).replace(/%3A/gi, ":");
      };
      var raw = String(path);
      var normalized = resolveDialect(dialect) === "win32"
        ? raw.replace(/\\/g, "/").replace(/^(?:\.\/)+/, "")
        : raw.replace(/^(?:\.\/)+/, "");
      return "dsh-resource://file/session/" + encodeSegment(String(sessionId)) + "/" +
        normalized.split("/").map(encodeSegment).join("/");
    }

    /** Whether this DSH build can open a file in its own document preview. */
    function hostPreviewReady() {
      return clientHostSurface("sidebarRight");
    }

    /**
     * Open a file in the host's document preview.
     * @param file - the ledger row (its `path` is the payload).
     * @param sessionId - the session whose sidebar is on screen: the address is scoped
     *   to it so the tab lands where the reader is looking, even for a row that came
     *   from another session in the "all sessions" view. Absolute paths resolve the
     *   same way against any session's root.
     * @returns true when the host took it; false leaves the caller on the in-panel modal.
     */
    function hostPreviewOpen(file, sessionId) {
      if (file === null || file === undefined || file.path === undefined) return false;
      if (!hostPreviewReady()) return false;
      var sidebar = hostService(hostCtx, "sidebarRight");
      if (sidebar === null || typeof sidebar.openResource !== "function") return false;
      try {
        sidebar.openResource(hostFileAddress(sessionId || file.sessionId, file.path));
        return true;
      } catch (error) {
        report("host-preview-error", (error && error.message) || error);
        return false;
      }
    }
