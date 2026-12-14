import type { ConfigLocations } from '../config/locations.js';
import { readSiteEnvValues, usableEnvValue } from '../config/siteEnvValues.js';
import { BackupFolderNotSetError } from './errors.js';

/** Zip snapshots go into this sub-folder of BACKUP_DIR; original photos go into originals/ beside it (12). */
export const SNAPSHOTS_FOLDER_NAME = 'snapshots';
const DEFAULT_KEEP_DAYS = 90;

export interface BackupSettings {
  /** BACKUP_DIR: usually a folder synced to the cloud (04). */
  folder: string;
  /** BACKUP_KEEP_DAYS: daily copies older than this are removed; published and requested ones never. */
  keepDays: number;
}

/** BACKUP_DIR and BACKUP_KEEP_DAYS from the site's .env; throws BackupFolderNotSetError when unusable. */
export async function requireBackupSettings(siteId: string, locations: ConfigLocations): Promise<BackupSettings> {
  const values = await readSiteEnvValues(locations, siteId);
  if (values === undefined) {
    throw new BackupFolderNotSetError("the website's settings file is missing or can't be read");
  }
  const folder = usableEnvValue(values, 'BACKUP_DIR');
  if (folder === undefined) {
    throw new BackupFolderNotSetError('BACKUP_DIR is empty or not a full folder location');
  }
  const keepDays = Number(usableEnvValue(values, 'BACKUP_KEEP_DAYS') ?? DEFAULT_KEEP_DAYS);
  return { folder, keepDays };
}
