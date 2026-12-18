# dsh-doc-ledger

[![ci](https://github.com/LuoShanHui/dsh-doc-ledger/actions/workflows/ci.yml/badge.svg)](https://github.com/LuoShanHui/dsh-doc-ledger/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/dsh-doc-ledger.svg)](https://www.npmjs.com/package/dsh-doc-ledger)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**English** · [中文](README.zh.md)

A DSH sidebar plugin that keeps a **per-session document ledger** — which documents a session read, created
or modified — with time ordering, type grouping, search, two preview modes and a cross-session view.
Supports Windows x64 Desktop, macOS Apple Silicon Desktop, and Linux x64/arm64 through Web/CLI; UI in Chinese and English. Cross-platform support ships in the **0.9.2 release candidate (Unreleased: version bumped, tag and npm publish pending)**.

![overview](docs/en-overview.png)

<details>
<summary><b>Contents</b></summary>

- [Platforms and compatibility](#platforms-and-compatibility-unreleased)
- [Quick setup (four steps)](#quick-setup-four-steps)
- [What it does](#what-it-does)
- [Screenshots](#screenshots)
- [Installation](#installation-as-a-plugin)
- [Security model](#security-model)
- [Known limitations](#known-limitations)
- [Reference](#reference)
  - [Data model](#data-model)
  - [Interface](#interface)
  - [Preview: handed to DSH's own document preview](#preview-handed-to-dshs-own-document-preview-by-default)
  - [Encoding in preview](#encoding-in-preview-applies-to-the-quick-look-dialog-only)
  - [Opening files](#opening-files)
  - [Open with: every associated program](#open-with-every-associated-program)
  - [Real program icons](#real-program-icons)
  - [Sort menu](#sort-menu)
  - [Refreshing does not interrupt reading](#refreshing-does-not-interrupt-reading)
  - [Routes](#routes)
  - [Requests and caching](#requests-and-caching-performance)
- [Traps we hit](#traps-we-hit)
- [Verified / not verified](#verified--not-verified)
- [How a PTC preset session is recorded](#how-a-ptc-preset-session-is-recorded)
- [How the current session is located](#how-the-current-session-is-located)
- [Files](#files)

</details>

## Platforms and compatibility (unreleased)

> **Delivery scope (0.9.2 release candidate, Unreleased).** The cross-platform work is committed on branch `feat/cross-platform-macos-linux` and `package.json` is bumped to `0.9.2`; tag, npm publish and GitHub Release have not run yet. The published npm `0.9.1` remains the historical Windows release. Automated suites passed on local Windows and on the Linux x64, Linux arm64 and macOS arm64 GitHub Actions runners (run `50218247700`); installed-host desktop acceptance on macOS/Linux remains pending. See [Verified / not verified](#verified--not-verified).

| Platform | Form | Status | Desktop actions and icons |
|---|---|---|---|
| Windows x64 (`win32`) | DSH Desktop | Supported; existing backend retained | Existing `explorer`/Shell/registry fallback, `choose`, searchable program list and real icons |
| macOS Apple Silicon (`darwin`) | DSH Desktop | Supported target; automated suites passed on the real `macos-15` arm64 runner (Node 22/24, native POSIX checks); installed-host Finder/TCC/APFS acceptance pending | Optional host `desktopFiles`: open, reveal, openWith; host application icons when supplied; no choose dialog or file icon by extension |
| Linux x64 / arm64 (`linux`) | Web/CLI, local loopback or SSH tunnel | Supported target; automated suites passed on the real `ubuntu-latest` and `ubuntu-24.04-arm` runners (Node 22/24, native POSIX checks); installed-host and SSH-tunnel acceptance pending | Same optional `desktopFiles` capability; without a usable host service it is headless read-only for native actions |

**Not formally supported:** macOS Intel, Windows ARM64, Linux desktop GUI, HarmonyOS. Unknown platforms fail fast rather than promising degraded operation. Supporting Web/CLI on Linux does not add a hosted Linux GUI or remote access service.

**Linux access boundary.** Web/CLI is for the local host loopback (`127.0.0.1` / `localhost` / `::1`) or an SSH tunnel that terminates on that loopback. There is no new `trusted-host` setting, environment variable, CLI opt-in or remote-browser allowlist. Existing origin and loopback checks remain in force; a remote browser hostname is not made trusted by installing this plugin.

**DSH compatibility and fallback.** DSH `0.2.x` retains the existing Windows path and core read/statistics/preview behavior; `desktopFiles` is optional and never a required Cordis injection. Missing or unusable service, `canOpen() !== true`, and old POSIX hosts degrade native actions without killing the ledger. Win32 fallback runs only on `win32`; it is not generalized to POSIX. The installed rc.3 baseline was exercised with this checkout's local gates and fake-host tests, not a package-by-package rc.3 diff; POSIX on an actual old 0.2.x host is unverified.

**Runtime capability shape.** Read `GET /doc-ledger/api/config`: `runtime.platform`, `runtime.dialect`, `runtime.node`, `runtime.electron`, `capabilities`, `desktop` and `degraded`. `capabilities.desktopFiles` only reports usable host methods; `desktop.available` and `desktop.actions`/`desktop.icons` are the action authority. Windows reports backend `win32`. On macOS/Linux a usable service reports `desktopFiles`, `open/reveal/openWith: true`, `choose: false`, app icon `host`, file icon `none`; otherwise backend `none`, all actions false, icons `none`, with a degradation entry. Client menus, icons and preview actions are gated by these fields, not by guessing from a version or platform alone.

**Accepted native gaps.** macOS/Linux have no custom choose-application dialog (`choose` is unsupported; the API returns `501 UNSUPPORTED_CAPABILITY`). There is no fabricated picker, explorer or registry fallback. Without a host-provided real application image, application icons use the plugin's Tier C drawing or are hidden; documents never receive fake per-extension system icons. POSIX `/icon` and `/fileicon` return `204 no-store` without reading a file or invoking PowerShell. With `desktopFiles`, a missing service/inability to open returns `503 DESKTOP_UNAVAILABLE`, action failure `502 DESKTOP_ACTION_FAILED`, cancellation `499 DESKTOP_CANCELLED`, and success `backend: desktopFiles` with no invented shell command. Success means the host accepted the action, not proof that a window visibly changed. Only validated bounded PNG data URLs from the host are shown (bad/missing images fall back to letter badges).

**Paths and stored data.** Windows keeps its existing case-insensitive identity and fallbacks. Linux paths and favorites/annotation keys are case-sensitive. macOS path identity is case-folded plus Unicode-normalized for the default case-insensitive APFS; case-sensitive APFS volumes are outside the target. POSIX uses `/`, supports strict local `file://` and cwd-relative paths with lexical `..` normalization; backslashes are ordinary filename characters and are percent-encoded when used in file URLs. Lexical normalization does not replace `realpath`: `/api/file` authorizes the real target under the current allowlist, rejecting unlisted symlink escapes, and POSIX authorization resolves with kernel semantics through `fs.realpathSync.native` (the JS `realpathSync` pre-folds `..` lexically before resolving symlinks, so it is not used for authorization). The native POSIX symlink + `..` regression ran on the Linux x64/arm64 and macOS arm64 CI runners. `DSH_HOME` (non-empty) is honored for plugin state and standalone report input instead of assuming `~/.dsh`. Plugin caches are local derived data, cache schema v6 includes dialect and identity version; old or cross-dialect caches are not reused. Existing user data formats remain readable; Windows tests and behavior must keep passing.

**Static report and tests.** The static report stays frozen as an offline data-plus-template snapshot with no native open actions, regardless of platform; its tests inject `--platform` for all three dialects. Automated suites cover three dialects with pure/injected fixtures, API capability matrices and client gates. GitHub Actions run `50218247700` on commit `a8b7bd0` passed all eight jobs across four runners × Node 22/24: Linux x64, Linux arm64 and macOS arm64 executed the native POSIX filesystem route checks, and the Windows jobs kept the Win32 regression and required browser gate. CI runs on plain Node and does not install or operate a real DSH host; installed-host macOS/Linux, Finder/TCC, real APFS-volume, SSH-tunnel and old DSH 0.2.x acceptance remain unverified. See [Verified / not verified](#verified--not-verified).

## Quick setup (four steps)

This is a four-step manual install (dependency → pnpm install → patch → reload), not a download-and-run app; if you only want to see the data, skip the plugin and generate the static report below.

```jsonc
// ~/.dsh/profiles/<profile>/package.json
"dependencies": {
  "dsh-doc-ledger": "github:LuoShanHui/dsh-doc-ledger#v0.9.2"
}
```

> **Release status:** `0.9.2` is not published yet (2026-12-18 release candidate; the version is bumped, but the `v0.9.2` tag, npm publish and GitHub Release have not run). `0.9.1` (2026-12-15, `v0.9.1` tag, npm `latest = 0.9.1`) is still what npm `latest` resolves to.
> The npm package ships the runtime and static-report CLI only; `npm test`, the harness and the
> build checks are source-checkout tools.

1. Add the dependency line above (`#v0.9.2` pins the version; drop the tag to track the latest commit).
   It can also be installed from npm as `"dsh-doc-ledger": "0.9.2"` once published.
2. Install with the pnpm bundled in your DSH runtime, reusing an existing store — the full command is under
   [Installation](#installation-as-a-plugin).
3. Append one `doc-ledger` row to `cordis.patch.yml` (same section), reload the page, and the **Doc ledger**
Requires DSH `>=0.2.0-rc.1` (no upper bound: a missing call is reported at runtime instead of the host refusing the whole package over a version string), Node `>=22.15`, and one of the declared platforms. See [Platforms and compatibility](#platforms-and-compatibility-unreleased) before installing. If installation fails, or you want to modify the code, see the local-directory option under [Installation](#installation-as-a-plugin); for behaviour boundaries see [Known limitations](#known-limitations).

> Experimental: it depends on host internals (`sessionQuery`, `webServer` prefix routes, bundle-patch injection). Supported range: DSH `>=0.2.0-rc.1`. The host installed on this machine is `0.3.0-rc.3`; the documentation baseline is `VERIFIED_AGAINST = 0.3.0-rc.3`, while historical full checks ran through rc.2. The compatibility gate now passes 6/6 against that documentation baseline; this records the local installed-state gate, Windows regression and fake-host evidence. GitHub Actions run `50218247700` passed the repository suites on the real Linux x64, Linux arm64 and macOS arm64 runners (8/8 jobs), but those jobs do not install a DSH host; installed-host macOS/Linux acceptance, Finder/TCC, real APFS volumes, SSH-tunnel end-to-end checks and old DSH 0.2.x hosts remain unverified and are not evidence of installed-host acceptance. When the host changes those interfaces, this plugin has to follow. The real-machine acceptance checklist —
> [`docs/acceptance-0.9.2.md`](https://github.com/LuoShanHui/dsh-doc-ledger/blob/main/docs/acceptance-0.9.2.md) — is the 0.9.2 release-candidate acceptance gate (unreleased); [`docs/acceptance-0.9.1.md`](https://github.com/LuoShanHui/dsh-doc-ledger/blob/main/docs/acceptance-0.9.1.md) is the historical 0.9.1 gate.
> [`docs/review-status.md`](https://github.com/LuoShanHui/dsh-doc-ledger/blob/main/docs/review-status.md) — optimization review status and the current cross-platform handoff.
> [`docs/compatibility-0.3.0.md`](https://github.com/LuoShanHui/dsh-doc-ledger/blob/main/docs/compatibility-0.3.0.md) — DSH 0.3.0 history, optional host capabilities, and §8's rc.3 baseline update.
> [`docs/cross-platform-contract.md`](https://github.com/LuoShanHui/dsh-doc-ledger/blob/main/docs/cross-platform-contract.md) — frozen cross-platform contract and implementation/handoff checklist.

## What it does

| Shape | Entry point | Notes |
|---|---|---|
| Plugin (in-session tab) | A new **Doc ledger** tab in the right sidebar | The host half serves the page routes; the client half only mounts the tab. The current session refreshes **silently** every 8 seconds (no loading state, no list rebuild), and pauses while the quick-look dialog is open. |
| Static report (offline archive snapshot) | `node tools/report.mjs --limit 40 [--uses ops.json]` | Emits a self-contained `report.html`; double-click to read it, no plugin install needed. The header always states snapshot / session range / generation time / data source / coverage, carries no open-or-preview capability, and warns that it contains real absolute paths. `--uses` additionally exports the per-call operation timeline as JSON. |

In short: open the tab and you get every document the session touched, split into **Used** and
**Created / Modified**, filterable by type, searchable with multi-word AND, sortable per section, and
previewable either through DSH's own document preview or through a built-in quick-look dialog.

**Two shapes, two jobs**: the plugin panel is for daily reading and acting; the static report is an offline
archive snapshot (export, handoff, showing someone without the plugin). Since 0.7.0 the report is deliberately
frozen as "data + template" — the context menu, open-with, icons and split view are not ported into it.

- **Two visual themes**: a "Theme" dropdown with two looks that differ in *density*, not tint —
  **Card** (the default: a tinted backdrop under white cards, each with a 3px accent rail) and
  **Compact** (VS Code density: 22px rows, hairline separators). Light and dark follow the host's own
  scheme marker, and the colours are read from the host's token table, so a custom DSH theme carries
  over. The old Grid / timeline presets are gone; a stored grid preference safely falls back to Card.
- **Type filter as armed tokens + a drill-down overlay, with one active-conditions bar**: the resting row
  holds only what is armed — a token per chosen type (`Code ▸ java` with its count) — plus a `+ Add type`
  entry that opens the overlay; the overlay lists the families present in the ledger and opens one to show
  the *extensions actually present in it*, counted from the live ledger. The overlay floats over the list
  (it does not push it), the second level is derived rather than declared, and focus returns to the entry
  when it closes. Whichever condition is narrowing the list, the bar right below the filter row shows one
  removable chip per condition plus a single "clear" — nothing can filter the list without being visible
  and reversible.

## Screenshots

All screenshots below are the **English UI** (`?locale=en`); the Chinese edition of each image lives beside
it as `docs/zh-*.png` and is used by [`README.zh.md`](README.zh.md). Same code, same synthetic data — only the
language differs.

| File | Content |
|---|---|
| `docs/en-overview.png` | All sessions: summary line, type chips, expanded Used / Created / Modified |
| `docs/en-current.png` | Current-session view (folds only this session, so opening the panel never waits for a full replay) |
| `docs/en-preview.png` | Quick-look dialog: file facts row, truncation/decode notice, body, full path, Esc to close |
| `docs/en-menu.png` | Context menu: "Preview in sidebar" / "Quick look" first, then "Open with" listing the programs registered for the extension (real icons) |
| `docs/en-filter.png` | A type filter in effect: the armed tokens sit on the type row (`Code ▸ java 3`), the overlay drills family → extensions, the chosen chip turns blue |
| `docs/en-session.png` | Session-card context menu: copy session name / session ID, jump to this session |
| `docs/en-sort.png` | Per-section sort menu: each section sorts independently, clicking again reverses direction |
| `docs/en-compact.png` | **Compact theme** (contrast with the default "card" theme): same data at a higher information density |
| `docs/en-dark.png` | **Dark scheme**: follows the host's light/dark marker, cards, borders and text included |

The seven primary shots use the default **card** theme; `en-compact.png` and `en-dark.png` are the same
data in the other density and in dark mode (the Chinese editions are `zh-*`). All shots are produced by
`tools/harness/capture-screenshots.mjs` from the local harness (real `client.js` + synthetic ledger).

The workspace in the screenshots (`C:\work\demo-workspace`), the document names and the program list are
all synthetic sample data, not anyone's real project.

## Installation (as a plugin)

**A profile is a pnpm project** (`~/.dsh/profiles/<profile>` holds `package.json`, `pnpm-lock.yaml` and
`pnpm-workspace.yaml`). DeepSeek Harness runs an install at startup and **deletes directories that are not
listed as dependencies**, so do not `cp` the package into `node_modules/` — it will disappear on the next
start.

1. Add one GitHub-hosted dependency to the `dependencies` of
   `~/.dsh/profiles/<profile>/package.json` (pnpm clones the repo itself, **no local clone needed**;
   `#v0.9.2` pins the version, dropping the tag tracks the development head):

   ```json
   "dsh-doc-ledger": "github:LuoShanHui/dsh-doc-ledger#v0.9.2"
   ```

   To modify the code or work offline, point it at a local directory instead:

   ```json
   "dsh-doc-ledger": "file:<path>/dsh-doc-ledger"
   ```

   The npm package works as well (`https://www.npmjs.com/package/dsh-doc-ledger`; same code as the GitHub
   tag, without cloning — a private mirror may lag behind):

   ```json
   "dsh-doc-ledger": "0.9.2"
   ```

2. Install with the pnpm bundled in your runtime (`<runtime>` is your runtime directory; **reuse an existing
   store**, otherwise pnpm offers to wipe the whole `node_modules`):

   ```powershell
   node <runtime>/dependencies/pnpm/bin/pnpm.mjs install `
     --config.store-dir=<pnpm-store> `
     --config.confirmModulesPurge=false
   ```

3. Append to the end of `~/.dsh/profiles/<profile>/cordis.patch.yml`:

   ```yaml
   # dsh-doc-ledger: per-session document ledger sidebar tab
   - insert:
       - id: doc-ledger
         name: dsh-doc-ledger
         config:
           maxSessions: 40
           debug: false
   ```

4. Reload the page (the client bundle has to be re-injected) — the **Doc ledger** tab appears in the right
   sidebar.

Verify:

- `GET /doc-ledger/api/all?scope=all` returns 200 with a `sessions[]`;
- `GET /doc-ledger/api/all?scope=current&session=<id>&timing=1` returns 200 and `data.timings.total` is
  usually under 20 ms;
- the **Doc ledger** tab is in the right sidebar and shows the current session.

**Switching profiles**: the same four steps with `desktop` replaced by the target profile name.

## Security model

The plugin sits on the loopback port the host provides (`127.0.0.1`), but loopback is not safety: any page the
user browses can send requests to `http://127.0.0.1:<port>/doc-ledger/api/...`. So the host side honours
exactly four rules, in this order:

1. **Host must be a loopback literal** (`127.0.0.1`, `localhost`, `[::1]`). This is the DNS-rebinding guard.
   Comparing `Origin` with the request's own `Host` proves nothing — an attacker page that resolves its own
   domain to `127.0.0.1` sends `Host: attacker.test` *and* `Origin: http://attacker.test`, which are equal
   and both attacker-controlled. Measured before this guard existed: `/api/file` returned a ledger
   document's full text and `/icon` started PowerShell, from a rebinding origin.
2. **Same-origin check**: `Sec-Fetch-Site` of `cross-site`/`same-site`, an `Origin`/`Referer` pointing at
   another site, or `Origin: null` all return 403.
3. **Ledger paths only, checked before any `stat`**: `/api/file`, `/api/open` and `/api/openwith` accept only
   files present in the current cached ledger — `C:\Windows\win.ini` and friends return 403. The allowlist
   runs first on purpose: stat-ing the requested path first made the route an existence oracle (403 "not in
   the ledger" / 404 "gone" / 400 "is a directory"). **Preview uses a narrower tier**: about 29% of ledger rows
   come from the `literal` channel, which only means "this program or session text looked like a path" — a
   guess, not evidence. Because the old rule was merely "mentioned somewhere in a cached ledger",
   `GET /api/file?path=C:\Windows\win.ini` returned 200 with the file body; now only rows with `dispatch`
   (a real tool call) or `code` (the path was actually fed to an fs/tool call in the program) evidence are
   previewable. `literal`, missing and `unknown` rows keep `/api/open` / `/api/openwith` (launching a
   program is a user action, not a read) and the panel does not offer a preview action that can only fail.
   Both tiers fold case the Windows way. A known but unverified row and an absent ledger row use distinct
   explanations, but neither reveals whether a path outside the ledger exists.
   `/icon` accepts only executables the "open with" enumeration actually listed, because extracting an icon
   starts a PowerShell process.
4. **Launching must be POST**: `/api/open` refuses GET, so `<img src=...>`, links and prefetches cannot start
   a program. The client diagnostics sink `/api/_clienterror` is POST-only for the same reason (it is write-only)
   and its body is capped at 64 KB **on the receiving side** — `CLIENT_LOG_MAX` only ever bounded the file on
   disk, never what the process accepted.

The plugin's routes do **not** go through the GUI's login state (the host only protects `/`), so those four
rules are its entire defence. All four are pinned by `tools/route-check.mjs` (**61 assertions**, including
the rebinding matrix and a request-header missing/malformed matrix) in CI, so a refactor cannot silently drop
one of them. That assertion count is derived from the script's real output by
`tools/docs-consistency-check.mjs`, so the number cannot drift on its own.

## Known limitations

- **The session directory layout is an implicit contract**: the fingerprint comes from
  `$DSH_HOME/sessions/<project>/<session id>/session.v4.jsonl.zstd` (default `~/.dsh/...`). If that structure is missing
  (for example a changed runtime layout) it falls back to the old TTL invalidation — still correct, just slower.
- **Lazy card mounting**: cards far from the viewport show only a title, and rows are built once you scroll or
  focus them. Dragging the scrollbar to the far end shows a few frames of titles before the rows fill in; that
  is the price of "build on demand" against a full first frame for 43 expanded cards.
- **The ledger is inferred, not a complete record**: literal shell redirections and common PowerShell
  writers are captured through the program-text channel; dynamic targets, archives and writes without
  a path argument may still be missing. A fixed coverage note sits under the summary line and in
  every export header; the "Inferred only" filter shows the guessed rows on their own.
- **`exists` is cached for 20 seconds**: a deterministic per-path TTL jitter was tried and
  **rolled back after measurement** - under the real ~16 s fold cadence it never lowered the
  single-poll `statSync` peak (2 051 -> 2 051) and made totals worse (5 608 vs 4 102 statSync calls
  over 10 silent polls). A file deleted on disk shows as "Deleted" after at most one stat TTL plus
  one snapshot TTL (about 24 s at the defaults); `config.snapshotTtlMs` (0-30 000 ms, default
  9 000) shortens that window, and `force=1` / `timing=1` are instant. To make deletion detection as
  fast as before, add `snapshotTtlMs: 0` under `insert.config` in `cordis.patch.yml` (disables
  snapshot reuse; QA measured 24 s back to 16 s, at the cost of the CPU / `statSync` savings).
  "Re-check existence" in the
  row menu sends `force=1`, which **also clears that stat cache** (the 0.7.0 consistency fix).
- **UI is bilingual (zh / en)**: the `locale` dictionary covers every string in the panel (425 keys) and
  follows the host's UI language. A language we do not ship (Japanese, Korean, …) shows **English**, because
  every host `addLanguage` fallback chain ends at English. Data itself (session titles, file names, paths,
  program names) is shown as-is and not translated. See [`docs/i18n.md`](docs/i18n.md).
- **Shell-created files are inferred**: a literal `git diff > x.diff` or `Set-Content -Path x.md` is captured
  as a program-text write. Targets held in shell variables, produced by archive extraction, or written
  without a path argument may still be missing.
- **A whole-file write counts as creation**: if a program overwrites an existing file without reading it
  first (PTC's `fs.writeFileSync` allows this), it is recorded as created. Checked against file birth times
  across all 64 sessions on this machine: 0 false positives.
- **Presented without a write is not a creation**: `created: "confirmed"` now needs a write in the same
  session. 14 of the 38 confirmed rows this machine used to report had `writes: 0` — they were documents the
  session read and handed over, not ones it created. They still show as presented (`presented: 1`), with no
  created time.
- **Mixed encoding is heuristic**: if exactly one line of a UTF-8 file is left with a single bad byte, it may
  be read as "looks fine" GBK; bytes that truly cannot be decoded are reported as such.
- **Quick look reads at most 200 KB per window**: the host supports `offset`/`limit` continuation (contract v1.1 `nextOffset`/`truncated`, re-guarded on every segment) so the panel can load further windows; use "Sidebar" or "Open with" for the host-rendered original. The dialog
  header says "raw text view · not host-rendered · first 200 KB only" — the two preview entries are no longer
  distinguishable only by guesswork.
- **Native integration is capability-gated (0.9.2 release candidate, Unreleased)**: the legacy registry enumeration, `explorer.exe`, `choose` dialog and PowerShell icon extraction remain Win32-only. On macOS Apple Silicon and Linux x64/arm64 Web/CLI, optional host `desktopFiles` supplies opening, reveal, Open With and application icons when available; choosing an application is unsupported and extension-based file icons are not fabricated. See [Platforms and compatibility](#platforms-and-compatibility-unreleased) for accepted gaps and unverified real-machine scope.
- **Two host capabilities are optional** and degrade silently when missing: `uiWorkspace.openSession` (no jump
  entry) and `sidebarRight.openResource` (falls back to this plugin's own dialog).

## Reference

Everything below is detail: how the data is derived, how each part of the UI behaves, and the interesting
implementation choices. Read it when you are changing the code, not when you are installing it.

### Data model

Each session's log is folded into one record per file:

```
{ path, rel, name, ext, category,
  reads, writes, presented,
  firstUsedAt, lastUsedAt,      // usage history
  createdAt, updatedAt,          // creation / modification time
  created: "confirmed" | "inferred" | null,
  via: "dispatch" | "code" | "literal" | "unknown",   // row level keeps the least certain evidence
  uses: [{ kind, op, time, seq, turn }] }  // per-call timeline, served on demand by /api/file-uses
```

- **Used**: `read`-class tool calls (including `mcp__*__read_file`). Every call keeps a timestamp, which is
  what makes "first / latest / count" and the per-call timeline possible.
- **Created / modified**: `write` and `edit` calls, plus the IDE writers (`apply_patch`, `create_new_file`,
  `rename_refactoring`, `move_file`, `refactor_safe_delete`). `created` is tri-state:
  - `confirmed` — written **and** delivered through the `present` tool (event `deliverables/presented`
    carries the path). A path that was only presented is not a creation: it keeps `presented: 1` and
    `created: null`;
  - `inferred` — the first write had no preceding read. The default observation policy reads before
    overwriting, so "wrote without reading" is effectively a new file;
  - `null` — modified only, not a creation.
- **Reads include images**: `read`, `read_file`, `read_image` and the MCP/IDE readers; `stat`, `exists` and
  `readdir` targets are containers, not documents, and are not recorded.
- **Failed calls roll back**: a `tool/result` with `isError` is removed from the ledger, so errors never count
  as "used". A failed `run_code` call rolls back every row its program produced (it is recorded under the
  call id the scanner saw), not just one path.
- **Working directory**: starts from the session header's `cwd` and follows successful
  `working_directory` calls; relative paths are normalized against the cwd in effect at the time.
- **Preview evidence**: only `dispatch` and `code` rows may be read through `/api/file`. `literal`,
  missing and `unknown` channels remain available for open-with/reveal but are never treated as proof
  that the file was read or written.

The React panel is the **only maintained UI**; the static report just assembles a self-contained HTML file
with `lib/ui.js` at export time. The old `/doc-ledger/ui` page was retired — that second UI had no
open-with menu, no icons and no split view, so keeping it in sync bought nothing.

HTTP responses are trimmed by `slimFile()`: `uses[]` alone was 30% of the payload, so the list route does not
ship the per-call timeline, and the persisted ledger (`ledgerForDisk()`) drops it too (a cold start would have
to replay to rebuild it). 0.8.0 gave that data two outputs:

- **`via` (data channel)** is now produced by `finalize()`: the file-level value is the **least certain**
  channel among that file's uses (`literal` > `code` > `dispatch`), and it travels through `slimFile()` and
  `ledgerForDisk()`. Heuristic rows carry a "text-inferred" / "path-inferred" badge in the panel.
- **`uses[]` (per-call timeline)** goes through an on-demand route, `GET /api/file-uses?path=&session=`: the
  list route no longer ships it and the disk cache still does not need it. Opening a row's operation drawer
  replays **just that one** session log (with a short cache) and the response has its own ETag — not the
  snapshot `rev`, which deliberately ignores `uses` and would not move when an exact dispatch record replaces
  a heuristic one. Without `session` the route aggregates every *resident* ledger that holds the path, which
  is the "which sessions touched this file" attribution the merged view uses.
- **The static report is exempt**: it folds the logs itself, so it has rendered `uses[]` as a per-row
  operation list and exported it with `--uses` since 0.7.0.

`exists` / `bytes` are resolved per request instead of being baked into the cache.

### Interface

- **Current session**: two lists, created/modified and used.
- **All sessions**: "Group by session" is on by default (one card per session, split into created/used
  inside the card); turn it off to merge everything into two cross-session lists where each row carries a
  session tag.
- **Favourites and notes**: the row menu can star a file and attach a one-line note. Both live in local
  `localStorage` keyed by absolute path (never in the ledger or its cache) and survive a refresh, a session
  switch and a restart. Rows show a star and a "note" marker, the filter row gains a "Favourites" count and an
  "only favourites" view, and the active-conditions bar and export header name the term.
- **Export as a file**: the export menu also offers "Download as a Markdown / CSV file" (Blob + `<a download>`), with the same content and header as the copy actions. A desktop origin (`dsh-app://app/`) that refuses the download degrades to the clipboard instead of failing. Exports carry the star and the note as a column (#12 / #13).
- **Operation drawer**: "Operation history" in the row menu lists every read / write / edit / delete /
  present this session made to that file, with time, turn and `seq`. The button next to the title switches to
  "across sessions", which groups the timeline by session and names each one (that is the default view for a
  row of the merged card). Escape closes it, the drawer never covers the list, and a change in `uses` does not
  disturb the list's `rev` because the drawer carries its own ETag.
- **File glyphs with a three-tier fallback**: each row shows a real icon, resolved A → B → C.
  **A** is DSH's own `FileTypeIcon`, which the panel gets from the platform seed table via
  `require("@deepseek-ai/dsh-client-ui-primitives")` — the package is one of the ten modules
  every client bundle can require by name, so the glyph is identical to the one the rest of the
  DSH UI draws. Confirmed working in the real window.
  **B** is the actual Windows association icon, extracted per extension by the host through
  shell32's `SHGetFileInfo`: `app.getFileIcon` is unreachable from the plugin process, so this is
  the honest substitute. It only renders when tier A is missing, and it is what you get on a host
  build that stops seeding the primitives package.
  **C** is a drawn badge with the extension on a per-type tint — always available, and it sits
  under the tier-B image so it doubles as the loading placeholder and the 404 fallback. Icons are
  cached per extension in `$DSH_HOME/doc-ledger-fileicons/` on Windows (default `~/.dsh/...`), so one extraction covers every `.md`. POSIX hosts use the native path below instead of extracting extension icons.
- **Two visual themes** (density is the only axis): a "Theme" dropdown in the toolbar switches between
  **Card** (the default: a tinted backdrop under white cards, each with a 3px accent rail) and **Compact**
  (VS Code density: 22px rows, hairline separators). They differ in *structure*, not tint. The active one is
  ticked and the choice is remembered across reloads; a stale `grid` / `timeline` preference safely falls
  back to Card. Light and dark follow the host's own scheme marker rather than the OS, and every colour comes
  from the host's token table, so a custom DSH theme carries over. The grid preset was removed in 0.7.0: it
  had the highest defect density (12+ fixes during 0.6, blank pages, focusable no-op controls) and density
  does not need a third structural preset (review §7.2).
- **Type filter (armed tokens + a drill-down overlay; there is no "simple / advanced" mode)**: the resting
  area is **one row** — an armed type is a **token** on that row (`Code ▸ java` with its count, each with its
  own `×` to remove it), and with nothing armed the row holds only a **`+ Add type`** entry. Every family and
  extension is chosen in the **overlay**: open it from the entry → the families present in this ledger are
  listed → open one to see its extensions (or switch to the whole family) → `‹ All types` goes back a level.
  The second level is **derived, never declared**: a ledger that is 47% `.java` and one that is 90% `.md` both
  get a useful second level, and a family that is not in the data takes no space.
  The overlay **floats over the list instead of pushing it** (that is how 0.8.0 removed the old always-visible
  second/third rows and took the filter area from 102px to 36px). It carries a "search a type or extension"
  box, closes on Esc or "Done", and returns focus to `+ Add type` — so the next Tab continues from there
  instead of restarting at the top of the page.
  **A family and its own extensions are exclusive**: choosing "code" clears `code/*`, choosing `code/java`
  un-selects "code". Other families are unaffected. Multi-select is a **union**: two chosen families list both
  kinds, never an empty intersection.
- **Deleted only**: the "Deleted N" chip at the **end of the family row** keeps only files that no longer
  exist on disk (123 rows across 23 sessions on this machine) and stacks with type and search. It is a
  temporary toggle and is not persisted.
  It is a **view switch, not a type**, so it reflects its own state rather than its count: with a type
  selected that contains no missing files, it stays highlighted with a count of 0 and an explanatory
  tooltip, instead of looking as though it switched itself off.
  Its count and the list it opens share one condition set — checked across 20 filter combinations (18 of
  them disagreed before the fix).
- **Inferred only**: the second view switch beside "Deleted" keeps only rows whose creation the engine
  inferred (`created: inferred`). It reflects its own state, counts through the same condition set
  (`countInferred` and `rowPasses` share one predicate), and shows an explanatory tooltip when armed but empty.
- **Clear filters**: at the end of the type row; `✕ Clear filters` appears whenever type / deleted /
  inferred is active — including "deleted only, nothing chosen". It is a **text action, not a pill**, with
  feedback for both mouse and keyboard. It resets type and both view switches, and keeps the search text
  (the tooltip says so).
  The "▾ Expand all / ▴ Collapse all" control on the right uses the same action style, right-aligned.
- **Filter feedback**: once search, type, deleted or inferred is active, the summary line gains
  "filtered X files / Y sessions", so the list and the summary no longer disagree.
- **Coverage note**: a fixed line under the summary says the ledger is inferred from tool calls and that shell
  redirection / archives / pathless writes may be missing — trust is the product's premise, so it does not
  live only in this README (#1's P0 half).
- **Clicking a row**: by default hands the file to DSH's own document preview in the right sidebar
  (Markdown rendering, images, PDF, Office, spreadsheets and syntax highlighting are all the host's job —
  see [Preview](#preview-handed-to-dshs-own-document-preview-by-default)); `Shift+Enter`, or "Quick look" in
  the menu, opens this plugin's own dialog. The two entries no longer differ only by guesswork: the row menu
  carries sub-descriptions ("render in the host document preview" / "read raw text in the plugin dialog") and
  the dialog header states "raw text view · not host-rendered · first 200 KB only".
- **Session cards**: click a title to fold or unfold the whole card. "All sessions" starts collapsed,
  "Current session" starts expanded. The "Expand all / Collapse all" control at the bottom right of a card
  handles every card at once (43 cards go from 43 clicks to 1).
- **Session-card context menu**: when two cards look alike in "All sessions", right-click the card title
  (not a row) to get "Copy session name" / "Copy session ID", with "Jump to this session" below a divider.
  Below that divider sit **subagent links**: the payload carries `parentSessionId`, so a child card gains
  "Jump to parent: <title>" and a parent card lists its loaded children ("Jump to child: <title>", up to 5).
  Jumping calls the host's own `uiWorkspace.openSession(sessionId)` — literally "select that session and
  show its conversation" — so the conversation pane switches and the right sidebar stays put. That service is
  an **optional injection** (`ctx.inject(["uiWorkspace"], …)`); on older DSH builds the menu simply shows the
  two copy entries instead of failing.
- **Created provenance is visible**: each row marks the engine's `created` state as "created·confirmed"
  (written and presented as a deliverable) or "created·inferred" (first contact was a whole-file write with no
  prior read), with the rule in the tooltip. The three states were already in `slimFile()`; 0.7.0 only renders
  them. Since 0.8.0 the `via` data channel is in the response too, so a row built from program-text scanning or
  an absolute-path guess is marked instead of being presented as exact evidence.
- **Capability degradation is visible**: `/api/config` reports the plugin version, platform, Node, capability
  probes and `degraded[]`. On a non-Windows platform, or when `sessionQuery` / `openResource` / `uiWorkspace`
  is missing, a clear notice appears above the summary instead of a silent "the menu is a bit shorter" or an
  inexplicably empty list. The toolbar carries a permanent "experimental" tag whose tooltip shows the plugin
  version, platform and compatibility range.
- **Lazy mounting**: only cards near the viewport (or focused, or opened) actually build row nodes; the rest
  render just a title. "Collapse all" clears the mounted set — a collapsed card builds no rows anyway, so
  clearing is free, and the next expansion mounts only the cards near the viewport. Fully expanding 43 cards
  went from 204 ms / 8356 nodes to 79 ms / 4172 nodes, filling in as you scroll, with no collapse on scroll-back.
  An unmounted card shows a skeleton placeholder with its row count ("… N rows (built when scrolled nearby)")
  instead of a few blank frames.
- **Two sections**: "Used" and "Created / Modified" each fold independently; the ▾ or ▸ in front of the
  title is the state.
- **Per-row times**: `created 11-03 14:20 · updated 11-04 09:12` — created and modified times are shown
  together instead of being inferred from the sort; stamps from another year keep their year
  (`2025-11-04 10:33`).
- **Deleted marker**: rows for files that no longer exist on disk are dimmed and tagged "Deleted", with a
  tooltip that says existence is cached for 20 s and points at "Re-check existence" in the row menu (which
  sends `force=1` and clears the stat cache). The preview can still read the historical content (and says why
  when it cannot). The `rev` fingerprint includes the deleted count and the titles, so a file vanishing from
  disk **shows up on a silent poll too** (the old `rev` looked at event counts only and never refreshed).
- **Sorting**: each section title has its own sort button that opens a menu; **clicking the same button again
  closes it**, and clicking the current item toggles ascending/descending (↑/↓).
  - Used: recently used / first used / read count / existence / type / path
  - Created: created time / updated time / write count / existence / type / path
  - Modified: updated time / created time / write count / existence / type / path
  - "Existence ↑" puts files that still exist first; "↓" puts deleted files first.
- **Splitting "Created / Modified"**: "Split" on the right of the section title turns the merged section
  into two independent sections, each with its own fold state and sort:
  - "Created (n)" = files this session **created** (the engine's `created` rule; `present` counts as
    confirmed, write-without-read counts as inferred);
  - "Modified (only) (m)" = files this session **only modified** (`writes > 0 && created === null`), with no
    overlap against the created list; the card title mirrors it as `used u · created n · modified m`;
  - while split, the "Created" section title offers "Merge" to restore the merged list (including every
    written file).
- **Group by session**: on = cards grouped per session; off = one merged list, deduplicated by path, each row
  tagged with its session.
- **Search**: filters file names, relative paths, absolute paths, types, session titles and session ids
  (paste an id with or without its `session-` prefix); 150 ms debounce,
  Ctrl/⌘+K to focus. Space-separated terms must **all** match (AND); each term highlights independently and
  overlapping ranges merge; the empty state lists every term. The input's draft state is local, so typing
  re-renders only the input, not a 900-row list. **Field prefixes**: `ext:md` (extension, leading dot
  optional), `type:code` (type family) and `session:<id>` scope one term to a field; several prefixes on the
  same field are a **union** (`ext:md ext:txt`), while different fields and free words stay AND; a leading
  `-` negates (`-ext:md`, `-draft`). An unrecognised prefix (a pasted Windows path, say) stays a free word,
  so pasting a path still works.
- **Long sections**: past 100 rows a section shows 100 and offers "Show more (N left)", adding 100 per click —
  the old version truncated at 400 rows with no notice at all.
- **Export**: "Export" in the toolbar copies a Markdown table / CSV / all paths / a summary, scoped to the
  **currently filtered list**. Every format starts with three header lines: generation time + session scope,
  a plain-language quote of the active filters, and the "inferred from tool calls" coverage note. CSV and the
  paths format carry them as `#` comment lines (#12's zero-cost half).
- **Keyboard**: each card has exactly **one Tab stop** (roving tabindex: only the active row has
  `tabIndex=0`, the rest -1), with ↑/↓ moving row by row and Home/End jumping to the ends — so 40 expanded
  cards cost 40 Tab presses rather than 400+. Enter opens in the host document preview, Shift+Enter opens
  quick look, Shift+F10 opens the row menu, Esc dismisses dropdown → menu → dialog in that order. Card
  titles, section titles and type chips are real `<button>`s (Tab-reachable, Enter/Space activate); the sort
  menu moves with ↑/↓/Home/End, selects with Enter, closes with Esc and returns focus to the chip that opened
  it; the preview dialog is `role="dialog" aria-modal="true"` — focus moves in on open, Tab cycles inside,
  and focus returns to the originating row on close; toasts are `role="status" aria-live="polite"`.
- **Toast bar**: one shape, two tones — copy / refresh / reveal-in-Explorer is teal `✓`, failures are red `!`.
  Click to dismiss immediately, otherwise it fades after 4 seconds (the old version used one dark red for
  everything, which made a successful copy look like an error).
- **Remembered state**: the three sorts, the split toggle, group-by-session, the type filter and the session
  cap are written to `localStorage` (key prefix `dsh.docLedger.v1.`), surviving reloads and panel remounts.
- **Truncation notice**: past `maxSessions` (40 by default) the summary says "latest 40 sessions of 49" and a
  "Load earlier sessions" button appears; each click raises the cap by 40 and refetches until every session is in.
- **Auto refresh**: on by default, every 8 seconds. Refreshing is **silent** — the current list and scroll
  position are preserved and no "Loading…" appears; when the returned `rev` matches the current one the panel
  **does not re-render at all** (0 DOM mutations measured while polling). One deliberate exception: the
data channel (`via`) has its own `channelRev` fingerprint, so when an exact dispatch record replaces a
heuristic one only the affected rows repaint — `rev` itself stays put, so the "unchanged means nothing
re-renders" contract still holds. It pauses while the quick-look
  dialog is open, while the panel is hidden (`document.hidden`), when switched to "All sessions", or when the
  toggle is turned off (`Auto` ⇄ `Paused`, persisted); the button's tooltip now names the exact pause reason
  (manual / all sessions / dialog open / panel hidden). The summary also shows a self-ticking "updated Xs ago"
  span derived from the response's `generatedAt` — only that span re-renders, so an unchanged poll still
  causes 0 list DOM mutations while "how fresh is this" becomes visible for the first time. Closing the dialog
  triggers one silent refresh.
- **Offline notice**: a failed background refresh adds "Refresh failed: <reason> — click to retry" below the
  summary and keeps the last good data instead of blanking the list.
- **File-row context menu**: Preview in sidebar (the host document preview) / Quick look (this plugin's
  dialog) / Open with (programs registered on this machine, real icons and a default marker) / Choose another
  program… / Reveal in Explorer / Copy full path. Deleted rows add "Re-check existence" and drop the dead
  preview entries.
- **Quick-look dialog**: the top right is a "default program + ▾" split button; the `▾` switches programs,
  opens the system "Open with" dialog, or reveals the file. Next to it, "Sidebar" hands the current file to
  the host's document preview (see [Preview](#preview-handed-to-dshs-own-document-preview-by-default)); the
  full path at the bottom copies on click. The header states "raw text view · not host-rendered · first 200 KB
  only". A facts row under the title shows size · lines · decoding · created/updated · read/write counts; past
  200 KB, or when some bytes cannot be decoded, a yellow notice row appears above the body (the old version
  appended `… truncated` straight into the body, where it got copied along with the content). "Refresh"
  re-reads the current file and keeps the scroll position.

### Preview: handed to DSH's own document preview by default

DSH's right sidebar already ships a document preview tab
(`@deepseek-ai/dsh-client-ui-sidebar-documentpreview`). It opens a file by **resource address** and
dispatches to eight renderers: `text` / `markdown` / `html` / `image` / `pdf` / `office` / `excel` / `code`.
So this plugin no longer implements image or Markdown rendering of its own; clicking a row hands the address
to the host:

```js
// dsh-resource://file/session/<sessionId>/<path>: backslashes normalize to /, every segment is
// component-encoded, `:` stays literal so a Windows drive letter still reads as C:/…
ctx.sidebarRight.openResource(address);
```

Three boundaries are deliberate:

- **Older DSH without `openResource`**: a failed `typeof` probe falls back to this plugin's own dialog, no error;
- **Deleted files**: the host preview cannot read bytes, so it goes straight to the dialog (which can say
  "file no longer exists: <path>") and the menu never shows a dead button;
- **Reading source rather than rendered output**: `Shift+Enter`, or "Quick look" in the menu, opens the
  dialog with this plugin's own decoder (next section).

### Encoding in preview (applies to the quick-look dialog only)

A ledger records everything a session touched, so encodings are naturally mixed: UTF-8 source, GB18030 SQL
exported from an old project, UTF-16LE from PowerShell redirection, a UTF-8 file with a few GBK lines. Early
versions decoded everything as UTF-8; in the real ledger on this machine, three GB18030 `.sql` files
previewed as 4845 / 6315 / 4022 literal `�`.

The current order (`lib/preview-text.js`, pure functions, unit-tested):

1. BOM first: `EF BB BF` → UTF-8, `FF FE` / `FE FF` → UTF-16LE / BE; the BOM never reaches the body;
2. whole-file UTF-8 when it decodes cleanly (the vast majority of files);
3. otherwise split on `\n` and decode each line as both UTF-8 and GB18030, taking whichever has fewer
   replacement characters, line by line with no cross-talk;
4. a multi-byte character cut at the 200 KB boundary is trimmed by its UTF-8 sequence length before that
   decision, so "half a character" cannot make the tail look like GBK.

Same real files, after: `4845 → 0`, `6315 → 0`, `497 → 29`, `271 → 26`, `425 → 2`. Whatever still cannot be
decoded is reported honestly in `replacements` ("N characters could not be decoded") rather than faked, and a
Node build with a small ICU table (no `gb18030` decoder) falls back to UTF-8.

### Opening files

The host process's PATH may be stripped (`cmd.exe` and `explorer.exe` by bare name give ENOENT), and spawn
errors are asynchronous. Early versions returned 200 right after `spawn`, swallowing the error, which looked
like "clicked, nothing happened". Now:

- always launch by absolute path: `%WINDIR%\explorer.exe`;
- reply 200 only after the `spawn` event confirms, and 500 with a reason on `error`;
- a missing file returns 404 "file no longer exists: <path>", surfaced as a red toast (failures red `!`,
  successes teal `✓`);
- revealing uses the single argument `/select,<path>`; opening uses `explorer.exe <path>` (ShellExecute, i.e.
  the system default association).

Endpoints:

- `GET /doc-ledger/api/apps` → `{apps:[{id,label}]}`, the launchers detected on this machine;
- `POST /doc-ledger/api/open?mode=open|reveal&path=<absolute>[&app=<id>]` (GET returns 405 so a cross-site
  `<img>` cannot start a program);
- icons reuse the host's own `/open-in-app/icon/<id>`.

Two Windows-specific traps that made launches *silently* invisible — `windowsHide` and a leaked
`ELECTRON_RUN_AS_NODE` — are documented under [Traps we hit](#traps-we-hit).

### Open with: every associated program

There is no separate "open with the system default" entry any more — the menu lists **every program this
machine has registered for the extension**, with the default marked "(default)". All of it comes from the
registry, none of it is guessed:

1. `HKCU\...\Explorer\FileExts\.<ext>\UserChoice` → its `ProgId` is the default;
2. the **value names** of `HKCU\Software\Classes\.<ext>\OpenWithProgids` and `HKCR\.<ext>\OpenWithProgids` are
   the other ProgIds (in these two keys the names live as values, not subkeys);
3. each value of `HKCU\...\Explorer\FileExts\.<ext>\OpenWithList` is either a ProgId (`WorkBuddy.WorkBuddy`)
   or an exe name (`Code.exe`);
4. a ProgId resolves to a command line via `HKCR\<ProgId>\shell\open\command`, then to its first executable;
   an exe name resolves via `HKCR\Applications\<exe>\shell\open\command` or App Paths;
5. deduplicate by lowercased exe path, drop files that no longer exist, mark the `UserChoice` default.

For `.md` on this machine the enumeration yields `VS Code (default)` / `WorkBuddy` / `IntelliJ IDEA`. Results
are cached per extension for 60 seconds.

The preview dialog's own split button mirrors this list:

```
[ icon  Open with VS Code ] [▾]     [Close]
```

- left half: the default program's real icon plus "Open with <default>", clicking opens with it;
- right half `▾`: a dropdown listing every program registered for the extension (real icon + name +
  "(default)"), followed by "Choose another program…" and "Reveal in Explorer";
- the dropdown is positioned with `position: absolute` inside the dialog, right-aligned; the dialog container
  is `overflow: visible` so a short preview cannot clip the menu.

"Choose another program…" still calls `rundll32 shell32.dll,OpenAs_RunDLL <path>`, the native Windows
"Open with" dialog, where any installed program can be picked on the spot.

**Security**: the exe in `/api/open?mode=open&app=<exe>` must appear in that extension's enumeration, or the
request returns 400 ("this program is not registered for .md"); `path` must also be a file that appeared in
the ledger, or 403. Together with POST-only and the same-origin check, this local route cannot be turned into
an arbitrary program launcher by a web page.

### Real program icons

On Windows, the legacy backend's icons in the list are **extracted from the executable** (what Explorer shows), not initial-letter blocks:

- the host adds `GET /doc-ledger/icon?path=<exe>`, using .NET's
  `[System.Drawing.Icon]::ExtractAssociatedIcon` to pull a 32×32 icon and save it as PNG;
- cache directory `$DSH_HOME/doc-ledger-icons/` (default `~/.dsh/...`), file name `sha1(exe + mtime)`, so upgrading a program refreshes
  its icon automatically; an in-process Map cache makes the second request roughly 10 ms;
- extraction failure (or a missing file) returns 404 and the client falls back to the letter block, never a
  broken image.

Every Windows item from `/api/openwith` carries an `icon` field that the client loads with `<img>`.

On macOS and Linux the host's `desktopFiles` service supplies application names, IDs and optional PNG data-URL icons; `lib/desktop-files.js` accepts only a bounded canonical base64 PNG data URL. The panel draws those host app icons, and uses its drawn Tier C badge or hides the file glyph; it does not invent per-extension file icons. `GET /icon` and `GET /fileicon` immediately return **204 `cache-control: no-store`** on these platforms without reading a path or starting PowerShell. Without a usable host service, native actions and icons are unavailable (`desktop.available: false`, `backend: "none"`), with the capability notice instead of a simulated desktop.

### Sort menu

The menu is positioned with `position: absolute` inside the panel (not fixed), and narrowed horizontally,
flipped vertically and scrolled to the panel's real size, so a narrow sidebar cannot clip it. Each section
binds its own target, so the "Created / Modified" sort no longer pops the "Used" menu.

### Refreshing does not interrupt reading

Early versions set the state to `loading` on every poll, the render function early-returned on that, and the
**preview dialog and the list were unmounted** — after `<pre>` remounted, the scroll position was back at the
top, which looked like "auto-refresh breaks the preview". Three guarantees now:

1. polling is always `silent`: `payload` is replaced only when new data arrives, with no loading state in between;
2. **no polling at all while the preview is open** (`previewRef`); closing it triggers one silent refresh, so
   nothing is missed;
3. the preview dialog is rendered by `renderModal()` **outside** the data branch, so even a real
   `loading`/`error` transition cannot unmount it.

Measured: open the preview, scroll to 260 px, wait 10 seconds (which should have triggered a poll) — same DOM
node, `scrollTop` still 260, 0 loading flashes, 0 requests; close the preview — exactly 1 silent refresh. The
list's scroll position is likewise preserved across polls.

### Routes

`http://127.0.0.1:<port>/doc-ledger/...`

| Route | Method | Purpose |
|---|---|---|
| `/api/all?scope=all\|current&session=<id>&limit=<n>&timing=1&force=1` | GET | The ledger payload; `scope=current` folds only one session, `timing=1` adds timings and bypasses caches, `force=1` forces a replay. Contract v1.1 adds `warnings[{sessionId,reason}]` for failed replays and `statRev` for external size changes; degraded responses carry the same fields |
| `/api/file?path=<absolute>[&offset=<n>&limit=<n>]` | GET | Quick-look bytes (≤200 KB per window); optional real file offset and window size, response carries `nextOffset` only while `truncated`, with `ETag` / `If-None-Match` → 304. Every segment re-runs the ledger / literal / UNC guards |
| `/api/openwith?path=<absolute>` | GET | `{ ok, data: { ext, apps, default } }`; checks the ledger allowlist and real target first. Windows returns the legacy program rows; POSIX adapts host `desktopFiles.applications({ path })` to `{id, exe, label, isDefault, icon?}` (the sanitized host PNG, when supplied), with no Windows icon extraction |
| `/api/open?mode=open\|reveal&path=<absolute>[&app=<id>]` | **POST** | Windows: legacy launch or reveal. POSIX: host `desktopFiles.open` after authorization; `choose` is advertised false and returns **501** `UNSUPPORTED_CAPABILITY`, missing/unusable service returns **503** `DESKTOP_UNAVAILABLE`; only host `{opened:true}` is HTTP 200 success, otherwise **502** `DESKTOP_ACTION_FAILED` or user cancel **499** `DESKTOP_CANCELLED`. `app` must be one of the host applications just listed for this real target (400 `APPLICATION_NOT_LISTED` otherwise). GET is always 405 |
| `/icon?path=<exe>` | GET | Windows: real 32×32 PNG icon, only for enumerated executables. macOS/Linux: always **204 `no-store`**, without reading `path` or launching anything |
| `/fileicon?ext=<ext>` | GET | Windows: the real shell association icon for an extension present in the ledger; missing/invalid `ext` is 400 and extraction failure is 404. macOS/Linux: always **204 `no-store`**, with no path or extension access; no per-extension file icon is claimed |
| `/api/config` | GET | `{ ok, data: { debug, maxSessions, replayConcurrency, snapshotTtlMs, observed:{host,hasOrigin,origin,hasReferer,referer,secFetchSite,hasAuthCookie}, plugin:{version,hostBuild}, runtime:{platform,dialect,node,electron}, compatibility:{dsh,os}, host:{verdict,surfaces,admission}, routeAuth, routeAdaptation, desktop, configContract, capabilities:{sessionQuery,webServer,logger,desktopFiles}, degraded[] } }`; the host's `{ ok, data }` envelope means every field lives on `data`. `runtime.dialect` is `win32`, `darwin` or `linux`. `capabilities.desktopFiles` reports whether the optional host service methods exist; use `desktop.available`, `desktop.actions` and `desktop.icons` for actual availability. `desktop.actions.choose` is always false on macOS/Linux; `desktop.icons.file` is `none` there, while app icons are `host` or `none`. `degraded` entries carry `{code,detail}` for missing optional capability inside a supported platform, not an unknown-platform fallback. `observed` is what the request actually presented (`null` only when built without a request); `configContract` is `"schemastery+standard"` / `"standard"` / `"none"`. The host DSH version is not available (no API), so no version check is promised |
| `/api/_clienterror` | POST | Opt-in client diagnostics, ignored unless `debug: true` |

### Requests and caching (performance)

| Technique | Effect |
|---|---|
| `?scope=current&session=` folds one session | 613 KB → 19 KB, 1.7 s → 15 ms |
| gzip + `slimFile()` | 613 KB → 31 KB full payload |
| 9-second snapshot cache (TTL **+ data version**, `config.snapshotTtlMs` 0–30 000 ms) + `rev` fingerprint | covers one 8 s silent-poll period, yet a real replay or a rename invalidates the payload at once; 0 DOM changes while `rev` is unchanged |
| `force=1` also clears the shared 20 s `exists`/size stat cache | "Re-check existence" in the row menu reflects the disk immediately instead of the same stale stat |
| Log `size+mtime` fingerprint + per-session ledger on disk | cold full build 8.3 s → **0.9 s**; closed sessions never replay again |
| "Expand all" in batches of 8 cards | 170 ms of blocking → **78 ms**, no task over 50 ms |
| Batched icon extraction (one PowerShell call for N) | 6 icons 1288 ms → 255 ms |
| 200 KB preview cap + `ETag` | big files cannot blow up memory; unchanged files answer 304 |
| 15-second replay floor for live sessions | a silent poll of a busy session reuses the last fold |

Plugin state is rooted at the non-empty `DSH_HOME`, or `~/.dsh` when unset; an empty or unusable value falls back to that default. Title cache: `$DSH_HOME/doc-ledger-titles.json`; Windows open-with cache: `$DSH_HOME/doc-ledger-openwith.json`; client diagnostics: `$DSH_HOME/doc-ledger-client.log`. Ledger caching is keyed by the log's `size:mtime` stamp and uses dialect-specific default files: Windows `$DSH_HOME/doc-ledger-ledgers.json.gz`, macOS `$DSH_HOME/doc-ledger-ledgers-darwin.json.gz`, Linux `$DSH_HOME/doc-ledger-ledgers-linux.json.gz`. Envelope schema **v6** records `version`, `dialect` and `identityVersion` (1); old-schema or cross-dialect caches are not reused, so a change cannot produce a wrong answer. At most 250 sessions are kept. `DOC_LEDGER_CACHE_FILE` explicitly overrides the ledger path; a single file shared across dialects is not concurrently safe and can miss/rebuild instead of mixing identities.

## Traps we hit

### Treating a host built-in as an injectable service

In cordis, `ctx.logger` and `ctx.get("logger")` are two different things: `logger` is an own property
the `Context` constructor assigns (`this.logger = new LoggerService(self)`), not a service registered
through `ctx.provide()`, so `ctx.get("logger")` always returns `undefined`. The capability probe used
the latter, so a healthy desktop was permanently reported as "The host has no logger service:
warnings are dropped instead of being written to the log".

Lesson: `ctx.get(name)` only consults the provided-service store; host built-ins (logger / reflect /
registry / events) are read as plain properties. And when probing a callable service, check for the
method you will actually call rather than just `!== undefined`.

### One dead UNC path can freeze the whole host for 20 s

The ledger contained a row for `\\server\share\x.md` — a path the "literal" heuristic had
**guessed** from a session's prose; that server does not exist. The old code ran a synchronous
`statSync` on every row to get size and existence, and resolving that one path blocked for
**20 049 ms** (measured) — the full SMB timeout. Node is single-threaded, so the host's event loop froze
with it: the panel's own HTTP server stalled, the "load all sessions" view looked hung, and
`/api/config` took over 2 s while the replay was in flight.

**Fix**: only drive-letter absolute paths (`C:\…` / `D:/…`) are stat'ed synchronously;
UNC, relative and URL-shaped paths get `exists: null` (unknown) instead — no blocking, and no
lying "deleted" mark. Measured after the fix: default page cold replay **20.9 s → 0.9 s**, limit=300
**20.3 s → 0.3 s**. The lesson: never assume synchronous IO costs what a local disk costs — one guessed
path is enough to stall the whole process.

Each entry follows **symptom → cause → fix**. These are the ones that cost real time; the details live here
rather than being scattered through the reference above.

### Host API contracts

- **`listSessions()` returns nested records, not flat ones.** Symptom: reading `record.id` or
  `record.cwd` gives `undefined`. Cause: the shape is
  `{ header: { id, createdAt, cwd, agentPreset }, live, persisted }`. Fix: read through `header`.
- **A live session may have no header event at all.** Symptom: relative paths cannot be resolved and
  `/api/file` answers ENOENT. Cause: the header event is folded into `data`, and sometimes never appears
  in the stream. Fix: `buildLedger` accepts `options.header` so the caller can seed it from the session
  listing.
- **`readTitleSnapshots()` has two value shapes.** Symptom: titles render as `[object Object]`. Cause:
  it returns `[{ status, value: { session, title } }]`, and `title` is either a string or a snapshot
  object. Fix: accept both.
- **Desktop loads the front end over `dsh-app://app/`, not `file://`.** Symptom: `/plugins/*`
  client-asset routes never resolve, so an HTTP probe cannot tell whether the tab registered. Cause: the
  desktop shell serves the page through its own privileged scheme and forwards every other path to the
  loopback backend with `protocol.handle("dsh-app")`; the renderer command line carries
  `--standard-schemes=dsh-app --secure-schemes=dsh-app --cors-schemes=dsh-app`. That forwarder strips
  `host`/`origin`/`cookie`/`sec-fetch-site` and injects `dsh-auth-token`, so the plugin sees a
  "non-browser client" and `referer` is the only header that can leak through. Fix: verify in the page,
  not over HTTP (measured 2026-11-23, see `docs/file-origin-sample.md`).
- **`locale.getLocale()` returns a snapshot object, not a string.** Symptom: English plurals show `1 files`.
  Cause: it returns `{ active, locales, revision }`, and passing that object to `Intl.PluralRules` throws
  `RangeError` — a `catch` then silently degrades every plural to the `_other` form. Fix: unwrap `.active`.

### Runtime and platform

- **`windowsHide: true` hides the window you just launched (important).**

  Symptom: "Reveal in Explorer" and "open with the default program" both looked like *clicked, nothing
  happened* — the process started, exited 0, the API returned 200, and nothing appeared on screen.

  Cause: `windowsHide: true` sets `STARTUPINFO.wShowWindow = SW_HIDE` on Windows, so **explorer.exe creates
  the new window hidden** — and GUI programs (VS Code, IDEA, …) likewise.

  ```js
  spawn(explorer, ["/select,", path], { windowsHide: true })   // ← the fatal line
  ```

  Fix: never pass `windowsHide` for a launch the user should see. Only the helper process that brings
  Explorer to the foreground with PowerShell stays hidden (otherwise it flashes a black box).

  How to verify (whether the window is actually visible, not how many windows exist):

  ```powershell
  # count visible vs hidden among CabinetWClass top-level windows
  [W]::EnumWindows(...) + [W]::IsWindowVisible($h)
  ```

  Before the fix: `visible=2 hidden=15`; after dropping `windowsHide`, every reveal bumps `visible` by one and
  leaves `hidden` unchanged. Also note: `explorer.exe /select,<path>` always opens a **new window**; it does
  not reuse an existing one.

- **`ELECTRON_RUN_AS_NODE` leaks into spawned GUI apps (subtler).**

  Symptom: the first click on VS Code opened a window; after closing it, later clicks did nothing at all.

  Cause: the host itself is Electron, and its process environment carries `ELECTRON_RUN_AS_NODE=1`. Inherited
  through `spawn`, **any Electron app (VS Code, Cursor, …) starts in plain Node mode**: `Code.exe some-doc.md`
  is executed as `node some-doc.md`, which fails 78 ms later with `SyntaxError: Invalid or unexpected token`
  and exits, so a window never appears. It also writes nothing to `%APPDATA%\Code\logs`, so from the outside
  it is simply "clicked, nothing happened".

  ```text
  Code.exe file.md → stderr: file.md:1  SyntaxError: Invalid or unexpected token → exit 1
  ```

  Fix: launch GUI programs with an environment stripped of the Electron switches.

  ```js
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (/^ELECTRON_/i.test(key)) continue;
    env[key] = value;
  }
  spawn(command, args, { detached: true, stdio: "ignore", windowsHide: false, env });
  ```

  Verify: same exe, same file — with the variable removed the window title immediately becomes
  `file.md - Visual Studio Code`, and closing and clicking again works second and third time too.

  > Note: native programs such as IntelliJ IDEA are unaffected by that variable; when it is already running, a
  > new `idea64.exe` hands the file to the existing instance and exits (the window title becomes the file). That
  > is normal JetBrains single-instance behaviour, not a launch failure.

### Front-end rendering

- **A flex column with `maxHeight` squeezes the small rows.** Symptom: the 11px rows in the preview
  dialog clip mid-glyph and look like they are covered by the body. Cause: a height deficit is distributed
  over *every* child, so the rows shrink while the body keeps its height. Fix: `flex: 0 0 auto` plus an
  explicit `lineHeight` on every non-body row, and `flex: 1 1 auto; minHeight: 0` on the body. Measured in
  a 520×320 window: the meta / notice / footer rows stay 27 / 27 / 29 px, nothing clipped.
- **`requestAnimationFrame` is throttled to ~1 s** in a non-composited page (measured 594/1000/1000 ms).
  Symptom: chunked expansion appears frozen. Fix: chunk with `setTimeout(…, 0)`; rAF would make
  "Expand all" feel broken.
- **A roving index must count only rows that actually render.** Symptom: collapsing the first section
  leaves the card with no Tab-reachable row, and arrow keys land on the wrong row. Cause: indices were
  assigned over all sections while collapsed ones build no DOM. Fix: number only rendered, expanded rows.
- **The sort menu rendered raw i18n keys (found in 0.7.0 by the headless regression).** Symptom: menu items
  read `sort.lastUsed` / `sort.path`. Cause: `USED_KEYS` stores i18n keys; section titles resolved them with
  `labelOf()`, but the menu passed `key.label` through untranslated. Pure-function tests proved the table was
  right and could not see the missing `t()` at the render site. Fix: translate at the menu too, and pin "no
  bare keys" in `npm run check:ui`'s bilingual assertion.

### Caching, tests and other

- **Polling a live session used to replay the whole log.** Symptom: a CPU spike on every 8 s poll of a
  busy session. Cause: every streamed token changes the log's `size:mtime` fingerprint, so the
  exact-stamp cache never hit. Fix: a 15-second replay floor for silent polls (`force=1` and `timing=1`
  still replay fully). Measured on a 290 KB log: a real replay is 26–42 ms of `replay`, 51–67 ms wall
  clock — the ~1 s figure from profiling was 32 sessions replaying cold, not one poll.
- **A stale assertion hides a real behaviour change.** Symptom: a passing test that no longer describes
  the code. Cause: after the i18n pass, `categoryLabel("unknown")` returns the localized "Other" instead
  of echoing the raw category, and the old expectation still passed for the wrong reason. Fix: make the
  assertion state the new contract.
- **The dictionary must not be frozen at evaluation time.** Symptom: switching language leaves category
  and sort labels in Chinese. Cause: `CATEGORY_LABEL` and the sort-key tables are built when the factory
  is evaluated, before `apply()` installs the translator. Fix: store keys in those tables and resolve
  them through `t()` at render time.
- **Documentation was checked for parity, never against the code (fixed in 0.7.0).** Symptom: the
  "documentation-only" 0.6.1 still shipped a `SECURITY.md` describing the pre-DNS-rebinding "three lines /
  14 assertions" and a README claiming three CI Node legs. Cause: `readme-check` only compared the English and
  Chinese editions with each other; no assertion read the code or config. Fix: `tools/docs-consistency-check.mjs`
  derives assertion totals, i18n key count, CI matrix, defence count, version / os / theme count from single
  sources and compares them with the docs; edit a number in one place and `npm test` fails.

## Verified / not verified

**Current 0.9.2 release-candidate gate evidence (2026-12-18):** On Windows local (Node v24.22.1, DSH `0.3.0-rc.3`), `npm test` runs all twenty-two scripts and declares **437 checks**, of which **436 pass** and **1 native-POSIX check is explicitly skipped** by `route-platform-check` (which prints `ok - 11 route platform checks (10 executed, 1 skipped on this host)`); the skipped check is neither executed nor a pass. Current per-suite figures include client-core 120, report 10, docs-consistency 20, release-notes 49 and i18n 425 keys / 369 referenced. The Windows legs of GitHub Actions run `50218247700` (commit `a8b7bd0`) passed Node 22 and 24, including the required browser gate. On the same run, the Linux x64 (`ubuntu-latest`, x86_64), Linux arm64 (`ubuntu-24.04-arm`, aarch64) and macOS Apple Silicon (`macos-15`, arm64) jobs executed all 11 route-platform checks, including the native POSIX symlink + `..`, allowlist and `realpath` regressions (`ok - 11 route platform checks`), and all eight jobs passed. The Linux arm64 leg reported the explicit headless-UI skip because no Chrome/Edge was present; Linux x64 and macOS arm64 ran 23 headless UI checks. These jobs run plain Node and do not install a real DSH host, so installed-host macOS/Linux desktop/Finder/TCC, default APFS volume equivalence, SSH-tunnel end-to-end checks and old DSH 0.2.x hosts remain unverified.

Earlier measurements on this machine (Windows, DSH `0.3.0-rc.1`, 64 sessions on disk, 1 953 ledger rows):

- the ledger engine: 16 PTC scenarios (`write`/`edit` tools, in-program `fs.writeFileSync`, absolute-path
  literals, one-use-per-fs-call, concatenated directory prefixes, stat/readdir containers, failed-program
  rollback, `read_image` and IDE writers, confirmed-vs-presented, `working_directory` switching);
- the decoder: 13 encoding scenarios (BOM, UTF-8, per-line GB18030, truncated tail);
- host routes and the security matrix: 61 assertions (loopback `Host`, the rebinding matrix, the
  request-header missing/malformed matrix, same-origin 403, ledger allowlist checked before any `stat`,
  POST-only, 400/404/405, unknown route 404, and the facts `/api/config` is allowed to report);
- cache decisions: 20 assertions (exact stamp, TTL fallback, live replay floor, engine fingerprint);
- the operation-history route: 16 assertions against the real handler on a real HTTP server (session
  ownership, cross-session aggregation order, the per-use field allowlist, ETag 304, cold-process 404);
- client pure functions: 120 assertions (AND search, sorting, cross-session merge, missing-timestamp handling, cross-platform path and note identity helpers,
  formatting across years, highlight range merging, plurals, host locale snapshot, `dsh-resource://` addresses,
  inferred-only counting, freshness thresholds, favourites / notes normalisation);
- i18n: 425 keys with matching zh/en sets, references and placeholders;
- the UI, in a browser via `npm run harness` in both languages;
- the static report generator (it has its own suite now, on the real code path).

Not verified (the 0.9.2 release-candidate gate; see the itemised checklist in
[`docs/acceptance-0.9.2.md`](https://github.com/LuoShanHui/dsh-doc-ledger/blob/main/docs/acceptance-0.9.2.md)):

- real GUI slots and the aria tree of the actual window (the GUI answers 401 to automation, so the harness
  stands in; it uses the real `client.js` against a fake cordis context);
- a real Cordis installation (pnpm install + `cordis.patch.yml` insert);
- the desktop panel actually loading the new bundle after a renderer refresh. The desktop LINK itself is
  **verified** (page `dsh-app://app/`, host forwards `/doc-ledger/*` to the loopback port, the plugin allows
  that privileged origin exactly — see `docs/file-origin-sample.md`), and `Origin: null` stays rejected:
  a local `file://` page cannot reach loopback at all (three fetch shapes failed inside the browser
  stack), so allowing it would only widen the surface;
- Linux and macOS real-machine native integration (at 0.9.1 the launch and icon code was Windows-only; the 0.9.2 cross-platform work still lacks real-machine acceptance and does not claim native parity);
- very large ledgers (thousands of files in one session).
- **Replay cost, measured and accepted**: a 16.7 MB session costs 446–1 800 ms per replay, of which the
  plugin's own fold is 17 ms — the rest is the host's `readSession` decoding the log. Moving the fold to a
  `worker_threads` worker was implemented and then reverted: the event array is 54 MB of data (21 391
  events), its structured clone cost 451 ms per replay, so the worker made every replay ~25× slower.
  The lever that actually works is not replaying: exact `size:mtime` stamps for closed sessions and the
  live replay floor for working ones (see [Requests and caching](#requests-and-caching-performance)).

## How a PTC preset session is recorded

PTC (programmatic tool calling) sessions do not call `write`/`edit` as separate tool calls; they run a program
that calls `fs.writeFileSync` inside it. The engine therefore reads three channels:

1. tool calls with a `file_path` argument (`write`, `edit`, `read_image`, `mcp__*__read_file`, the IDE
   writers, …);
2. `tools.xxx({ file_path })` calls inside a PTC program, found in the program text;
3. absolute-path literals in the program text — but only when the path is actually *opened*: a literal
   handed to `stat`/`exists`/`readdir` is a container, and `"dir/" + name` is a directory prefix, so neither
   becomes a document.

All three run through the same first-touch creation rule, so a PTC session and a plain tool-calling session
produce the same ledger shape. One fs call produces exactly one use (the scanner used to record it twice),
and a program that throws has its rows rolled back by call id.

## How the current session is located

The panel receives the active session id directly as the standard `sessionId` prop; the snapshot selector is
only a fallback for older slot signatures. That is why the tab opens instantly on the right session without
any extra round trip.

## Files

```
index.js             host plugin: routes, snapshots and caches, registry enumeration, icon extraction
client.js            client plugin: the sidebar tab (assembled from src/client/*.js — do not edit by hand)
src/client/*.js      client sources, 24 fragments by responsibility; run npm run build:client after editing
lib/ledger.js        engine: events -> per-file ledger (pure functions, no dependencies)
lib/runtime-config.js config schema, defaults / clamping and package facts
lib/request-security.js loopback Host, Origin / Referer and host-protocol checks
lib/path-policy.js   local-path, query-param, extension and fingerprint pure functions
lib/origin-sample.js bounded desktop request-header evidence recorder
lib/ui.js            static report only: assembles a self-contained HTML file
lib/ui.css           static report only
lib/ui.client.js     static report only: list / sort / search in the browser
lib/preview-text.js  preview decoding: BOM / UTF-8 / per-line GB18030 fallback (pure functions, no dependencies)
lib/session-log.js   the ONE binding to the host's on-disk log layout (zstd frames, projcache meta, log walk);
                     shared by tools/report.mjs and the O11 parity assertion
tools/build-client.mjs      deterministic concatenation of src/client/*.js into client.js (--check verifies)
tools/pack-smoke.mjs        installs the real npm tarball in a disposable consumer and verifies runtime/report contents
tools/i18n-check.mjs        i18n integrity: key sets, references, placeholders, plural coverage
tools/i18n-extract.mjs      extracts remaining hard-coded Chinese strings into docs/i18n-strings.md
tools/report.mjs     static report generator (reuses the same engine)
tools/ledger-scan-check.mjs    engine regression: 22 assertions (PTC scenarios, file:// URI expansion, dialect-aware path identity, shell writes)
tools/preview-decode-check.mjs decoder regression: 13 encoding scenarios
tools/harness/                 UI verification: real client.js + fake ctx + synthetic ledger (npm run harness)
tools/route-check.mjs          host route and security regression: 61 assertions (incl. DNS rebinding + header matrix, the POST-only diagnostics sink and its body cap, the preview allowlist, UNC guard and paged preview)
tools/path-dialect-check.mjs    path dialect regression: 12 assertions (win32/darwin/linux parsing, local file://, identity, allowlist/cache isolation, DSH_HOME)
tools/route-platform-check.mjs   route platform contract regression: 11 assertions (10 executed + 1 native-POSIX skip on Windows) (runtime capabilities, desktopFiles fallback, origin/loopback and platform-gated HTTP shapes)
tools/file-uses-check.mjs      operation-history route: 16 assertions (session ownership, cross-session aggregation, field allowlist, ETag 304, cold-session 404, the preview-evidence boundary)
tools/cache-check.mjs          cache decisions, engine fingerprint, page-slice guard, the invalidation graph (O05), the rev/channelRev split and the network-path stat guard: 20 assertions
tools/perf-check.mjs           runtime performance invariants: stat TTL / LRU, snapshot TTL + data version, memo dependencies, concurrency and page clamps, session-list reuse, single-encode body cache, slimmed rows, bounded tab snapshots without payload cloning: 8 assertions
tools/verify.mjs                single serial verification gate (npm run verify); isolates DOC_LEDGER_UI_PORT 8897 / 8898 between check:ui and acceptance:auto
tools/release-gate.mjs         release-state gate: tag / npm / GitHub Release / npm README / repository READMEs; --self-test runs in npm test
tools/structure-check.mjs      structural budgets for line counts, useState and apply() length
tools/client-manifest.mjs    the client fragment manifest: the single source of truth for which files make up
                                client.js (build, i18n-check and the drift assertion all read it from here)
tools/js-tokenizer.mjs        a dependency-free JavaScript lexer: tells code from strings, template literals,
                                regex literals and comments — the basis of the minification equivalence proof
tools/client-minify.mjs       the client bundle minifier: comments and indentation only, never line joining
tools/roadmap-check.mjs       roadmap-layer gate: direction count, evidence anchors, three tiers, the "not doing"
                                section, current-state numbers and a non-empty task set (14 assertions)
tools/compat-check.mjs        DSH version-range gate: the declared range covers every supported release, the two
                                declarations agree, and no active document still states an old range (6 assertions)
tools/client-minify-check.mjs client-bundle minification proof: the shipped bundle and the fragment concatenation have
                                the same token stream, so minification changed comments and whitespace only (5 assertions)
tools/client-core-check.mjs    client pure functions: 120 assertions (search, sort, merge, timestamps, format, plurals, locale, sections, glyph URLs, filter state, inferred-only, freshness, bounded UI memory, dead-code guard, cross-platform client helpers)
tools/theme-check.mjs          theme factory: 15 assertions (two themes, dead-preset removal, key parity, distinct palettes, N1 / N3 / N4 and color-mix fallback)
tools/row-time-check.mjs       one timestamp per row and the size suffix: 6 assertions
tools/readme-check.mjs         bilingual README parity: sections, links, anchors, image files, language prefixes, npm `files`
tools/release-notes-check.mjs  release-note parity: English twin, structure, tag-pinned images
tools/registry-check.mjs       marketplace entry: icon path exists, bitmap icon for awesome-lint
tools/report-check.mjs         static report generation, explicit-path-dialect payloads, incremental zstd tail decoding, engines contract and O11 parity: 10 assertions
tools/acceptance-auto.mjs      release-gate layer A: runs the four gates and prints a tickable PASS table (npm run acceptance:auto)
tools/docs-consistency-check.mjs docs ↔ code consistency: totals, i18n keys, CI matrix, defences, version / os / themes from single sources
tools/harness/headless-check.mjs headless UI regression: 23 user-visible contracts (cold-boot late services, race, tab-remount, responsive and accessibility checks included; hard CI gate)
```

**Total gate assertions**: 437

`npm test` runs twenty-two check scripts in order (engine 22 + decoder 13 + routes/security 61 + path dialect 12 + route platform contract 11 + operation history 16 + cache 20 + perf 8 + client pure functions 120 + theme 15 + row time 6 + i18n 1 + README parity 11 + release notes 49 + registry 4 + report 10 + release-gate self-test 9 + structural budgets 4 + client-minify proof 5 + roadmap 14 + compatibility 6 + docs consistency 20 = **437 checks**, no external dependencies). CI is configured for **two Node versions (22 / 24)** with four jobs on real runner labels: `ubuntu-latest` (Linux x64), `windows-latest` (Windows x64), `ubuntu-24.04-arm` (Linux arm64) and `macos-15` (macOS Apple Silicon arm64). The i18n suite is one case covering 425 keys. CI also runs `npm run check:client` to prove that the committed `client.js` matches `src/client/*.js` byte for byte, and runs `npm run check:ui` with one retry: the Windows job requires a browser through `DOC_LEDGER_REQUIRE_UI=1`, while a POSIX job can report the harness's explicit skip when Chromium is unavailable. GitHub Actions run `50218247700` (commit `a8b7bd0`) passed all eight jobs; it runs plain Node suites without installing a DSH host, so installed-host acceptance remains pending.

`npm run verify` is the single local gate: it executes `npm run check` (the whole `node --check` syntax sweep) → `npm test` → `npm run check:client` → `npm run check:ui` → `npm run acceptance:auto` → `npm run check:docs` **strictly one after another**, stopping at the first failure. The order is mandatory because `check:ui` binds `127.0.0.1:8897` and `acceptance:auto` spawns its own headless run; a parallel invocation used to produce a false `EADDRINUSE` red. As a second defence the gate gives those two steps separate ports through `DOC_LEDGER_UI_PORT` (8897 / 8898), and `acceptance:auto` defaults its inner run to 8898 too. See `tools/verify.mjs`.

For UI changes, look at the panel in a browser with `npm run harness`: it serves the real `client.js` against
a fake cordis context and a synthetic ledger, and its fixture deliberately contains "a multi-word search that
must match only one file", "a deleted file" and "a subagent session". See `tools/harness/README.md`. Add
`?locale=en` (or `?locale=zh`) to check both languages.

The engine depends on no `@deepseek-ai/*` package; the host and client use only Node built-ins and `ctx`
services. The client bundle is hand-written — **the split into fragments is for readability and testability
only**: the host loads a single `factory` closure (`require` injects react and nothing else), so the sources
are concatenated in a fixed order into one `client.js` with no bundler. Every UI string goes through `t("key")`;
see `docs/i18n.md` for the dictionaries and how they are verified.
