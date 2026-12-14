# 03 — Editing Assistant (Claude + MCP)

## Goal

The owner says, in Claude:
- "Add a page called *Upcoming Events* with my reading at the library on March 3rd."
- "Use this photo on the About page."
- "Make the headings a warmer color."
- "Show me a draft." → gets a link
- "Publish it." → live (or she clicks Deploy in the Cloudflare dashboard)
- "Undo what we did yesterday."

## Platform targets

| | Claude Code | Claude Desktop |
|-|-------------|----------------|
| **macOS** (developer) | ✅ | ✅ |
| **Windows** (the owner) | ✅ | ✅ (primary) |

## Architecture

```
┌─────────────── Claude Code  /  Claude Desktop ───────────────┐
│  Skill: "website-creator"  (workflow, tone, site conventions)     │
│  MCP server: "cf-website-creator" (stdio, Node/TypeScript)           │
└──────────────────────────────┬───────────────────────────────┘
                               │ reads config from
           ~/.cf-website-creator/sites/<id>.env   (outside site folder)
                               │
          ┌────────────────────┼─────────────────────┐
          ▼                    ▼                     ▼
   Site source folder    Backups folder         Cloudflare
   (hidden git inside)   (Google Drive sync)    via wrangler
```

### Why the MCP server holds the guardrails

A Skill is only instructions, and the model can skip a step. The **MCP server enforces** the rules in code: snapshot before change, file sandbox, no publish without a draft. The Skill and the server's own `instructions` field give Claude context: site layout, how to talk to a non-technical user, always draft first.

The server's instructions carry the essentials, so it works even where the Skill isn't installed.

### Why Node/TypeScript

- wrangler (Cloudflare CLI) and the site build are Node, so there is one runtime to install.
- It runs the same on Windows and macOS. Paths use `path`/`os.homedir()`, and nothing depends on a particular shell.
- Claude Desktop Extensions (`.mcpb`) can bundle a Node server.

## Installation per client

Distributed as a **Claude plugin** (MCP server + Skill + template) from this repo's plugin marketplace. One install covers Claude Code (CLI and the Desktop Code tab) and Desktop **Cowork**. Plain chat gets the Skill only, not the MCP. Details and the surface matrix: [11, Distribution & surfaces](11-mcp-build-plan.md#distribution--surfaces-checked-against-claude-docs-2026-12-13).

## Configuration (`.env`) — reusable for anyone

- One file per site at `~/.cf-website-creator/sites/<site-id>.env` (Windows: `%USERPROFILE%\.cf-website-creator\sites\...`), **outside** the site folder, so secrets never end up in git, backups or uploads. Registry and site selection: see 09.
- Overridable with env var `CF_WEBSITE_CREATOR_ENV=<path>`.
- Template: [`/.env.example`](../.env.example).
- First run: tool `check_setup` validates every value (folder exists, token works, account reachable, Node and wrangler present). It reports what's missing in plain language and points to copying `.env.example`.
- `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` are the exact names wrangler reads, so the server passes them straight through.

### Credentials

| Credential | Type | Scope | Required |
|------------|------|-------|----------|
| Cloudflare | API token (not OAuth: wrangler's OAuth login is interactive and expires) | Account → **Workers Scripts: Edit**, this account only | Mode A only |
| GitHub | Fine-grained PAT | Contents read/write on **one** private repo | **Yes**: backup push in both modes; deploy trigger in Mode B |
| Google Drive | None: uses the **Google Drive for Desktop** synced folder | — | Optional |

A leaked Cloudflare token could deploy to her site but not touch domain, DNS or billing. It can be revoked from the dashboard.

## MCP tools

| Tool | What it does | Guardrails |
|------|--------------|-----------|
| `check_setup` | Validates config and dependencies | Read-only; never prints secrets |
| `site_overview` | Pages, nav, settings, current draft/live versions | Read-only |
| `read_file` | Reads a file in the site source | Path must resolve inside the site root |
| `write_file` / `edit_file` | Changes pages, styles, settings | Inside the site root only; rejects symlinks, `.git`, build output; snapshot before the first change of a session |
| `add_image` | Copies a provided image, resizes/compresses to WebP, returns path + alt-text suggestion | Size cap |
| `delete_file` | Removes a page or image | Snapshot first; requires a confirm flag |
| `build_site` | Runs the build, returns errors in plain language | — |
| `preview_local` | Starts a local preview server, returns `http://localhost:...` | — |
| `upload_draft` | Build → `wrangler versions upload` → returns the Version URL | Never changes the live site |
| `publish` | Promote the latest **draft** (never-live version) to 100% | Draft's commit must match the current files; confirm flag |
| `list_versions` | Plain-language history: local snapshots + Cloudflare versions | Read-only |
| `restore_version` | Restores files to a past snapshot (snapshots current first) | History is never deleted |
| `list_live_versions` | Plain-language history of what was live, when and by whom (Cloudflare deployments + version messages + git) | Read-only |
| `rollback_live` | Make a **previously live** version live again, then sync the source files to its commit | Snapshot first; confirm flag |
| `backup_now` | Saves outside changes, then a zip of the latest saved version to `BACKUP_DIR/snapshots` (kept forever) | Never deletes anything (D69) |
| `list_backups` | The zip copies in the backup folder, newest first: when, why, which version | Read-only |

Navigation, page and theme tools are in [08](08-navigation-and-themes.md).

## Deploy modes (`DEPLOY_MODE` in `.env`)

The MCP's tools are the same in both modes. Only *how* `upload_draft` and `publish` work changes.

### Mode A: `direct` (the MCP uploads from the laptop)

```
edit → commit (hidden git) → build locally → wrangler versions upload → draft URL
publish → wrangler versions deploy   (or Deploy in the CF dashboard)
```

### Mode B: `git` (push to GitHub, Cloudflare builds)

```
edit → commit → push branch "draft"  → Cloudflare Workers Builds → draft Preview URL
publish → fast-forward "main" to "draft", push → Workers Builds → live
```

Use **Cloudflare's built-in git integration (Workers Builds)**, not a hand-written GitHub Action. Cloudflare already builds pushes to `main` for production and pushes to other branches as previews. A custom GitHub Action is only worth writing if we need extra steps (link checker, image audit).

### Comparison

| | A: direct | B: git |
|-|-----------|--------|
| Needed on the owner's laptop | Git, Node, npm packages, Astro build, wrangler, Cloudflare token | Git, the MCP, a GitHub token and a Cloudflare user token (D66) |
| Cloudflare token location | Laptop `.env` | Laptop `.env` too (D66): a user token with Workers Scripts Edit + Workers Builds Configuration Read, to see builds and roll back |
| Off-site backup | GitHub push after every snapshot (D24) | Same: the push *is* the deploy trigger |
| Time to draft URL | ~10–20 s | ~1–2 min (build queue); the MCP waits and polls for the URL |
| Build failures | Shown immediately, Claude fixes them | Read from the Workers Builds log (D65), Claude fixes them |
| Publish from the CF dashboard | Yes: deploy a version | Push to `main` via the MCP. Dashboard rollback still works |
| Moving parts | Fewer | GitHub + Workers Builds |
| Local preview without internet | Yes | Only if Node is installed |

### Recommendation

- **PoC: Mode A.** It has the fastest feedback loop while building the MCP on your Mac, with no CI to debug.
- **The owner's Windows laptop: Mode B is the likely target.** Her machine then needs no build toolchain (it still holds a Cloudflare token, D66). Off-site backup comes free, and Windows install problems mostly disappear.
- Build the deploy step behind one interface (`DeployStrategy` with `uploadDraft`, `publish`, `listVersions`, `rollback`) so switching is a `.env` change.

## Publish vs rollback (verified on the test account, 2026-12-13)

### Terms

| Term | Meaning | Example request |
|------|---------|-----------------|
| **Draft** | Uploaded version that has **never** been live; has its own draft link | "Show me a draft" |
| **Publish (promote)** | Make a **draft** live | "Looks good, publish it" |
| **Rollback** | Make a **previously live** version live again | "Go back to how it was yesterday", "undo the last publish", "bring back the old homepage" |
| **Restore files** | Reset the *source files* to an earlier snapshot (git), usually followed by a new draft | "Undo the changes we made this morning" |

To Cloudflare, publish and rollback are the same operation: a new deployment sending 100% of traffic to version X. The MCP tells them apart by checking whether X appears in the deployment history. It uses the right word with the owner and asks for confirmation if the request is ambiguous ("Do you mean the version that was live yesterday at 3 PM, *Added Events page*?").

### How the MCP finds "the old one"

| Source | Used for |
|--------|----------|
| Cloudflare deployment history (`GET …/workers/scripts/:name/deployments`) | What was live, when, and who did it (`dash`, `wrangler`, `api`) |
| Version message (`versions upload --message`, or the `workers/message` annotation) | Plain-language label written by the MCP, e.g. "Added Events page" |
| Version tag = **git commit SHA** | Links every Cloudflare version to the exact source files |
| Local git log + CHANGELOG | Matches descriptions like "the one with the red header" |

`list_live_versions` shows the owner something like: *"Live now: Added Events page (today 3:12 PM). Before that: New author photo (Dec 10), First version (Dec 6)."*

### Rules

| Rule | Why |
|------|-----|
| Always read the **current live state from Cloudflare**, never assume the MCP's last action | The owner (or the developer) may have clicked Promote or Rollback in the dashboard. The history shows `source: dash` |
| After a rollback, **sync the source files**: restore the git commit tagged on that version (snapshot current files first), then tell her | Otherwise the next edit builds on the newer files and quietly brings back what she rolled away from |
| `publish` promotes only a draft whose commit matches the current files | What she approved is exactly what goes live |
| Version older than Cloudflare's 100-version window | Rebuild from its git commit → new draft → publish. Explained as "bringing back an older version" |
| Rollback and publish need an explicit yes in the conversation | Outward-facing change |

### Mechanism

Prefer the **REST API** for publish, rollback and history (`POST …/deployments` with one version at 100%), because it's verified and avoids shelling out. Use wrangler (or `cf`) only for `versions upload`, which bundles the assets. Rollback via `wrangler rollback <id>` is also verified.

**Built in M5 (D57–D63):** wrangler from the site's own `node_modules` for `versions upload` (and, for a site's very first upload, a placeholder `deploy` that creates the Worker, D58); the REST API for everything else. Every upload, publish and rollback ends with a health check with backoff (G9).

## Workflow

```
ask  →  snapshot  →  edit files  →  validate/build  →  upload_draft  →  the owner reviews link
                                              ↑ fail: Claude fixes or restores
review OK  →  publish  (Cloudflare's deployment history + the version's commit tag are the record, D60)
```

## Open items

- Which Claude plan does the owner have? This determines Skills availability in Desktop.
- How much design freedom should she have: content and colors only, or full layout?
