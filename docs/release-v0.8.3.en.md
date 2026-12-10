# dsh-doc-ledger 0.8.3 · Unreleased Candidate

> Release status: unreleased. Nothing below is committed, tagged, pushed or published until the user approves it.

## Main Changes

### Reliability

- Client requests now use latest-wins fencing, so refreshes and polls cannot overwrite each other.
- Standard zstd session logs replay from a committed byte offset; a torn tail falls back to a full rebuild.
- Literal shell redirections and common PowerShell writers enter the program-text write channel.

### Engineering And UI

- Backend configuration, security, path policy and origin sampling were split into modules with structural budgets.
- Headless UI coverage now exercises 520 / 720 / 1280 viewports, narrow dialogs, reduced motion and forced colors.
- Release checks cover tag, npm, GitHub Release, npm README and repository READMEs.
- Leaving and re-entering the tab restores search, filters, expansions, active row and scroll before a silent refresh.

Install target: `dsh-doc-ledger@0.8.3` / `#v0.8.3`.
