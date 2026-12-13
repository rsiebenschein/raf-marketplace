# 04 — Backups & Versioning (no git for the owner)

## Principle

Use real version control **under the hood**, but she only ever sees plain-language history ("Dec 6 — Added Events page") through the assistant. Three independent copies, so no single failure loses anything.

## Layers

| Layer | What | Where | Restore by |
|-------|------|-------|-----------|
| 1. Local history | Git repo in the site folder (git CLI, required), invisible to the owner; MCP auto-commits before and after every change, with a human-readable message. Tags on every publish. | Her laptop | Assistant `restore_version` |
| 2. Snapshot archives | A dated `.zip` of the site source on every publish (and daily if changed) | `BACKUP_DIR` from `.env`, e.g. a **Google Drive for Desktop** synced folder (`G:\My Drive\Website Backups` on Windows) | Unzip / assistant; works even if laptop dies |
| 3. Off-site repo | MCP **always** pushes to a **private** GitHub repo for the site after each snapshot (fine-grained token scoped to that repo). If offline, it queues and pushes later | GitHub | Developer clones anytime |
| 4. Host history | Cloudflare Workers keeps uploaded versions; any of the last 100 can be made live | Cloudflare | Dashboard Deploy/Rollback, or `rollback_live` |

Layer 3 is required (D24). It gives the developer a way to see exactly what changed and fix things remotely without touching her laptop.

## Why not just Google Drive?

Syncing a live git repo folder through Google Drive can corrupt the repo (partial syncs of `.git` internals). So: keep the **working folder outside** Drive, and copy **zip snapshots into** Drive. Drive also keeps its own file version history as a bonus.

## Retention

- Git: keep everything (text is tiny).
- Zips: keep all published versions; prune unpublished daily snapshots older than 90 days. Watch image sizes — compressing images on import (03, `add_image`) keeps zips small.

## What's NOT backed up

- Credentials (by design: they live in `~/.cf-website-creator/sites/<id>.env`, outside the folder).
- Build output (`dist/`) — reproducible from source.

## Folder layout (proposal)

```
~/AuthorWebsite/                 ← site source (hidden .git inside)
   src/  content/  public/images/  site.config.json ...
~/Google Drive/My Drive/Website Backups/
   2026-12-06_1512_published_added-events-page.zip
   ...
~/.cf-website-creator/sites/<id>.env     ← config + secrets (Windows: %USERPROFILE%\.cf-website-creator\sites\)
```
