    /**
     * The quick-look modal (O06 slice 4: the largest remaining cluster in FrameInner).
     *
     * State, loaders, focus trap and the whole dialog tree move here together. The split is along
     * a real seam: everything the modal needs from the panel is a callback (`act` for the open /
     * choose / reveal actions, `copyText` for the copy buttons) plus the host preview bridge. The
     * panel keeps only the two decisions it owns — which action a row click means, and whether the
     * modal counts as "a preview is open" for polling.
     *
     * @param options.copyText        clipboard helper (falls back inside the panel)
     * @param options.act             the panel's action dispatcher (open / choose / reveal)
     * @param options.hostPreviewReady  capability probe for the host's document preview
     * @param options.hostPreviewOpen   "open this file in the host preview" bridge
     * @param options.sessionId       needed by that bridge
     */
    function usePreviewModal(options) {
      var copyText = options.copyText;
      var act = options.act;
      var hostPreviewReady = options.hostPreviewReady;
      var hostPreviewOpen = options.hostPreviewOpen;
      var sessionId = options.sessionId;
      // `narrow` is the panel's own responsive flag (its state, not the modal's) — the split button
      // hides its label below ~640 px. Passed in rather than duplicated so both stay in step.
      var narrow = options.narrow === true;

      var previewState = react.useState(null);
      var preview = previewState[0];
      var setPreview = previewState[1];
      var previewRef = react.useRef(null);
      previewRef.current = preview;
      /** Monotonic id of the newest preview request; older responses are dropped. */
      var previewToken = react.useRef(0);
      var preRef = react.useRef(null);
      var modalRef = react.useRef(null);
      var previewWasOpen = react.useRef(false);

      var appsState = react.useState([]);
      var previewApps = appsState[0];
      var setPreviewApps = appsState[1];
      var menuState = react.useState(false);
      var previewMenu = menuState[0];
      var setPreviewMenu = menuState[1];

      // Focus moves into the dialog when it opens and back to the row that opened it.
      var modalOpen = preview !== null;
      react.useEffect(function () {
        if (modalOpen !== true) return undefined;
        var previous = document.activeElement;
        var box = modalRef.current;
        if (box !== null) box.focus();
        return function () {
          if (previous !== null && typeof previous.focus === "function") {
            try { previous.focus(); } catch (error) { /* the row may be gone after a refresh */ }
          }
        };
      }, [modalOpen]);

      /**
       * Loads (or reloads) the body of one file. `token` guards against the older response of a
       * previous file landing in the dialog that is open now, which is what a fast A-then-B double
       * click used to do.
       */
      var loadPreviewBody = function (file, token) {
        getJson("/api/file?path=" + encodeURIComponent(file.path), { cache: "default" }).then(function (payload) {
          if (previewToken.current !== token) return;
          // P2-09: `nextOffset` / `truncated` are contract-v1.1 fields from a REAL file read.
          // `shown` on the first response is the host's page size; keep it so every continuation
          // asks for the same honest limit instead of inventing one here.
          var nextOffset = typeof payload.nextOffset === "number" ? payload.nextOffset : undefined;
          var truncated = payload.truncated === true;
          setPreview({
            file: file,
            path: file.path,
            name: file.name,
            status: "ok",
            text: payload.text,
            truncated: truncated,
            nextOffset: nextOffset,
            pageSize: typeof payload.shown === "number" && payload.shown > 0 ? payload.shown : undefined,
            // How much of the file has actually been read. nextOffset is the byte position after
            // the chunk, which is the honest "已读" number; the last chunk has no nextOffset.
            shown: nextOffset !== undefined ? nextOffset : (truncated ? payload.shown : payload.bytes),
            bytes: payload.bytes,
            lines: payload.lines,
            encoding: payload.encoding,
            replacements: payload.replacements,
            binary: payload.binary === true,
            loadingMore: false,
            moreError: "",
            loadedAt: Date.now()
          });
        }).catch(function (error) {
          if (previewToken.current !== token) return;
          setPreview({ file: file, path: file.path, name: file.name, status: "error", text: String((error && error.message) || error) });
        });
      };

      /**
       * P2-09: append the next real chunk instead of telling the reader to use another entry
       * point. The host re-runs the same previewable gate (ledger whitelist + literal exclusion)
       * on every offset, so a continuation can never smuggle bytes the first page refused.
       * `token` is deliberately NOT bumped: this is the same dialog, same file, same request
       * series; a newer openPreview() still invalidates it through previewToken.current.
       */
      var continuePreview = function () {
        var current = previewRef.current;
        if (current === null || current.status !== "ok" || current.truncated !== true) return;
        if (typeof current.nextOffset !== "number") return;
        if (current.loadingMore === true) return;
        var token = previewToken.current;
        setPreview(Object.assign({}, current, { loadingMore: true, moreError: "" }));
        var url = "/api/file?path=" + encodeURIComponent(current.path)
          + "&offset=" + encodeURIComponent(String(current.nextOffset))
          + (typeof current.pageSize === "number" ? "&limit=" + encodeURIComponent(String(current.pageSize)) : "");
        getJson(url, { cache: "default" }).then(function (payload) {
          if (previewToken.current !== token) return;
          var latest = previewRef.current;
          if (latest === null || latest.path !== current.path) return;
          var nextOffset = typeof payload.nextOffset === "number" ? payload.nextOffset : undefined;
          var truncated = payload.truncated === true;
          setPreview(Object.assign({}, latest, {
            status: "ok",
            text: (latest.text || "") + (payload.text || ""),
            truncated: truncated,
            nextOffset: nextOffset,
            shown: nextOffset !== undefined ? nextOffset : (truncated ? (latest.shown || 0) : payload.bytes),
            lines: (latest.lines || 0) + (payload.lines || 0),
            replacements: (latest.replacements || 0) + (payload.replacements || 0),
            loadingMore: false,
            moreError: "",
            loadedAt: Date.now()
          }));
        }).catch(function (error) {
          if (previewToken.current !== token) return;
          var latest = previewRef.current;
          if (latest === null) return;
          setPreview(Object.assign({}, latest, {
            loadingMore: false,
            moreError: String((error && error.message) || error)
          }));
        });
      };

      /** Open the modal for one file (Shift+Enter, the row menu, or the fallback path). */
      var openPreview = function (file) {
        var token = previewToken.current + 1;
        previewToken.current = token;
        setPreview({ file: file, path: file.path, name: file.name, status: "loading" });
        setPreviewMenu(false);
        setPreviewApps([]);
        // The host caches this per extension for 10 minutes, so the split button keeps its program
        // name and icon without a registry walk on every preview.
        getJson("/api/openwith?path=" + encodeURIComponent(file.path)).then(function (payload) {
          if (previewToken.current !== token) return;
          setPreviewApps(payload.apps || []);
        }).catch(function () {
          if (previewToken.current !== token) return;
          setPreviewApps([]);
        });
        loadPreviewBody(file, token);
      };

      /** Re-reads the dialog's file; the host answers 304 when nothing changed. */
      var refreshPreview = function () {
        if (preview === null || preview.file === null || preview.file === undefined) return;
        var box = preRef.current;
        var scrollTop = box === null ? 0 : box.scrollTop;
        var token = previewToken.current + 1;
        previewToken.current = token;
        loadPreviewBody(preview.file, token);
        // Restore the reading position once the new body is committed.
        if (scrollTop > 0) {
          setTimeout(function () {
            var node = preRef.current;
            if (node !== null) node.scrollTop = scrollTop;
          }, 60);
        }
      };

      /**
       * The preview lives outside the data-view branch: a refresh (or a load error) must never
       * unmount the modal, otherwise the reader loses its scroll position.
       */
      var renderModal = function () {
        if (preview === null) return null;
        var h = react.createElement;
        var defaultApp = null;
        for (var appIndex = 0; appIndex < previewApps.length; appIndex++) {
          if (previewApps[appIndex].isDefault) { defaultApp = previewApps[appIndex]; break; }
        }
        var defaultLabel = defaultApp !== null ? defaultApp.label : t("preview.defaultApp");
        // The host's `binary` flag is authoritative once the body has loaded; the path-based
        // classifier covers the loading state and the row menu, before that response arrives.
        var binary = preview.binary === true || isBinaryPreviewFile(preview.file || {});
        var binaryFamily = preview.file && preview.file.category
          ? categoryLabel(preview.file.category) : t("category.binary");

        // One line of context above the body. File facts come first: in a narrow window
        // the row ellipsizes, and "how big / how decoded" matters more than the counters.
        var metaBits = [];
        if (typeof preview.bytes === "number") metaBits.push(fmtBytes(preview.bytes));
        if (preview.lines > 0) metaBits.push(t("preview.lines", { n: preview.lines }));
        var decodedAs = encodingLabel(preview.encoding);
        if (decodedAs !== null) metaBits.push(decodedAs);
        var known = preview.file || null;
        if (known !== null) {
          if (known.createdAt) metaBits.push(t("preview.createdAt") + fmtTime(known.createdAt));
          if (known.updatedAt) metaBits.push(t("preview.updatedAt") + fmtTime(known.updatedAt));
          var reads = known.reads || 0;
          var writes = known.writes || 0;
          if (reads > 0 || writes > 0) metaBits.push(t("preview.readWrite", { reads: reads, writes: writes }));
        }
        var previewMeta = metaBits.length === 0 ? null : h("div", { style: S.modalMeta }, metaBits.join(t("ui.sep")));

        // Truncation and undecodable bytes are shown as a notice row instead of being appended to
        // the body, where they were easy to miss and got copied along.
        var notices = [];
        if (binary === true) {
          // Truncation / decode counts are meaningless for a file that was never text.
          notices.push(t("preview.binaryTitle", { family: binaryFamily }));
          if (hostPreviewReady() === false) notices.push(t("preview.hostUnavailable"));
        } else {
          if (preview.truncated === true) {
            notices.push(t("preview.truncated", { shown: fmtBytes(preview.shown), total: fmtBytes(preview.bytes) }));
          }
          if (preview.replacements > 0) notices.push(t("preview.undecodable", { n: preview.replacements }));
        }
        var previewNotice = notices.length === 0 ? null : h("div", { style: S.modalWarn }, notices.join(t("ui.sep")));

        // P2-09: the truncation notice is a real control, not prose. It consumes the host's
        // `nextOffset` and appends the next chunk to the same <pre>; the progress numbers come
        // from the bytes actually read, never from a canned value. Data attributes make the
        // progression assertable without parsing prose.
        var canContinue = binary !== true && preview.truncated === true
          && typeof preview.nextOffset === "number";
        var continueRow = canContinue === true ? h("div", {
          style: S.modalWarn,
          "data-preview-progress": "1",
          "data-shown": String(preview.shown || 0),
          "data-total": String(preview.bytes || 0),
          "data-next-offset": String(preview.nextOffset)
        },
          h("button", {
            type: "button",
            style: Object.assign({}, S.noticeRetry, { flex: "0 0 auto" }),
            "data-preview-continue": "1",
            disabled: preview.loadingMore === true,
            "aria-busy": preview.loadingMore === true,
            onClick: function (event) { event.stopPropagation(); continuePreview(); }
          }, preview.loadingMore === true ? t("preview.continuing") : t("preview.continueRead"))
        ) : null;
        var moreErrorRow = typeof preview.moreError === "string" && preview.moreError !== ""
          ? h("div", { style: S.modalWarn, "data-preview-more-error": "1" }, preview.moreError)
          : null;

        return h("div", { style: S.modal, onClick: function () { setPreview(null); } },
          h("div", {
            ref: modalRef,
            style: S.modalBox,
            role: "dialog",
            "aria-modal": "true",
            "aria-label": t("preview.aria") + preview.name,
            tabIndex: -1,
            onClick: function (event) { event.stopPropagation(); },
            onKeyDown: function (event) {
              // Escape closes the dialog: the overlay's click-to-dismiss is unreachable from the
              // keyboard, and the note editor (120-frame-inner.js) already closes on Escape.
              // The focus is moved into this box when the dialog opens, so the event lands here.
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                setPreview(null);
                return;
              }
              if (event.key !== "Tab") return;
              // Keep Tab inside the dialog: a preview must not move focus behind the overlay.
              var node = event.currentTarget;
              var focusable = [].slice.call(node.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"));
              if (focusable.length === 0) { event.preventDefault(); node.focus(); return; }
              var first = focusable[0];
              var last = focusable[focusable.length - 1];
              if (event.shiftKey && (document.activeElement === first || document.activeElement === node)) {
                event.preventDefault();
                last.focus();
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
              }
            }
          },
            h("div", { style: S.modalHead },
              h("span", { style: S.cardTitle, title: preview.path }, preview.name),
              h("div", { style: S.headActions },
                h("div", { style: S.split },
                  h("button", {
                    style: S.splitMain,
                    title: t("preview.openWith", { app: defaultLabel }),
                    "aria-label": t("preview.openWith", { app: defaultLabel }),
                    onClick: function () { act({ kind: "open", file: preview, app: "" }); }
                  },
                    defaultApp !== null ? h(AppIcon, { label: defaultApp.label, exe: defaultApp.exe }) : null,
                    narrow === true ? null : h("span", null, t("preview.openWith", { app: defaultLabel }))
                  ),
                  h("button", {
                    style: S.splitArrow,
                    title: t("preview.chooseOther"),
                    // P2-07: "▾" alone is not an accessible name, and the open/closed state was
                    // invisible to a screen reader. Same three attributes the sort button has.
                    "aria-label": t("preview.chooseOther"),
                    "aria-haspopup": "menu",
                    "aria-expanded": previewMenu === true,
                    onClick: function (event) { event.stopPropagation(); setPreviewMenu(!previewMenu); }
                  }, "\u25be"),
                  previewMenu === true ? h("div", { style: S.dropdown, "data-dl-scroll": "1" },
                    previewApps.length === 0 ? h("div", { style: S.menuLabel }, t("menu.noApps")) : null,
                    previewApps.map(function (app) {
                      return h("div", {
                        key: app.exe,
                        style: S.menuItem,
                        title: app.exe,
                        role: "menuitem",
                        tabIndex: 0,
                        onFocus: ringOnEphemeral,
                        onBlur: ringOff,
                        onKeyDown: onActivate(function () { setPreviewMenu(false); act({ kind: "open", file: preview, app: app.exe }); }),
                        onClick: function () { setPreviewMenu(false); act({ kind: "open", file: preview, app: app.exe }); }
                      },
                        h(AppIcon, { label: app.label, exe: app.exe }),
                        h("span", { style: { flex: 1 } }, app.label + (app.isDefault ? t("menu.default") : ""))
                      );
                    }),
                    h("div", { style: S.menuSep }),
                    h("div", {
                      style: S.menuItem,
                      role: "menuitem",
                      tabIndex: 0,
                      onFocus: ringOnEphemeral,
                      onBlur: ringOff,
                      onKeyDown: onActivate(function () { setPreviewMenu(false); act({ kind: "choose", file: preview }); }),
                      onClick: function () { setPreviewMenu(false); act({ kind: "choose", file: preview }); }
                    }, t("menu.chooseOther")),
                    h("div", {
                      style: S.menuItem,
                      role: "menuitem",
                      tabIndex: 0,
                      onFocus: ringOnEphemeral,
                      onBlur: ringOff,
                      onKeyDown: onActivate(function () { setPreviewMenu(false); act({ kind: "reveal", file: preview }); }),
                      onClick: function () { setPreviewMenu(false); act({ kind: "reveal", file: preview }); }
                    }, t("menu.reveal"))
                  ) : null
                ),
                // Escape hatch from the modal into the host's full preview (images, PDFs, Office,
                // rendered markdown) — never offered for a deleted file.
                hostPreviewReady() && preview.file !== null && preview.file !== undefined && preview.file.exists !== false ? h("button", {
                  style: binary === true ? Object.assign({}, S.buttonOn || S.button, { fontWeight: 700 }) : S.button,
                  title: binary === true ? t("preview.hostOnlyTitle") : t("preview.sidebarTitle"),
                  onClick: function () {
                    if (hostPreviewOpen(preview.file, sessionId)) setPreview(null);
                  }
                }, binary === true ? t("preview.hostOnly") : t("preview.sidebar")) : null,
                h("button", {
                  style: S.button,
                  title: t("preview.reloadTitle"),
                  onClick: refreshPreview
                }, t("toolbar.refresh")),
                // No content-copy button for binary files: the only thing it could copy is the
                // undecodable character stream the reader complained about (U10).
                binary === true ? null : h("button", {
                  style: S.button,
                  title: preview.truncated === true ? t("preview.copyTruncated") : t("preview.copyContent"),
                  onClick: function () { copyText(preview.text || "", t("toast.copiedContent")); }
                }, t("preview.copy")),
                h("button", { style: S.button, onClick: function () { setPreview(null); } }, t("preview.close"))
              )
            ),
            h("div", {
              style: S.modalMeta,
              title: binary === true ? t("preview.hostOnlyTitle") : t("preview.modeHintTitle")
            }, binary === true ? t("preview.binaryHint") : t("preview.modeHint")),
            previewMeta,
            previewNotice,
            continueRow,
            moreErrorRow,
            binary === true
              ? h("div", { style: S.modalWarn, "data-binary-body": "1" },
                preview.status === "loading" ? t("preview.loading") : t("preview.binaryBody"))
              : h("pre", { ref: preRef, style: S.pre, tabIndex: 0, "data-dl-scroll": "1" },
                preview.status === "loading" ? t("preview.loading") : (preview.text || "")),
            // U11: the two preview entry points are only discoverable in the README otherwise.
            h("div", { style: S.modalMeta }, t("preview.keyboardHint")),
            h("div", {
              style: Object.assign({}, S.modalFoot, { cursor: "pointer" }),
              title: preview.path + t("preview.copyPathHint"),
              onClick: function () { copyText(preview.path, t("toast.copiedPath")); }
            }, preview.path + t("preview.esc"))
          )
        );
      };

      return {
        preview: preview,
        previewRef: previewRef,
        previewWasOpen: previewWasOpen,
        previewApps: previewApps,
        previewMenu: previewMenu,
        setPreviewMenu: setPreviewMenu,
        openPreview: openPreview,
        refreshPreview: refreshPreview,
        renderModal: renderModal,
        closePreview: function () { setPreview(null); },
        closePreviewMenu: function () { setPreviewMenu(false); }
      };
    }
