    /**
     * One current-scope and one all-scope payload are enough to make tab switching feel stable.
     * Keeping only two entries is the performance boundary: ledger payloads can be hundreds of
     * kilobytes, and an unbounded per-session client cache would duplicate the host's cache in
     * the renderer. The payload object is stored by reference and never cloned.
     */
    var LEDGER_VIEW_MEMORY = { current: null, all: null };

    function ledgerViewMemoryRead(target, sessionId, limit) {
      var entry = LEDGER_VIEW_MEMORY[target];
      if (entry === null || entry === undefined) return null;
      if (entry.sessionId !== (sessionId || "")) return null;
      if (target === "all" && entry.limit !== (Number(limit) || 0)) return null;
      return entry;
    }

    function ledgerViewMemoryWrite(target, sessionId, limit, payload) {
      LEDGER_VIEW_MEMORY[target] = {
        sessionId: sessionId || "",
        limit: target === "all" ? (Number(limit) || 0) : 0,
        payload: payload,
        at: Date.now()
      };
    }

    /**
     * The snapshot data layer: fetching, the two view caches, the revision skip and the poll loop
     * (O06 slice 7).
     *
     * Extracted because it is the one cluster whose correctness is a set of *reasons* rather than a
     * rendering decision: only a silent poll may skip a re-render, only a changed `channelRev` may
     * replace the payload without moving `rev`, only the current scope is polled, never while a
     * preview is open. Those rules were spread across one 120-line function and four effects in
     * the component; here they sit next to the state they govern.
     *
     * @param options.sessionId        the active session (changing it resets both caches)
     * @param options.scope            "current" | "all" — which view the fetch targets
     * @param options.sessionLimit     page size for the all-sessions view (0 = server default)
     * @param options.previewRef       the modal's ref: an open dialog pauses polling
     * @param options.previewWasOpen   set by this hook when a poll was skipped, so closing the
     *                                 dialog can catch up exactly once
     * @param options.autoRef          the auto-refresh switch (read at poll time, not captured)
     */
    function useLedgerData(options) {
      var opts = options || {};
      var sessionId = opts.sessionId;
      var sessionLimit = Number(opts.sessionLimit) || 0;
      var previewRef = opts.previewRef;
      var previewWasOpen = opts.previewWasOpen;
      var autoRef = opts.autoRef;
      var initialCurrentMemory = ledgerViewMemoryRead("current", sessionId, 0);
      var initialAllMemory = ledgerViewMemoryRead("all", sessionId, sessionLimit);

      var dataState = react.useState(function () {
        return initialCurrentMemory === null
          ? { status: "loading" }
          : { status: "ok", payload: initialCurrentMemory.payload };
      });
      var data = dataState[0];
      var setData = dataState[1];
      var allDataState = react.useState(function () {
        return initialAllMemory === null
          ? { status: "idle", payload: null }
          : { status: "ok", payload: initialAllMemory.payload };
      });
      var allData = allDataState[0];
      var setAllData = allDataState[1];
      var offlineState = react.useState(null);
      var offline = offlineState[0];
      var setOffline = offlineState[1];

      var scopeRef = react.useRef(opts.scope);
      scopeRef.current = opts.scope;
      // Last revision per view: a poll that brings the same revision must not re-render the list.
      var revRef = react.useRef({
        current: initialCurrentMemory?.payload?.rev,
        all: initialAllMemory?.payload?.rev
      });
      // Fingerprint of the data-channel column only (see index.js channelRev): kept apart from
      // revRef so "a row became exact" does not look like "the whole table changed".
      var channelRevRef = react.useRef({
        current: initialCurrentMemory?.payload?.channelRev,
        all: initialAllMemory?.payload?.channelRev
      });
      // A slow response from an older refresh must never overwrite the newer one. Each target has
      // its own monotonic fence and in-flight abort handle; the session id is part of the guard
      // because a manual fetch can outlive the effect that started it.
      var requestSeqRef = react.useRef({ current: 0, all: 0 });
      var requestAbortRef = react.useRef({ current: null, all: null });
      var sessionRef = react.useRef(sessionId);
      sessionRef.current = sessionId;

      var cancelRequest = function (target) {
        var pending = requestAbortRef.current[target];
        requestAbortRef.current[target] = null;
        if (pending !== null && pending !== undefined) {
          try { pending.abort(); } catch (error) { /* already settled */ }
        }
      };

      /**
       * options.silent: keep the current payload on screen while the new one arrives. Polling must
       * always be silent — a spinner every 8 s would unmount the list (and the preview modal) and
       * throw away the scroll position.
       */
      var fetchScope = function (target, alive, fetchOptions) {
        var settings = fetchOptions || {};
        var requestedSession = sessionId;
        var sequence = (requestSeqRef.current[target] || 0) + 1;
        requestSeqRef.current[target] = sequence;
        cancelRequest(target);
        var controller = typeof AbortController === "function" ? new AbortController() : null;
        requestAbortRef.current[target] = controller;
        var query = target === "current" && sessionId
          ? "?scope=current&session=" + encodeURIComponent(sessionId)
          : "?scope=all";
        var limit = settings.limit !== undefined ? settings.limit : sessionLimit;
        if (target === "all" && limit > 0) query += "&limit=" + encodeURIComponent(limit);
        if (settings.force === true) query += "&force=1";
        var setter = target === "all" ? setAllData : setData;
        if (settings.silent !== true) {
          setter(function (previous) { return { status: "loading", payload: previous ? previous.payload : null }; });
        }
        getJson("/api/all" + query, controller === null ? undefined : { signal: controller.signal }).then(function (payload) {
          if (!alive()) return;
          if (requestSeqRef.current[target] !== sequence) return;
          if (sessionRef.current !== requestedSession) return;
          ledgerViewMemoryWrite(target, requestedSession, target === "all" ? limit : 0, payload);
          setOffline(null);
          var unchanged = payload.rev !== undefined && payload.rev === revRef.current[target];
          var channelUnchanged = payload.channelRev === undefined || payload.channelRev === channelRevRef.current[target];
          if (unchanged === true && settings.silent === true) {
            // Nothing changed: keep the existing element tree untouched.
            report("data", "unchanged " + target);
            // ...except the data channel, which has its own fingerprint precisely so it does not
            // have to drag the whole table through a re-render. A via-only change replaces the
            // payload (rows are memoised per file object, so only affected cards repaint) but
            // never the rev, which stays the "did the table change" contract.
            if (channelUnchanged === false) {
              channelRevRef.current[target] = payload.channelRev;
              setter({ status: "ok", payload: payload });
              report("data", "channel-only " + target);
            }
            return;
          }
          revRef.current[target] = payload.rev;
          channelRevRef.current[target] = payload.channelRev;
          setter({ status: "ok", payload: payload });
          report("data", target + " ok sessions=" + (payload.sessions || []).length + " partial=" + (payload.partial === true) + " rev=" + payload.rev);
        }).catch(function (error) {
          if (!alive()) return;
          if (requestSeqRef.current[target] !== sequence) return;
          if (error && error.name === "AbortError") return;
          if (sessionRef.current !== requestedSession) return;
          // A failed background refresh keeps the last good payload; the summary line says so
          // instead of silently showing stale data.
          if (settings.silent === true) {
            setOffline((error && error.message) || String(error));
            report("data-error", "silent: " + ((error && error.stack) || error));
            return;
          }
          setter({ status: "error", message: (error && error.message) || String(error) });
          report("data-error", (error && error.stack) || error);
        }).finally(function () {
          if (requestSeqRef.current[target] === sequence) requestAbortRef.current[target] = null;
        });
      };

      react.useEffect(function () {
        var live = true;
        var alive = function () { return live; };
        var currentMemory = ledgerViewMemoryRead("current", sessionId, 0);
        var allMemory = ledgerViewMemoryRead("all", sessionId, sessionLimit);
        if (currentMemory === null) {
          setData({ status: "loading" });
        } else {
          setData({ status: "ok", payload: currentMemory.payload });
        }
        revRef.current.current = currentMemory?.payload?.rev;
        channelRevRef.current.current = currentMemory?.payload?.channelRev;
        if (allMemory === null) {
          setAllData({ status: "idle", payload: null });
          revRef.current.all = undefined;
          channelRevRef.current.all = undefined;
        } else {
          setAllData({ status: "ok", payload: allMemory.payload });
          revRef.current.all = allMemory.payload?.rev;
          channelRevRef.current.all = allMemory.payload?.channelRev;
        }
        fetchScope("current", alive, { silent: currentMemory !== null });
        // Poll the cheap scope only, never while hidden, never while a preview is open, and not at
        // all when the user turned auto-refresh off.
        var timer = setInterval(function () {
          if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
          if (scopeRef.current !== "current") return;
          if (previewRef.current !== null) return;
          if (autoRef.current !== true) return;
          fetchScope("current", alive, { silent: true });
        }, 8000);
        return function () { live = false; clearInterval(timer); };
      }, [sessionId]);

      react.useEffect(function () {
        return function () {
          cancelRequest("current");
          cancelRequest("all");
          requestSeqRef.current.current += 1;
          requestSeqRef.current.all += 1;
        };
      }, []);

      return {
        data: data,
        allData: allData,
        offline: offline,
        setOffline: setOffline,
        fetchScope: fetchScope,
        scopeRef: scopeRef,
        revRef: revRef,
        /** Forget the cached revision of a view, so the next fetch cannot skip as "unchanged". */
        invalidateRev: function (target) { revRef.current[target] = undefined; }
      };
    }
