# cf-website-creator: Raf's Cloudflare Website Creator

A generic Claude plugin (MCP server + skills + Astro starter template) that lets anyone, including non-technical people, create and maintain a static website by talking to Claude. Works in Claude Code and Claude Desktop (Code tab, Cowork), on Windows and macOS. Hosting: Cloudflare Workers static assets. Pilot user: a non-technical site owner on Windows using Desktop Cowork.

## Read before working

- `docs/11-mcp-build-plan.md`: layout, milestones M0–M8, definition of done, open gaps G1–G12. **Start here**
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
- Everything that touches the machine (config home, home folder, git/ssh binaries, clock, plugin root, platform, Node version, `fetch` + service endpoints, process launcher, npm command, the Node that runs the site's wrangler, the pause between health checks) comes in through `ServerDependencies` (`src/serverDependencies.ts`). Tests pass temp folders via `test/helpers/` and never touch `~/.cf-website-creator`.
- Errors: extend `SiteError` (`src/errors/siteError.ts`) with a plain-language `ownerMessage` and a `technicalDetail` for logs. Tool adapters in `src/tools/` wrap bodies in `runToolBody`, which turns `SiteError`s into error results and lets anything else propagate. Secrets from `.env` are `Secret` objects that print as `[hidden]`.
- Setup (M2): checks live in `src/setup/` (one module per area; `checkSetup.ts` orchestrates, `setupWizard.ts` dispatches steps), tools in `src/tools/setupTools.ts`. Network goes through the injected `fetch` and `endpoints`; editors start through `launchProcess`. Tests mock fetch (`test/helpers/fakeFetch.ts`, `setupFixtures.ts`), build full sites with `test/helpers/setupSite.ts`, and run real `git ls-remote` against local bare repos. Real Cloudflare calls only in `*.live.test.ts` files with `RUN_CF_TESTS=1`.
- Starter template (M3): `templates/astro-starter/` is a complete Astro 7 + Tailwind 4 site (pinned versions + committed lockfile). Its `src/data/themes.json` is also the theme library. Data-driven menu (`src/data/navigation.json`), Markdown pages with front-matter blocks (`src/lib/pageSchema.ts`, allow-list), build-time guards (menu, missing pages, raw HTML) and the draft-only theme picker (hostname-based, `BaseLayout.astro`). Change the template → bump `cfWebsiteCreator.templateVersion` and `STARTER_TEMPLATE_VERSION` (a test keeps them equal) and regenerate `package-lock.json` with `npm install --package-lock-only`.
- Site creation (M3): `src/site/` (menu rules, slugs, presets, site plan, placeholder pages, themes, `_redirects`, JSONC/wrangler edits), `src/interview/` (`start_site_interview`), `src/create/` (`create_site`: validate everything, write, undo on failure, register, `.env`, `check_setup`), `src/prompts/` (`new-site`). Tests: `test/helpers/createSiteFixtures.ts`; npm is faked by `test/helpers/fakeNpm.mjs`. `RUN_BUILD_TESTS=1` runs the real `npm ci` + `astro build` of a created site (`test/create/siteBuild.integration.test.ts`; CI runs it on macOS + Windows).
- Skills: `skills/website-creator/SKILL.md` (main, small) and `skills/website-setup/` (router + `guides/*.md`, also served by `get_setup_guide`). Guides end with `## Verify` and a re-run of `check_setup`, and carry a date stamp; a test enforces both.
- Lint enforces the rules it can: functions at most 20 lines (`src/`), no `console.log` (stdout is the MCP channel; log with `console.error`), no `exec`/`execSync`.
- CI: `.github/workflows/ci.yml` at the repo root, macOS + Windows × Node 22/24, a real starter-template build on macOS + Windows, plus `claude plugin validate`.
- Deploy (M5): `src/build/` (`build_site`: `npm run <script>` only, plain-language build errors, image audit) and `src/deploy/` (D57–D63): `DeployStrategy` (`deployStrategy.ts`) with `DirectDeployStrategy`; `siteDeploy.ts` does what both modes share (snapshot, confirm, file sync after rollback, health checks with `dependencies.wait`). The site's own wrangler runs with `dependencies.nodeExecutable` for `versions upload` only (plus the first-upload placeholder), the REST API for the rest (`workersApi.ts`). Tests: `test/helpers/deploySite.ts` (fake wrangler copied into the site's node_modules + stateful `FakeCloudflare`); `RUN_CF_TESTS=1` runs the live cycle on the throwaway Worker `cfwc-live-test` (`test/deploy/directDeploy.live.test.ts`).
- Git deploy (M6, D65–D67): `GitDeployStrategy` (`src/deploy/gitDeploy.ts`) pushes the draft branch and waits for Workers Builds (`buildsApi.ts`, `buildWait.ts`), publish fast-forwards `main` (`githubBranches.ts`); list and rollback share `cloudflareLive.ts` with direct mode. Setup: `src/setup/workersBuildsCheck.ts` (`cloudflare.builds`), wizard steps in `wizardDeploySteps.ts`. Tests: `createDeploySite(temp, { mode: 'git' })` adds `FakeWorkersBuilds`, which builds what the local bare repo's branches move to; the live test needs `cf-git-smoke.env`.
- Backups (M7, D69): `src/backup/` (`siteSnapshots.ts` orchestrates; `git archive` zips in `BACKUP_DIR/snapshots/`, named by `snapshotNames.ts`, retention in `snapshotFolder.ts`). `saveSiteChange` makes the daily copy, `siteDeploy.ts` the published one, `backup_now`/`list_backups` in `src/tools/siteBackupTools.ts`. Tests: `test/backup/`, `test/backup.contract.test.ts` (zip entries read by `test/helpers/zipEntries.ts`).
- Packaging (M7, D70): the plugin is the only package; install per surface in `docs/14-install.md`. Git mode is built but not verified live (D68): steer owners to direct mode.
- Themes (M8, D72): 10 looks in the template's `src/data/themes.json`, each with its own header/hero/footer mix and a "Good for …" description Claude matches to the owner's mood. `test/site/starterTemplate.test.ts` enforces WCAG AA contrast (`test/helpers/colorContrast.ts`), all 13 tokens and the heading weight in the fonts. Adding or changing a theme is a template change (bump the template version).
- Windows pilot (M8, D73): `docs/15-windows-pilot.md` is the checklist. Unified Claude runs tasks in the cloud; whether the plugin's server is reachable there is the pilot's first test, with the Desktop Code tab as the alternative. Mac dry run done 2026-12-14 in Claude Code (D76, D77); the marketplace repository is public (D76).
- History identity (D74): `create_site` and wizard step `git-identity` set the site repository's own `user.name`/`user.email` (owner's choice, else site name + `website@<site id>.invalid`); never the computer's global git settings, and `check_setup` reads the local ones only.
- Languages (D75): Claude replies in the owner's language (skills). The website's language is `create_site`'s `language` (BCP 47) in `src/data/site.json`; `src/site/siteLanguage.ts`, German starter text in `src/site/starterTextGerman.ts` and German preset menus in `presets.ts`, the template's own words in `templates/astro-starter/src/lib/uiText.ts` (en + de, a test keeps them complete).
- Editing (M4): `src/sandbox/` (path checks, text/binary file IO), `src/history/siteChange.ts` (every change: snapshot → GitHub sync → apply/undo → CHANGELOG → summary → commit → push, D54), `src/history/versions.ts`, `src/site/` page/menu/theme operations, `src/media/` (add_image, sharp from the site's node_modules, D53). Tests: `test/helpers/editingSite.ts` (created site + local bare "GitHub").

## Non-negotiables

- Secrets only in the per-site `.env` at `~/.cf-website-creator/sites/<id>.env` (Windows: `%USERPROFILE%\.cf-website-creator\sites\`). Never in the site folder, backups, logs, tool output, or chat.
- Every change is snapshotted first, history is never deleted, and nothing goes live unless it was uploaded as a draft from the exact same files.
- File tools can't escape the site root.
- Cross-platform: spawn processes with argument arrays, never shell strings; no POSIX-only paths.
- Messages to the site owner are plain language; technical detail goes to logs.
- Setup help lives in the `website-setup` skill's guides, loaded only when a check fails (13). Every UI walkthrough names each click, verified against the vendor's current docs.
