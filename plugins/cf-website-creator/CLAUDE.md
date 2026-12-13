# cf-website-creator: Raf's Cloudflare Website Creator

A generic Claude plugin (MCP server + skills + Astro starter template) that lets anyone, including non-technical people, create and maintain a static website by talking to Claude. Works in Claude Code and Claude Desktop (Code tab, Cowork), on Windows and macOS. Hosting: Cloudflare Workers static assets. Pilot user: a non-technical site owner on Windows using Desktop Cowork.

## Read before working

- `docs/11-mcp-build-plan.md`: layout, milestones M0–M8, definition of done, open gaps G1–G11. **Start here**
- `docs/06-decisions.md`: decisions and open questions
- Design: `docs/03` (tools, deploy modes, publish vs rollback), `docs/08` (navigation, themes), `docs/09` (site detection, setup doctor, interview), `docs/12` (images), `docs/13` (setup skills/guides)
- `docs/10`: Cloudflare test account. The developer's test credentials are in `~/.cf-website-creator/sites/cf-smoke.env` (subdomain `raf-test`, Worker `cf-smoke`). Load them without printing; never echo, log or paste them

## Development

All commands run in `server/` (Node ≥ 22):

| Command | What |
|---------|------|
| `npm ci` | Install dev dependencies |
| `npm run check` | Typecheck, lint, bundle, test: run before every commit |
| `npm run bundle` | Rebuild `../dist/server.mjs` (committed; CI fails if it differs from the source) |

- MCP SDK v2 (`@modelcontextprotocol/server`, `serveStdio`). `src/server.ts` only registers tools/prompts/resources; `src/main.ts` is the stdio entry point.
- The server version comes from `.claude-plugin/plugin.json` (esbuild/vitest `define`). Bump it there only.
- Everything that touches the machine (config home, home folder, git/ssh binaries, clock, plugin root, platform, Node version, `fetch` + service endpoints, process launcher) comes in through `ServerDependencies` (`src/serverDependencies.ts`). Tests pass temp folders via `test/helpers/` and never touch `~/.cf-website-creator`.
- Errors: extend `SiteError` (`src/errors/siteError.ts`) with a plain-language `ownerMessage` and a `technicalDetail` for logs. Tool adapters in `src/tools/` wrap bodies in `runToolBody`, which turns `SiteError`s into error results and lets anything else propagate. Secrets from `.env` are `Secret` objects that print as `[hidden]`.
- Setup (M2): checks live in `src/setup/` (one module per area; `checkSetup.ts` orchestrates, `setupWizard.ts` dispatches steps), tools in `src/tools/setupTools.ts`. Network goes through the injected `fetch` and `endpoints`; editors start through `launchProcess`. Tests mock fetch (`test/helpers/fakeFetch.ts`, `setupFixtures.ts`), build full sites with `test/helpers/setupSite.ts`, and run real `git ls-remote` against local bare repos. Real Cloudflare calls only in `test/setup/cloudflare.live.test.ts` with `RUN_CF_TESTS=1`.
- Skills: `skills/website-creator/SKILL.md` (main, small) and `skills/website-setup/` (router + `guides/*.md`, also served by `get_setup_guide`). Guides end with `## Verify` and a re-run of `check_setup`, and carry a date stamp; a test enforces both.
- Lint enforces the rules it can: functions at most 20 lines (`src/`), no `console.log` (stdout is the MCP channel; log with `console.error`), no `exec`/`execSync`.
- CI: `.github/workflows/ci.yml` at the repo root, macOS + Windows × Node 22/24, plus `claude plugin validate`.

## Non-negotiables

- Secrets only in the per-site `.env` at `~/.cf-website-creator/sites/<id>.env` (Windows: `%USERPROFILE%\.cf-website-creator\sites\`). Never in the site folder, backups, logs, tool output, or chat.
- Every change is snapshotted first, history is never deleted, and nothing goes live unless it was uploaded as a draft from the exact same files.
- File tools can't escape the site root.
- Cross-platform: spawn processes with argument arrays, never shell strings; no POSIX-only paths.
- Messages to the site owner are plain language; technical detail goes to logs.
- Setup help lives in the `website-setup` skill's guides, loaded only when a check fails (13). Every UI walkthrough names each click, verified against the vendor's current docs.
