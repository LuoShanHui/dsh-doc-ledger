# dsh-doc-ledger 0.9.3 · released

> Release status: released (2026-12-18). The `v0.9.3` tag, npm `dsh-doc-ledger@0.9.3` and the GitHub Release shipped together.

## What changed

### Fixed: the 0.9.2 package still described itself as unreleased

- `dsh-doc-ledger@0.9.2` was published to npm on 2026-12-18 (`latest = 0.9.2`, gitHead `3c0e84599500df1d8c2100bd327aa24f890dd71a`) with the complete cross-platform code; however the README and CHANGELOG packed into that tarball still carried the release-candidate wording (0.9.2 not published yet), so the npm registry `readme` field was judged stale by `tools/release-gate.mjs`.
- npm metadata cannot be edited in place, so following the gate guidance a documentation-only patch `0.9.3` was rolled forward: the functional code is identical to `0.9.2` (`client.js` 302942 bytes, 24 fragments byte-for-byte unchanged); only the six release documents move to the released terminal state and the registry entry is completed.

### Released-state documents and marketplace entries

- Both README editions, SECURITY, CHANGELOG, `docs/market-submission.md`, `docs/review-status.md`, `docs/cross-platform-contract.md`, `docs/acceptance-cross-platform.md`, `docs/compatibility-0.3.0.md` and `docs/roadmap.md` now state the released 0.9.3 status.
- `docs/plugin-registry-entry.json` gains the real commit and publishTimestamp for `0.9.2` and `0.9.3`; the registry and `docs/awesome-plugin-entry.yml` descriptions now state the shipped platform matrix (Windows x64 Desktop, macOS Apple Silicon Desktop, Linux x64/arm64 Web/CLI; experimental).
- New `docs/acceptance-0.9.3.md`; `docs/release-v0.9.2.md` / `.en.md` and `docs/acceptance-0.9.2.md` remain as the 0.9.2 first-release record.

### Gate adjustments

- The cross-platform consistency assertion in `tools/docs-consistency-check.mjs` now requires: experimental, all three platform targets, retained Windows x64, and no active document calling the shipped scope Unreleased (historical version sections keep their original wording).
- `release-notes-check` covers 13 versions and 53 checks; `npm test` totals **441 checks across 22 scripts** (440 executed and passing on local Windows; 1 native POSIX check is explicitly skipped by `route-platform-check`).

### Verification

- Local Windows (Node v24.22.1, DSH Desktop `0.3.0-rc.3`): `npm run check`, `npm test`, `check:client`, `check:ui` (23 headless contracts), `pack:smoke`, `acceptance:auto` (19 A-layer items) and `check:docs` (20 items) all pass.
- `node tools/release-gate.mjs` passes against external truth (git tag, npm registry, GitHub Release, npm README): all six documents read released.
- The 0.9.2 cross-platform build was exercised on the local DSH Desktop host (Doc ledger opened, current/all-sessions scopes, refresh, cache v6 `dialect=win32`); installed-host acceptance on real macOS Apple Silicon / Linux hosts, Finder/TCC, default APFS volumes, SSH-tunnel end-to-end and old DSH 0.2.x hosts remains unverified.

Install target: `dsh-doc-ledger@0.9.3` / `#v0.9.3` (cross-platform first release: `0.9.2` / `#v0.9.2`).
