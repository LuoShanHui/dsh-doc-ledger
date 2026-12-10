    /**
     * Style system: one shared shape `S`, generated per theme.
     *
     * The panel used to hand-write one `var S = { ... }`; every component reads `S.xxx`,
     * so the lookup surface (58 keys, ~330 references) stays unchanged and the whole
     * visual language swaps when the theme changes. `setStyleTheme(id)` rebuilds `S` and
     * notifies subscribers; components read `S` through the `useStyles()` hook so a theme
     * switch re-renders without reloading the panel.
     *
     * Themes:
     *   - "compact"  the original look (kept as the safe default and the fallback)
     *   - "airy"     more whitespace, fewer hairlines, weight instead of borders (Notion/Linear)
     *   - "table"    grid rows, zebra stripes, tabular numbers (data-dense, VS Code-ish)
     *   - "card"     floating cards with soft shadows and accent bars (Apple/Things-ish)
     *
     * All colors prefer the host's theme tokens (`--dsw-alias-*`) and fall back to neutral
     * grey, so every theme still reads in light and dark mode.
     */

    /**
     * Colours, self-contained.
     *
     * The host token route was measured and rejected: in this build the DSH theme declares
     * `--dsw-alias-brand-primary: #0f1115` (ink, not an accent) and `--dsw-alias-bg-layer-1`
     * and `-layer-2` are **both #fff**. Every distinction this panel draws — an accent rail, a
     * tinted backdrop behind white cards, a warn tint — collapsed into one flat white with a
     * black rail. The tokens are also only defined for the shell's own subtree, so half of them
     * resolved and half fell back to literals.
     *
     * So the palette is defined here instead: one light and one dark set, chosen by
     * prefers-color-scheme. That is a real trade — the panel no longer follows a custom host
     * theme — but it is honest, and it is the only way four looks can actually differ.
     */
    /**
     * The colour scheme, read from the host's own signal.
     *
     * `prefers-color-scheme` is the OS setting, and the panel used it — so choosing Dark inside
     * DSH (with a light OS) kept the panel white forever. Measured on a live window, DSH marks
     * the scheme with BOTH of these:
     *
     *   <html data-ds-theme-source="dark">
     *   <body data-ds-dark-theme>
     *
     * Either one is authoritative; the attribute is present only in dark mode, which makes
     * "attribute present" the whole test. The media query stays as the last resort for the
     * harness and the static report, which have no host.
     */
    function readDarkScheme() {
      try {
        if (typeof document !== "undefined") {
          var html = document.documentElement;
          var body = document.body;
          if (html !== null && html.getAttribute("data-ds-theme-source") === "dark") return true;
          if (html !== null && html.getAttribute("data-ds-theme-source") === "light") return false;
          if (body !== null && body.hasAttribute("data-ds-dark-theme")) return true;
          // `color-scheme` follows the host's own computed value in both schemes.
          if (html !== null) {
            var scheme = getComputedStyle(html).colorScheme;
            if (scheme === "dark") return true;
            if (scheme === "light") return false;
          }
        }
        if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
          return window.matchMedia("(prefers-color-scheme: dark)").matches === true;
        }
      } catch (error) {
        /* an unreadable document only costs the dark palette */
      }
      return false;
    }

    /**
     * The host's real colours, taken from the custom properties DSH defines on <body>.
     *
     * These are the values the rest of the UI uses, including a user's own theme, so reading
     * them is what "follow the DSH theme" actually means. Each one keeps a literal fallback for
     * the harness, where no host defines them — and those fallbacks are the only reason the
     * light/dark tables below still exist.
     */
    /**
     * Does this engine understand `color-mix()`?
     *
     * Measured 2026-12-09 in CI: an unsupported colour function does not fall back — the browser
     * drops the entire declaration, so `box-shadow: 0 0 0 2px color-mix(...)` yields no ring at all.
     * A JS `value || fallback` cannot help, because the string is non-empty and the rejection happens
     * inside the CSS engine. Probe once at module scope; `CSS.supports` exists in every context this
     * runs in (Chromium, the headless harness, and the static report's own page).
     */
    var COLOR_MIX_SUPPORTED = (function () {
      try {
        if (typeof CSS === "undefined" || CSS === null || typeof CSS.supports !== "function") return false;
        return CSS.supports("color", "color-mix(in oklab, red 50%, transparent)") === true;
      } catch (error) {
        return false;
      }
    })();
    /** True when `color-mix()` produces a usable colour here. */
    function supportsColorMix() {
      return COLOR_MIX_SUPPORTED === true;
    }

    var HOST = {
      text: "var(--dsw-alias-label-primary, #1c1f23)",
      textDim: "var(--dsw-alias-label-secondary, #5c626b)",
      textFaint: "var(--dsw-alias-label-secondary, #8a919b)",
      bg: "var(--dsw-alias-bg-layer-1, #ffffff)",
      bgSoft: "var(--dsw-alias-bg-layer-2, #f4f5f7)",
      bgBase: "var(--dsw-alias-bg-base, #ffffff)",
      bgOverlay: "var(--dsw-alias-bg-overlay, #ffffff)",
      border: "var(--dsw-alias-border-l1, #dfe3e8)",
      borderStrong: "var(--dsw-alias-border-l2, #c7ccd4)",
      accent: "var(--dsw-alias-brand-primary, #3b6fe0)",
      info: "var(--dsw-alias-state-info-primary, #2f7fb8)",
      danger: "var(--dsw-alias-state-error-primary, #c0392b)",
      success: "var(--dsw-alias-state-success-primary, #12805c)",
      warn: "var(--dsw-alias-state-warn-primary, #a86512)"
    };

    /** Re-read on every rebuild: the host flips a DOM attribute, not a media query. */
    var prefersDark = readDarkScheme();

    function schemeIsDark() {
      prefersDark = readDarkScheme();
      return prefersDark;
    }

    /**
     * Fallback literals, used only where no host token exists. `DARK` exists so the harness and
     * the static report can be previewed in a dark scheme; the host path never needs it.
     */
    var LIGHT = {
      text: "#1c1f23", textDim: "#5c626b", textFaint: "#8a919b",
      bg: "#ffffff", bgSoft: "#f4f5f7", bgBase: "#ffffff", bgOverlay: "#ffffff",
      border: "#dfe3e8", borderStrong: "#c7ccd4",
      accent: "#3b6fe0", info: "#2f7fb8", danger: "#c0392b", success: "#12805c", warn: "#a86512"
    };

    var DARK = {
      text: "#e6e8ec", textDim: "#a3a9b3", textFaint: "#767d88",
      bg: "#1e2126", bgSoft: "#171a1e", bgBase: "#131518", bgOverlay: "#262a30",
      border: "#343941", borderStrong: "#444b55",
      accent: "#6b93ff", info: "#7fb3d9", danger: "#ff6b6b", success: "#4ec9a0", warn: "#e0a030"
    };

    /** Theme tokens first (which is what follows DSH); literals are only a fallback. */
    var TOKEN = HOST;

    /**
     * The rail and the selected state.
     *
     * Deliberately NOT the host accent: DSH's default theme declares
     * `--dsw-alias-brand-primary: #0f1115` (ink), so a rail drawn from it is a black bar on a
     * white card — which is what the first attempt produced. A fixed brand blue is legible on
     * both surfaces; a host theme with a real accent still drives everything else.
     */
    function accentFor(dark) {
      return dark ? "#6b93ff" : "#3b6fe0";
    }

    var ACCENT = accentFor(prefersDark);

    /**
     * The palette: follow the host where it is trustworthy, derive where it is not.
     *
     * Measured in the live window (light scheme), DSH declares
     *   --dsw-alias-brand-primary: #0f1115   (ink, not an accent)
     *   --dsw-alias-bg-layer-1:    #fff
     *   --dsw-alias-bg-layer-2:    #fff      (identical to layer-1)
     * so a "faithful" palette gives white cards on a white backdrop with a black rail: the card
     * theme becomes invisible, which is exactly what the screenshot showed.
     *
     * The split that works:
     *   - text, borders, danger/success/warn  -> host tokens (a custom theme's typography and
     *     state colours are worth honouring, and they read correctly in both schemes);
     *   - the backdrop and the accent -> derived locally, because the host gives no usable
     *     second surface level and no usable accent.
     *
     * The backdrop is a tint of the surface actually behind the panel: light mode darkens it a
     * little, dark mode lightens it, so white (or near-black) cards always have separation.
     */
    function palette() {
      var dark = schemeIsDark();
      // A backdrop derived from the surface: one step away from it, in the direction that
      // creates contrast for the cards drawn on top.
      var backdrop = dark
        ? "color-mix(in oklab, " + TOKEN.bg + " 72%, #000)"
        : "color-mix(in oklab, " + TOKEN.bg + " 94%, #000)";
      // The host's accent is ink in the default theme, so it cannot carry an accent rail.
      // A fixed brand blue stays legible on white and on near-black, and the fallback chain
      // still lets a theme with a real accent win.
      var accent = ACCENT;
      return {
        text: TOKEN.text,
        textDim: TOKEN.textDim,
        textFaint: TOKEN.textFaint,
        bg: TOKEN.bg,
        // The second surface level: derived, since the host's own is identical to the first.
        bgSoft: backdrop,
        bgBase: TOKEN.bgBase,
        bgOverlay: TOKEN.bgOverlay,
        border: TOKEN.border,
        borderStrong: TOKEN.borderStrong,
        borderSoft: "color-mix(in oklab, " + TOKEN.border + " 55%, transparent)",
        accent: accent,
        info: TOKEN.info,
        infoSoft: "color-mix(in oklab, " + TOKEN.info + " 14%, transparent)",
        infoBorder: "color-mix(in oklab, " + TOKEN.info + " 30%, transparent)",
        accentSoft: "color-mix(in oklab, " + accent + " 14%, transparent)",
        accentBorder: "color-mix(in oklab, " + accent + " 72%, transparent)",
        danger: TOKEN.danger,
        dangerSoft: "color-mix(in oklab, " + TOKEN.danger + " 16%, transparent)",
        success: TOKEN.success,
        successSoft: "color-mix(in oklab, " + TOKEN.success + " 14%, transparent)",
        warn: TOKEN.warn,
        warnSoft: "color-mix(in oklab, " + TOKEN.warn + " 14%, transparent)",
        mark: "color-mix(in oklab, #facc15 45%, transparent)",
        radius: { sm: "4px", md: "6px", lg: "8px", xl: "10px", xxl: "14px" },
        rowHover: "color-mix(in oklab, " + accent + " 8%, transparent)",
        hairline: "color-mix(in oklab, " + TOKEN.border + " 40%, transparent)",
        warnBorder: "color-mix(in oklab, " + TOKEN.warn + " 30%, transparent)",
        scrim: "rgba(0,0,0,0.55)",
        shadowMenu: dark ? "0 8px 24px rgba(0,0,0,0.5)" : "0 8px 24px rgba(0,0,0,0.14)",
        shadowToast: "0 4px 14px rgba(0,0,0,0.22)",
        // Deeper in dark mode: a 6% black shadow on a near-black backdrop reads as nothing.
        shadowCard: dark
          ? "0 1px 2px rgba(0,0,0,0.4), 0 8px 24px rgba(0,0,0,0.28)"
          : "0 1px 3px rgba(0,0,0,0.08), 0 8px 24px rgba(0,0,0,0.06)",
        onAccent: "#ffffff"
      };
    }

    /**
     * Four presets, each built from one reference system rather than from taste.
     *
     * The references were read, not remembered:
     *  - shadcn/ui `globals.css`: one `--radius` expanded into a five-step scale, and every
     *    translucent value mixed in `oklab` (perceptually even, so a 6% wash looks like 6%
     *    on both a white and a near-black surface). Both are adopted below.
     *  - VS Code `explorerviewlet.css`: dense rows are a fixed 22px with `line-height` equal
     *    to the row height, `flex-wrap: nowrap`, `min-width: 0` and ellipsis on the label.
     *    That is the whole trick behind a list that stays legible at 380px wide.
     *
     * Each theme therefore has a different *structure*, not a different tint:
     *   compact   VS Code density — 22px rows, hairlines, no decoration
     *   airy      generous rhythm — no hairlines, bigger type, weight carries the hierarchy
     *   table     a real grid — monospace, zebra stripes, right-aligned tabular numbers
     *   card      floating surfaces — accent rail, shadow, satisfying gutters
     */

    /** VS Code's row metric, in one place: every dense theme uses it. */
    var ROW_H = 22;

    /**
     * N1: a scrollbar is a pseudo-element, which React inline styles cannot express. One static
     * <style> tag carries the ::-webkit-* rules; the colours are inherited from CSS custom
     * properties set inline on each scroll container, so a theme / light-dark switch repaints the
     * scrollbar with the rest of the panel — there is no second CSS to regenerate. The standard
     * `scrollbar-color` / `scrollbar-width` are the fallback for engines without the pseudo-
     * elements. No colour is hardcoded here: every value is a var() resolved from the container.
     */
    var SCROLLBAR_CSS = [
      "[data-dl-scroll] { scrollbar-color: var(--dl-scroll-thumb) var(--dl-scroll-track); scrollbar-width: thin; }",
      "[data-dl-scroll]::-webkit-scrollbar { width: 8px; height: 8px; }",
      "[data-dl-scroll]::-webkit-scrollbar-track { background: var(--dl-scroll-track); }",
      "[data-dl-scroll]::-webkit-scrollbar-thumb { background: var(--dl-scroll-thumb); border-radius: 4px; }",
      "[data-dl-scroll]::-webkit-scrollbar-thumb:hover { background: var(--dl-scroll-thumb-hover); }",
      "[data-dl-scroll]::-webkit-scrollbar-corner { background: transparent; }"
    ].join("\n");

    /**
     * N3: hover feedback for the three dense interactive surfaces (file row, card head, type
     * chip). React writes their backgrounds inline, and an inline declaration beats a plain
     * stylesheet rule — so these `:hover` rules carry `!important` (React never emits important
     * declarations, hence the wash reliably shows). Colours are read from custom properties set
     * by hoverStyle(c) on the panel root: they inherit down and are rebuilt on every theme /
     * light-dark switch, the same mechanism N1 uses for scrollbars.
     *   - row / card / unselected chip: a neutral textDim wash, never accent, so a hovered chip
     *     can't be mistaken for the accent-coloured selected state;
     *   - selected chip: a brighter accent wash, staying in the accent family.
     */
    var HOVER_CSS = [
      "[data-dl-hover-row]:hover { background: var(--dl-hover-row) !important; }",
      "[data-dl-hover-card]:hover { background: var(--dl-hover-card) !important; }",
      "[data-dl-hover-chip=\"off\"]:hover { background: var(--dl-hover-chip) !important; color: var(--dl-hover-chip-text) !important; }",
      "[data-dl-hover-chip=\"on\"]:hover { background: var(--dl-hover-chip-on) !important; }"
    ].join("\n");

    var A11Y_CSS = [
      "@media (prefers-reduced-motion: reduce) {",
      "  *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }",
      "}",
      "@media (forced-colors: active) {",
      "  button:focus-visible, [role=\"button\"]:focus-visible, [data-row-index]:focus-visible { outline: 2px solid CanvasText !important; outline-offset: 2px !important; }",
      "}"
    ].join("\n");

    /**
     * Install the one injected <style> tag (N1 scrollbars + N3 hover), idempotently. Best effort
     * on odd hosts. The name is kept from N1 — it already owns the tag and its theme-check guard.
     */
    function installScrollbarStyles() {
      if (typeof document === "undefined") return;
      var head = document.head || (typeof document.getElementsByTagName === "function" ? document.getElementsByTagName("head")[0] : null);
      if (head === null || head === undefined) return;
      var tag = typeof document.getElementById === "function" ? document.getElementById("doc-ledger-scrollbars") : null;
      if (tag === null || tag === undefined) {
        if (typeof document.createElement !== "function") return;
        tag = document.createElement("style");
        tag.id = "doc-ledger-scrollbars";
        tag.setAttribute("data-doc-ledger", "1");
        head.appendChild(tag);
      }
      var css = SCROLLBAR_CSS + "\n" + HOVER_CSS + "\n" + A11Y_CSS;
      if ((tag.textContent || "").indexOf(css) < 0) tag.textContent = css;
    }

    /**
     * Inline custom properties + standard fallback for a scroll container, all derived from the
     * theme palette `c`: thumb uses textDim (legible on both schemes), track uses bgSoft, hover
     * uses text. Kept as one helper so every scroll container stays in sync across themes.
     */
    function scrollbarStyle(c) {
      return {
        scrollbarColor: c.textDim + " " + c.bgSoft,
        scrollbarWidth: "thin",
        "--dl-scroll-thumb": c.textDim,
        "--dl-scroll-track": c.bgSoft,
        "--dl-scroll-thumb-hover": c.text
      };
    }

    /**
     * Inline custom properties for the N3 hover washes, set on the panel root so they inherit to
     * every row / card head / chip and are rebuilt with the palette on a theme or scheme switch.
     * All colours are derived from `c`: neutral textDim for row / card / unselected chip (so a
     * hover is never confused with the accent-coloured selected state), a brighter accent for the
     * selected chip's hover. Kept beside scrollbarStyle so both injection helpers stay together.
     */
    function hoverStyle(c) {
      return {
        "--dl-hover-row": "color-mix(in oklab, " + c.textDim + " 28%, transparent)",
        "--dl-hover-card": "color-mix(in oklab, " + c.textDim + " 24%, " + c.bg + ")",
        "--dl-hover-chip": "color-mix(in oklab, " + c.textDim + " 28%, transparent)",
        "--dl-hover-chip-text": c.text,
        "--dl-hover-chip-on": "color-mix(in oklab, " + c.accent + " 32%, transparent)"
      };
    }

    /**
     * "compact": the densest of the four. Modelled on VS Code's explorer — fixed 22px rows,
     * hairline separators, no radius except where a control needs one, and the label doing all
     * the work through weight instead of colour.
     */
    function compactStyles() {
      var c = palette();
      return {
        // N3: hover washes are CSS custom properties on the root, inherited by every row / card
        // head / chip; a theme or scheme switch rebuilds them with the new palette.
        root: Object.assign({ display: "flex", flexDirection: "column", height: "100%", minHeight: "320px", fontSize: "12px", color: c.text, background: c.bg, overflow: "hidden", position: "relative" }, hoverStyle(c)),
        bar: { display: "flex", flexDirection: "column", gap: "4px", padding: "6px 8px", borderBottom: "1px solid " + c.borderSoft },
        barRow: { display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap", minWidth: 0 },
        buttonBase: { minWidth: 0, flexShrink: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
        title: { fontWeight: 600, fontSize: "12px", marginRight: "2px" },
        input: { flex: "1 1 120px", minWidth: "80px", height: "22px", padding: "0 7px", borderRadius: c.radius.sm, border: "1px solid " + c.border, background: "transparent", color: "inherit", fontSize: "12px" },
        noteInput: { width: "100%", minHeight: "72px", resize: "vertical", boxSizing: "border-box", padding: "6px 8px", borderRadius: c.radius.sm, border: "1px solid " + c.border, background: c.bgSoft, color: "inherit", fontFamily: "inherit", fontSize: "12px", lineHeight: "17px" },
        // Expandable search grammar help: examples are real buttons, not a prose tooltip (U7).
        helpPanel: { flexBasis: "100%", display: "flex", flexDirection: "column", gap: "4px", padding: "6px", borderRadius: c.radius.sm, background: c.bgSoft, border: "1px solid " + c.borderSoft, color: c.textDim, fontSize: "11px", lineHeight: "15px" },
        button: { height: "22px", padding: "0 8px", borderRadius: c.radius.sm, border: "1px solid transparent", background: "transparent", color: c.textDim, fontSize: "12px", cursor: "pointer", minWidth: 0, flexShrink: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
        buttonOn: { height: "22px", padding: "0 8px", borderRadius: c.radius.sm, border: "1px solid transparent", background: c.accentSoft, color: c.accent, fontWeight: 600, fontSize: "12px", cursor: "pointer", minWidth: 0, flexShrink: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
        // A flex row that never wraps: the "expand all" control sits at its right end, and a
        // wrapping row would push that control onto another line (that was the layout shift).
        summary: { display: "flex", alignItems: "center", gap: "6px", padding: "4px 8px", color: c.textDim, fontSize: "11px", borderBottom: "1px solid " + c.borderSoft },
        // The text is the only flexible cell, so a long summary ellipsises instead of pushing the
        // control off the row.
        summaryText: { flex: "1 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
        // N6: the all-sessions "not auto-refreshed" note gets its own wrapping line. The summary
        // above must stay a single ellipsised line; appending prose there hid the note entirely in
        // a narrow sidebar. Colours come from the theme palette (both density themes inherit this).
        summaryNote: { padding: "4px 8px", fontSize: "11px", lineHeight: "15px", color: c.warn, background: c.warnSoft, borderBottom: "1px solid " + c.borderSoft },
        notice: { padding: "4px 8px", fontSize: "11px", color: c.warn, background: c.warnSoft, cursor: "pointer" },
        // P0-③: the offline / read-failure notice is an ERROR, not a warning: it gets the danger
        // tint and a real, focusable retry button instead of a clickable text tail. The warn
        // notice above stays for capability / degraded notes (info-class).
        noticeError: { padding: "4px 8px", fontSize: "11px", lineHeight: "15px", color: c.danger, background: c.dangerSoft, display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" },
        noticeRetry: { border: "1px solid " + c.danger, borderRadius: c.radius.sm, background: "transparent", color: c.danger, fontSize: "11px", lineHeight: 1, height: "20px", padding: "0 8px", cursor: "pointer", fontFamily: "inherit", flex: "0 0 auto", whiteSpace: "nowrap" },
        // N1: scroll containers opt into the theme-aware scrollbar. The inline custom
        // properties come from scrollbarStyle(c); the pseudo-element rules that read them
        // are installed once by installScrollbarStyles() (see above).
        list: Object.assign({ flex: 1, overflowY: "auto", padding: "2px 4px 12px" }, scrollbarStyle(c)),
        card: { border: "1px solid " + c.borderSoft, borderRadius: c.radius.sm, marginBottom: "6px", overflow: "hidden", background: c.bg },
        cardHead: { display: "flex", alignItems: "center", gap: "6px", height: "26px", padding: "0 8px", cursor: "pointer", background: c.bgSoft },
        cardTitle: { fontWeight: 600, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
        cardMeta: { color: c.textFaint, fontSize: "11px", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" },
        sectionHead: { display: "flex", alignItems: "center", gap: "6px", height: "24px", padding: "0 8px", color: c.textDim, fontSize: "11px", fontWeight: 600, userSelect: "none" },
        sectionHint: { padding: "0 8px 4px", color: c.textFaint, fontSize: "10px", lineHeight: "13px" },
        sectionTitle: { cursor: "pointer", flex: 1, background: "transparent", border: "none", padding: 0, margin: 0, fontFamily: "inherit", color: "inherit", textAlign: "left", fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
        sortChip: { display: "inline-flex", alignItems: "center", gap: "3px", height: "18px", padding: "0 7px", borderRadius: "999px", border: "1px solid " + c.borderSoft, background: "transparent", cursor: "pointer", fontWeight: 400, whiteSpace: "nowrap", color: c.textDim, fontSize: "11px", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease", flex: "0 0 auto" },
        // A fixed row: height plus matching line-height is what keeps a dense list from
        // wobbling when one cell wraps (the VS Code trick).
        row: { display: "flex", alignItems: "center", gap: "6px", height: ROW_H + "px", lineHeight: ROW_H + "px", padding: "0 7px", cursor: "pointer", borderRadius: c.radius.sm, flexWrap: "nowrap", minWidth: 0 },
        rowAlt: { background: "transparent" },
        rowMissing: { opacity: 0.5 },
        mark: { background: c.mark, color: "inherit", borderRadius: "2px", padding: "0 1px" },
        // P0-④: the row-tail "⋯" affordance. Every row capability (quick look, open-with,
        // reveal, copy, favourite, note, jump) lived only in right-click / Shift+F10 — a
        // discoverability trap for mouse users. A real button in the row, visually quiet
        // until hover; it does not create a second Tab stop (see FileRow tabIndex).
        rowMenuBtn: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: "18px", height: "18px", marginLeft: "auto", marginRight: "-2px", flex: "0 0 auto", border: "none", borderRadius: c.radius.sm, background: "transparent", color: c.textFaint, fontSize: "13px", lineHeight: 1, cursor: "pointer", fontFamily: "inherit", padding: 0, opacity: 0.55, transition: "opacity 110ms ease, background 110ms ease" },
        tagMissing: { padding: "0 4px", borderRadius: "3px", background: c.dangerSoft, color: c.danger, whiteSpace: "nowrap", flex: "0 0 auto", fontSize: "10px", lineHeight: "14px" },
        filterBar: { display: "flex", alignItems: "center", gap: "4px", padding: "4px 8px", borderBottom: "1px solid " + c.borderSoft, flexWrap: "wrap" },
        // --- P2 type picker --------------------------------------------------------------
        //
        // The type filter is the one condition with a SECOND level, and it used to spend two
        // always-visible rows on that fact (families + extensions, up to 102px). The picker moves
        // the browsing into an overlay: the bar keeps only what is armed, and the list underneath
        // never moves. These are deliberately separate keys from typeChip so the popover can be
        // restyled without touching the bar.
        typeBarRow: { display: "flex", alignItems: "center", gap: "6px", width: "100%", minWidth: 0, flexWrap: "wrap" },
        // Separates the type tokens from the view toggles without spending a word on it. aria-hidden
        // because the two role=group containers already name themselves; a visible "视图" label at
        // 380px cost the row its single line and added nothing a reader could not already hear.
        filterGroupDivider: { width: "1px", height: "16px", flex: "0 0 auto", background: c.border, opacity: 0.7 },
        typeToken: { display: "inline-flex", alignItems: "center", height: "24px", maxWidth: "100%", padding: "0 2px 0 9px", borderRadius: "999px", border: "1px solid " + c.accentBorder, background: c.accentSoft, color: c.accent, fontSize: "11px", fontWeight: 600, whiteSpace: "nowrap", fontFamily: "inherit" },
        // The breadcrumb half of a narrowed token (the part after the arrow): present but secondary,
        // so a whole family and a narrowed family are one shape with two readings, not two chips.
        typeTokenSub: { color: c.accent, opacity: 0.85, fontWeight: 600 },
        typeTokenRemove: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: "18px", height: "18px", marginLeft: "4px", border: "none", borderRadius: "999px", background: "transparent", color: "inherit", fontSize: "11px", lineHeight: "18px", cursor: "pointer", fontFamily: "inherit", padding: 0 },
        typeAddBtn: { display: "inline-flex", alignItems: "center", gap: "4px", height: "24px", padding: "0 9px", borderRadius: "999px", border: "1px dashed " + c.borderSoft, background: "transparent", color: c.textDim, fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit" },
        typeAddBtnOn: { display: "inline-flex", alignItems: "center", gap: "4px", height: "24px", padding: "0 9px", borderRadius: "999px", border: "1px solid " + c.accentBorder, background: c.accentSoft, color: c.accent, fontSize: "11px", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit" },
        // The overlay lives inside the panel root (which is position:relative), so it cannot escape
        // the sidebar. maxHeight keeps a 43-extension project from covering the whole list; the
        // scroll happens inside it.
        // O-02: the maxHeight the comment above always promised. Without it a 43-extension project
        // made the overlay cover the whole column (the panel is one scrolling column), so its own
        // "完成" foot slid out of reach and the only exit was to close and reopen the picker. The
        // cap is viewport-relative and then absolute, so a short window keeps the foot reachable;
        // the scroll happens INSIDE the overlay and the bar/list underneath never move.
        typePicker: Object.assign({ position: "absolute", zIndex: 78, left: "8px", right: "8px", padding: "8px", borderRadius: c.radius.md, background: c.bg, border: "1px solid " + c.border, boxShadow: c.shadowMenu, maxHeight: "min(60vh, 420px)", overflowY: "auto" }, scrollbarStyle(c)),
        // outline:none suppresses the UA's heavy 2px box, which reads as an error state on a
        // popover. P1-05: focus is now drawn by ringOn/ringOff in 120-frame-inner.js using the
        // theme-derived S.focusRing, so the field has a visible focus state without that box.
        typePickerSearch: { display: "block", width: "100%", boxSizing: "border-box", height: "26px", padding: "0 8px", marginBottom: "7px", borderRadius: c.radius.sm, border: "1px solid " + c.accentBorder, background: c.bgBase, color: c.text, fontSize: "11px", fontFamily: "inherit", outline: "none" },
        typePickerHead: { display: "flex", alignItems: "center", gap: "6px", padding: "0 2px 5px", color: c.textFaint, fontSize: "10px" },
        typePickerGrid: { display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap", minWidth: 0 },
        typePickerFoot: { display: "flex", alignItems: "center", gap: "6px", marginTop: "8px", paddingTop: "7px", borderTop: "1px solid " + c.borderSoft },
        typePickerBack: { display: "inline-flex", alignItems: "center", gap: "4px", height: "22px", padding: "0 8px", border: "1px solid " + c.borderSoft, borderRadius: c.radius.sm, background: "transparent", color: c.textDim, fontSize: "11px", cursor: "pointer", fontFamily: "inherit" },
        typePickerNote: { color: c.textFaint, fontSize: "10px", marginLeft: "auto" },
        // Level 2 refines level 1, so it is drawn as a nested row instead of a second peer filter
        // row: a left rail plus an indent ties it to the family above it. Without that, two
        // wrapping rows look like two independent filter bars.
        extBar: { display: "flex", alignItems: "center", gap: "4px", padding: "4px 8px 4px 10px", flexWrap: "wrap", marginLeft: "8px", borderLeft: "2px solid " + c.accentSoft },
        // Three inline rows replace the old pop-up tree: families, then the extensions that can
        // still be narrowed, then the ticks themselves. Each row wraps, so a wide ledger and a
        // narrow sidebar both stay readable without a scroll container of their own.
        // A two-column grid, not flex-wrap: with flex the label only occupied the first line and
        // every wrapped line started at x:0, so the chips below it were indented inconsistently
        // and the "deleted" chip stuck out to the left of everything else. The label now owns a
        // fixed column and the chips wrap inside the second one, so every line lines up.
        typeRowWrap: { display: "grid", gridTemplateColumns: "auto 1fr", alignItems: "start", columnGap: "6px", rowGap: "4px", width: "100%" },
        // The chips live in their own wrapping flex box inside column 2.
        typeRowChips: { display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap", rowGap: "4px", minWidth: 0 },
        // Level 1: the family itself. A chip reads "label + count", the same shape as the sort pill.
        // O12/UI-2: 24px tall, not 20px. WCAG 2.2 SC 2.5.8 asks for a 24x24 targeting area, and these
        // chips sit in a wrapping row inside a 380px sidebar — the one place where a near-miss hits
        // the neighbour instead of doing nothing. The height is the hit target; the visual weight is
        // still carried by the border (solid vs dashed) and the font size, so the family row and the
        // extension row stay distinguishable without a second size.
        typeChip: { display: "inline-flex", alignItems: "center", gap: "4px", height: "24px", padding: "0 9px", borderRadius: "999px", border: "1px solid " + c.borderSoft, background: "transparent", color: c.textDim, fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
        typeChipOn: { display: "inline-flex", alignItems: "center", gap: "4px", height: "24px", padding: "0 9px", borderRadius: "999px", border: "1px solid " + c.accentBorder, background: c.accentSoft, color: c.accent, fontWeight: 600, fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
        // O9: a chip that would leave nothing to look at, and is not armed, is not an action. It keeps
        // its place (so the row does not reflow) and its aria-pressed="false", but it stops looking
        // clickable — the old row painted "no rows" and "plenty of rows" identically, and the reader
        // had to press one to find out. An ARMED chip is never given this style: pressing it again is
        // how you disarm it, so it must stay a live control even at 0.
        typeChipDead: { display: "inline-flex", alignItems: "center", gap: "4px", height: "24px", padding: "0 9px", borderRadius: "999px", border: "1px dashed " + c.borderSoft, background: "transparent", color: c.textFaint, fontSize: "11px", cursor: "not-allowed", whiteSpace: "nowrap", fontFamily: "inherit", opacity: 0.55 },
        // Level 2: a narrower chip, prefixed with its family so the pairing survives a wrapped row.
        typeExtChip: { display: "inline-flex", alignItems: "center", gap: "4px", height: "22px", padding: "0 8px", borderRadius: "999px", border: "1px dashed " + c.borderSoft, background: "transparent", color: c.textFaint, fontSize: "10px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
        typeExtChipOn: { display: "inline-flex", alignItems: "center", gap: "4px", height: "22px", padding: "0 8px", borderRadius: "999px", border: "1px solid " + c.accentBorder, background: c.accentSoft, color: c.accent, fontWeight: 600, fontSize: "10px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
        typeExtFamily: { color: "inherit", opacity: 0.7, fontSize: "10px" },
        // The "+N" counter: same footprint as an extension chip so the row keeps one rhythm.
        typeExtChipMore: { display: "inline-flex", alignItems: "center", height: "22px", padding: "0 8px", borderRadius: "999px", border: "1px solid " + c.borderSoft, background: "transparent", color: c.textDim, fontSize: "10px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", fontVariantNumeric: "tabular-nums" },
        typeEmptyInline: { color: c.textFaint, fontSize: "11px" },
        // P0-③ A live region that is announced but never seen: the result count changes on every
        // keystroke and on every chip press, and a screen reader had no way to hear it. The visual
        // summary is a nowrap/ellipsis line, so its text is not a reliable announcement source.
        // This box is 1x1 and clipped rather than display:none, because a hidden node is not
        // announced at all.
        srOnly: { position: "absolute", width: "1px", height: "1px", margin: "-1px", padding: 0, border: 0, overflow: "hidden", clip: "rect(0 0 0 0)", clipPath: "inset(50%)", whiteSpace: "nowrap" },
        // Level 3: a tick, shown with its own remove control. Deliberately looks like a chip with a
        // button inside rather than a chip that is a button, so "remove one" is an obvious target.
        typeSelectedChip: { display: "inline-flex", alignItems: "center", gap: "2px", maxWidth: "160px", height: "18px", padding: "0 2px 0 7px", borderRadius: "999px", background: c.accentSoft, color: c.accent, fontSize: "10px", fontWeight: 600, border: "1px solid " + c.accentBorder },
        typeSelectedClear: { border: "none", background: "transparent", color: c.accent, cursor: "pointer", fontSize: "12px", lineHeight: 1, padding: "0 4px", fontFamily: "inherit", opacity: 0.75 },
        // Sits in the grid's first column. lineHeight matches the chip height so the label and the
        // first row of chips share a baseline instead of the label floating above them.
        filterLabel: { color: c.textFaint, fontSize: "11px", lineHeight: "18px", whiteSpace: "nowrap" },
        filterChip: { display: "inline-flex", alignItems: "center", gap: "4px", height: "18px", padding: "0 8px", borderRadius: "999px", border: "1px solid " + c.borderSoft, background: "transparent", color: c.textDim, fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
        filterChipOn: { display: "inline-flex", alignItems: "center", gap: "4px", height: "18px", padding: "0 8px", borderRadius: "999px", border: "1px solid " + c.accentBorder, background: c.accentSoft, color: c.accent, fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
        chipCount: { color: c.textFaint, fontSize: "10px", fontVariantNumeric: "tabular-nums" },
        chipCountOn: { color: c.accent, fontSize: "10px", fontWeight: 600, fontVariantNumeric: "tabular-nums" },
        filterDivider: { width: "1px", height: "12px", background: c.borderSoft, flex: "0 0 auto", margin: "0 1px" },
        filterAction: { display: "inline-flex", alignItems: "center", gap: "4px", height: "18px", padding: "0 6px", border: "none", borderRadius: c.radius.sm, background: "transparent", color: c.textFaint, fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit", transition: "background 110ms ease, color 110ms ease" },
        filterActionGlyph: { fontSize: "10px", opacity: 0.7 },
        moreRow: { display: "flex", alignItems: "center", justifyContent: "center", height: ROW_H + "px", cursor: "pointer", color: c.accent, fontSize: "11px" },
        dot: { width: "7px", height: "7px", borderRadius: "2px", flex: "0 0 auto" },
        // Present in every theme (the parity check compares key sets); only "card" gives it a
        // visible value, the rest leave it null so the head renders no rail.
        cardRail: null,
        fileBadge: { display: "inline-block", flex: "0 0 auto", borderRadius: "3px", color: c.onAccent, fontWeight: 700, textAlign: "center", textTransform: "uppercase", letterSpacing: "0.02em", overflow: "hidden" },
        // Three tiers, and only three: name is the anchor, path is context, counters are metadata.
        name: { fontWeight: 500, color: c.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "46%", flex: "0 1 auto", minWidth: 0 },
        dir: { color: c.textFaint, fontSize: "11px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: "1 1 0", minWidth: 0 },
        io: { color: c.textFaint, whiteSpace: "nowrap", flex: "0 0 auto", fontSize: "11px", fontVariantNumeric: "tabular-nums", textAlign: "right", minWidth: "34px" },
        times: { color: c.textFaint, whiteSpace: "nowrap", flex: "0 0 auto", fontVariantNumeric: "tabular-nums", fontSize: "11px", textAlign: "right", minWidth: "74px" },
        tag: { padding: "0 5px", borderRadius: "3px", background: c.accentSoft, color: c.accent, whiteSpace: "nowrap", maxWidth: "88px", overflow: "hidden", textOverflow: "ellipsis", flex: "0 0 auto", fontSize: "10px" },
        empty: { padding: "24px 12px", textAlign: "center", color: c.textFaint, fontSize: "12px" },
        modal: { position: "fixed", inset: 0, background: c.scrim, display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: "24px" },
        modalBox: { background: c.bg, color: "inherit", borderRadius: c.radius.lg, width: "min(900px, 100%)", maxHeight: "82vh", display: "flex", flexDirection: "column", overflow: "visible", border: "1px solid " + c.border, boxShadow: c.shadowMenu },
        modalHead: { display: "flex", alignItems: "center", gap: "8px", padding: "8px 12px", minWidth: 0, flex: "0 0 auto", borderBottom: "1px solid " + c.borderSoft },
        pre: Object.assign({ margin: 0, padding: "10px 12px", overflow: "auto", fontSize: "12px", lineHeight: 1.55, fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace", whiteSpace: "pre-wrap", wordBreak: "break-word", flex: "1 1 auto", minHeight: 0 }, scrollbarStyle(c)),
        modalFoot: { padding: "5px 12px", borderTop: "1px solid " + c.borderSoft, fontSize: "11px", lineHeight: "16px", color: c.textFaint, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: "0 0 auto" },
        modalMeta: { padding: "4px 12px", fontSize: "11px", lineHeight: "16px", color: c.textDim, borderBottom: "1px solid " + c.borderSoft, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: "0 0 auto" },
        modalWarn: { padding: "4px 12px", fontSize: "11px", lineHeight: "16px", color: c.warn, background: c.warnSoft, borderBottom: "1px solid " + c.warnBorder, flex: "0 0 auto" },
        // N1: the row / sort menu becomes scrollable via an inline overflowY at long lists; give
        // it the same theme-aware scrollbar as the other scroll containers.
        menu: Object.assign({ position: "absolute", zIndex: 80, padding: "3px", borderRadius: c.radius.md, background: c.bg, border: "1px solid " + c.border, boxShadow: c.shadowMenu }, scrollbarStyle(c)),
        menuItem: { display: "flex", alignItems: "center", gap: "8px", height: "26px", padding: "0 8px", borderRadius: c.radius.sm, cursor: "pointer", whiteSpace: "nowrap", fontSize: "12px" },
        menuLabel: { padding: "4px 8px 2px", color: c.textFaint, fontSize: "11px" },
        menuSep: { height: "1px", margin: "3px 2px", background: c.borderSoft },
        menuPath: { padding: "2px 8px 4px", color: c.textFaint, fontSize: "11px", maxWidth: "280px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
        appIcon: { position: "relative", width: "16px", height: "16px", flex: "0 0 auto", display: "inline-block" },
        headActions: { display: "flex", alignItems: "center", gap: "6px", flex: "0 0 auto" },
        split: { position: "relative", display: "flex", alignItems: "stretch" },
        splitMain: { display: "flex", alignItems: "center", gap: "6px", height: "24px", padding: "0 9px", borderRadius: c.radius.sm + " 0 0 " + c.radius.sm, border: "1px solid " + c.border, background: "transparent", color: "inherit", fontSize: "12px", cursor: "pointer", whiteSpace: "nowrap" },
        splitArrow: { height: "24px", padding: "0 5px", borderRadius: "0 " + c.radius.sm + " " + c.radius.sm + " 0", border: "1px solid " + c.border, borderLeft: "none", background: "transparent", color: "inherit", fontSize: "10px", cursor: "pointer" },
        dropdown: Object.assign({ position: "absolute", right: 0, top: "calc(100% + 4px)", width: "230px", maxHeight: "280px", overflowY: "auto", padding: "3px", borderRadius: c.radius.md, background: c.bg, border: "1px solid " + c.border, boxShadow: c.shadowMenu, zIndex: 85 }, scrollbarStyle(c)),
        toast: { position: "absolute", left: "10px", right: "10px", bottom: "10px", padding: "7px 10px", borderRadius: c.radius.md, color: c.onAccent, fontSize: "12px", zIndex: 70, wordBreak: "break-word", boxShadow: c.shadowToast },
        toastOk: { background: c.success, color: c.onAccent },
        toastError: { background: c.danger, color: c.onAccent },
        // 0.7.0 honesty additions: created provenance tags, the fixed coverage line, the degraded
        // capability notice, the freshness stamp and the lazy-card skeleton. All are structural
        // keys, so both themes inherit the same shapes.
        createdTag: { padding: "0 4px", borderRadius: "3px", background: c.successSoft, color: c.success, whiteSpace: "nowrap", flex: "0 0 auto", fontSize: "10px", lineHeight: "14px" },
        inferredTag: { padding: "0 4px", borderRadius: "3px", background: c.warnSoft, color: c.warn, whiteSpace: "nowrap", flex: "0 0 auto", fontSize: "10px", lineHeight: "14px" },
        freshness: { color: c.textFaint, fontSize: "11px", whiteSpace: "nowrap", flex: "0 0 auto", fontVariantNumeric: "tabular-nums" },
        coverage: { padding: "3px 8px 4px", color: c.textFaint, fontSize: "11px", lineHeight: "14px", borderBottom: "1px solid " + c.borderSoft },
        // P0-③: capability notes are informational (the panel still works), not warnings.
        // Separate them from real errors / warnings by tone.
        degraded: { padding: "5px 8px", fontSize: "11px", lineHeight: "15px", color: c.info, background: c.infoSoft, borderBottom: "1px solid " + c.infoBorder },
        skeleton: { padding: "4px 10px 8px", color: c.textFaint, fontSize: "10px", lineHeight: "16px" },
        // U18: the placeholder rows now match the real row height / density (ROW_H), so a lazy
        // card that fills in does not jump the content under the pointer.
        skeletonRow: { height: ROW_H + "px", margin: "1px 0", borderRadius: c.radius.sm, background: c.hairline, opacity: 0.75, display: "flex", alignItems: "center", gap: "6px" },
        skeletonGlyph: { width: "16px", height: "16px", borderRadius: "3px", background: c.hairline, flex: "0 0 auto" },
        skeletonBar: { height: "8px", borderRadius: c.radius.sm, background: c.hairline },
        experimental: { color: c.textFaint, fontSize: "10px", whiteSpace: "nowrap", opacity: 0.8 },
        // The single active-conditions bar (#5): one removable chip per condition, scope as text.
        conditionBar: { display: "flex", alignItems: "center", gap: "4px", padding: "3px 8px 4px", borderBottom: "1px solid " + c.borderSoft, flexWrap: "wrap", rowGap: "3px" },
        conditionLabel: { color: c.textFaint, fontSize: "10px", whiteSpace: "nowrap" },
        conditionNone: { color: c.textFaint, fontSize: "10px", fontStyle: "italic" },
        conditionChip: { display: "inline-flex", alignItems: "center", gap: "2px", maxWidth: "190px", height: "18px", padding: "0 2px 0 7px", borderRadius: "999px", background: c.accentSoft, color: c.accent, fontSize: "10px", fontWeight: 600, border: "1px solid " + c.accentBorder, whiteSpace: "nowrap" },
        // Full-width explanation under the condition chips (date basis / "not in effect" fix).
        conditionHint: { flexBasis: "100%", color: c.textFaint, fontSize: "10px", lineHeight: "14px" },
        // U8: a small caption that visually separates remembered filter chips from the transient
        // view toggles, so a reader can tell "筛选条件" from "视图状态" at a glance.
        viewGroupLabel: { alignSelf: "center", padding: "0 3px", marginLeft: "2px", color: c.textFaint, fontSize: "10px", whiteSpace: "nowrap", borderLeft: "1px solid " + c.border, opacity: 0.85 },
        conditionRemove: { border: "none", background: "transparent", color: c.accent, cursor: "pointer", fontSize: "12px", lineHeight: 1, padding: "0 4px", fontFamily: "inherit", opacity: 0.75 },
        // The per-file operation timeline (item #10 phase 2): a right-hand drawer over the panel,
        // not a modal, so the row it came from stays visible while the reader scrolls the history.
        // N4: border-box makes the persisted width the exact rendered width (the 1px left border
        // is included), so the lower/upper clamps hold even at the panel edge.
        usesBox: { position: "absolute", top: 0, right: 0, bottom: 0, width: "min(340px, 100%)", boxSizing: "border-box", display: "flex", flexDirection: "column", background: c.bg, borderLeft: "1px solid " + c.border, boxShadow: c.shadowMenu, zIndex: 55 },
        // N4: the left-edge resize grip. A wide invisible hit strip (cursor: col-resize) with a
        // thin visible bar centred on it; both colours come from the theme palette. Kept absolute
        // inside usesBox so it never participates in the drawer's flex column layout.
        usesResizeGrip: { position: "absolute", left: 0, top: 0, bottom: 0, width: "10px", cursor: "col-resize", zIndex: 2, display: "flex", alignItems: "center", justifyContent: "center", background: "transparent", touchAction: "none" },
        usesResizeBar: { width: "3px", height: "32px", borderRadius: "2px", background: c.borderStrong, opacity: 0.8, flex: "0 0 auto" },
        usesHead: { display: "flex", alignItems: "center", gap: "6px", padding: "7px 10px", borderBottom: "1px solid " + c.borderSoft, flex: "0 0 auto", minWidth: 0 },
        usesTitle: { fontSize: "12px", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0, flex: "1 1 auto" },
        usesMeta: { padding: "4px 10px", fontSize: "10px", lineHeight: "15px", color: c.textFaint, borderBottom: "1px solid " + c.borderSoft, flex: "0 0 auto" },
        usesList: Object.assign({ margin: 0, padding: "4px 0 10px", listStyle: "none", overflowY: "auto", flex: "1 1 auto", minHeight: 0 }, scrollbarStyle(c)),
        useRow: { display: "flex", alignItems: "baseline", gap: "6px", padding: "3px 10px", fontSize: "11px", lineHeight: "16px" },
        useTime: { color: c.textFaint, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", flex: "0 0 auto" },
        useOp: { padding: "0 5px", borderRadius: "3px", fontSize: "10px", lineHeight: "15px", whiteSpace: "nowrap", flex: "0 0 auto" },
        useTurn: { color: c.textFaint, fontSize: "10px", whiteSpace: "nowrap", flex: "0 0 auto" },
        useBadge: { display: "inline-flex", alignItems: "center", gap: "2px", border: "none", background: "transparent", color: "inherit", font: "inherit", padding: 0, cursor: "pointer" },
        useBadgeOn: { color: c.accent },
        // An unsupported colour function makes the WHOLE declaration invalid: a focus ring written as
        // `box-shadow: 0 0 0 2px color-mix(...)` becomes NO ring at all, and the JS-side
        // `S.focusRing || fallback` in 90-widgets cannot catch it because the string is non-empty —
        // the failure happens in the CSS engine. Emit the mixed colour only where the engine supports
        // it and otherwise degrade to a solid accent. (CI caught this on a Windows runner whose Edge
        // predates `color-mix`: every focus-ring contract failed there while passing locally.)
        focusRing: supportsColorMix() ? "color-mix(in oklab, " + TOKEN.accent + " 55%, transparent)" : TOKEN.accent,
        // N3: the ghost-action hover wash (hoverOn in 90-widgets) was 12% and nearly invisible;
        // raise to 22% while staying a neutral textDim tint, below the accent selected state.
        hoverWash: "color-mix(in oklab, " + TOKEN.textDim + " 22%, transparent)",
        ghostLabel: TOKEN.textDim,
        menuHover: c.rowHover,
        checkMark: TOKEN.accent
      };
    }

    /**
     * "card": surfaces that float.
     *
     * A tinted backdrop with white cards on it and a 3px accent rail down each card's left edge.
     * The rail lives on the card's own border box, not inside the head: two earlier attempts
     * failed for the same geometric reason — the card clips at a 14px radius, and a 3px strip
     * drawn inside that corner is removed almost entirely (a border was clipped to a sliver, an
     * inset shadow was clipped the same way, and a 3px absolute strip inside the head was
     * clipped too). A left border on the card paints in the unclipped border box, so the radius
     * is applied to the right side only and the left edge stays square — the shape a rail needs.
     */
    function cardStyles() {
      var c = palette();
      var base = compactStyles();
      return Object.assign({}, base, {
        root: Object.assign({}, base.root, { fontSize: "13px", background: c.bgSoft }),
        bar: Object.assign({}, base.bar, { gap: "6px", padding: "10px 12px", borderBottom: "none", background: c.bg }),
        barRow: Object.assign({}, base.barRow, { gap: "6px" }),
        title: Object.assign({}, base.title, { fontWeight: 700, fontSize: "14px" }),
        input: Object.assign({}, base.input, { height: "26px", padding: "0 10px", borderRadius: c.radius.xl, background: c.bgSoft, border: "1px solid transparent" }),
        button: Object.assign({}, base.button, { height: "26px", padding: "0 10px", borderRadius: c.radius.xl, background: c.bgSoft }),
        buttonOn: Object.assign({}, base.buttonOn, { height: "26px", padding: "0 10px", borderRadius: c.radius.xl }),
        summary: Object.assign({}, base.summary, { padding: "6px 12px", borderBottom: "none" }),
        notice: Object.assign({}, base.notice, { padding: "7px 12px", borderRadius: c.radius.lg, margin: "0 8px 6px" }),
        list: Object.assign({}, base.list, { padding: "10px 10px 20px" }),
        // All four corners are set individually and the inherited shorthand is dropped, because
        // React warns (and skips the update) when a rerender mixes `borderRadius` with
        // `borderTopRightRadius` and friends: the shorthand would win the cascade inconsistently
        // and the card could keep the previous theme's radius after a switch.
        card: (function () {
          var style = Object.assign({}, base.card, {
            border: "none", borderLeft: "3px solid " + c.accent,
            marginBottom: "12px", boxShadow: c.shadowCard, background: c.bg, overflow: "hidden"
          });
          delete style.borderRadius;
          style.borderTopLeftRadius = "0";
          style.borderBottomLeftRadius = "0";
          style.borderTopRightRadius = c.radius.xxl;
          style.borderBottomRightRadius = c.radius.xxl;
          return style;
        })(),
        cardHead: Object.assign({}, base.cardHead, { height: "36px", padding: "0 12px", background: "transparent" }),
        cardTitle: Object.assign({}, base.cardTitle, { fontSize: "13px" }),
        sectionHead: Object.assign({}, base.sectionHead, { height: "30px", padding: "0 12px" }),
        row: Object.assign({}, base.row, { height: "28px", lineHeight: "28px", padding: "0 12px 0 21px", borderRadius: 0 }),
        filterBar: Object.assign({}, base.filterBar, { gap: "6px", padding: "6px 12px", borderBottom: "none" }),
        filterChip: Object.assign({}, base.filterChip, { height: "22px", padding: "0 10px", background: c.bg }),
        filterChipOn: Object.assign({}, base.filterChipOn, { height: "22px", padding: "0 10px" }),
        name: Object.assign({}, base.name, { fontWeight: 600 }),
        // U18 fix: the compact base derives skeletonRow from ROW_H (22px), but this theme's
        // real rows are 28px, so lazy fill-ins jumped 6px under the pointer. The placeholder
        // must copy the row height it is standing in for; one source: this theme's own row.
        skeletonRow: Object.assign({}, base.skeletonRow, { height: "28px" }),
        moreRow: Object.assign({}, base.moreRow, { height: "30px" }),
        empty: Object.assign({}, base.empty, { padding: "40px 16px" })
      });
    }

    var STYLE_THEMES = {
      compact: compactStyles,
      card: cardStyles
    };

    /** Order shown in the picker; the first entry is the fallback and the default. */
    var THEME_ORDER = ["card", "compact"];

    var currentTheme = "card";
    var S = cardStyles();
    var styleListeners = new Set();

    function styleTheme() {
      return currentTheme;
    }

    /**
     * Rebuild the active table in place after the host switched light/dark.
     *
     * The theme id did not change — only the scheme did — so `setStyleTheme` would early-return.
     * The palette itself is live CSS (`var(--dsw-alias-…)`) so colours already follow; what this
     * refreshes is everything derived from `readDarkScheme()` (there is nothing scheme-specific
     * left in the tables, but rebuilding is what tells subscribers to repaint).
     */
    function refreshStyles() {
      if (S === null) return;
      prefersDark = readDarkScheme();
      ACCENT = accentFor(prefersDark);
      S = STYLE_THEMES[currentTheme]();
      styleListeners.forEach(function (fn) {
        try { fn(S); } catch (error) { /* a subscriber must not break a theme switch */ }
      });
    }

    function setStyleTheme(id) {
      var next = Object.prototype.hasOwnProperty.call(STYLE_THEMES, id) ? id : "card";
      if (next === currentTheme && S !== null) return;
      currentTheme = next;
      S = STYLE_THEMES[next]();
      // Handlers write hover/focus to element.style, which React never reconciles: without
      // this, a control the pointer had touched keeps the previous theme's fill.
      if (typeof clearHoverArtifacts === "function") clearHoverArtifacts();
      styleListeners.forEach(function (fn) {
        try { fn(S); } catch (error) { /* a subscriber must not break a theme switch */ }
      });
    }

    function useStyles() {
      var state = react.useState(S);
      var set = state[1];
      react.useEffect(function () {
        var onStyle = function (styles) { set(styles); };
        styleListeners.add(onStyle);
        return function () { styleListeners.delete(onStyle); };
      }, []);
      return S;
    }
