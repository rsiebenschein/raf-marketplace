# 11 — MCP Build Plan (handoff for the implementation session)

Read 03, 07, 08 and 09 first. This doc is the order of work and the definition of done.

## Repository layout: a plugin marketplace

This repo is a **Claude plugin marketplace** that can hold this plugin and future ones. Users add it once by its GitHub URL and install plugins from it (see "Distribution & surfaces" below).

```
raf-marketplace/                    (private GitHub repo)
├── .claude-plugin/
│   └── marketplace.json            marketplace name, owner, plugins[] (source: ./plugins/...)
├── CLAUDE.md                       marketplace-wide conventions
├── README.md                       install instructions
└── plugins/
    └── cf-website-creator/         working slug; display name "Raf's Cloudflare Website Creator"
        ├── .claude-plugin/plugin.json   name, version, description, mcpServers, userConfig
        ├── CLAUDE.md                plugin rules + where to start
        ├── docs/                    these design docs
        ├── skills/
        │   ├── website-creator/SKILL.md      main workflow (small)
        │   └── website-setup/                loaded only when something is missing (13)
        │       ├── SKILL.md                  router: check id + OS → guide
        │       └── guides/*.md               node, git, GitHub HTTPS/SSH, .env, Cloudflare, backups
        ├── commands/               optional slash commands: new-site, publish, status
        ├── server/                 MCP server source (TypeScript)
        │   ├── src/
        │   │   ├── server.ts       tool/prompt/resource registration only
        │   │   ├── config/         env loading, site registry, site detection
        │   │   ├── sandbox/        path validation (inside site root, no symlinks, deny-list)
        │   │   ├── history/        git CLI wrapper (arg arrays), snapshots, push, changelog
        │   │   ├── site/           navigation model + schema, pages, themes, redirects, summary
        │   │   ├── media/          sharp pipeline (12)
        │   │   ├── build/          astro build runner, error → plain language
        │   │   ├── deploy/         DeployStrategy; direct.ts (REST + wrangler upload); git.ts
        │   │   ├── backup/         zip snapshots to BACKUP_DIR, retention
        │   │   ├── setup/          check_setup checks, setup_wizard, opens editor per OS
        │   │   └── tools/          thin adapters, one file per tool group
        │   └── test/
        ├── dist/                   **committed** bundled server (esbuild): installs have no build step
        ├── templates/astro-starter/
        └── .env.example
```

## Distribution & surfaces (checked against Claude docs, 2026-12-13)

| Surface | Install | MCP server runs? | Skill runs? |
|---------|---------|------------------|-------------|
| Claude Code CLI (Mac/Win) | `/plugin marketplace add <owner>/<repo>` → `/plugin install cf-website-creator@<marketplace>` | ✅ | ✅ |
| Claude Desktop, **Code** tab | **+** → Add plugins / Browse plugins (same marketplace) | ✅ | ✅ |
| Claude Desktop, **Cowork** (local session) | claude.ai → Customize → Plugins → add marketplace by GitHub URL; syncs to the account | ✅ (a "bundled local connector" runs in Cowork sessions on your computer) | ✅ |
| claude.ai **chat** (web/desktop/mobile) | Same account sync | ❌ local MCP servers don't run in chat | ✅ skills only |

**The owner's surface: Claude Desktop → Cowork** (friendliest), with the Code tab as fallback. Both need a folder: the site folder.

Packaging notes:
- `mcpServers` in `plugin.json`: `node ${CLAUDE_PLUGIN_ROOT}/dist/server.mjs` (ESM bundle; `.mjs` so it runs as ESM wherever the plugin is cloned). **Node ≥ 22 must be installed** on the machine (the setup doctor checks).
- Plugins install by cloning the repo, so no build step runs: commit the bundled `dist/`. Alternatively `mcpServers` can point at an `.mcpb` bundle URL (GitHub Releases).
- Native dependencies (`sharp`) can't be bundled into one JS file. Options: sharp's WASM build, or the server installs it on first use into a per-user data folder. Decide in M7 (G10).
- `userConfig` with `sensitive: true` stores secrets in Claude Code's credential store. It could replace the `.env` token for Claude Code; keep `.env` as the cross-surface default until Cowork support is confirmed (G11).
- Validate with `claude plugin validate`; test the install from a local path (`/plugin marketplace add ./`) before pushing.
- A public listing with "Cloudflare" in the name should read as *for* Cloudflare, not *by* Cloudflare (e.g. "Raf's Website Creator for Cloudflare"). Fine for private use as is.

## Engineering rules (from the developer's global CLAUDE.md)

- Functions ~10–20 lines with specific names; split anything longer.
- No unused imports.
- **Granular errors**: typed error classes (`SiteNotFoundError`, `PathOutsideSiteError`, `BuildFailedError`, `CloudflareAuthError`, `DeployConflictError`, …). No catch-all `catch (e)` that swallows. Each maps to a plain-language message for the owner plus a technical detail for the developer.
- Cross-platform: `path`, `os.homedir()`, no shell-specific syntax. Spawn processes with argument arrays, never shell strings. Test on Windows in CI.

## Milestones

| # | Milestone | Done when |
|---|-----------|-----------|
| M0 ✅ 2026-12-13 (GitHub repo + first CI run pending) | Repo + tooling | Marketplace skeleton (`marketplace.json`, plugin folder, `plugin.json`), private GitHub repo, TypeScript, lint, vitest, esbuild bundle to `dist/`, CI on macOS + Windows runners. `claude plugin validate` passes and the plugin installs from a local path |
| M1 ✅ 2026-12-13 (v0.2.0; manual check in Claude Code pending) | Config & site detection | Registry, per-site `.env`, `detect_site` for all four folder states (09 §2), `git init` for new folders, `site-summary.md` generator. Unit tests for every state |
| M2 ✅ 2026-12-13 (v0.3.0; manual check in Claude Code pending) | Setup doctor + setup skill | `website-setup` skill with bootstrap + per-OS guides (13); `check_setup` returns a guide id per failing check; `get_setup_guide`. `setup_wizard` for direct mode: git + Node detection with per-OS install guidance, opens `.env` in the OS editor, verifies the Cloudflare token/account/subdomain and the GitHub token/repo/push. Never echoes secrets |
| M3 ✅ 2026-12-13 (v0.4.0; manual check in Claude Code pending) | Starter template + `create_site` | `astro-starter` with data-driven nav (depth 2), Markdown pages, block components, 2–3 themes, draft-only theme switcher, `_redirects`. Interview prompt + `create_site` produce a buildable site |
| M4 ✅ 2026-12-13 (v0.5.0; manual check in Claude Code pending) | Editing tools + history | Sandboxed file tools, nav/page tools (08), `add_image` (12), git snapshots + push to GitHub, `list_versions` / `restore_version`, CHANGELOG |
| M5 ✅ 2026-12-13 (v0.6.0; manual check done 2026-12-13, fixes in D64) | Direct deploy | `build_site`, `upload_draft` (versions upload → Version URL), `publish` (versions deploy of that exact version), `rollback_live`, `list_live_versions` |
| M6 ✅ 2026-12-13 (v0.7.0; built and contract-tested, not verified live: the Cloudflare dashboard wouldn't connect the repository, D68) | Git deploy | `GitDeployStrategy`: push `draft`, poll Preview URL / build status, publish = fast-forward `main`. Wizard steps for GitHub + Workers Builds. Pull before edit; refuse on divergence with a clear message |
| M7 ✅ 2026-12-13 (v0.8.0; D69, D70; manual check 2026-12-14 with a local folder, D71) | Backups + packaging | Zip snapshots + retention; Skill; Claude Code plugin; `.mcpb` (evaluate sensitive user-config vs `.env`); install docs |
| M8 🟡 themes done 2026-12-14 (v0.9.0, D72); pilot checklist ready (15, D73); Mac dry run 2026-12-14 with fixes (v0.10.0, D74–D77); Windows run not done | Themes to 10 + Windows pilot | Full theme library; end-to-end run on a Windows laptop in Claude Desktop |

M3 notes: the template lives in `templates/astro-starter/` (D44). `RUN_BUILD_TESTS=1` runs `create_site` → `npm ci` → `npm run build` for real (CI runs it on macOS and Windows). Still open for the manual check: create a site from the `new-site` prompt in Claude Code and look at the theme picker on a local preview (`npm run dev`).

M4 notes: every change goes through `saveSiteChange` (D54). Still open for the manual check: edit a site from Claude Code (add/move/rename a page, add a photo, undo with restore_version) and confirm the push reaches the GitHub repo. `RUN_BUILD_TESTS=1` also builds a site changed by the M4 tools (section, move, rename, blocks, picture via the site's own sharp, theme overrides) and checks pages, redirects and the picture in `dist/`. Not built: `customize_theme` (covered by `set_theme` tokens/layout), Astro `<Picture>` srcset (pictures are plain WebP in `public/images/`, D55).

M5 notes: `src/build/` (build_site + image audit) and `src/deploy/` (D57–D63): `DeployStrategy` with `DirectDeployStrategy`; wrangler only for `versions upload` and the first-upload placeholder (D58), REST for the rest. `RUN_CF_TESTS=1` runs the whole cycle live (`test/deploy/directDeploy.live.test.ts`: throwaway Worker `cfwc-live-test`, created through the placeholder and deleted afterwards; first draft → publish → second draft → publish → list → rollback with file sync), verified 2026-12-13. Manual check done 2026-12-13 on the test account (Worker `cfwc-manual`, bundled server over stdio): draft, publish (asks first), a second draft and publish, rollback with file sync, and a dashboard rollback showing as "in the Cloudflare dashboard" all worked. It found three problems, fixed in D64: a dashboard rollback left the files out of line with no warning (the next publish would quietly undo it), the placeholder showed as "with wrangler", and an untrusted TLS certificate was reported as "check the internet connection". Not built: `preview_local` (03 tool list; local preview is `npm run dev`; note Astro 7 runs `astro preview` in the background, stop it with `npx astro preview stop`).

M6 notes: `src/deploy/gitDeploy.ts` (D65), `buildsApi.ts` (Workers Builds REST API), `buildWait.ts`, `githubBranches.ts`, `gitLiveState.ts`; setup check `cloudflare.builds`, wizard steps `create-worker` / `verify-workers-builds`, guide `workers-builds` (D67). Contract tests run against `test/helpers/fakeWorkersBuilds.ts`, which builds whatever the local bare "GitHub" repository's branches move to. The Builds API shapes come from Cloudflare's API reference (2026-12-13), not yet from live answers: the test token lacks the Builds permission (403). `RUN_CF_TESTS=1` runs `test/deploy/gitDeploy.live.test.ts` when `~/.cf-website-creator/sites/cf-git-smoke.env` exists (CLOUDFLARE_* with a user token that can read builds, a Worker connected per guide `workers-builds`, GITHUB_REPO of a throwaway repository, GITHUB_TOKEN); it force-resets that repository's `main` first. Live attempt 2026-12-13 (D68): the token side was confirmed (403/10000 without the Builds permission; "not connected" read correctly with it), but the dashboard never completed the GitHub connection (the **Connect GitHub account** loop), so the live test, the manual check and G12 are still open. Git mode is marked unverified in the skill, guide and interview; direct mode is the supported mode. To retry: `cf-git-smoke.env` and the repo `rsiebenschein/cfwc-git-smoke` still exist; recreate the Worker (`setup_wizard` step `create-worker` on the `cfwc-git-smoke` site, or let the dashboard's import create it), connect it, then `RUN_CF_TESTS=1 npx vitest run test/deploy/gitDeploy.live.test.ts`.

M7 notes: zip snapshots in `src/backup/` (D69): `published` after publish and rollback, `daily` from `saveSiteChange`, `manual` from `backup_now`; `list_backups`; retention of daily copies only. Packaging (D70): the plugin is the only package (no `.mcpb`), the `.env` stays (G11), install steps per surface in [14](14-install.md), verified by installing from the local marketplace into a throwaway Claude config. Manual check done 2026-12-14 (D71) with a local `BACKUP_DIR` (no Google Drive for desktop on the developer's Mac): daily, published and manual zips, `list_backups`, a zip opened and checked for secrets; it found a same-minute ordering bug, fixed by adding seconds to new zip names. The Drive folder and the owner's install through claude.ai (**Add marketplace** with the private repo, or **Upload plugin**) are part of M8's Windows pilot (15).

M8 notes: the theme library has 10 looks (D72, template 1.1.0), contract-tested for contrast, tokens, fonts and distinct layouts, and seen rendered (all 10, headless Chrome). The Windows pilot is prepared as a checklist (15): install through Claude Desktop (**Add marketplace**, or **Upload plugin** with the zip), setup through `check_setup` / `setup_wizard`, and a first site in direct mode, with a screenshot before every vendor-screen click and a named alternative after two failed tries. Since 2026-12 most accounts have unified Claude, where tasks run in the cloud (D73); the pilot's first test is whether the plugin's tools are reachable there, else the Desktop **Code** tab. M8 is done when the pilot passes steps 2–5 on the laptop.

M8 Mac dry run (2026-12-14, v0.10.0): no Windows laptop yet, so 15 ran on the Mac. The Desktop there is employer-managed, so install went through **Add marketplace** (which for a private repository wants a pasted token: the repository is public now, D76) and the conversation through Claude Code with the developer's own account. The skill triggered from plain requests and interview → looks → `create_site` → setup → drafts worked in direct mode (D77). Fixed from it: the history identity never comes from the computer's git settings (D74); the website's language is a `create_site` setting with German starter text and template words, and Claude answers in the owner's language (D75, template 1.2.0); the interview accepts a folder still to be made; the skill keeps owners' custom looks within `set_theme` and settings files in the wizard's editor. Still to run on the Mac: publish, backups, undo, rollback, restart (15, 5.8–5.12). The unified (cloud) question, Notepad, Windows paths and the Drive folder wait for the Windows laptop.

Each milestone ends with a manual test in Claude Code against the **test Cloudflare account** (10).

M2 notes: `check_setup` covers every runtime check of 09 §3 except the Workers Builds connection (git mode, M6); site dependencies (`site.dependencies`) and Version URLs (`site.preview-urls`) arrived with the template in M3 (D52). The receive-pack push probe was verified anonymously (401) and with a bad token (401); confirm a read-only fine-grained token gets 403 during the M2 manual check.

## Test strategy

| Level | What |
|-------|------|
| Unit | Path sandbox (traversal, symlinks, Windows drive letters/backslashes), nav schema validation, slug/redirect generation, site resolution, env parsing, error mapping |
| Integration (local) | `create_site` → build succeeds; edit → snapshot → restore round-trip; uses temp dirs |
| Integration (Cloudflare) | Opt-in (`RUN_CF_TESTS=1`): upload draft, deploy, rollback on a throwaway Worker in the test account |
| MCP contract | Spin up the server over stdio and call each tool via the SDK client; assert schemas and plain-language errors |
| Manual | Scripted conversation checklist ("add a Workshops menu…", "undo", "publish") in Claude Code and Claude Desktop |

## Gaps to settle during the build (not blockers)

| # | Gap | Proposed default |
|---|-----|------------------|
| G1 | Template upgrades for existing sites | A site keeps the template version it was created with (M3 records it in `site.manifest.json` and the site's `package.json` → `cfWebsiteCreator.templateVersion`). A later `upgrade_template` tool shows a diff and applies on approval |
| G2 ✅ | Raw HTML / embeds in pages | **Decided (D46)**: blocks are front-matter data with an allow-list (YouTube/Vimeo by id, Google Maps by query, …); raw `<script>`/`<iframe>`/`<form>`/inline handlers in page text stop the build. Newsletter embeds still to add |
| G3 ✅ | Developer and the owner editing at once | Every site is on GitHub, so `git pull --ff-only` before each editing session; on divergence, stop and tell the developer. Don't connect Workers Builds to the repo while in direct mode, or every push would deploy |
| G4 | Contact form provider | Web3Forms access key in `.env` (`CONTACT_FORM_KEY`) |
| G5 | Image limits | **Decided**: see 12 |
| G6 | Claude Code on Windows prerequisites | Git for Windows is required by D24 anyway. Verify anything else during M8: pilot checklist (15) steps 1 and 3.4 |
| G7 ✅ | Wrangler version pinning | **Decided (D44)**: exact pins in the template's `package.json` (wrangler 4.173.1, astro 7.5.1, tailwindcss 4.3.5) plus a shipped lockfile; a test enforces wrangler ≥ 4.135 |
| G8 ✅ | Cloudflare now recommends its new `cf` CLI (1.0) alongside wrangler (banner seen in wrangler 4.173.1, 2026-12-13) | **Decided (D59)**: the site's pinned wrangler only for `versions upload` (and the first-upload placeholder deploy); the REST API for versions, deployments, publish, rollback and addresses. `cf` not adopted (it delegates these verbs to wrangler) |
| G10 ✅ | Packaging native deps (`sharp`) in a git-installed plugin | **Decided (D53)**: `add_image` loads sharp from the site's own `node_modules` (Astro installs it); nothing bundled. Revisit for `.mcpb` in M7 |
| G11 ✅ | Secrets via plugin `userConfig` (credential store) vs `.env` | **Decided (D70)**: `.env`. `userConfig` is one value per plugin, not per site, and Cowork never prompts for it |
| G12 | (Still open: git mode not verified live, D68.) Free plan: one build at a time. D54 pushes every change to the draft branch, so a run of edits queues one build each; unknown whether Workers Builds skips superseded builds of a branch | Verify in the M6 live run. If builds pile up, push the draft branch only on `upload_draft` in git mode (GitHub backup then lags until the next draft) |
| G9 ✅ | Fresh workers.dev subdomain: the first HTTPS requests can fail while the certificate is issued | **Decided (D62)**: upload, publish and rollback open the address with backoff for about 2.5 minutes; not reachable yet is a plain note, not a failure |
