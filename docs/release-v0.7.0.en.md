# v0.7.0 — stable release: subtract, surface trust, automate acceptance

[Chinese](release-v0.7.0.md) · **English**

0.7.0 adds no user-visible capability. It implements the "0.7.0 stable release" list from the optimization
review (`dsh-doc-ledger-optimization-review-2026-11-20.md`, an internal review record): make the ledger
trustworthy first, explain the complexity that already exists, align docs and marketplace material, and move
acceptance into CI.

## What changed

| Area | Content |
|---|---|
| Trust made visible (#1 / #2 / #18) | A permanent coverage note under the summary; per-row "created·confirmed / created·inferred" badges; a new "Inferred only" view; an "updated Xs ago" stamp plus named pause reasons; skeleton placeholders for unmounted cards; the deleted state explains its 20 s cache and "Re-check existence" (`force=1` also clears the stat cache) |
| Subtraction (#4 / #6 / #20) | The type filter gains simple / advanced modes, **simple by default** and never hiding an active condition; the grid theme is removed and timeline / `rowSpine` dead code cleaned up, leaving card / compact; stale preferences fall back safely |
| Platform and capabilities (#14 / #17 / O02) | `package.json` declares `os: ["win32"]`; `/api/config` reports version / platform / capability probes / `degraded[]`, and the panel shows experimental, platform and missing-capability notices. The host DSH version is not readable, so no "incompatible version" check is promised |
| Export and offline snapshot (#3 / 10 phase 1 / #16) | Every export header carries the quoted filters, generation time and coverage note; the static report header pins range / time / data source and the share warning; every row expands into its `uses[]` operations and `--uses` exports the detail |
| Consistency (#15 / O10) | New `tools/docs-consistency-check.mjs` derives assertion totals / i18n keys / CI matrix / defence count / version / os / theme count from single sources; SECURITY.md, i18n.md, market-submission, the registry icon, source comments, the ghost CI script and duplicated README blocks are fixed |
| Verification (O07 / #19 / O02) | A dependency-free headless UI regression (`npm run check:ui`, 7 user-visible contracts) and a Windows CI leg; security assertions 23 → 32 (including the header matrix) |

## Verification

- `npm test`: **221 assertions across 13 check scripts** (was 187 / 12), including the new docs-consistency
  gate and expanded route / client / theme / report suites.
- `npm run check:ui`: seven contracts driven headlessly against the real `client.js`; advisory in CI for one
  release.
- `npm run check:client`: the committed artifact matches the source fragments byte for byte.

## Still unverified (release gate)

A real Cordis installation (pnpm install + the `cordis.patch.yml` insert) and desktop (`dsh-app://app/`) slot props /
iframe mounting; the desktop request-header shape needs one real-machine sample. See the itemised checklist in
[`acceptance-0.7.0.md`](acceptance-0.7.0.md).

## Upgrade

```json
"dsh-doc-ledger": "github:LuoShanHui/dsh-doc-ledger#v0.7.0"
```

or npm: `"dsh-doc-ledger": "0.7.0"`.

> Note: after the grid theme removal, a `localStorage` preference of grid / timeline falls back to Card.
> The engine and data model did not change, so there is **no** full-cache rebuild pause like 0.6.0's.
