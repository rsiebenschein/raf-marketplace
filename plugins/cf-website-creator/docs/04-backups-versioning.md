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

## As built (M7, D69)

- **Where**: `BACKUP_DIR/snapshots/` (original photos go to `BACKUP_DIR/originals/`, 12). `BACKUP_DIR` must already exist: a Drive folder that isn't mounted is reported, never recreated locally.
- **What**: `git archive` of one saved version, under a top folder named after the site. Only what the history holds, so never `node_modules`, `dist` or secrets. Written as `….zip.partial`, then renamed, so the sync never uploads half a file.
- **Name**: `<site>_<YYYY-MM-DD>_<HHMMSS>_<kind>_<commit8>_<description>.zip`, local time (v0.8.0 wrote `<HHMM>`; those still list, as second 00). Kinds: `published` (after every `publish` and `rollback_live`), `daily` (after the first saved change of a day, if the newest zip holds another version) and `manual` (`backup_now`).
- **Never in the way**: an automatic copy that can't be written becomes a plain note on the change or publish, never a failure. No backup folder set: nothing happens and nothing is said (`check_setup` lists it as optional).
- **Retention**: after each new zip, `daily` zips older than `BACKUP_KEEP_DAYS` are removed, never the newest zip, never `published` or `manual` ones, never another site's or any other file. No tool deletes backups (01 E8).
- **Restoring**: `restore_version` from the history is the normal way back; a zip is for a lost or broken computer (unzip it, or clone from GitHub).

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
   src/  content/  public/images/  data/ ...
~/Google Drive/My Drive/Website Backups/
   snapshots/jane-doe_2026-12-06_1512_published_3f2a9c1b_added-the-page-events-events.zip
   originals/2026-12-06-garden.jpg
   ...
~/.cf-website-creator/sites/<id>.env     ← config + secrets (Windows: %USERPROFILE%\.cf-website-creator\sites\)
```
