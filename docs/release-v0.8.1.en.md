# v0.8.1 — a carrying release: three P3 closures and a config-contract probe

[Chinese](release-v0.8.1.md) · **English**

The 0.8.0 tag was cut before this batch: the 12-04 / 12-06 changes written into the 0.8.0 section
(contract v1.1, eight client interaction fixes, the type picker and the P0 experience fixes) never
reached the published 0.8.0 artifact. 0.8.1 puts them into one releasable version, closes the three
P3 items left over from the previous round, and adds a config-contract probe to `/api/config`.

## What changed

| Area | Content |
|---|---|
| Carrying `v0.8.0..HEAD` (six commits) | Contract v1.1 (`warnings` / `statRev` on `/api/all`, paged continuation on `/api/file`, the UNC and network-path guard, the persistence semantics), eight client interaction fixes, the type picker and the P0 experience fixes. Itemised landing points are in the 0.8.0 section of `CHANGELOG.md` and in `docs/review-status.md` |
| Config-contract compatibility layer (cordis 4.1) | `withStandardSchema()` makes one `Config` satisfy both Schemastery and Standard Schema: when the host exports `Schema.object` the validator is attached in place, otherwise the metadata fallback plus a validator carry it. `standardConfigValidator()` keeps unknown keys, only fills documented defaults and never rejects (the runtime clamps stay authoritative). The five tunables and `engines` are untouched |
| `/api/config` contract probe (new in this release) | A load-time `CONFIG_CONTRACT` frozen to one of three strings: `"schemastery+standard"` (the host has cordis and `~standard` is attached), `"standard"` (no cordis, metadata fallback) or `"none"` (no validator at all; unreachable today but the enum is kept). It is a **payload field, not a config key**: `CONFIG_SCHEMA_FIELDS` still holds exactly five keys |
| T9-F2 — ephemeral nodes are no longer tracked | `90-widgets.js` gains `ringOnEphemeral()`: it paints the focus ring but never registers the node in `HOVER_NODES`. Four short-lived nodes (menu items and the preview dropdown) use it. Persistent controls keep `ringOn()`, so the theme-switch clean-up semantics are unchanged |
| T9-F4 — "clear filters" split into two actions | The active-conditions chip now calls `clearFiltersKeepQuery()` (types and views only, the search term and its draft are **kept**); the zero-row empty-state button keeps `clearAllFilters()` and its wording becomes the "reset all" family. The dictionary gains `filter.resetAll` / `filter.resetAllTitle`, moving the key count 418 → 420 |
| T9R2-1 — no dead filter row while loading or empty | When `barCompact === true` and `ready !== true \|\| categoryChips.length === 0`, the filter bar gets `display:none`; the node stays in the tree (`filterBarRef` remains valid, child indexes unchanged). `deriveViewState()` and the `showFilterBar` predicate are untouched |
| Preview evidence is fail-closed | `/api/file` only allows `dispatch` / `code`; `literal`, missing and `unknown` rows keep open-with/reveal but cannot be previewed. The ledger emits `unknown` when no channel evidence exists, and the file menu uses the same predicate so it never offers a guaranteed 403 |
| npm package is runtime-only | The tarball ships the runtime and `tools/report.mjs`, not checks, the harness, build scripts or release tooling. `npm run pack:smoke` installs the real tarball in a disposable consumer and verifies import, route registration and artifact bytes |

## Verification

- `npm test`: **345 assertions across 15 check scripts** (the two new release notes move the
  release-note suite from 29 to 33), of which docs consistency 20, i18n 420 keys / 364 referenced
  and release notes 33.
- `node tools/route-check.mjs`: 59 check blocks, none added or removed. The `/api/config` block now
  asserts the `configContract` enum plus `Config["~standard"]` defaults, unknown-key preservation
  and invalid-input issues.
- `npm run check:ui`: 19 user-visible contracts; `npm run check:client`: the committed bundle
  matches the source fragments byte for byte (23 fragments).
- A real `GET /api/config` on this machine returned `configContract = "standard"` (no
  `@deepseek-ai/cordis` here, which is one of the three legitimate states).

## Upgrading

```json
"dsh-doc-ledger": "github:LuoShanHui/dsh-doc-ledger#v0.8.1"
```

Or from npm: `"dsh-doc-ledger": "0.8.1"`.

> 0.8.1 changes the no-evidence channel rule in `lib/ledger.js`, so the engine fingerprint moves.
> Upgrading from 0.8.0 or older pauses once for a cache replay; afterwards `via` is persisted with
> the cache, so the cost does not recur.

## User-visible behavior changes (P3 clean-up)

- The clear entry on the active-conditions bar **no longer wipes the search term**; it clears types
  and views only. To clear the search term as well, use "Reset all" on the zero-row empty state
  (their tooltips no longer masquerade as each other).
- While loading or with an empty ledger, the 28 px compact filter row and its three zero-count chips
  are no longer drawn; they come back once data is ready and at least one family exists.
- `literal`, missing-channel and `unknown` rows no longer offer a preview action that can only return
  403; open-with and reveal remain available.

## Measured closures and what is still unverified (release gate)

The five P3 items carried over from the previous round were measured item by item on a **real Chromium**
(Playwright Chromium 157 driving `tools/harness/server.mjs`, real `page.keyboard.*` / `page.mouse.click`).
The raw readings are in the run directory's `TEST.md` (sections 3.1-3.5 and 5):

- **T9-F2**: after 25 menu open/close rounds the `HOVER_NODES` size goes 1 to 1 (delta 0) and `adds` drops
  from 50 to 26; each of the four preview-dropdown menu items adds 0; a theme switch runs `clear()` once
  (size to 0) while persistent controls still rely on `clearHoverArtifacts`.
- **T9-F3**: real key presses produce `rectCalls=1` and exactly one `contextmenu` event whose target is a
  `role=menuitem` outside the card header, with the position unchanged across two frames; `Shift+F10` gives
  `ctxDelta=0`, so the double trigger does not happen and **no code change** was made.
- **T9-F4**: a real click on the conditions chip keeps `draft="py"` and the "search py" token while clearing
  types and views; a real click on the empty-state "Reset all" clears the draft and the query and restores
  27 rows.
- **T9-F5**: clicking `modalMeta` inside the real preview dialog leaves `activeElement` on the dialog root
  (`role=dialog`, `tabindex=-1`), and Tab / Shift+Tab still wrap inside it, so the premise does not hold and
  **no code change** was made.
- **T9R2-1**: cold loading and the empty ledger give `display:none`, zero height and a `null`
  `data-filter-bar-compact`; a ready single family gives `flex/28px`, multiple families `flex/36px`, and the
  probe marker planted during cold loading is still there, so the node was never remounted.

Still not run (not evidence of passing):

- **Firefox / Safari cross-engine re-test**: the F3 / F5 "does not happen" result holds for Chromium only and
  must not be extrapolated; the DSH desktop host is Electron/Chromium, which the run did cover.
- **The release actions themselves** (`npm publish` / `git tag v0.8.1` / `git push`): the truth is still
  `tag=absent` / `npm=unpublished`.

A real Cordis and desktop (`dsh-app://app/`) run now covers tab mount, current/all sessions, language and
theme switching, inferred rows without a preview action, and
`/api/config.configContract === "standard"`. That host does not export Schemastery, so `"standard"` is a
legitimate final state. Evidence is in `docs/file-origin-sample.md` section 7.
The itemised checklist is [`acceptance-0.8.1.md`](acceptance-0.8.1.md).
