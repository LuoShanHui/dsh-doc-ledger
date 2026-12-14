# dsh-doc-ledger 0.9.0 · release candidate (not published yet)

> Release status: not published yet (2026-12-14). Tag / npm / GitHub Release have not run.

## What changed

### Compatibility: an upgrade no longer refuses on a version number

- `engines.dsh` drops its upper bound (`>=0.2.0-rc.1`): no future DSH release can remove the package wholesale.
- New host adapter `lib/host-compat.js` probes `webServer` / `sessionQuery` / `effect` one by one and names the
  missing call in `/api/config` (`host.surfaces`) and in the panel banner.
- If a host starts validating route fields, registration retries without `auth` and records the reason instead of
  failing to start.

### Security: route admission goes back to host authentication

- The "accept any cookie whose name looks like a host credential" policy is gone; routes declare `required`.
- Forged cookies, cross-site requests, foreign Origins and rebinding Hosts answer 401 / 403 on a real host.

### Client: a missing capability degrades instead of blocking the mount

- `exports.inject` went from four hard dependencies to an empty array; each capability arrives through `ctx.inject`,
  so a missing service costs that one feature and is named in the client diagnostics log.
- `CLIENT_SURFACES` is one table for optional and required host client services; the banner and the accessors read it.

### Engineering

- New gates: `tools/compat-check.mjs` (version range, runtime probe, client mount behaviour) and
  `tools/roadmap-check.mjs`.
- `route-check` admission assertions rewritten: never blanket `anonymous`, always declare the policy explicitly.

Install target: `dsh-doc-ledger@0.9.0` / `#v0.9.0`.
