import { existsSync } from 'node:fs';
import path from 'node:path';
import { NoSiteHistoryError } from '../history/errors.js';
import { listSiteVersions, type SiteVersion } from '../history/versions.js';
import { logTechnicalDetail } from '../logging/technicalLog.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { requireBackupSettings, type BackupSettings } from './backupSettings.js';
import { BackupFolderNotSetError, BackupFolderUnavailableError, SnapshotWriteFailedError } from './errors.js';
import { ensureSnapshotsFolder, listSiteSnapshots, removeExpiredDailySnapshots } from './snapshotFolder.js';
import { localStamp, snapshotFileName, type NamedSnapshot, type SnapshotKind } from './snapshotNames.js';
import { writeSnapshotZip } from './snapshotZip.js';

/** Layer 2 of 04: dated zips of saved versions in BACKUP_DIR (D69). */
export interface SnapshotSite {
  folder: string;
  siteId: string;
}

export type SnapshotDependencies = Pick<ServerDependencies, 'locations' | 'now' | 'gitExecutable'>;

export interface SavedSnapshot {
  file: string;
  version: string;
  description: string;
  /** The same version was already saved under this name this minute: nothing new was written. */
  alreadyThere: boolean;
  /** Daily copies removed by retention just now. */
  removedOld: string[];
  keepDays: number;
}

/** Automatic copies never fail the change, publish or rollback that triggered them. */
export type SnapshotOutcome =
  | { status: 'saved'; snapshot: SavedSnapshot }
  | { status: 'not-due' }
  | { status: 'not-configured' }
  | { status: 'failed'; message: string };

export interface SiteBackups {
  folder: string;
  keepDays: number;
  snapshots: NamedSnapshot[];
}

interface SnapshotPlan {
  site: SnapshotSite;
  kind: SnapshotKind;
  head: SiteVersion;
  settings: BackupSettings;
  snapshotsFolder: string;
}

/** A zip of the latest saved version, now; throws the backup errors (backup_now explains them). */
export async function takeSnapshot(site: SnapshotSite, kind: SnapshotKind, dependencies: SnapshotDependencies): Promise<SavedSnapshot> {
  const settings = await requireBackupSettings(site.siteId, dependencies.locations);
  const snapshotsFolder = await ensureSnapshotsFolder(settings);
  const head = await requireLatestVersion(site.folder, dependencies.gitExecutable);
  return writeAndApplyRetention({ site, kind, head, settings, snapshotsFolder }, dependencies);
}

/** After a publish or rollback: a copy of what went live, reported rather than thrown. */
export function snapshotQuietly(site: SnapshotSite, kind: SnapshotKind, dependencies: SnapshotDependencies): Promise<SnapshotOutcome> {
  return reportInsteadOfThrowing(async () => ({ status: 'saved', snapshot: await takeSnapshot(site, kind, dependencies) }));
}

/** After a saved change: at most one daily copy per day, and only when the newest copy holds another version. */
export function dailySnapshotIfDue(site: SnapshotSite, dependencies: SnapshotDependencies): Promise<SnapshotOutcome> {
  return reportInsteadOfThrowing(async () => {
    const settings = await requireBackupSettings(site.siteId, dependencies.locations);
    const snapshotsFolder = await ensureSnapshotsFolder(settings);
    const head = await requireLatestVersion(site.folder, dependencies.gitExecutable);
    const [newest] = await listSiteSnapshots(snapshotsFolder, site.siteId);
    if (newest !== undefined && (newest.day === localStamp(dependencies.now()).day || head.fullId.startsWith(newest.commit))) {
      return { status: 'not-due' };
    }
    return { status: 'saved', snapshot: await writeAndApplyRetention({ site, kind: 'daily', head, settings, snapshotsFolder }, dependencies) };
  });
}

export async function listSiteBackups(siteId: string, dependencies: SnapshotDependencies): Promise<SiteBackups> {
  const settings = await requireBackupSettings(siteId, dependencies.locations);
  const snapshotsFolder = await ensureSnapshotsFolder(settings);
  return { folder: snapshotsFolder, keepDays: settings.keepDays, snapshots: await listSiteSnapshots(snapshotsFolder, siteId) };
}

async function writeAndApplyRetention(plan: SnapshotPlan, dependencies: SnapshotDependencies): Promise<SavedSnapshot> {
  const { site, kind, head, settings, snapshotsFolder } = plan;
  const now = dependencies.now();
  const file = path.join(snapshotsFolder, snapshotFileName({ siteId: site.siteId, kind, commit: head.fullId, description: head.description, at: now }));
  const alreadyThere = existsSync(file);
  if (!alreadyThere) {
    await writeSnapshotZip({ siteFolder: site.folder, commit: head.fullId, prefix: site.siteId, target: file, gitExecutable: dependencies.gitExecutable });
  }
  const removedOld = await removeExpiredDailySnapshots(snapshotsFolder, site.siteId, { today: localStamp(now).day, keepDays: settings.keepDays });
  return { file, version: head.version, description: head.description, alreadyThere, removedOld, keepDays: settings.keepDays };
}

async function requireLatestVersion(folder: string, gitExecutable: string): Promise<SiteVersion> {
  const [head] = await listSiteVersions(folder, gitExecutable, 1);
  if (head === undefined) {
    throw new NoSiteHistoryError(folder);
  }
  return head;
}

async function reportInsteadOfThrowing(run: () => Promise<SnapshotOutcome>): Promise<SnapshotOutcome> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof BackupFolderNotSetError) {
      return { status: 'not-configured' };
    }
    if (error instanceof BackupFolderUnavailableError || error instanceof SnapshotWriteFailedError) {
      logTechnicalDetail(error);
      return { status: 'failed', message: error.ownerMessage };
    }
    throw error;
  }
}
