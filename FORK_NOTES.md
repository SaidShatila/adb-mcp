# FORK NOTES (creator-mcp fork)

This is a fork of [`mikechambers/adb-mcp`](https://github.com/mikechambers/adb-mcp)
with modifications added for the sibling project
[`creator-mcp`](../creator-mcp). The work lives on the `creator-mcp-fork`
branch, published to the `fork` remote (SaidShatila/adb-mcp). The `origin`
remote is the upstream, mikechambers/adb-mcp, and is never pushed to.
`tools/` (local signing material) is excluded in `.git/info/exclude` and is
never committed.

## Why fork

`creator-mcp` needed a generic JS escape hatch for Premiere so it could ship
features without round-tripping each one through an upstream PR. The same
pattern that AE/Illustrator already have (`executeExtendScript`).

## Divergence summary

All upstream files are unchanged **except** the ones listed below (the diff
against upstream `04f6522`). Every changed spot carries the literal comment
`FORK ADDITION (creator-mcp)`, so searching for it finds them all. (Until
2026-12-09 three markers had other forms, `FORK FIX (creator-mcp 2026-05-12)`
in core.js, `FORK ADDITION (creator-mcp, v2)` in utils.js and
`FORK ADDITION (creator-mcp, 2026-05-07)` in index.js, the `Constants` require
had none, and this table listed only the `eval` action. Comments only; no code
changed.)

| File | Change | Commit |
|---|---|---|
| `uxp/pr/commands/index.js` | `eval` action: runs an arbitrary async JS string with `app` and `constants` (`premierepro.Constants`, a new `require` at the top) bound; registered in `commandHandlers`. | `4f127b1` |
| `uxp/pr/commands/index.js` | `fork_probe` action: returns a fixed payload (`fork_loaded: true`, `version: "creator-mcp-fork.v2-null-safe"`, `patch_date`) so a caller can tell the fork's JS is what the running plugin loaded; never touches Premiere state. | `297c371` |
| `uxp/pr/commands/index.js` | `requiresActiveProject` exempts `eval` and `fork_probe` from the "requires active project" check. | `4f127b1`, `297c371` |
| `uxp/pr/commands/index.js` | `getProjectInfo` is null-defensive: with no active project it returns `{name: null, path: null, id: null, items: [], active: false}` instead of throwing; the guid read and the item walk are wrapped in try/catch; the result gains an `active` field. main.js calls it after every command, so a throw here failed every wire call. | `297c371` |
| `uxp/pr/commands/index.js` | `getProjectContentInfo` returns `[]` when there is no active project. | `297c371` |
| `uxp/pr/commands/utils.js` | `getSequences` is null-defensive: the whole body is in try/catch and returns `[]` on any failure; each sequence's fields degrade to `null` (or `[]` for tracks) one by one, and a sequence that fails is skipped. Each entry no longer carries upstream's `timebase` field; `fps` is still computed from it. | `297c371` |
| `uxp/pr/commands/core.js` | `appendVideoFilter` calls `getTrack`; upstream had the typo `getTrackTrack`, so every call died with "getTrackTrack is not defined". | `4616ca5` |
| `adb-proxy-socket/proxy.js` | Accepts connections from this computer only: a `connection` handler closes any socket whose remote address is not loopback (`127.x`, `::1`, `::ffff:127.x`) before it is read, and logs it. It still listens where upstream does (every interface, both loopback families), so clients that resolve `localhost` to `::1` keep working. | 2026-12-09 |
| `FORK_NOTES.md` | This file. | `4f127b1` |

## Reload after pulling these changes

UXP plugins do **not** auto-reload on file change. After installing or
pulling, in Premiere:

1. **Window → UXP Plugins → Manage Plugins**
2. Find "Premiere MCP Agent" → "Reload"

Or close + reopen the panel.

## Pulling upstream

```
cd C:\Users\user\Desktop\Streaming\adb-mcp
git checkout creator-mcp-fork
git fetch origin
git merge origin/main
# Resolve any conflicts in uxp/pr/commands/{index,utils,core}.js and
# adb-proxy-socket/proxy.js: search for
# "FORK ADDITION (creator-mcp)" and keep every row of the table above.
```

Push the result to `fork` only (`git push fork creator-mcp-fork`), never to
`origin`.

## Safety / threat model

The `eval` action runs arbitrary JavaScript inside Premiere with full access
to the `premierepro` UXP module — i.e. the script can do **anything a user
sitting at the keyboard could do**: modify the project, render, save, delete
items, exfiltrate file contents to a URL via fetch (UXP allows network
calls).

This is **the same risk model** the AE / Illustrator `executeExtendScript`
escape hatch already has — open access to anyone who can reach the proxy
on `localhost:3001`.

**Mitigations already in place:**
- Local connections only (2026-12-09): `server.listen(PORT)` gets no host, so Node listens on every interface (the LAN,
  Tailscale), and Windows Firewall allows Node.js in on public networks too. The fork's `connection` handler in
  `adb-proxy-socket/proxy.js` closes every connection that does not come from this computer before reading it, and logs
  "Refused a connection from ...". Checked by starting the proxy and connecting over `127.0.0.1` and `::1` (answered) and
  through the machine's own network address (refused). To reach the proxy from another device on purpose, that handler
  is what would change; don't.
- No network-side auth; trust = "you're already running code on this machine."

**Do not** expose `:3001` over a public interface. Do not run the proxy on a
shared / multi-user machine.

## Possible upstream contribution

Mike Chambers may not accept a raw `eval` action upstream for safety reasons.
A reasonable alternative is per-feature wire actions (`transcribeSequence`,
`applyLumetri`, etc.), which is the path documented in
`creator-mcp/docs/closed/plan_adobe_gaps.md` for graduating eval-backed features
into proper upstream actions once they stabilize. The `getTrackTrack` typo fix
in core.js is a plain upstream bug fix and could go upstream as it is.
