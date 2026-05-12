# FORK NOTES (creator-mcp local fork)

This is a working clone of [`mikechambers/adb-mcp`](https://github.com/mikechambers/adb-mcp)
with **local-only** modifications added by the sibling project
[`creator-mcp`](../creator-mcp). The upstream `origin` remote still points at
mikechambers/adb-mcp.

## Why fork

`creator-mcp` needed a generic JS escape hatch for Premiere so it could ship
features without round-tripping each one through an upstream PR. The same
pattern that AE/Illustrator already have (`executeExtendScript`).

## Divergence summary

All upstream files are unchanged **except** the ones listed below. To track
divergence, search the modified files for the literal comment string
`FORK ADDITION (creator-mcp)`.

| File | Change | Marker |
|---|---|---|
| `uxp/pr/commands/index.js` | Added `eval` action that runs an arbitrary async JS string with `app` + `constants` bound. Also exempted `eval` from the "requires active project" check. | `FORK ADDITION (creator-mcp)` |

## Reload after pulling these changes

UXP plugins do **not** auto-reload on file change. After installing or
pulling, in Premiere:

1. **Window → UXP Plugins → Manage Plugins**
2. Find "Premiere MCP Agent" → "Reload"

Or close + reopen the panel.

## Pulling upstream

```
cd C:\Users\user\Desktop\Streaming\adb-mcp
git fetch origin
git merge origin/main
# Resolve any conflicts in index.js — the FORK ADDITION markers make this
# easy to find. Re-add the eval action + the eval entry in commandHandlers +
# the eval entry in requiresActiveProject's exempt list.
```

Consider pinning your work to a branch if you don't want to keep resolving:

```
git checkout -b creator-mcp-fork
```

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
- Proxy binds to `127.0.0.1` by default (see `adb-proxy-socket/proxy.js`).
- No network-side auth; trust = "you're already running code on this machine."

**Do not** expose `:3001` over a public interface. Do not run the proxy on a
shared / multi-user machine.

## Possible upstream contribution

Mike Chambers may not accept a raw `eval` action upstream for safety reasons.
A reasonable alternative is per-feature wire actions (`transcribeSequence`,
`applyLumetri`, etc.), which is the path documented in
`creator-mcp/docs/plan_adobe_gaps.md` for graduating eval-backed features
into proper upstream actions once they stabilize.
