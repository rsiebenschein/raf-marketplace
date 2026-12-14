# raf-marketplace

A Claude plugin marketplace: `.claude-plugin/marketplace.json` lists every plugin under `plugins/<name>/`. Users add it once (`/plugin marketplace add <owner>/raf-marketplace`, or claude.ai → Customize → Plugins in Desktop/Cowork) and install plugins from it.

## Plugins

| Plugin | Status | Start here |
|--------|--------|------------|
| `cf-website-creator` (Raf's Cloudflare Website Creator) | M0 (scaffold), M1 (config & site detection), M2 (setup doctor + setup skill), M3 (starter template + `create_site`), M4 (editing tools + history), M5 (direct deploy), M6 (git deploy, not verified live: D68) and M7 (backups + packaging) done; M8: 10 themes done, Mac dry run done with fixes (history identity, site language; v0.10.0), Windows pilot still to run (`docs/15-windows-pilot.md`) | `plugins/cf-website-creator/CLAUDE.md` |

## Conventions for every plugin

- Layout: `plugins/<name>/.claude-plugin/plugin.json` + components at the plugin root (`skills/`, `commands/`, `agents/`, `hooks/`, MCP config). Never put components inside `.claude-plugin/`.
- The entry `name` in `marketplace.json` must equal the `name` in the plugin's `plugin.json`. `source` is a `./plugins/<name>` path from the repo root, never with `..`.
- A plugin's files must stay inside its own folder (paths escaping the plugin root don't load).
- Plugins install by cloning, so there's no build step: commit built output (e.g. `dist/`) that the plugin runs.
- Bump `version` in `plugin.json` on every release; users get updates from that.
- Before committing: `claude plugin validate .` (marketplace) and `claude plugin validate ./plugins/<name>` (each changed plugin). Test the install from a local path: `/plugin marketplace add ./`.
- No secrets in this repo. Plugins read credentials from the user's machine (per-plugin config folders or `userConfig` with `sensitive: true`).
- Follow the developer's global coding rules (short, specifically named functions, granular error types, no unused imports).

## Committing

- Claude commits directly when work is done and `npm run check` plus `claude plugin validate` pass. Don't hand the user a commit command or ask first.
- No `Co-Authored-By` trailer in commit messages or PR descriptions.
- Pushing still needs the user's go-ahead.

## Adding a plugin

1. `mkdir -p plugins/<name>/.claude-plugin` and write `plugin.json` (name, displayName, version, description, author).
2. Add an entry to `.claude-plugin/marketplace.json`.
3. Give the plugin its own `CLAUDE.md` and `docs/` if it's non-trivial.
4. Add a row to the table above and to `README.md`.
