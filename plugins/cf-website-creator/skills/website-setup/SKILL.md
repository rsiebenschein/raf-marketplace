---
name: website-setup
description: Fixes a missing or broken setup for Raf's Cloudflare Website Creator. Use when the website-creator tools (detect_site, check_setup) are unavailable, when check_setup or setup_wizard reports a failing item with a guide id, or when the owner asks to set up Node, Git, GitHub, Cloudflare, the settings (.env) file or a backup folder. Not needed on a machine that is already set up.
---

# Website setup (router)

This skill is a router. **Never read every guide.** Work out which check failed and on which OS, then open **one** file from `guides/` and follow it.

## Layer 0: the website tools are missing

If tools such as `detect_site` or `check_setup` aren't available, the plugin's server isn't running (usually Node.js is missing, or Claude needs a restart). Open `guides/bootstrap.md`. It needs nothing but Claude's own shell.

## Layer 1: a check failed

Call `check_setup` (or `setup_wizard` with step `next`). Each failing item has an `id`, a `status` (`missing` or `broken`), a plain-language `fix`, `humanMustAct`, and usually a `guide`. Open the guide it names. The table is the same map, for when you only know the check:

| Check id | Status | macOS guide | Windows guide | Who acts |
|----------|--------|-------------|---------------|----------|
| (tools unavailable) | | `bootstrap` | `bootstrap` | Claude diagnoses, owner installs or restarts |
| `node` | missing / broken (too old) | `node-macos` | `node-windows` | Owner installs, Claude verifies |
| `git` | missing / broken (too old) | `git-macos` | `git-windows` | Owner installs, Claude verifies |
| `git.identity` | missing | `git-identity` | `git-identity` | `setup_wizard` step `git-identity` |
| `env` | missing / broken | `env-file` | `env-file` | Wizard creates and opens the file, owner fills in |
| `env.site-folder` | broken | `env-file` | `env-file` | Owner corrects SITE_SOURCE_DIR |
| `github.auth` / `github.push` (GIT_AUTH=https) | missing / broken | `github-auth-https` | `github-auth-https` | Owner creates the token |
| `github.auth` (GIT_AUTH=ssh) | broken | `github-auth-ssh` | `github-auth-ssh` | Owner creates or adds a key |
| `github.repo` | missing / broken | `github-repo` | `github-repo` | Owner creates the repository |
| `cloudflare.token` | missing / broken | `cloudflare-token` | `cloudflare-token` | Owner creates the token |
| `cloudflare.account` | missing / broken | `cloudflare-account` (or `cloudflare-token` when the item says so) | same | Owner |
| `cloudflare.builds` (git mode) | missing / broken | `workers-builds` (or `cloudflare-token` when the item says so) | same | `setup_wizard` step `create-worker` when the Worker is missing, then the owner connects it in the dashboard; `verify-workers-builds` re-checks |
| `cloudflare.builds` (direct mode) | broken | `workers-builds` ("Disconnect") | same | Owner disconnects the repository or switches to git mode |
| `cloudflare.subdomain` | missing | `cloudflare-account` | `cloudflare-account` | `setup_wizard` step `register-subdomain` after the owner picks a name |
| `backup.dir` (optional) | missing / broken | `backup-folder` | `backup-folder` | Owner picks a folder |
| `site` / `site.git` | missing / broken | (no guide) | (no guide) | Follow the item's `fix`: `detect_site`, `init_site_git` |
| `site.dependencies` | missing / broken | (no guide) | (no guide) | `setup_wizard` step `install-dependencies` (runs `npm ci`; needs the internet) |
| `site.preview-urls` | missing / broken | (no guide) | (no guide) | `setup_wizard` step `enable-preview-urls` |

If the guide file can't be opened, call `get_setup_guide` with the same id: it returns the same text.

## Rules

- One fix at a time: do the step, then call `check_setup` (or the wizard, which re-checks by itself) before moving on.
- **Secrets never go through the chat.** Never ask for a token or password. The owner pastes keys into the settings file that `setup_wizard` step `open-env` opens. If the owner pastes a key into the chat anyway, don't use or repeat it: tell them it was exposed, ask them to delete it and create a new one, and open the settings file for the new one.
- Tell the owner when Claude must be restarted (after installing Node.js or Git).
- Keep replies plain and short: the owner may not be technical.
- Reply in the owner's language and translate the guide's steps as you go. Screens show their labels in the owner's language: name the button the owner's screenshot shows, not the English label from the guide.
