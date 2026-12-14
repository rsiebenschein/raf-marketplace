# 09 — Onboarding, Setup Doctor & Site Discovery

The MCP is **generic**: it manages any number of sites, knows which one you mean, sets up a machine step by step, and interviews you before creating a new site.

## 1. Where things live

```
~/.cf-website-creator/                      (Windows: %USERPROFILE%\.cf-website-creator\)
   sites.json                        registry of known sites (no secrets)
   sites/<site-id>.env               per-site config + secrets (from .env.example)

<site folder>/                       e.g. ~/Sites/jane-doe
   site.manifest.json                marks the folder as a managed site (no secrets)
   spec/brief.md                     interview answers: purpose, audience, tone, structure
   spec/decisions.md                 running log: theme chosen, pages added, etc.
   CHANGELOG.md                      plain-language history, written by the MCP
   astro.config.mjs, wrangler.jsonc, src/, public/ ...
```

`site.manifest.json` fields:

| Field | Example |
|-------|---------|
| siteId | `jane-doe` |
| displayName | Jane Doe |
| templateVersion | 1.0.0 |
| createdAt | 2026-12-12 |
| deployMode | direct |
| activeTheme | garden |

## 2. Which site am I working on? (start of every session)

The MCP looks at the folder it's working in (Claude Code / Cowork: the session folder; MCP *roots*) and classifies it:

| Folder state | What the MCP does | What Claude says (example) |
|--------------|-------------------|----------------------------|
| **Managed site**: has `site.manifest.json` | Reads `spec/site-summary.md` + live status from Cloudflare | "Found **Jane Doe – Author** (7 pages, theme *Garden*, live at …, last published Dec 10). What would you like to do?" |
| **Existing website, not managed**: has HTML, Astro, Eleventy, etc. but no manifest | Offers to **adopt** it: analyzes pages, nav and styles, writes the manifest + `spec/` summary, sets up git if needed. Changes nothing else until the user agrees | "This folder has a website (12 HTML pages) that I haven't managed before. Want me to take it over?" |
| **Empty or unrelated folder** | Offers to create a new site here. Runs `git init` if it isn't a repo, then starts the interview (§4) | "This folder is empty. Shall we create a new website? First, what's it for?" |
| **No folder** (plain chat, or a registry lookup) | Uses `sites.json`: one site → that site; several → asks; none → asks where to create one | "You have 2 sites: Jane Doe, Test site. Which one?" |

Tools: `detect_site` (runs the classification), `list_sites`, `select_site`, `adopt_site`, `current_site`.

### AI-readable summary, kept current by the MCP

`spec/site-summary.md` is regenerated after every change, so any new session (or a different AI) understands the site without reading all the code:

| Section | Content |
|---------|---------|
| Identity | Name, purpose, audience, tone (from `spec/brief.md`) |
| Structure | Menu tree with page titles and URLs |
| Look | Active theme + overrides, available themes |
| Status | Live version + date, pending draft link (if any), deploy mode |
| Recent changes | Last ~10 CHANGELOG entries |
| Open items | Placeholders still to fill, missing alt text, etc. |

It's also exposed as the MCP resource `site://current/summary`.

## 3. Setup doctor (`check_setup`) and guided setup (`setup_wizard`)

`check_setup` runs every check and returns a checklist (built in M2; item shape, ids and guides: 13). Each item has a status (ok / missing / broken), a plain-language explanation, a fix, and whether **a human must do it**. `setup_wizard` walks through the failing items one at a time and re-checks after each.

| Check | How | Fix |
|-------|-----|-----|
| Config file exists | `~/.cf-website-creator/sites/<id>.env` | Create it from the template and open it in the OS editor (TextEdit / Notepad) for the human to fill in |
| Required values present for the deploy mode | Parse env | List the missing keys |
| Site folder exists and has a manifest | fs | Create or register it |
| Git installed | `git --version` | macOS: `xcode-select --install` (or `brew install git`). Windows: `winget install --id Git.Git -e` (or the git-scm.com installer). The human runs it; the wizard re-checks |
| Git identity set | `git config --local user.name` / `user.email` (the computer's global settings don't count, D74) | Wizard sets them repo-locally: the owner's choice, else the site name + `website@<site id>.invalid` |
| Node ≥ 22 (MCP server, direct mode, local preview; Node 20 reached end of life in April 2026) | `node --version` | macOS: `brew install node` or the nodejs.org installer. Windows: `winget install OpenJS.NodeJS.LTS` |
| Site dependencies installed | `node_modules` present + lockfile | MCP runs `npm ci` |
| Cloudflare token valid (then account: `GET /accounts/:id/workers/scripts`, D40) | Try `GET /user/tokens/verify` (tokens made under profile → API Credentials), then `GET /accounts/:account_id/tokens/verify` (account-owned, `cfat_` prefix). Each endpoint rejects the other kind of token with "Invalid API Token", so that error from one endpoint alone doesn't mean the token is bad | Re-create the token (10) |
| workers.dev subdomain exists | `GET /accounts/:account_id/workers/subdomain`. A brand-new account has none | Opening Workers & Pages in the dashboard once creates it automatically, or `PUT` the same endpoint with a chosen name |
| Version URLs enabled | `preview_urls: true` in `wrangler.jsonc` | MCP fixes the file |
| GitHub token valid, repo accessible, push works | GitHub API (`GET /repos/:repo`) + `git ls-remote` with the token passed per command (D38) + push probe without pushing (D39) | Human creates the repo + token (10). If `gh` is installed and logged in, the wizard can offer `gh repo create --private` |
| Workers Builds connected to the repo (git mode) | Workers Builds API, or the GitHub check run on the last push | Human connects once in the dashboard (10) |
| Backup folder exists and is writable | fs | Pick a folder; Drive for Desktop hint |
| Hidden git repo present in site folder | fs | MCP initializes it |

### Secrets never go through chat

Anything typed into Claude is sent to the model and kept in transcripts. So:
- The wizard **never asks for a token in chat** and refuses one if pasted (it says what to do instead).
- It creates the `.env` with blanks, opens it in the local editor, the human pastes the values and saves, and the wizard verifies.
- `check_setup` output never includes secret values; it shows only "set / not set / valid".
- Desktop Extension alternative: `.mcpb` user-config fields marked *sensitive* are entered in Claude Desktop's settings UI and stored in the OS keychain. Evaluate this in packaging (milestone M7).

## 4. New-site interview

Asking *"create a sample website for my yoga studio"* triggers the MCP prompt `new-site` / tool `start_site_interview`. It returns the question set **minus anything already known** (from `spec/brief.md` or the request itself). Claude asks conversationally, a few questions at a time, then calls `create_site` with the collected brief.

| Group | Questions |
|-------|-----------|
| Basics | Site/person/business name · one-sentence purpose · who visits and why · tone (warm, professional, playful) · website language (default: the language the owner writes in, D75) |
| Structure | Start from a preset (author, small business, portfolio, event, blank) · menu sections · pages under each · any hidden landing pages (e.g. `/book` for a QR code) |
| Look | How many themes to try (default 3, up to 10) · mood words · colors to use or avoid · sites they like |
| Content | Photos/logo available now? · existing text to reuse? · placeholders OK for now? |
| Contact | Where should form messages go? · show email publicly? |
| Hosting | Name the history shows (default: the site name with a private placeholder address, D74) · Cloudflare account ready? (if not → setup wizard) · deploy mode · domain later? |

`create_site`:
1. Copies the starter template (shipped inside the MCP package) to the chosen folder.
2. Writes `site.manifest.json`, `spec/brief.md` and `navigation.json` from the answers.
3. Generates the requested themes from the theme library and fills pages with placeholder text based on the brief.
4. Initializes hidden git, registers the site in `sites.json`, creates its `.env` from the template.
5. Runs `check_setup`, then offers a first draft upload.

### Presets

| Preset | Default menu |
|--------|--------------|
| Author | Home · Books (→ each book) · About · Events · Contact, plus a hidden `/book` |
| Small business | Home · Services · About · Gallery · Contact |
| Portfolio | Home · Work · About · Contact |
| Event | Home · Schedule · Venue · Register · FAQ |
| Blank | Home |

German sites (`language` de, de-CH, …) get the same menus in German (Startseite · Angebot · Über uns …), German starter text and German template words (D75); other languages get English starter text and Claude writes the menu titles.

## 5. MCP features used

| MCP feature | Use |
|-------------|-----|
| Tools | Everything in 03, 08 and this doc |
| Prompts | `new-site`, `setup`, `publish-checklist`: these show up as slash-style entries in clients that support prompts |
| Resources | `site://current/brief`, `site://current/navigation`, `site://current/changelog`, readable context for Claude |
| Server instructions | Core workflow rules, so it works even without the Skill |
| Roots | Not used. MCP 2026-07-28 deprecates server-initiated `roots/list`, and SDK v2 recommends tool parameters, so `detect_site` takes the session's working folder as its `folder` argument (no folder → registry lookup). Decided in M1 (D35) |
| Elicitation | Optional structured forms for the interview where the client supports it. Fall back to conversation |
