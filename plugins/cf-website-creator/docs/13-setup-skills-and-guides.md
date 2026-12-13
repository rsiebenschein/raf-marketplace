# 13 — Setup Skills & Guides (loaded only when something is missing)

## Problem

Setup help (install git, install Node, GitHub auth, SSH keys, Cloudflare, `.env`) is long and only needed once, or never, on a machine that's ready. It shouldn't sit in Claude's context every session. And the MCP server can't help with everything: **if Node is missing, the MCP server can't start**, so it can't report that Node is missing.

## Two layers

| Layer | Runs on | Covers | Triggered by |
|-------|---------|--------|--------------|
| **0. Bootstrap** (skill only, no dependencies) | Claude itself, using the shell it already has (Claude Code / Cowork) | MCP server not connected → Node missing or too old, plugin not installed/enabled, client needs a restart | The main skill's rule: *"If the website-creator tools are unavailable, load the setup skill and run the bootstrap check."* |
| **1. Runtime** (MCP) | `check_setup` / `setup_wizard` tools | Git, git identity, GitHub auth (token or SSH), repo, `.env`, Cloudflare token/account/subdomain, backup folder, site dependencies | Every failing check returns a **guide id**; Claude loads only that guide |

## Skills in the plugin

```
plugins/cf-website-creator/skills/
├── website-creator/
│   └── SKILL.md              main workflow (small). One line routes to website-setup when tools are missing or a check fails
└── website-setup/
    ├── SKILL.md              short router: check id + OS → guide file. Never inlines the guides
    └── guides/
        ├── bootstrap.md              detect OS; is the MCP connected? → node guide or plugin enable/restart
        ├── node-macos.md             Homebrew or nodejs.org installer, verify, restart Claude
        ├── node-windows.md           winget OpenJS.NodeJS.LTS or installer, PATH, restart Claude
        ├── git-macos.md              xcode-select --install (or brew), verify
        ├── git-windows.md            winget Git.Git, installer choices to accept, verify in a new terminal
        ├── git-identity.md           user.name / user.email (set per repo by the MCP)
        ├── github-auth-https.md      fine-grained token for one repo (default, recommended for non-developers)
        ├── github-auth-ssh.md        existing keys, choosing a key, creating one, adding it to GitHub
        ├── github-repo.md            create a private repo (web UI or `gh repo create`), connect remote
        ├── env-file.md               where the file lives, open in editor, never paste secrets in chat
        ├── cloudflare-account.md     the verified walkthrough from doc 10, current dashboard labels
        ├── cloudflare-token.md       Start from scratch → Account policy → Workers Scripts: Edit
        └── backup-folder.md          Google Drive for Desktop, choosing BACKUP_DIR per OS
```

How "only when missing" works:
- **Skills load by description.** `website-setup`'s description says it's for missing tools and failed setup checks, so it stays unloaded on a healthy machine. Only its name and description cost context.
- **Progressive disclosure inside the skill.** `SKILL.md` is a small router table. Claude opens one `guides/*.md` file, the one for the failing check on the current OS, and never the rest.
- **Deterministic trigger from the MCP.** `check_setup` doesn't rely on Claude guessing. Each failing item includes `guide: "git-windows"` and the instruction to load it. Tool `get_setup_guide(id)` returns the same file's text, read from the plugin folder (single source), for clients where the skill didn't load.
- **Bootstrap without Node.** Layer 0 uses only Claude's own shell (`node --version`, `git --version`), so it works on a bare machine.

## GitHub authentication: HTTPS token vs SSH

| | HTTPS + fine-grained token (default) | SSH key |
|-|--------------------------------------|---------|
| Best for | Non-developers (the owner) | Developers who already use SSH |
| Scope | **One repo**, Contents read/write | Every repo the GitHub account can reach |
| Where the secret lives | Site `.env`. The MCP passes it per command (`http.extraHeader`), so nothing is written to git config | `~/.ssh/` key, plus ssh-agent / Keychain |
| Setup | Create token, paste into `.env` | Create key, add it to GitHub, maybe edit `~/.ssh/config` |

The MCP picks the method from the repo's remote URL (`https://` vs `git@`), or from `GIT_AUTH=https|ssh` in `.env`.

### SSH checks (`github-auth-ssh` guide)

| Check | Command (arg array, never a shell string) | Meaning |
|-------|-------------------------------------------|---------|
| Which key would be used for GitHub | `ssh -G github.com` → read `identityfile` lines, plus any `Host` alias in the remote URL | Answers "which SSH key?" |
| Is that key accepted | `ssh -T git@github.com` (or the alias). Exit code 1 + "successfully authenticated" = OK | GitHub greets the account name, so we can show *which* account |
| Keys present | List `~/.ssh/*.pub` | Offer to reuse one, or create one |
| Several GitHub accounts | `~/.ssh/config` `Host github-personal` alias + remote `git@github-personal:owner/repo.git` | Guide explains it; MCP never edits `~/.ssh/config` without approval |
| No key | `ssh-keygen -t ecdsa -b 384 -C "<email>"` (GitHub's current example, 2026-12; ed25519 also accepted) → add the `.pub` at GitHub → Settings → SSH and GPG keys | Human pastes the public key into GitHub; the private key never leaves the machine |
| Windows agent | Admin PowerShell: `Get-Service -Name ssh-agent \| Set-Service -StartupType Manual`, `Start-Service ssh-agent` (GitHub docs, 2026-12) | Otherwise Windows asks for the passphrase every time |

## Check → guide map

Implemented in M2 (D37). Each check has a stable id; its status (`ok` / `missing` / `broken`) says what's wrong, so `node.missing` / `node.outdated` above are `node` + missing / broken, and `env.missing` / `env.incomplete` are `env` + missing / broken. Every item also carries `explanation`, `fix`, `humanMustAct`, and when failing a `guide` and the `setup_wizard` step that helps (`wizardStep`). Checks that can't run yet because an earlier one failed are listed under `skipped` with the check they wait for.

| Check id | Guide | Who acts | Wizard step |
|----------|-------|----------|-------------|
| (`mcp.unavailable`: no tools) | bootstrap | Claude (diagnose) → human (install/restart) | — |
| `node` | node-macos / node-windows | Human installs; Claude verifies | `detect-tools` |
| `git` (missing, or older than 2.31) | git-macos / git-windows | Human installs; Claude verifies | `detect-tools` |
| `site` | (none: `detect_site`) | MCP, or human says where the folder went | — |
| `env` | env-file | MCP creates the file; human fills in secrets | `create-env` / `open-env` |
| `env.site-folder` (SITE_SOURCE_DIR ≠ site folder) | env-file | Human corrects the line | `open-env` |
| `site.git` | (none: `init_site_git`) | MCP | — |
| `git.identity` | git-identity | MCP sets it per repo | `git-identity` |
| `site.dependencies` (packages not installed, lockfile missing or newer than the install; M3) | (none) | MCP runs `npm ci` | `install-dependencies` |
| `site.preview-urls` (`preview_urls` not true, or no `wrangler.jsonc`; M3) | (none) | MCP edits or writes `wrangler.jsonc` | `enable-preview-urls` |
| `cloudflare.token` | cloudflare-token | Human | `open-env`, then `verify-cloudflare` |
| `cloudflare.account` | cloudflare-account (or cloudflare-token when the permission is missing) | Human | `open-env` |
| `cloudflare.subdomain` | cloudflare-account | MCP registers it via the API after asking for a name | `register-subdomain` |
| `github.auth` | github-auth-https or github-auth-ssh | Human creates token/key | `open-env`, then `verify-github` |
| `github.repo` | github-repo | Human (or `gh` if logged in) | `open-env` |
| `github.push` (HTTPS only) | github-auth-https | Human fixes the token permission | `open-env` |
| `backup.dir` (optional) | backup-folder | Human picks; MCP verifies | `open-env` |

## Rules for every guide

- One OS per file (or clearly split sections). Numbered steps that name what's **on screen**, with nothing assumed. The Cloudflare walkthrough showed that vague steps frustrate people.
- End with a **verify** step Claude runs, then re-run `check_setup`.
- Say when a restart of Claude is needed (after installing Node or git, so PATH is picked up).
- Never ask for secrets in chat.
- Date-stamp UI-dependent steps ("dashboard as of 2026-12") so stale guides are easy to spot.
