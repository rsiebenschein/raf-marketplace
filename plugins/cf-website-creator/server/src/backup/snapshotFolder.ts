import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { hasErrorCode } from '../errors/siteError.js';
import { BackupFolderUnavailableError, SnapshotWriteFailedError } from './errors.js';
import { SNAPSHOTS_FOLDER_NAME, type BackupSettings } from './backupSettings.js';
import { daysBetween, parseSnapshotFileName, type NamedSnapshot } from './snapshotNames.js';

const WRITE_DENIED_CODES = ['EACCES', 'EPERM', 'EROFS', 'ENOSPC'];
const MISSING_CODES = ['ENOENT', 'ENOTDIR'];

/** BACKUP_DIR must exist (a Drive folder that isn't mounted must not be recreated locally); snapshots/ is made inside it. */
export async function ensureSnapshotsFolder(settings: BackupSettings): Promise<string> {
  await requireExistingFolder(settings.folder);
  const snapshots = path.join(settings.folder, SNAPSHOTS_FOLDER_NAME);
  try {
    await mkdir(snapshots, { recursive: true });
  } catch (error) {
    if (WRITE_DENIED_CODES.some((code) => hasErrorCode(error, code))) {
      throw new SnapshotWriteFailedError(snapshots, String(error), { cause: error });
    }
    throw error;
  }
  return snapshots;
}

async function requireExistingFolder(folder: string): Promise<void> {
  try {
    if (!(await stat(folder)).isDirectory()) {
      throw new BackupFolderUnavailableError(folder, 'is a file, not a folder');
    }
  } catch (error) {
    if (MISSING_CODES.some((code) => hasErrorCode(error, code))) {
      throw new BackupFolderUnavailableError(folder, 'does not exist');
    }
    throw error;
  }
}

/** This site's snapshots in the folder, newest first; other files and other sites' snapshots are ignored. */
export async function listSiteSnapshots(snapshotsFolder: string, siteId: string): Promise<NamedSnapshot[]> {
  const names = await readFolderNames(snapshotsFolder);
  return names.map(parseSnapshotFileName)
    .filter((snapshot): snapshot is NamedSnapshot => snapshot?.siteId === siteId)
    .sort((left, right) => sortKey(right).localeCompare(sortKey(left)));
}

async function readFolderNames(folder: string): Promise<string[]> {
  try {
    return await readdir(folder);
  } catch (error) {
    if (MISSING_CODES.some((code) => hasErrorCode(error, code))) {
      return [];
    }
    throw error;
  }
}

/** Seconds decide between copies made in the same minute; an HHMM name counts as second 00. */
function sortKey(snapshot: NamedSnapshot): string {
  return `${snapshot.day}_${snapshot.time.padEnd(6, '0')}_${snapshot.fileName}`;
}

/**
 * Retention (04): only daily copies older than keepDays are removed, never the newest snapshot, never
 * published or requested ones. No tool deletes backups (01 E8); this rule is the only thing that does.
 */
export async function removeExpiredDailySnapshots(snapshotsFolder: string, siteId: string, retention: { today: string; keepDays: number }): Promise<string[]> {
  const [, ...older] = await listSiteSnapshots(snapshotsFolder, siteId);
  const expired = older.filter((snapshot) => snapshot.kind === 'daily' && daysBetween(snapshot.day, retention.today) > retention.keepDays);
  const removed: string[] = [];
  for (const snapshot of expired) {
    if (await removeSnapshotFile(path.join(snapshotsFolder, snapshot.fileName))) {
      removed.push(snapshot.fileName);
    }
  }
  return removed;
}

/** A copy that can't be removed now (synced, locked) simply stays until the next time. */
async function removeSnapshotFile(filePath: string): Promise<boolean> {
  try {
    await rm(filePath);
    return true;
  } catch (error) {
    if ([...WRITE_DENIED_CODES, ...MISSING_CODES, 'EBUSY'].some((code) => hasErrorCode(error, code))) {
      return false;
    }
    throw error;
  }
}
