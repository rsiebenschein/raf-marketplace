# 15 — Windows pilot checklist (M8)

The end-to-end run that closes M8: install the plugin through Claude Desktop on a Windows laptop, set it up with `check_setup` / `setup_wizard`, and make a first site in **direct mode** (git mode stays out: D68). Work through it top to bottom and fill in the **Result** column as you go; the results become decisions and guide fixes afterwards.

Install steps come from [14](14-install.md). Claude's surfaces were re-checked against Anthropic's docs on 2026-12-14: "Install plugins" (claude.com/docs/cowork/guide/plugins), "Plugins" (claude.com/docs/plugins/overview), "Plugin feature support across platforms" (claude.com/docs/plugins/platform-support), "Use Cowork on web, desktop, and mobile" (claude.com/docs/cowork/surfaces), "Network access for shell commands" (claude.com/docs/cowork/guide/network-access) and "Get started with Cowork (Legacy)".

**Mac dry run, 2026-12-14** (D76, D77): the Result column holds what a run on the developer's Mac showed. Desktop there runs in an employer-managed mode, so the conversation ran in Claude Code (terminal) with the developer's own account; Windows-only steps say "not tested on Mac". Rows still to do on the Windows laptop: everything in 1, the Desktop install and folder in 2–3, the owner's own tokens and GitHub repository in 4, and 5.8–5.12 if they stay "Pending". Since then: the website's language and the history name are interview questions (D74, D75); for a German owner, check that Claude answers in German and names the German buttons from her screenshots.

## Ground rules for the session

| Rule | How |
|------|-----|
| 📷 **Screenshot before every click in a vendor's screen** (claude.ai, Claude Desktop, GitHub, Cloudflare, Google Drive, installers) | Claude asks for a screenshot first and names the button from what it sees, not from these notes. Anthropic's own pages disagree on labels (**Add** on one, **Install** on another) |
| **Two failed tries at a vendor screen → stop, take the alternative** | Each step below names its alternative. Don't try a third variant of the same screen (the D68 lesson) |
| **No secrets in the chat** | Tokens go only into the settings file that `setup_wizard` step `open-env` opens in Notepad. A token pasted into the chat is burned: delete it, make a new one (D43) |
| **Plain language** | The owner hears what happens and why; the developer notes technical details in the Result column |

## What changed in Claude since 14 was written (read first)

- **Unified Claude.** On Pro, Max and Ultra plans, chat and Cowork are one conversation: the message box has no separate **Chat** / **Cowork** options any more, and new tasks run **in the cloud**, with no setting to keep them on the computer. A cloud task still reaches *local connectors, including plugins that use them* and connected folders, **only while Claude Desktop is open** (surfaces page). Accounts not yet moved still show **Chat** and **Cowork** ("Legacy"); there, Cowork tasks run on the computer.
- **Open question for this pilot:** the platform-support page still says a plugin's local MCP server *"loads when the Cowork session runs on your computer"*. Whether our tools appear in a unified (cloud) conversation is exactly what step 3 tests. If they don't, the alternative is Claude Desktop's **Code** tab, whose local sessions run the server on the laptop (14).
- **Where things run.** The plugin's server runs on the laptop, outside Cowork's virtual machine, with the laptop's own network: git push, npm and wrangler work normally. Claude's *own* shell commands in Cowork run in a VM (or the cloud), where `git push` is blocked and `node --version` says nothing about Windows. So setup always goes through `check_setup`, never through Claude's shell.

## 0. Before the day (developer, on the Mac)

| # | Step | Result |
|---|------|--------|
| 0.1 | Push `main` to GitHub, so **Add marketplace** sees the new version || Mac dry run 2026-12-14: already pushed (v0.9.0); history rewritten and force-pushed 43ea498 (D74); repo made public (D76) |
| 0.2 | Make the upload zip as the fallback: `git archive --format=zip -o cf-website-creator-0.9.0.zip HEAD:plugins/cf-website-creator` (14). Copy it to a USB stick or Drive || Made (377 files, 950 KB). Not needed: Add marketplace works on the public repo |
| 0.3 | Nothing to decide since the repository is public (D76): **Add marketplace** needs no GitHub account || Repo is public since D76: no GitHub access needed. Mac: this Mac's default SSH key is another GitHub account, so sites there use HTTPS tokens |
| 0.4 | Accounts ready: the owner's Claude plan (Pro or higher; Cowork needs it), a Cloudflare account (`cloudflare-account` guide), a GitHub account plus an empty private repository for the site (`github-repo` guide). For a dry run on a spare Windows laptop, use the test Cloudflare account (10) instead || Test Cloudflare account; no GitHub repo for the site in the dry run |
| 0.5 | Pick the site folder: a plain local folder such as `C:\Users\<name>\Documents\Websites\<site>`. **Not** inside Google Drive or OneDrive (git history and `node_modules` don't belong in a synced folder), not the home folder, not a drive root || Mac: `~/Documents/Websites/pilot-mac-1214`, but the session ran in another folder and Claude made `raf-projects/roger-demo` beside it. Windows paths: not tested on Mac |
| 0.6 | Pick the backup folder: a folder in Google Drive for desktop (`backup-folder` guide), e.g. `G:\My Drive\Website backups`. This also finishes the M7 manual check, which ran with a local folder on the Mac (D71) || Mac: local `~/Documents/Website backups` (no Drive). Drive: not tested on Mac |

## 1. Laptop prerequisites (owner, with Claude's guides)

| # | Step | Alternative after two failed tries | Result |
|---|------|------------------------------------|--------|
| 1.1 | Note the Windows version (**Start** → **Settings** → **System** → **About**) and whether antivirus software with "HTTPS scanning" or a company proxy is installed (D64: Node doesn't trust their certificates) | — || not tested on Mac |
| 1.2 | Install or update **Claude Desktop** from claude.com/download and sign in. 📷 Does the message box show **Chat** and **Cowork** (legacy) or neither (unified)? Write it down: it decides step 3 | Claude in a browser can still add the plugin (step 2), but the website tools need Desktop || Mac Desktop (1.9659.1 / 19.9903.1) runs in an employer-managed third-party mode: neither Chat/Cowork choice nor a claude.ai account; not used (D76). Windows: to do |
| 1.3 | Install **Node.js** with guide `node-windows`, Option A (winget). 📷 Confirm the installer screens if Option B is used (the guide asks for this) | Option B (the `.msi` from nodejs.org) || not tested on Mac |
| 1.4 | Install **Git for Windows** with guide `git-windows` | The guide's other option || not tested on Mac |
| 1.5 | Quit Claude completely (the icon by the clock → **Quit**) and open it again, so it sees Node and Git (`bootstrap` guide, step 4) | Restart Windows || not tested on Mac |

## 2. Install the plugin (owner, developer watching)

| # | Step | Alternative after two failed tries | Result |
|---|------|------------------------------------|--------|
| 2.1 | 📷 In Claude Desktop, open **Customize** → **Plugins** (some versions: **Plugins** or **Explore** in the sidebar). Web: claude.ai/customize/plugins | The web address in a browser || Mac Desktop: **Customize** → **Plugins** → **Add** → **Add marketplace** (dialog buttons **Cancel** / **Sync**) |
| 2.2 | 📷 **Add** → **Add marketplace** → type `rsiebenschein/raf-marketplace` (the short form, not the URL) → **Sync**. The repository is public, so no token is needed (a private one asks for a personal access token, D76) | 2.3 (upload) || Private repo: full URL refused (owner/repo only), then owner/repo asked for a fine-grained personal access token, no GitHub App (D76). Public repo: **Sync** worked with no token, listed "On this computer". Claude Code: `/plugin marketplace add` + install OK |
| 2.3 | *(only if 2.2 failed twice)* 📷 **Add** → **Upload plugin** (not **Upload a skill**, which takes one skill only) → the zip from 0.2. No automatic updates: a new zip replaces it | Developer installs it in the Code tab with `/plugin` (14) and the pilot continues there (step 3.4) || Not verified: the page reached was **Upload a skill** ("This file contains more than one skill"), not a plugin upload |
| 2.4 | 📷 Open the plugin **Raf's Cloudflare Website Creator** and add / install it (Anthropic's pages say **Add** and **Install**; use what the screen shows). Check it lists two skills and a connector marked **Runs in each session** (the local server) | — || Desktop: installed and enabled (seen in its plugin files); details screen not opened. Claude Code: "Installed Raf's Cloudflare Website Creator. Plugin is now active." |
| 2.5 | Note the version shown (0.9.0) | — || 0.9.0 (commit 43ea498) |

## 3. Does Claude see the website tools? (the pilot's main question)

| # | Step | Alternative after two failed tries | Result |
|---|------|------------------------------------|--------|
| 3.1 | Make the site folder from 0.5 in File Explorer (empty) | — || Mac: made, but the session ran in another folder |
| 3.2 | 📷 Give Claude the folder. Legacy: select **Cowork**, then **Project or folder** below the message box → **Add folder**. Unified: start a new conversation in Claude Desktop and connect the folder (look for the same **Project or folder** picker; take the screenshot first). If it shows **Setting up Claude's workspace…**, wait | — || Claude Code CLI started in a folder instead. Desktop folder picker: not tested on Mac |
| 3.3 | Say **"check my website setup"**. ✅ when Claude calls `check_setup` (the plugin's tool), not its own shell. Note: unified or legacy, how long the first start took, any permission prompt and its exact wording | `bootstrap` guide (Claude must not use its own shell to judge Node, see "Where things run") || Not said; the first request was "make me a website" and the tools answered at once (`detect_site`, `list_sites`). Unified/cloud: open for Windows |
| 3.4 | *(only if 3.3 failed twice)* Switch to the **Code** tab, open the same folder in a local session, check that `cf-website-creator` is enabled (**+** → **Plugins** / **Manage plugins**; an account plugin appears as `cf-website-creator@synced`), and say "check my website setup" again. Record which surface worked: this decides what 14 and the skill tell owners | — || Claude Code CLI (not the Desktop Code tab) worked: tools and skill available after `/plugin` install |
| 3.5 | Permission mode: start in **Manual** (Cowork: **Manually approve**) so the owner sees each tool once; note how many prompts appear and whether **Always allow** is offered for the plugin's tools | — || Auto permission mode: no prompts at all (see D77 on publish) |

## 4. Setup with `check_setup` / `setup_wizard` (direct mode)

Claude follows `check_setup`'s next item each time; this is the expected order. Each line ends with Claude re-running `check_setup`.

| # | Check id | What happens | Guide | Result |
|---|----------|--------------|-------|--------|
| 4.1 | `node`, `git` | Pass after step 1 (Node ≥ 22.23.4) | `node-windows`, `git-windows` || Node 24.21.0, git 2.54.0 OK. Windows: not tested on Mac |
| 4.2 | `site`, `site.git` | New folder: Claude goes on to the interview (step 5); the setup items below come back after `create_site` | — || Folder not empty (3 files) → Claude put the site in a new sibling folder; interview first errored on that not-yet-existing folder (fixed, D77) |
| 4.3 | `git.identity` | `setup_wizard` step `git-identity` with the owner's name and email (or `create_site` asks) | `git-identity` || Not asked: `create_site` silently took the computer's global (work) git identity (fixed, D74) |
| 4.4 | `env` | `setup_wizard` step `open-env` opens `%USERPROFILE%\.cf-website-creator\sites\<site>.env` in **Notepad**. Check that `DEPLOY_MODE=direct` | `env-file` || `DEPLOY_MODE=direct` OK. Notepad: not tested on Mac; TextEdit not opened (values copied by Claude at the developer's choice, D77) |
| 4.5 | `cloudflare.token`, `cloudflare.account` | 📷 The owner makes the API token on Cloudflare and pastes it **into Notepad**, saves, and Claude re-checks | `cloudflare-token`, `cloudflare-account` || Test account values copied from `cf-smoke.env` with a script (never shown); `verify-cloudflare` OK. Token screens: not tested |
| 4.6 | `cloudflare.subdomain` | A brand-new account: the owner picks a workers.dev name, `setup_wizard` step `register-subdomain` | `cloudflare-account` || Already registered (`raf-test`) |
| 4.7 | `github.repo`, `github.auth`, `github.push` | 📷 The owner makes the private repository and a fine-grained token (Contents read/write) into Notepad. Note whether `github.push` reports a read-only token correctly (M2 open item) | `github-repo`, `github-auth-https` || Skipped: no repository, `GITHUB_REPO` empty; `upload_draft` worked anyway. Read-only token check still open |
| 4.8 | `backup.dir` | Optional: set `BACKUP_DIR` to the Drive folder from 0.6 | `backup-folder` || Not set yet |
| 4.9 | `site.dependencies`, `site.preview-urls` | `setup_wizard` steps `install-dependencies` (`npm ci`; can take minutes) and `enable-preview-urls`. Note any npm warning about install scripts not run: npm 11 skips `esbuild`'s and `workerd`'s postinstall unless approved (seen on the Mac, D73); the build and upload still worked there | — || `install-dependencies` OK in 5 s, no npm warning surfaced; `enable-preview-urls` not needed |
| 4.10 | All green | `check_setup` reports ready | — || Not all green (GitHub empty, `ready: false`), drafts worked anyway |

## 5. First site in direct mode

| # | Say (owner) | Expect | Result |
|---|-------------|--------|--------|
| 5.1 | "Make me a website for …" | `new-site` prompt → `detect_site` (empty folder) → `start_site_interview`: a few questions at a time, a preset with its menu, and about three of the 10 looks chosen to fit the owner's mood (D72) || ✅ Skill triggered by itself from "Make me a website about myself …"; `detect_site` → `start_site_interview` → one combined question with the plan; looks Studio, Minimal, Night |
| 5.2 | "Yes, create it" | `create_site`; then setup items from step 4 || ✅ `create_site` (roger-demo, template 1.1.0, direct) |
| 5.3 | "Show me a draft" | `build_site` → `upload_draft` → a draft link (`<id>-<site>.<subdomain>.workers.dev`). The first upload also puts the "being prepared" page live (D58). A brand-new address can take a few minutes (D62) || ✅ `upload_draft` 14 s, draft link 200, "being prepared" page live at roger-demo.raf-test.workers.dev |
| 5.4 | Open the draft link in Edge | The **Try a look (draft only)** picker; switch between the chosen looks; `?theme=night` in the address also works || Draft link opened by the developer; picker not reported |
| 5.5 | "Show me the other looks" / "I like Garden with a darker green" | `list_themes` shows all 10; `set_theme` adds one or adjusts it; a new draft || Developer asked for an own "futuristic" look: Claude wrote a theme + CSS with file tools, new draft OK (skill changed, D77) |
| 5.6 | "Add a page about … under …" | `add_page` / `add_menu_section`; pushed to GitHub (check the repository in the browser) || Not run |
| 5.7 | "Add this photo" (a phone picture in Downloads) | `add_image`: a WebP in `public/images/…`, the original in the backup folder (12). HEIC needs converting first on Windows (D53) || ✅ Claude generated an animated SVG and added it with `add_image` (svg kept, 4.6 KB) |
| 5.8 | "Publish it" | `publish` asks first; after yes the live address shows the site; **a `published` zip appears in the Drive folder** (M7 check) || Pending |
| 5.9 | "Make a backup" / "What backups are there?" | `backup_now`, then `list_backups` (newest first); open one zip from Drive in File Explorer || Pending |
| 5.10 | "Undo the last change" → draft → publish | `restore_version`, a new draft, `publish` || Pending |
| 5.11 | "Go back to what was live before" | `list_live_versions`, `rollback_live` asks first; the files follow (D61) || Pending |
| 5.12 | Close Claude Desktop, open it, ask "what does my website look like now?" | The site is found again (`detect_site` / `list_sites`) || Pending |
| 5.13 | (a second site, in German) "Mach mir eine Website für …" | Claude answers in German; the plan names the website's language (German) and the name the history shows; German menu (Startseite …), starter text and template words on the draft, `<html lang="de">` (D74, D75) | |

## 6. After the pilot (developer)

- Turn the Result column into decisions (from D74) and guide fixes: screen names that differed, steps that took two tries, the surface that worked (step 3), npm install-script prompts, certificate problems.
- Update 14 (surfaces, unified Claude), `bootstrap` (step 3), `node-windows` (installer screens), and close G6 (Claude Code / Desktop prerequisites on Windows).
- Mark M8 done in 11 when steps 2–5 passed on the laptop.
