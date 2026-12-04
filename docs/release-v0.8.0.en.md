# v0.8.0 — differentiation: turning data we already had into product

[Chinese](release-v0.8.0.md) · **English**

0.7.0 made the ledger trustworthy and the existing complexity explainable. 0.8.0 starts **handing the user
what the engine had been computing all along**. It implements the 0.8.0 lists (items ⑦ and ⑨) from the
optimization review (`dsh-doc-ledger-optimization-review-2026-11-20.md`, an internal review record);
the issue ids (#n / Oxx) are quoted per item.

## What changed

| Area | Content |
|---|---|
| Per-call timeline (#10 phase 2) | A new on-demand route, `GET /api/file-uses?path=&session=`. "Operation history" in the row menu lists every read / write / edit / delete / present this session made to that file, with time, turn and `seq`. A button next to the title widens it to "across sessions", grouping by session and naming each one |
| Data channel made visible (#1 / O03-A) | `finalize()` now produces a file-level `via` (`dispatch` / `code` / `literal`, the **least certain** channel of that file) and ships it through `slimFile()` and `ledgerForDisk()`. Heuristic rows carry a "text-inferred" / "path-inferred" badge, every export gains a channel column, and the static report marks them too |
| Cross-session attribution (#11) | A path-only query aggregates every resident ledger and returns one group per session, which is what lets the drawer answer "which sessions touched this file" |
| Favourites and notes (#13, the part without multi-select) | The row menu can star a file and attach a one-line note. Both live in local `localStorage` keyed by absolute path — never in the ledger or its cache. Rows show a star / note marker, the filter row gains a "Favourites" count and an "only favourites" view, and the active-conditions bar names the term |
| One data entry point (part of O11) | The host's on-disk format (multi-frame zstd decoding, projcache metadata, the session-directory walk) now lives in one module, `lib/session-log.js`, shared by the static report and the parity assertion. `buildReport()` also **seeds the header** like the plugin does (falling back to the projcache cwd / createdAt when a log has no `session` event), so both chains produce the same rows for the same log |
| Eighth O06 slice (< 1500 reached) | `113-mounting.js` (`useCardMounting`): viewport-driven lazy mounting, multi-pass settling after a jump, and the 0 ms chunked expand-all job. `FrameInner` **1470 lines** (the review's < 1500 target), `useState` 14; cumulatively 2239 → 1470 (−34.3%) / 35 → 14 (−60%) |
| Seventh O06 slice | `114-data.js` (`useLedgerData`): fetching, both view caches, the `rev`/`channelRev` skip rules and the silent poll loop in one place. `FrameInner` 1667 → 1595 lines, `useState` 19 → 16; cumulatively 2239 → 1595 (−28.8%) / 35 → 16 (−54.3%) |
| Sixth O06 slice | `116-filter.js` (`useFilterState`): both type-filter levels, the extension expansion and the three view toggles (with their mutations) live in one hook; "clear filters" is one entry point. `FrameInner` 1737 → 1667 lines, `useState` 24 → 19 |
| Fifth O06 slice | `121-menus.js`: the three menu models (row / sort / session card) became pure functions, so item ORDER and conditional entries are assertable data. `FrameInner` 1744 → 1737 lines; 4 new assertions |
| Fourth O06 slice | `119-preview.js` (`usePreviewModal`) moves the quick-look dialog's state, loaders, focus trap and whole tree out of the panel: `FrameInner` 2030 → 1800 lines, `useState` 27 → 24; 2239 → 1800 / 35 → 24 cumulatively |
| Unreleased dwell limit | `npm run acceptance:auto` now prints "pending N / 45 days (owner)" first and warns past the limit, so a release cannot silently become a zombie |
| Desktop support (Plan B′) | The real machine disproved the "desktop is `file://`" premise: the renderer uses the host's privileged scheme **`dsh-app://app/`**, and `/doc-ledger/*` is forwarded to the loopback port by the Electron main process (stripping host/origin/cookie/sec-fetch-site, injecting `dsh-auth-token`) — so the desktop was working all along. Implemented an **exact** host-protocol allowlist (`dsh-app://app` allowed; `evil`, port-confused and `null` still rejected), the `observed` field on `/api/config`, a PASS sample under `debug`, and 9 desktop assertions (route-check 37 → 46); 15 `file://` document claims corrected and guarded by a consistency assertion |
| Layered acceptance + sample capture (remediation P0) | The checklist is now A (auto-verifiable: `npm run acceptance:auto` prints a PASS table) / B (desktop forwarding-link review, the only manual security step) / C (human visual). Every request rejected by `originProblem` has its header shape written to `~/.dsh/doc-ledger-origin-sample.json` (deduped, truncated, capped), so one desktop attempt produces the evidence — the rule itself is untouched |
| Checkers off the whitelist (remediation 3.3 / 3.4) | `docs-consistency-check` went from a 10-file enumeration to a `docs/` directory scan with a version-based historical exemption; `i18n-check`'s dynamic prefix expansion became an explicit allowlist (theme ids derived from `THEME_ORDER`), restoring dead-key detection |
| O06 slices 1-3 | `115-overlays.js` (drawer + favourites/notes), `118-export.js` (pure export builders), `117-prefs.js` (sort / layout preferences): `FrameInner` 2239 → **2030 lines**, `useState` 35 → **27**, with the guard tightened each time. The export slice also exposed and fixed a real defect: the Markdown row was one cell short |
| First O06 slice | New `src/client/115-overlays.js` (`useAnnotations` / `useUsesDrawer`) moves the drawer and the favourites / notes state out of `FrameInner`: 2239 → 2110 lines, `useState` 35 → 32, plus a structural guard that forbids moving them back. This is step one of "stop the growth curve first, then talk about the full re-cut" |
| Review follow-up (`dsh-doc-ledger-implementation-review-2026-11-23.md`) | (1) release status corrected to **unreleased** — "shipped" must not be claimed while the acceptance checklists are unticked and no tag exists; (2) the consistency check went from "one correct mention passes" to "**every mention must equal the source of truth**", widened to review-status / acceptance / release notes / the CI comment; (3) the headless UI leg became a hard gate (one automatic retry; the Windows leg requires a browser instead of silently skipping); (4) `/api/file-uses` gained 3 rebinding assertions; (5) `via` moved out of `snapshotRev` into its own `channelRev`, restoring the "an unchanged poll re-renders nothing" contract; (6) `before:` / `after:` search terms added; (7) the note prompt states the persistence boundary |
| Derived view state (the feasible core of O06) | A new pure function, `deriveViewState()`, answers the questions the render tree asks — the pause reason, whether the filter bar is mounted, whether the extension row is visible, whether cards open by default, whether the empty state has to explain a filter — from one input object. The assertions enumerate **combinations**, because the defect class here is "two booleans disagree" |
| Export as a file (the download half of #12) | The export menu offers "Download as a Markdown / CSV file" (Blob + `<a download>`) with the same content and header as the copy actions; a sandboxed origin that refuses the download degrades to the clipboard with a clear message. Exports gain a star / note column, so a note travels with the file |
| Capability table declared once (O01's light layer) | `/api/config`'s `capabilities` now comes from walking `HOST_CAPABILITIES` (`sessionQuery` / `webServer` / `logger`, each with a `probe()` and a missing-capability sentence), so the declaration and the panel's degraded banner read the same data. `route-check` pins that every capability is probed and reported and that every `degraded` entry carries a readable detail |
| Cache invalidation graph (the feasible part of O05) | The medium, dependencies and clearing reasons of nine caches are declared in one place (`CACHE_GRAPH`), and `invalidate(reason)` is the single invalidation entry point. The assertion pins the **invariant** — "a cache must be cleared by every reason that clears anything it is derived from" — rather than a list of TTLs. `force=1` now goes through `invalidate("disk")` |
| Verification | New `tools/file-uses-check.mjs` (14 assertions: session ownership, cross-session aggregation, field allowlist, ETag 304, cold-process 404); client pure functions 82 → 114; cache 13 → 19; report 4 → 6; headless UI contracts 10 → 13 (the drawer and the favourites loop) |

## Verification

- `npm test`: **340 assertions across 15 check scripts** (0.7.0 was 221 / 13), including the new
  operation-history route suite, the favourites / notes assertions and four runtime-performance
  invariants; `npm run verify` is the single serial gate that re-runs every automated check.
- **The two view toggles now judge symmetrically**: `deletedPasses` ignored `inferredOnly` while `inferredPasses` honoured `deletedOnly`, so with "inferred only" armed the deleted chip advertised 2 rows and delivered 1. Each chip now ignores only its own term.
- `npm run check:ui`: fourteen user-visible contracts, including "the drawer groups by session" and
  "a star appears and the condition bar agrees".
- `npm run check:client`: the committed bundle matches the source fragments byte for byte.

## Upgrading

```json
"dsh-doc-ledger": "github:LuoShanHui/dsh-doc-ledger#v0.8.0"
```

Or from npm: `"dsh-doc-ledger": "0.8.0"`.

> **The first panel open after upgrading pauses once** (~4.5 s for 82 sessions on this machine): the bytes of
> `lib/ledger.js` changed, so the engine fingerprint changes and the whole persisted ledger cache is
> discarded and replayed. That is the invalidation mechanism 0.6.0 introduced working as designed — it
> guarantees an old cache can never masquerade as a new result. Afterwards `via` is persisted with the cache,
> so there is no recurring cost.

## User-visible behavior changes (runtime performance pass)

A final runtime performance pass (snapshot cache reuse plus memoised derived statistics) brings two
**user-visible** changes. Both were formally accepted as trade-offs by the product decision; see
`deliverables/software-company/fix-log-perf-2026-11-30.md`, section 12:

- **A deleted file takes slightly longer to show as "Deleted"**: at most about **24 s** by default
  (previously about 16 s). A silent poll that hits the snapshot cache returns the same payload, so a
  disk change is only reflected at the next fold. `force=1` / `timing=1` bypass the cache and are
  unaffected.
- **The summary Freshness label may read "N seconds ago" instead of "just now"**: a cache hit does
  not refresh `generatedAt`. The default **UI ceiling is about 16 s** (one fold interval); that is a
  **different measure** from the age of `generatedAt` inside the payload (8 s by default), and the
  two must not be conflated. This is a UI semantic change, not a data error — `rev` / `channelRev`
  and the other payload fields are unchanged.

**For faster detection**:

- "Re-check existence" in the row menu, or the panel's Refresh button (`force=1`), re-reads the disk
  immediately with no wait.
- Adding `snapshotTtlMs: 0` under `insert.config` in `cordis.patch.yml` disables snapshot reuse;
  QA measured the deletion-detection window going from 24 s back to 16 s. The cost is giving up this
  pass's 17-35% CPU and 33% total `statSync` savings. `config.snapshotTtlMs` also accepts other
  values from 0 to 30 000 ms, and `/api/config` reports the value actually in effect.

## Still unverified (release gate)

A real Cordis install, the desktop (`dsh-app://app/`) slot props / iframe mount, and a forwarding-link review; plus one
real-machine measurement of how long the `uses` drawer takes to replay a very large session. The itemised
checklist is [`acceptance-0.8.0.md`](acceptance-0.8.0.md).
