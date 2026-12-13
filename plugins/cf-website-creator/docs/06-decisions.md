# 06 — Decision Log & Open Questions (plugin)

Site-specific decisions for the first pilot site live in that site's own repo.

## Decisions

| # | Date | Decision | Status |
|---|------|----------|--------|
| D1 | 2026-12-06 | Registrar, hosting and email are separate services. Registrar = **Cloudflare Registrar** (~$11.17/yr) when the time comes | Agreed |
| D2 | 2026-12-06 | Static site, no PHP/Python server | Agreed |
| D3 | 2026-12-12 | Host on **Cloudflare Workers static assets**. Cloudflare's own Pages docs say to use Workers for new static sites, and Pages can't promote a preview. Pages remains the fallback (02) | Agreed |
| D4 | 2026-12-12 | PoC runs in a **test Cloudflare account**. Moving to the owner's account = new `.env` + deploy | Agreed |
| D7 | 2026-12-12 | Must run on **Windows + macOS**, in **Claude Code + Claude Desktop** | Agreed |
| D8 | 2026-12-12 | MCP server (Node/TS, stdio) enforces guardrails; a Skill adds workflow guidance | Proposed |
| D9 | 2026-12-12 | All config/secrets in `~/.cf-website-creator/sites/<id>.env` (one per site), outside the site folder; `.env.example` + `check_setup` tool | Agreed |
| D10 | 2026-12-12 | One site per config, but no hardcoded identity: everything comes from `.env` | Agreed |
| D11 | 2026-12-06 | Versioning: hidden git + Drive zip snapshots + optional private GitHub mirror + Cloudflare version history | Proposed |
| D13 | 2026-12-12 | Site source format: Astro + Tailwind (see 07); can change later | Agreed |
| D15 | 2026-12-12 | Two deploy modes behind one interface: `direct` (wrangler from the laptop) for the PoC, `git` (push to GitHub → Cloudflare Workers Builds) as the likely target for the owner's Windows laptop. Both get built. Use Cloudflare's git integration (Workers Builds), not a custom GitHub Action (03) | Agreed |
| D16 | 2026-12-12 | Navigation is data (`navigation.json`): any menu, any page under any item, max depth 2, auto-redirects on rename/move, structured MCP tools (08) | Proposed |
| D17 | 2026-12-12 | About 10 themes = design tokens + layout variants; theme switcher on drafts only; chosen theme baked into the live site (08) | Proposed |
| D18 | 2026-12-12 | Focus is the MCP first, not page content | Agreed |
| D19 | 2026-12-12 | MCP is **generic and multi-site**: site registry + `site.manifest.json` + `spec/` folder per site; resolves the current site from workspace, name or registry (09) | Agreed |
| D20 | 2026-12-12 | `check_setup` + `setup_wizard` detect what's missing and guide setup of `.env`, Cloudflare and GitHub. Secrets entered in a local editor, **never in chat** (09) | Agreed |
| D21 | 2026-12-12 | New sites start with an interview (presets, menu, number of themes, look, content) → `create_site` from a bundled Astro starter template (09) | Agreed |
| D22 | 2026-12-12 | Build the MCP in a **new session** following docs/11 milestones; CLAUDE.md orients it | Agreed |
| D23 | 2026-12-13 | This MCP project lives in git + a private GitHub repo | Agreed |
| D24 | 2026-12-13 | **Git CLI is required** on every machine. The setup wizard detects it and guides install (macOS: Xcode Command Line Tools or Homebrew; Windows: `winget install --id Git.Git -e`). Every site is a git repo, and changes are committed and **pushed to a private GitHub repo per site** in both deploy modes | Agreed |
| D25 | 2026-12-13 | Deploy stays **direct** (wrangler / Cloudflare API) for now; git mode (Workers Builds) comes later | Agreed |
| D27 | 2026-12-13 | Images: Node + `sharp`, web-standard pipeline, auto-downsize rather than reject (12) | Agreed |
| D29 | 2026-12-13 | **Test account live and verified**: `cf-smoke.raf-test.workers.dev`. Draft → promote → rollback work via dashboard, wrangler and REST API with a single *Workers Scripts: Edit* token | Done |
| D30 | 2026-12-13 | MCP distinguishes **publish** (draft → live) from **rollback** (previously live → live), reads live state from Cloudflare (the owner may use the dashboard), and syncs source files after a rollback (03) | Agreed |
| D34 | 2026-12-13 | Setup help is a separate `website-setup` skill with per-OS guide files, loaded only when something is missing. Layer 0 bootstrap works without Node (the MCP can't start without it); layer 1 = MCP `check_setup` returning guide ids. GitHub auth: HTTPS fine-grained token by default, SSH supported with key detection (13) | Agreed |
| D28 | 2026-12-13 | The plugin is generic (any website). Display name **"Raf's Cloudflare Website Creator"**, slug `cf-website-creator`. Config folder: `~/.cf-website-creator/` (renamed from `~/.author-site/` on 2026-12-13) | Agreed |
| D31 | 2026-12-13 | This repo becomes a **Claude plugin marketplace** (`.claude-plugin/marketplace.json` + `plugins/<name>/`), so more plugins can be added later. Folder may be renamed | Agreed |
| D32 | 2026-12-13 | Surfaces: Claude Code (CLI + Desktop Code tab) and Desktop **Cowork** run the MCP. Plain chat runs skills only. The owner uses Cowork | Agreed |
| D35 | 2026-12-13 | `detect_site` receives the working folder as a tool argument instead of MCP roots (deprecated in the 2026-07-28 spec). Without a folder it uses `sites.json`. Home folders and drive roots are never treated as site folders, and `git init` refuses them | Agreed |
| D36 | 2026-12-13 | `spec/site-summary.md` reads purpose/audience/tone from `## Purpose`, `## Audience`, `## Tone` headings in `spec/brief.md`, the menu from `src/data/navigation.json` (`items[]` of title/type/path/url/children, provisional until M3) and the newest `- ` bullets of `CHANGELOG.md` (newest first). M3 writes these files in that shape | Proposed |
| D33 | 2026-12-13 | Session start = `detect_site`: managed site → "Found …, what next?"; existing unmanaged site → offer to adopt; empty folder → `git init` + interview. MCP keeps `spec/site-summary.md` current for any AI | Agreed |
| D37 | 2026-12-13 | Setup checklist items have a **stable check id** (`node`, `env`, `cloudflare.token`, …) plus status `ok` / `missing` / `broken`, a plain-language explanation and fix, `humanMustAct`, and when failing a `guide` id and the `setup_wizard` step that helps. Checks that can't run because an earlier one failed go in `skipped` (with what they wait for) instead of failing twice. `backup.dir` is optional: it doesn't block "ready". Linux gets the macOS guides (13) | Agreed |
| D38 | 2026-12-13 | The GitHub token reaches git **per command through the environment** (`GIT_CONFIG_COUNT` → `http.https://github.com/.extraHeader` = Basic auth, plus an empty `credential.helper` and `GCM_INTERACTIVE=never` so Git Credential Manager never pops up). Not `-c` arguments, so the token isn't visible in the process list, and never written to any git config. Needs git ≥ 2.31, which the `git` check enforces | Agreed |
| D39 | 2026-12-13 | **Push permission is checked without pushing**: `GET github.com/<repo>.git/info/refs?service=git-receive-pack` with the token, the request `git push` makes first (200 = may push; 401/403 = can't). Repo access = `GET /repos/:repo` (401 bad token, 404 missing or not granted) + `git ls-remote`. With `GIT_AUTH=ssh`: `ssh -T` (BatchMode) names the account, `git ls-remote` proves read access, and push is confirmed on the first real push | Agreed |
| D40 | 2026-12-13 | Cloudflare checks: token via user then account verify endpoint (each rejects the other kind); account via `GET /accounts/:id/workers/scripts` (proves Workers Scripts permission on this account), and on failure `GET /accounts/:id` tells "missing permission" from "wrong Account ID"; subdomain via `GET …/workers/subdomain`, registered with `PUT` only after the owner chose a name. Network failures and 5xx become a broken item, never a bad-token verdict. Shapes verified on the test account | Agreed |
| D41 | 2026-12-13 | `get_setup_guide` reads `<plugin root>/skills/website-setup/guides/<id>.md`, the plugin root resolved relative to `dist/server.mjs`; the id is a fixed enum and no input becomes a path. Guide files are the single source for the skill and the tool | Agreed |
| D42 | 2026-12-13 | `setup_wizard` creates the `.env` from `.env.example` with **only non-secret values prefilled** (site name, folder, Worker name = site id, deploy mode), every secret blank, never overwriting; file mode 0600 in a 0700 folder (POSIX). It opens the file with `open -e` (TextEdit) on macOS, `notepad.exe` on Windows, `xdg-open` elsewhere, as argument arrays. Git identity is set with `git config --local` from the request or SITE_DISPLAY_NAME / CONTACT_EMAIL | Agreed |
| D43 | 2026-12-13 | Wizard text inputs that look like a token (GitHub `github_pat_`/`gh?_`, Cloudflare `cfut_`/`cfat_`, long mixed-case strings) are refused with `SECRET_IN_CHAT`: the owner is told to put it in the settings file and replace the key, since it was exposed. The value is never echoed | Agreed |

## Open questions

| # | Question | Blocks |
|---|----------|--------|
| Q4 | Design freedom for the owner: content/colors only, or layout too? | MCP sandbox rules |

## Build plan

See [11-mcp-build-plan.md](11-mcp-build-plan.md). Cloudflare test account: [10](10-cloudflare-test-account-setup.md).
