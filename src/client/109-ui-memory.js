    /**
     * Bounded in-memory state for panel interactions that should survive a tab unmount.
     *
     * This is deliberately not localStorage: these values are valid for the current DSH process,
     * while a reload should start from the persisted long-term preferences. Four sessions cover
     * normal back-and-forth switching without retaining an unbounded map of card/filter objects.
     */
    var UI_MEMORY_MAX_SESSIONS = 4;
    var UI_MEMORY_ENTRIES = Object.create(null);
    var UI_MEMORY_ORDER = [];

    function uiMemoryToken(sessionId) {
      var value = sessionId === null || sessionId === undefined ? "" : String(sessionId);
      return value === "" ? "__no_session__" : value;
    }

    function uiMemoryEntry(sessionId) {
      var token = uiMemoryToken(sessionId);
      var entry = UI_MEMORY_ENTRIES[token];
      if (entry === undefined) {
        if (UI_MEMORY_ORDER.length >= UI_MEMORY_MAX_SESSIONS) {
          var oldest = UI_MEMORY_ORDER.shift();
          if (oldest !== undefined) delete UI_MEMORY_ENTRIES[oldest];
        }
        entry = { values: Object.create(null) };
        UI_MEMORY_ENTRIES[token] = entry;
      } else {
        var at = UI_MEMORY_ORDER.indexOf(token);
        if (at >= 0) UI_MEMORY_ORDER.splice(at, 1);
      }
      UI_MEMORY_ORDER.push(token);
      return entry;
    }

    function uiMemoryRead(sessionId, key, fallback) {
      var entry = uiMemoryEntry(sessionId);
      return Object.prototype.hasOwnProperty.call(entry.values, key)
        ? entry.values[key]
        : (typeof fallback === "function" ? fallback() : fallback);
    }

    function uiMemoryWrite(sessionId, key, value) {
      uiMemoryEntry(sessionId).values[key] = value;
    }

    /**
     * useState variant backed by the bounded process memory. The value effect is intentionally
     * cheap: it stores a reference, never clones the object. Session changes flush the previous
     * value under its old key before loading the new session's value.
     */
    function useMemoryState(sessionId, key, initialValue) {
      var token = uiMemoryToken(sessionId);
      var state = react.useState(function () {
        return uiMemoryRead(token, key, initialValue);
      });
      var valueRef = react.useRef(state[0]);
      valueRef.current = state[0];
      var tokenRef = react.useRef(token);

      react.useEffect(function () {
        uiMemoryWrite(tokenRef.current, key, valueRef.current);
      }, [state[0]]);

      react.useEffect(function () {
        if (tokenRef.current === token) return;
        uiMemoryWrite(tokenRef.current, key, valueRef.current);
        tokenRef.current = token;
        state[1](uiMemoryRead(token, key, initialValue));
      }, [token, key]);

      react.useEffect(function () {
        return function () {
          uiMemoryWrite(tokenRef.current, key, valueRef.current);
        };
      }, [key]);

      return state;
    }
