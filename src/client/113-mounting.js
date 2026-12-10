    /**
     * Lazy card mounting and the chunked "expand all" job (O06 slice 8).
     *
     * This is the last large cluster in FrameInner and the one with the tightest timing
     * constraints: rows are built on demand as cards approach the viewport (43 expanded cards
     * would otherwise commit ~8 000 nodes at once), and expanding all of them runs in 0 ms-timer
     * chunks because a single commit was measured at ~85 ms of blocked main thread.
     *
     * Extracted with those rules intact — including the one that looks like an oversight and is
     * not: `mountedRef` is cleared when everything collapses, because a collapsed card builds no
     * rows and the prefetch band is sized for collapsed heights.
     *
     * @param options.sessions      the sessions in scope (their ids drive the expand-all job)
     * @param options.cardOpen      the per-card open map
     * @param options.setCardOpen   setter for it
     * @param options.everyOpen     whether every card is already open (label flips to "collapse")
     * @param options.measuredOn    values that change the list geometry; a change re-measures
     */
    function useCardMounting(options) {
      var opts = options || {};
      var sessions = opts.sessions || [];
      var cardOpen = opts.cardOpen || {};
      var setCardOpen = opts.setCardOpen;
      var everyOpen = opts.everyOpen === true;
      var measuredOn = Array.isArray(opts.measuredOn) ? opts.measuredOn : [];
      var stateKey = opts.stateKey;
      var scope = opts.scope === "all" ? "all" : "current";
      var scrollKey = "scroll:" + scope;

      var listRef = react.useRef(null);
      var mountedRef = react.useRef(new Set());
      var scrollRafRef = react.useRef(null);
      var mountTickState = react.useState(0);
      var setMountTick = mountTickState[1];
      /** The in-flight "expand every card" job, so a second click can cancel it. */
      var expandJobRef = react.useRef(null);
      var pendingScrollRef = react.useRef(uiMemoryRead(stateKey, scrollKey, null));
      var restoreRafRef = react.useRef(null);
      var lastScopeRef = react.useRef(scope);
      var lastStateKeyRef = react.useRef(stateKey);
      /** True while a chunked expansion runs, so the button can offer "全部折叠" again. */
      var bulkState = react.useState(false);
      var bulkBusy = bulkState[0];
      var setBulkBusy = bulkState[1];

      /**
       * Mount the cards within one screen of the viewport, and never unmount: a body that
       * disappears would change the list height under the pointer.
       */
      var mountNear = function () {
        var list = listRef.current;
        if (list === null || list === undefined) return;
        var mounted = mountedRef.current;
        var before = mounted.size;
        var base = list.getBoundingClientRect().top - list.scrollTop;
        // At most a few new cards per pass: mounting one changes every offset below it, so filling
        // the whole window at once would be the eager render again.
        var budget = 6;
        for (var index = 0; index < list.children.length; index += 1) {
          var child = list.children[index];
          var top = child.getBoundingClientRect().top - base;
          var bottom = top + (child.offsetHeight || 0);
          if (mounted.has(index) === true) continue;
          if (bottom < list.scrollTop - 600 || top > list.scrollTop + list.clientHeight + 1000) continue;
          // Whatever is actually on screen always mounts; the budget only limits prefetch.
          var visible = bottom >= list.scrollTop && top <= list.scrollTop + list.clientHeight;
          if (visible !== true) {
            if (budget <= 0) break;
            budget -= 1;
          }
          mounted.add(index);
        }
        if (mounted.size !== before) setMountTick(function (tick) { return tick + 1; });
        return mounted.size !== before;
      };

      /**
       * Mounting a card moves everything below it, so a jump (scrollbar, End, click) needs a few
       * passes to fill the viewport. Bounded: each pass mounts at most a few cards.
       */
      var settleMount = function () {
        var passes = 0;
        var step = function () {
          var grew = mountNear();
          passes += 1;
          if (grew === true && passes < 4) requestAnimationFrame(step);
        };
        step();
      };

      var onListScroll = function () {
        if (scrollRafRef.current !== null) return;
        scrollRafRef.current = requestAnimationFrame(function () {
          scrollRafRef.current = null;
          var list = listRef.current;
          if (list !== null && list !== undefined) uiMemoryWrite(stateKey, scrollKey, list.scrollTop);
          settleMount();
        });
      };

      react.useEffect(function () {
        if (lastScopeRef.current === scope && lastStateKeyRef.current === stateKey) return;
        lastScopeRef.current = scope;
        lastStateKeyRef.current = stateKey;
        pendingScrollRef.current = uiMemoryRead(stateKey, "scroll:" + scope, null);
      }, [scope, stateKey]);

      // Re-measure when the list itself changes (data, filter, a card or all cards toggled).
      // Deliberately not on every render: a sync cascade would mount the whole list again.
      react.useEffect(function () {
        var list = listRef.current;
        var restoring = false;
        if (list !== null && list !== undefined && pendingScrollRef.current !== null) {
          restoring = true;
          var target = Math.max(0, Number(pendingScrollRef.current) || 0);
          var attempts = 0;
          var restore = function () {
            restoreRafRef.current = null;
            var node = listRef.current;
            if (node === null || node === undefined || pendingScrollRef.current === null) return;
            node.scrollTop = target;
            settleMount();
            attempts += 1;
            if (Math.abs(node.scrollTop - target) > 2 && attempts < 6) {
              restoreRafRef.current = requestAnimationFrame(restore);
            } else {
              pendingScrollRef.current = null;
            }
          };
          restore();
        }
        if (restoring !== true) settleMount();
      }, measuredOn);

      react.useEffect(function () {
        return function () {
          var list = listRef.current;
          if (list !== null && list !== undefined) uiMemoryWrite(stateKey, scrollKey, list.scrollTop);
          if (restoreRafRef.current !== null) cancelAnimationFrame(restoreRafRef.current);
          restoreRafRef.current = null;
          if (scrollRafRef.current !== null) cancelAnimationFrame(scrollRafRef.current);
          scrollRafRef.current = null;
        };
      }, [stateKey, scrollKey]);

      var mountCard = function (index) {
        if (index === undefined || index === null) return;
        if (mountedRef.current.has(index)) return;
        mountedRef.current.add(index);
        setMountTick(function (tick) { return tick + 1; });
      };

      /** Stop an in-flight expand-all job without touching React state (safe on unmount). */
      var stopExpandJob = function () {
        var job = expandJobRef.current;
        if (job === null) return false;
        job.cancelled = true;
        if (job.timer !== 0) clearTimeout(job.timer);
        expandJobRef.current = null;
        return true;
      };
      /** Stop the job and put the bulk button back to its idle label. */
      var cancelExpandJob = function () {
        if (stopExpandJob() === true) setBulkBusy(false);
      };

      /**
       * Expand every card, a few per task.
       *
       * Collapsing is cheap (rows disappear), so it stays one synchronous update. Expanding is the
       * expensive direction: forty already-mounted cards rebuild ~3 700 nodes, and committing that
       * in a single task blocks the main thread for ~85 ms — measured as two long tasks of 85 ms
       * each, 98 ms to the next painted frame. A chunked pass turns the same work into a handful of
       * short tasks, and the first chunk shows up right away.
       *
       * The scheduler is a 0 ms timer, not requestAnimationFrame: frames are throttled to ~1 Hz
       * when the window is not being composited, which would stretch the pass to seconds.
       */
      var toggleAllCards = function () {
        var expand = everyOpen !== true && bulkBusy !== true;
        cancelExpandJob();
        if (!expand) {
          var collapsed = Object.assign({}, cardOpen);
          sessions.forEach(function (session) { collapsed[session.sessionId] = false; });
          setCardOpen(collapsed);
          // A collapsed card builds no rows, so forgetting which cards were mounted is invisible —
          // and it stops the next "expand all" from rebuilding every row that was mounted while the
          // cards were still 42 px tall (the prefetch band is sized for collapsed heights).
          mountedRef.current.clear();
          setMountTick(function (tick) { return tick + 1; });
          return;
        }
        var pending = [];
        sessions.forEach(function (session) {
          if (cardOpen[session.sessionId] !== true) pending.push(session.sessionId);
        });
        if (pending.length === 0) return;
        var job = { ids: pending, cancelled: false, timer: 0 };
        expandJobRef.current = job;
        setBulkBusy(true);
        var step = function () {
          if (job.cancelled === true || expandJobRef.current !== job) return;
          var batch = job.ids.splice(0, 8);
          if (batch.length === 0) {
            expandJobRef.current = null;
            setBulkBusy(false);
            return;
          }
          setCardOpen(function (previous) {
            var next = Object.assign({}, previous);
            batch.forEach(function (id) { next[id] = true; });
            return next;
          });
          // U18: an explicit "expand all" is a known target — pre-mount those cards so their rows
          // are built with the expansion, instead of flashing skeleton until a later scroll pass.
          var list = listRef.current;
          if (list !== null && list !== undefined) {
            var grew = false;
            for (var index = 0; index < list.children.length; index += 1) {
              var cardId = list.children[index].getAttribute("data-card");
              if (cardId !== null && batch.indexOf(cardId) >= 0 && mountedRef.current.has(index) === false) {
                mountedRef.current.add(index);
                grew = true;
              }
            }
            if (grew === true) setMountTick(function (tick) { return tick + 1; });
          }
          if (job.ids.length > 0) job.timer = setTimeout(step, 0);
          else {
            expandJobRef.current = null;
            setBulkBusy(false);
          }
        };
        step();
      };

      return {
        listRef: listRef,
        mountedRef: mountedRef,
        mountTick: mountTickState[0],
        bulkBusy: bulkBusy,
        mountNear: mountNear,
        settleMount: settleMount,
        onListScroll: onListScroll,
        mountCard: mountCard,
        stopExpandJob: stopExpandJob,
        cancelExpandJob: cancelExpandJob,
        toggleAllCards: toggleAllCards
      };
    }
