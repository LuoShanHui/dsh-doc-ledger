    function TabTitle() {
      try {
        return react.createElement("span", null, t("tab.title"));
      } catch (error) {
        return null;
      }
    }

    function apply(ctx) {
      report("apply", "enter");
      try {
        return applyInner(ctx);
      } catch (error) {
        report("apply-error", (error && error.stack) || error);
        throw error;
      }
    }

    /**
     * Turn on the client diagnostics channel when the plugin runs with `debug: true`.
     *
     * `report()` gates on `window.__DOC_LEDGER_DEBUG__`, but nothing in the bundle can read the
     * host config: the client is evaluated in the browser against a Loader entry it cannot see.
     * Before this, all seventeen report() call sites were dead and the host's client log only
     * ever held stale lines. The host now answers `/api/config`, and this is the one place that
     * sets the flag, early enough for the startup reports that follow.
     *
     * Fire-and-forget on purpose: diagnostics must not delay (or be able to block) mounting.
     */
    function enableDiagnostics() {
      if (typeof window === "undefined" || typeof fetch !== "function") return;
      try {
        fetch(BASE + "/api/config").then(function (response) {
          return response.ok ? response.json() : null;
        }).then(function (payload) {
          var data = payload && payload.data ? payload.data : null;
          // The same answer also carries the runtime facts the degraded banner needs, so it is
          // stored here once instead of each component fetching /api/config on its own.
          setRuntimeConfig(data);
          // Resolves the queue either way: true flushes it, false discards it. Leaving the
          // flag undefined would keep buffering forever.
          reportEnable(data !== null && data.debug === true);
        }).catch(function () {
          /* a missing endpoint only costs the diagnostics channel */
          reportEnable(false);
        });
      } catch (error) {
        /* diagnostics must never break apply */
      }
    }

    function applyInner(ctx) {
      hostCtx = ctx;
      enableDiagnostics();
      // N1: install the single scrollbar <style> tag before the panel renders. The rules are
      // static and read colours from CSS custom properties set inline on each scroll container,
      // so one tag serves every theme and both light/dark schemes; idempotent by id.
      try { installScrollbarStyles(); } catch (error) { /* cosmetic: never block mounting */ }

      // The plugin MOUNTS even when a host client service is missing. `exports.inject` used to name
      // slots / locale / sidebarRightTabs, so a host without any one of them left this fiber PENDING:
      // no tab, no panel, and nothing in the log saying why. Every capability below now arrives
      // through `ctx.inject([...])`, which runs when (and only when) that service exists.
      //
      // DSH activates client entries concurrently (activation order is not part of the contract),
      // so on every cold boot these services can still be pending at this line — measured 1–3 ms
      // late on 0.3.0-rc.1 and rc.2. The log therefore says `pending` (what is not wired YET) and
      // each inject callback writes `client-service-ready:<id>` when it wires itself. Recording the
      // apply-time snapshot as "missing" made a healthy host look broken and is exactly what the
      // 2026-12-15 investigation had to unwind.
      report("apply", "client-services-pending:" + (clientRequiredMissing(ctx) || "none"));

      // Our own dictionaries back t() before the host translator exists (and in the harness /
      // static report, which have no locale service at all).
      setFallback({ zh: zh, en: en });

      // Follow the host's appearance. DSH marks the scheme on <html>/<body> and emits
      // `theme/change`; the CSS variables the palette reads update by themselves, and this
      // listener repaints the panel so a derived value cannot lag behind.
      ctx.effect(function () {
        if (typeof ctx.on !== "function") return undefined;
        return ctx.on("theme/change", function () {
          try {
            report("theme-change", JSON.stringify({ dark: readDarkScheme() }));
            refreshStyles();
          } catch (error) {
            report("theme-change-error", String((error && error.message) || error));
          }
        });
      }, "doc-ledger: theme change");

      // A user can also flip the OS scheme while DSH follows `system`; that never emits
      // theme/change, so the media query is watched as well.
      ctx.effect(function () {
        if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
        var query = window.matchMedia("(prefers-color-scheme: dark)");
        var onChange = function () {
          try { refreshStyles(); } catch (error) { /* repaint is best effort */ }
        };
        if (typeof query.addEventListener === "function") {
          query.addEventListener("change", onChange);
          return function () { query.removeEventListener("change", onChange); };
        }
        return undefined;
      }, "doc-ledger: os scheme change");

      // Locale is optional here: the bundle ships the same strings, so without the service the
      // panel is still bilingual-by-dictionary (readActiveLocale falls back to `en`).
      ctx.inject(["locale"], function (scoped) {
        report("apply", "client-service-ready:locale");
        try {
          setTranslator(scoped.locale.bind(NS), readActiveLocale(scoped));
        } catch (error) {
          report("locale-bind-error", (error && error.message) || error);
        }
        ctx.effect(function () {
          return scoped.locale.register(NS, { zh: zh, en: en });
        }, "doc-ledger: dictionaries");

        // Follow language switches at runtime. Registering dictionaries does NOT emit
        // locale/change (boot does that once per package), so listening here only reacts to a
        // real switch; Intl.PluralRules is rebuilt for the new tag on the next t() call.
        ctx.effect(function () {
          if (typeof scoped.on !== "function") return undefined;
          return scoped.on("locale/change", function (snapshot) {
            try {
              var next = snapshot !== null && typeof snapshot === "object" ? snapshot.active : snapshot;
              setTranslator(scoped.locale.bind(NS), typeof next === "string" ? next : readActiveLocale(scoped));
            } catch (error) {
              report("locale-change-error", (error && error.message) || error);
            }
          });
        }, "doc-ledger: locale change");
      });

      /** Register the sidebar tab, tolerating the host's older field spellings. */
      function registerTab(scoped) {
        var base = { id: TAB_ID, kind: KIND, title: function () { return t("tab.title"); } };
        var guide = {
          id: "ledger",
          order: 20,
          title: function () { return t("guide.title"); },
          description: function () { return t("guide.description"); }
        };
        if (tabIcon !== null) guide.icon = tabIcon;
        var attempts = [
          Object.assign({}, base, { guide: [guide] }),
          Object.assign({}, base, { guide: [guide], priority: "extension" }),
          Object.assign({}, base, { priority: "extension" }),
          base
        ];
        var lastError = null;
        for (var i = 0; i < attempts.length; i++) {
          try {
            return scoped.sidebarRightTabs.register(attempts[i]);
          } catch (error) {
            lastError = error;
          }
        }
        throw lastError;
      }

      // `openResource` is the host's own "open this file in the document preview" door. The service
      // is NOT captured here: on a cold boot it can arrive after apply(), and hostPreviewReady()/
      // hostPreviewOpen() resolve it from hostCtx on every use (see 50-host.js). This inject only
      // records when it became available, so a log reader can tell "late" from "never"; the
      // degraded banner reads the same live probe at render time.
      var previewAtApply = hostPreviewReady();
      report("apply", "host-preview:" + (previewAtApply ? "yes" : "pending"));
      if (!previewAtApply) {
        ctx.inject(["sidebarRight"], function () {
          report("apply", "host-preview:yes");
        });
      }

      // Session jumping is optional: `uiWorkspace` is a host client service this plugin may not
      // have on older builds, and ctx.inject keeps the plugin mounted either way.
      ctx.inject(["uiWorkspace"], function () {
        ctx.effect(function () {
          report("apply", "session-nav:" + (canJumpToSession() ? "yes" : "no"));
          return function () {};
        }, "doc-ledger: session nav");
      });

      // Without the tab registry there is no entry point to register; the panel body below is
      // still wired (harmlessly) and the absence is already in the log line at the top of apply.
      ctx.inject(["sidebarRightTabs"], function (scoped) {
        ctx.effect(function () {
          report("apply", "client-service-ready:sidebarRightTabs");
          report("apply", "before-tab");
          var dispose = registerTab(scoped);
          report("apply", "tab-ok");
          return dispose;
        }, "doc-ledger: tab type");
      });

      ctx.inject(["slots"], function (scoped) {
        report("apply", "client-service-ready:slots");
        ctx.effect(function () {
          return scoped.slots.inject("sidebar.right.pane.tab", function () {
            return scoped.slots.register({ name: "sidebar.right.pane.tab", key: TAB_ID, locale: NS }, Frame);
          });
        }, "doc-ledger: tab body");

        ctx.effect(function () {
          return scoped.slots.inject("sidebar.right.pane.tab.title", function () {
            return scoped.slots.register({ name: "sidebar.right.pane.tab.title", key: TAB_ID }, TabTitle);
          });
        }, "doc-ledger: tab title");
      });

      ctx.inject(["shortcuts"], function (scoped) {
        ctx.effect(function () {
          try {
            return scoped.shortcuts.register({
              id: "doc-ledger.open",
              label: function () { return t("guide.title"); },
              aliases: ["documents", "doc ledger", "文档", "文档台账"],
              run: function () {
                // Resolve through the guarded accessor, not a property read on the inject scope:
                // this scope only declares `shortcuts`, and Cordis throws on a property read for
                // a service the fiber did not inject. `ctx.get` is the explicitly unchecked
                // read, so a late or absent sidebarRight degrades to a reported no-op instead of
                // an uncaught exception from the shortcut dispatcher.
                try {
                  var sidebar = hostService(hostCtx, "sidebarRight");
                  if (sidebar !== null && typeof sidebar.openTab === "function") {
                    sidebar.openTab(KIND);
                    return;
                  }
                  report("shortcut-error", "sidebarRight.openTab unavailable");
                } catch (error) {
                  report("shortcut-error", (error && error.message) || error);
                }
              }
            });
          } catch (error) {
            return undefined;
          }
        }, "doc-ledger: shortcut");
      });
    }

    report("eval", "bundle-evaluated");
    exports.apply = apply;
    // No hard inject: a missing host service must degrade a capability, not leave this fiber
    // pending (see CLIENT_SURFACES in 50-host.js). Each capability waits for its own service
    // through ctx.inject. `tools/compat-check.mjs` pins both halves of that contract.
    exports.inject = [];
    return module.exports;
  }
  });
