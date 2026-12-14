# 15 — Windows pilot checklist (M8)

The end-to-end run that closes M8: install the plugin through Claude Desktop on a Windows laptop, set it up with `check_setup` / `setup_wizard`, and make a first site in **direct mode** (git mode stays out: D68). Work through it top to bottom and fill in the **Result** column as you go; the results become decisions and guide fixes afterwards.

Install steps come from [14](14-install.md). Claude's surfaces were re-checked against Anthropic's docs on 2026-12-14: "Install plugins" (claude.com/docs/cowork/guide/plugins), "Plugins" (claude.com/docs/plugins/overview), "Plugin feature support across platforms" (claude.com/docs/plugins/platform-support), "Use Cowork on web, desktop, and mobile" (claude.com/docs/cowork/surfaces), "Network access for shell commands" (claude.com/docs/cowork/guide/network-access) and "Get started with Cowork (Legacy)".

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
| 0.1 | Push `main` to GitHub (it is ahead of `origin`), so **Add marketplace** sees v0.9.0 | |
| 0.2 | Make the upload zip as the fallback: `git archive --format=zip -o cf-website-creator-0.9.0.zip HEAD:plugins/cf-website-creator` (14). Copy it to a USB stick or Drive | |
| 0.3 | Decide the GitHub path for **Add marketplace**: the owner's GitHub account added as a collaborator on `rsiebenschein/raf-marketplace`, or the developer signs in with their own account on the laptop. No GitHub access → use the zip (0.2) | |
| 0.4 | Accounts ready: the owner's Claude plan (Pro or higher; Cowork needs it), a Cloudflare account (`cloudflare-account` guide), a GitHub account plus an empty private repository for the site (`github-repo` guide). For a dry run on a spare Windows laptop, use the test Cloudflare account (10) instead | |
| 0.5 | Pick the site folder: a plain local folder such as `C:\Users\<name>\Documents\Websites\<site>`. **Not** inside Google Drive or OneDrive (git history and `node_modules` don't belong in a synced folder), not the home folder, not a drive root | |
| 0.6 | Pick the backup folder: a folder in Google Drive for desktop (`backup-folder` guide), e.g. `G:\My Drive\Website backups`. This also finishes the M7 manual check, which ran with a local folder on the Mac (D71) | |

## 1. Laptop prerequisites (owner, with Claude's guides)

| # | Step | Alternative after two failed tries | Result |
|---|------|------------------------------------|--------|
| 1.1 | Note the Windows version (**Start** → **Settings** → **System** → **About**) and whether antivirus software with "HTTPS scanning" or a company proxy is installed (D64: Node doesn't trust their certificates) | — | |
| 1.2 | Install or update **Claude Desktop** from claude.com/download and sign in. 📷 Does the message box show **Chat** and **Cowork** (legacy) or neither (unified)? Write it down: it decides step 3 | Claude in a browser can still add the plugin (step 2), but the website tools need Desktop | |
| 1.3 | Install **Node.js** with guide `node-windows`, Option A (winget). 📷 Confirm the installer screens if Option B is used (the guide asks for this) | Option B (the `.msi` from nodejs.org) | |
| 1.4 | Install **Git for Windows** with guide `git-windows` | The guide's other option | |
| 1.5 | Quit Claude completely (the icon by the clock → **Quit**) and open it again, so it sees Node and Git (`bootstrap` guide, step 4) | Restart Windows | |

## 2. Install the plugin (owner, developer watching)

| # | Step | Alternative after two failed tries | Result |
|---|------|------------------------------------|--------|
| 2.1 | 📷 In Claude Desktop, open **Customize** → **Plugins** (some versions: **Plugins** or **Explore** in the sidebar). Web: claude.ai/customize/plugins | The web address in a browser | |
| 2.2 | 📷 **Add** → **Add marketplace** → `rsiebenschein/raf-marketplace`. The repository is private, so the dialog asks to **Connect GitHub** / **Install the Claude GitHub App** and give it access to the repository | 2.3 (upload) | |
| 2.3 | *(only if 2.2 failed twice)* 📷 **Add** → **Upload plugin** → the zip from 0.2. No automatic updates: a new zip replaces it | Developer installs it in the Code tab with `/plugin` (14) and the pilot continues there (step 3.4) | |
| 2.4 | 📷 Open the plugin **Raf's Cloudflare Website Creator** and add / install it (Anthropic's pages say **Add** and **Install**; use what the screen shows). Check it lists two skills and a connector marked **Runs in each session** (the local server) | — | |
| 2.5 | Note the version shown (0.9.0) | — | |

## 3. Does Claude see the website tools? (the pilot's main question)

| # | Step | Alternative after two failed tries | Result |
|---|------|------------------------------------|--------|
| 3.1 | Make the site folder from 0.5 in File Explorer (empty) | — | |
| 3.2 | 📷 Give Claude the folder. Legacy: select **Cowork**, then **Project or folder** below the message box → **Add folder**. Unified: start a new conversation in Claude Desktop and connect the folder (look for the same **Project or folder** picker; take the screenshot first). If it shows **Setting up Claude's workspace…**, wait | — | |
| 3.3 | Say **"check my website setup"**. ✅ when Claude calls `check_setup` (the plugin's tool), not its own shell. Note: unified or legacy, how long the first start took, any permission prompt and its exact wording | `bootstrap` guide (Claude must not use its own shell to judge Node, see "Where things run") | |
| 3.4 | *(only if 3.3 failed twice)* Switch to the **Code** tab, open the same folder in a local session, check that `cf-website-creator` is enabled (**+** → **Plugins** / **Manage plugins**; an account plugin appears as `cf-website-creator@synced`), and say "check my website setup" again. Record which surface worked: this decides what 14 and the skill tell owners | — | |
| 3.5 | Permission mode: start in **Manual** (Cowork: **Manually approve**) so the owner sees each tool once; note how many prompts appear and whether **Always allow** is offered for the plugin's tools | — | |

## 4. Setup with `check_setup` / `setup_wizard` (direct mode)

Claude follows `check_setup`'s next item each time; this is the expected order. Each line ends with Claude re-running `check_setup`.

| # | Check id | What happens | Guide | Result |
|---|----------|--------------|-------|--------|
| 4.1 | `node`, `git` | Pass after step 1 (Node ≥ 22.23.4) | `node-windows`, `git-windows` | |
| 4.2 | `site`, `site.git` | New folder: Claude goes on to the interview (step 5); the setup items below come back after `create_site` | — | |
| 4.3 | `git.identity` | `setup_wizard` step `git-identity` with the owner's name and email (or `create_site` asks) | `git-identity` | |
| 4.4 | `env` | `setup_wizard` step `open-env` opens `%USERPROFILE%\.cf-website-creator\sites\<site>.env` in **Notepad**. Check that `DEPLOY_MODE=direct` | `env-file` | |
| 4.5 | `cloudflare.token`, `cloudflare.account` | 📷 The owner makes the API token on Cloudflare and pastes it **into Notepad**, saves, and Claude re-checks | `cloudflare-token`, `cloudflare-account` | |
| 4.6 | `cloudflare.subdomain` | A brand-new account: the owner picks a workers.dev name, `setup_wizard` step `register-subdomain` | `cloudflare-account` | |
| 4.7 | `github.repo`, `github.auth`, `github.push` | 📷 The owner makes the private repository and a fine-grained token (Contents read/write) into Notepad. Note whether `github.push` reports a read-only token correctly (M2 open item) | `github-repo`, `github-auth-https` | |
| 4.8 | `backup.dir` | Optional: set `BACKUP_DIR` to the Drive folder from 0.6 | `backup-folder` | |
| 4.9 | `site.dependencies`, `site.preview-urls` | `setup_wizard` steps `install-dependencies` (`npm ci`; can take minutes) and `enable-preview-urls`. Note any npm warning about install scripts not run: npm 11 skips `esbuild`'s and `workerd`'s postinstall unless approved (seen on the Mac, D73); the build and upload still worked there | — | |
| 4.10 | All green | `check_setup` reports ready | — | |

## 5. First site in direct mode

| # | Say (owner) | Expect | Result |
|---|-------------|--------|--------|
| 5.1 | "Make me a website for …" | `new-site` prompt → `detect_site` (empty folder) → `start_site_interview`: a few questions at a time, a preset with its menu, and about three of the 10 looks chosen to fit the owner's mood (D72) | |
| 5.2 | "Yes, create it" | `create_site`; then setup items from step 4 | |
| 5.3 | "Show me a draft" | `build_site` → `upload_draft` → a draft link (`<id>-<site>.<subdomain>.workers.dev`). The first upload also puts the "being prepared" page live (D58). A brand-new address can take a few minutes (D62) | |
| 5.4 | Open the draft link in Edge | The **Try a look (draft only)** picker; switch between the chosen looks; `?theme=night` in the address also works | |
| 5.5 | "Show me the other looks" / "I like Garden with a darker green" | `list_themes` shows all 10; `set_theme` adds one or adjusts it; a new draft | |
| 5.6 | "Add a page about … under …" | `add_page` / `add_menu_section`; pushed to GitHub (check the repository in the browser) | |
| 5.7 | "Add this photo" (a phone picture in Downloads) | `add_image`: a WebP in `public/images/…`, the original in the backup folder (12). HEIC needs converting first on Windows (D53) | |
| 5.8 | "Publish it" | `publish` asks first; after yes the live address shows the site; **a `published` zip appears in the Drive folder** (M7 check) | |
| 5.9 | "Make a backup" / "What backups are there?" | `backup_now`, then `list_backups` (newest first); open one zip from Drive in File Explorer | |
| 5.10 | "Undo the last change" → draft → publish | `restore_version`, a new draft, `publish` | |
| 5.11 | "Go back to what was live before" | `list_live_versions`, `rollback_live` asks first; the files follow (D61) | |
| 5.12 | Close Claude Desktop, open it, ask "what does my website look like now?" | The site is found again (`detect_site` / `list_sites`) | |

## 6. After the pilot (developer)

- Turn the Result column into decisions (from D74) and guide fixes: screen names that differed, steps that took two tries, the surface that worked (step 3), npm install-script prompts, certificate problems.
- Update 14 (surfaces, unified Claude), `bootstrap` (step 3), `node-windows` (installer screens), and close G6 (Claude Code / Desktop prerequisites on Windows).
- Mark M8 done in 11 when steps 2–5 passed on the laptop.
