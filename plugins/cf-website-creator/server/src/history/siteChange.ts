import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { dailySnapshotIfDue, type SnapshotOutcome } from '../backup/siteSnapshots.js';
import { assertExistingFolder } from '../config/folderPaths.js';
import { NotAManagedSiteError } from '../config/errors.js';
import { CHANGELOG_RELATIVE_PATH } from '../config/siteLayout.js';
import { hasSiteManifest, readSiteManifest, type SiteManifest } from '../config/siteManifest.js';
import { writeSiteSummary } from '../config/siteSummary.js';
import { hasErrorCode } from '../errors/siteError.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { addChangelogEntry } from './changelog.js';
import { NoSiteHistoryError } from './errors.js';
import { pushToGitHub, readBackupRemote, type BackupOutcome, type BackupRemote } from './githubBackup.js';
import { syncFromGitHub, type SyncOutcome } from './githubSync.js';
import { hasGitRepository } from './gitRepository.js';
import { discardUnsavedEdits, hasPendingChanges, snapshotAllChanges } from './snapshot.js';

export const OUTSIDE_CHANGES_MESSAGE = 'Saved changes made outside Claude';

/** A managed site with a history: the only kind of folder the editing tools change. */
export interface EditableSite {
  folder: string;
  manifest: SiteManifest;
}

/** One change: what it does, and its plain-language description (also the commit and CHANGELOG line). */
export interface SiteChange<T> {
  apply: () => Promise<T>;
  describe: (result: T) => string;
  /** A machine-readable line kept in the commit message only (not the CHANGELOG), e.g. Cloudflare-Deployment: …. */
  trailer?: (result: T) => string;
}

export interface SavedChange {
  version: string;
  description: string;
  savedOutsideChanges: boolean;
  sync: SyncOutcome | 'already-synced';
  backup: BackupOutcome;
  /** The daily zip in the backup folder (04): made after the first change of a day. */
  snapshot: SnapshotOutcome;
}

export async function requireEditableSite(folder: string): Promise<EditableSite> {
  const resolved = await assertExistingFolder(folder);
  if (!hasSiteManifest(resolved)) {
    throw new NotAManagedSiteError(resolved);
  }
  if (!hasGitRepository(resolved)) {
    throw new NoSiteHistoryError(resolved);
  }
  return { folder: resolved, manifest: await readSiteManifest(resolved) };
}

/**
 * Every change goes through here (03, 04): save anything changed outside Claude first, bring the
 * site up to date from GitHub once per session (G3), apply (undone on failure), add the CHANGELOG
 * line, regenerate the summary, commit, back up to GitHub, and once a day zip it into the backup folder.
 */
export async function saveSiteChange<T>(site: EditableSite, change: SiteChange<T>, dependencies: ServerDependencies): Promise<{ result: T; saved: SavedChange }> {
  const remote = await readBackupRemote(site.manifest.siteId, { locations: dependencies.locations, githubWeb: dependencies.endpoints.githubWeb });
  const savedOutsideChanges = await snapshotOutsideChanges(site.folder, dependencies.gitExecutable);
  const sync = await syncOncePerSession(site.folder, remote, dependencies);
  const result = await applyOrDiscard(site.folder, change.apply, dependencies.gitExecutable);
  const description = change.describe(result);
  const version = await recordChange(site.folder, { description, trailer: change.trailer?.(result) }, dependencies);
  const backup = await pushToGitHub(site.folder, remote, dependencies.gitExecutable);
  const snapshot = await dailySnapshotIfDue({ folder: site.folder, siteId: site.manifest.siteId }, dependencies);
  return { result, saved: { version, description, savedOutsideChanges, sync, backup, snapshot } };
}

/** Commits anything changed outside Claude as its own version; true when there was something to save. */
export async function snapshotOutsideChanges(folder: string, gitExecutable: string): Promise<boolean> {
  if (!(await hasPendingChanges(folder, gitExecutable))) {
    return false;
  }
  await snapshotAllChanges(folder, OUTSIDE_CHANGES_MESSAGE, gitExecutable);
  return true;
}

async function syncOncePerSession(folder: string, remote: BackupRemote, dependencies: ServerDependencies): Promise<SavedChange['sync']> {
  if (dependencies.sessions.isSynced(folder)) {
    return 'already-synced';
  }
  const outcome = await syncFromGitHub(folder, remote, dependencies.gitExecutable);
  if (outcome !== 'unreachable') {
    dependencies.sessions.markSynced(folder);
  }
  return outcome;
}

/** Any failure puts the files back exactly as they were saved a moment ago, then reports the error. */
async function applyOrDiscard<T>(folder: string, apply: () => Promise<T>, gitExecutable: string): Promise<T> {
  try {
    return await apply();
  } catch (error) {
    await discardUnsavedEdits(folder, gitExecutable);
    throw error;
  }
}

async function recordChange(folder: string, record: { description: string; trailer: string | undefined }, dependencies: ServerDependencies): Promise<string> {
  const now = dependencies.now();
  await prependChangelogLine(folder, now.toISOString().slice(0, 10), record.description);
  await writeSiteSummary(folder, now);
  const message = record.trailer === undefined ? record.description : `${record.description}\n\n${record.trailer}`;
  const snapshot = await snapshotAllChanges(folder, message, dependencies.gitExecutable);
  return snapshot.commit;
}

async function prependChangelogLine(folder: string, date: string, description: string): Promise<void> {
  const changelogPath = path.join(folder, CHANGELOG_RELATIVE_PATH);
  await writeFile(changelogPath, addChangelogEntry(await readTextIfPresent(changelogPath), date, description), 'utf8');
}

async function readTextIfPresent(filePath: string): Promise<string | undefined> {
  try {
    return await readFile(filePath, 'utf8');
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT')) {
      return undefined;
    }
    throw error;
  }
}
