# dsh-doc-ledger 0.9.1 · released

> Release status: released (2026-12-15). The `v0.9.1` tag, npm `dsh-doc-ledger@0.9.1` and the GitHub Release shipped together.

## What changed

### DSH 0.3.0-rc.2 cold start: no more false "host has no openResource"

- `src/client/50-host.js` drops the one-shot `hostSidebar` / `workspaceNav` caches: optional capability probes, `hostPreviewReady()`, `hostPreviewOpen()` and `jumpToSession()` resolve from `hostCtx` on every call, so a `sidebarRight` that arrives 1-3 ms after apply is still found.
- `src/client/130-apply.js` probes `host-preview` at apply time and records its arrival through `ctx.inject(["sidebarRight"])`; diagnostics now log `client-services-pending` / `client-service-ready:<id>`.
- The shortcut command no longer reads `scoped.sidebarRight` without inject (Cordis 4.2 throws `cannot get property "sidebarRight" without inject`); it resolves through `hostService(hostCtx, "sidebarRight")` and reports failures.
- `tools/harness/index.html` adds a `?capability=late` cold-start mode, and `check:ui` adds its 23rd contract: a late service must not be reported as a missing host capability, and clicking a row still opens the host preview.

### Agent Teams child sessions: titles no longer fall back to raw session ids

- New child sessions start with an `agent-message` first turn; DSH's title service only writes `session/title` for sessions with a `source.kind = "user"` message, so `readTitleSnapshots()` returns nothing for them and the panel used to show the session id.
- `lib/ledger.js` captures the durable `label` from `subagent/descriptor` and adds `displayTitleOf()`: DSH title > descriptor label > session id; `index.js` uses it for `/api/all` and the disk cache. All 59 child sessions on this machine now have titles (0 raw ids), while older children that already have a DSH title keep it.

### Compatibility and gates

- A package-by-package diff of DSH 0.3.0-rc.2 shows no change to any interface this plugin uses; `docs/compatibility-0.3.0.md` records the review in section 7.
- `tools/compat-check.mjs`: `MUST_SUPPORT` / `VERIFIED_AGAINST` move to `0.3.0-rc.2`; a local runtime that differs from `VERIFIED_AGAINST` now fails the gate; new delayed-service behaviour tests (tab, slots, shortcut) and source assertions.
- `tools/ledger-scan-check.mjs` adds the child-session title regression (engine 21 -> 22); total assertions move 397 -> 402 (release notes 41 -> 45 after the 0.9.1 notes), with README, acceptance and roadmap numbers updated.
- Release notes and acceptance checklist: `docs/release-v0.9.1.md`, `docs/acceptance-0.9.1.md`.

Install target: `dsh-doc-ledger@0.9.1` / `#v0.9.1`.
