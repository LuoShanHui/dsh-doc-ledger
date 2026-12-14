/**
 * The client fragment manifest — the SINGLE SOURCE OF TRUTH for "which files make up client.js".
 *
 * WHY this file exists:
 *   The manifest used to live inline in `build-client.mjs`, and `i18n-check.mjs` kept its
 *   OWN hand-written copy of the same list. That copy drifted: it listed 23 fragments while
 *   `src/client/` has 24 — `109-ui-memory.js` was missing. The consequence was a silent
 *   hole in the i18n gate: a dangling `t("nope.key")` inside that fragment passed
 *   `npm run i18n-check` with exit 0 (verified by mutation).
 *
 *   Two hand-written copies of one list is the same failure mode this repo keeps hitting
 *   (see team/LEARNINGS.md: "同一事实多份拷贝"). So there is now exactly ONE list, and every
 *   tool that needs to know the fragments reads it from here.
 *
 * The list is also the concatenation ORDER (the bundle is one factory closure, so order is
 * load-bearing: `10-locale.js` must precede its consumers, `130-apply.js` must be last).
 */
import { readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const CLIENT_DIR = join(dirname(dirname(fileURLToPath(import.meta.url))), "src", "client");

/**
 * Ordered concatenation manifest. Numbers are for readability only; this array is authoritative.
 * Keep it in sync with `src/client/` — `client-manifest-check` fails when they diverge.
 */
export const CLIENT_FRAGMENTS = Object.freeze([
  "00-head.js",          // loader registration, namespace/base constants, react
  "05-runtime.js",       // t() translator + setTranslator / setFallback
  "10-locale.js",        // zh / en dictionaries (see docs/i18n-plan.md)
  "20-assets.js",        // host artwork + app icon id map
  "30-network.js",       // report / decodeJson / getJson / postJson / readSessionId
  "40-format.js",        // category tables, fmtTime, fmtBytes, encodingLabel
  "50-host.js",          // workspaceNav / hostSidebar bridges, hostFileAddress, openResource
  "60-search.js",        // highlight, shortPath
  "70-styles.js",        // the S style table
  "80-core.js",          // defaultDir, sortFiles, termsOf, matches, mergeSessions, iconUrl
  "90-widgets.js",       // AppIcon, useHandlers, SearchBox, focus helpers, onActivate
  "100-sections.js",     // Section, Menu, panelRect, labelOf, Frame
  "109-ui-memory.js",    // bounded in-memory interaction state across tab remounts
  "110-frame.js",        // PREF_PREFIX, loadPref, savePref
  "113-mounting.js",     // useCardMounting: lazy row mounting + chunked expand-all
  "114-data.js",         // useLedgerData: snapshot fetching, view caches, revision skip, poll loop
  "115-overlays.js",     // useAnnotations / useUsesDrawer: state extracted from FrameInner (O06 slice)
  "116-filter.js",       // useFilterState: type filter, ext expansion, the three view toggles
  "117-prefs.js",        // useViewPreferences: the three sort keys + two layout switches
  "118-export.js",       // buildExportText et al: pure export builders extracted from FrameInner
  "119-preview.js",      // usePreviewModal: quick-look dialog state, loaders, focus trap and tree
  "121-menus.js",        // menuItemsForFile / Sort / Session: pure menu models extracted from FrameInner
  "120-frame-inner.js",  // FrameInner: the main panel render (largest; split in a later pass)
  "130-apply.js"         // TabTitle, apply, applyInner, exports
]);

/**
 * Every `.js` file actually present in `src/client/`.
 *
 * A tool that needs to SCAN the fragments (rather than concatenate them) must use this, not
 * a hand-written list: that is the whole point of this module. The scan is sorted by name
 * for determinism; concatenation order comes from CLIENT_FRAGMENTS.
 */
export function clientFragmentFiles() {
  return readdirSync(CLIENT_DIR)
    .filter((name) => name.endsWith(".js"))
    .sort();
}

/**
 * Fragments present on disk but missing from the manifest (and the other way round).
 *
 * Returns `{ missing: string[], extra: string[] }` — `missing` are files that would be
 * silently excluded from the bundle and from every scan that trusts the manifest.
 */
export function manifestDrift() {
  const onDisk = clientFragmentFiles();
  const listed = new Set(CLIENT_FRAGMENTS);
  return {
    missing: onDisk.filter((name) => !listed.has(name)),
    extra: CLIENT_FRAGMENTS.filter((name) => !onDisk.includes(name)),
  };
}
