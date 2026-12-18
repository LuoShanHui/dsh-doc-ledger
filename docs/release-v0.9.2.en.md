# dsh-doc-ledger 0.9.2 · released

> Release status: released (2026-12-18). The `v0.9.2` tag and npm `dsh-doc-ledger@0.9.2` (`latest = 0.9.2`) are published, and GitHub Release `v0.9.2` was created; this is the first stable release with cross-platform support. `0.9.3` is the follow-up documentation-only patch (fixing the README / CHANGELOG inside this package that still said unreleased); its functional code is identical to 0.9.2.

## What changed

### Cross-platform support: Windows + macOS Apple Silicon + Linux Web/CLI

- Windows x64 Desktop is retained; macOS Apple Silicon Desktop and Linux x64/arm64 through Web/CLI are added. `package.json` declares `win32` / `darwin` / `linux` in both `os` and `dsh.bundle.platforms`.
- Unknown platforms fail fast; macOS Intel, Windows ARM64, a Linux desktop GUI and HarmonyOS are outside the formally supported list.
- Linux serves only local loopback or a user-created SSH tunnel that terminates on loopback; no `trusted-host` setting, environment variable, CLI switch or remote-browser allowlist is added.

### POSIX capability delegation and degradation

- `desktopFiles` is an optional host service: when present and usable it delegates open, reveal, open-with and host application icons; when missing or unusable native actions degrade to read-only `backend: none` without inventing native capabilities.
- macOS/Linux have no `choose` application dialog (`501 UNSUPPORTED_CAPABILITY`); POSIX `/icon` and `/fileicon` always answer `204 no-store` without reading files or invoking PowerShell.
- Menus, icons and preview actions are gated by `runtime` / `capabilities` / `desktop` from `/api/config`; application icons use host PNG images or Tier C drawing/hiding. The legacy Win32 registry / explorer / Shell fallback runs only on `win32`.

### Path identity, data and runtime

- New `lib/path-dialect.js` with `win32` / `darwin` / `linux` dialects; POSIX supports strict local `file://` and cwd-relative paths with lexical `..` normalization, allowlist checks and realpath authorization.
- POSIX authorization resolves with kernel semantics through `fs.realpathSync.native` (JS `fs.realpathSync` folds `..` after a symlink lexically before resolving, which differs from what the kernel opens, so it is not used for authorization); symlinks cannot escape the allowlist.
- macOS uses case folding plus Unicode normalization for the default case-insensitive APFS (case-sensitive volumes are outside the target); Linux is case-sensitive; Windows keeps its existing case-insensitive identity.
- New `lib/desktop-files.js` and `lib/dsh-home.js`; non-empty `DSH_HOME` drives plugin state and standalone report input; exists and ledger caches use schema v6 isolated by dialect/identity version, while existing user data stays readable.

### Client, build and docs

- `src/client/` and the rebuilt `client.js` gate actions by runtime capabilities; new cross-platform i18n strings bring the dictionary to 425 keys.
- New `tools/path-dialect-check.mjs` and `tools/route-platform-check.mjs`; report, cache, client, compatibility, docs-consistency and structural budget gates are updated together.
- Both README editions, SECURITY, CHANGELOG, compatibility notes, the cross-platform contract, roadmap, marketplace candidates and acceptance records state the 0.9.2 release status (the released terminal state was completed by the 0.9.3 documentation patch).

### Gates and local verification

- The compatibility baseline `MUST_SUPPORT` / `VERIFIED_AGAINST` moves to `0.3.0-rc.3`; `compat-check` 6 checks, `path-dialect-check` 12 checks, `route-platform-check` 11 checks (on local Windows: 10 executed + 1 native POSIX skipped).
- GitHub Actions run `50218247700` (commit `a8b7bd0`) passed all 8 jobs across four runners x Node 22/24; the Linux x64/arm64 and macOS arm64 runners executed the native POSIX symlink + `..` / allowlist / realpath regressions. CI runs plain Node and does not install or run a real DSH host.
- On local Windows (Node v24.22.1, DSH Desktop `0.3.0-rc.3`) the modified 0.9.2 build was installed and exercised: the Doc ledger panel opened, current-session (10 rows) and all-sessions (110 sessions) scopes, refresh and switching all worked; the client log reported `data: all ok sessions=110 partial=false` and the disk cache reported `version=6`, `dialect=win32`, `identityVersion=1`.
- Independent read-only review: the second t7 review passed (R1-R9 all closed); the `posix-delta-reviewer` delta review of the native realpath fix passed.

### Known boundaries and what remains unverified

- Installed-host acceptance on real macOS Apple Silicon / Linux hosts, Finder / host application enumeration / TCC, default APFS volume equivalence, SSH-tunnel end-to-end checks and old DSH 0.2.x hosts are not done; plain-Node CI green is not installed-host acceptance.
- Case-sensitive APFS is outside the target; the absence of a `choose` dialog and of real extension-based file icons are accepted gaps.

Install target: `dsh-doc-ledger@0.9.2` / `#v0.9.2` (published; the latest patch is `0.9.3` / `#v0.9.3`).
