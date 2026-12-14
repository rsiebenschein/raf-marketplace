import { SiteError } from '../errors/siteError.js';

/** The guide that explains choosing a backup folder (13). */
const BACKUP_GUIDE = 'backup-folder';

export class BackupFolderNotSetError extends SiteError {
  readonly code = 'BACKUP_FOLDER_NOT_SET';
  override readonly details = { guide: BACKUP_GUIDE, wizardStep: 'open-env' };
  constructor(reason: string) {
    super(
      "No backup folder is set up yet, so I can't save a copy there. A folder that syncs to the cloud (for example in Google Drive) is best: the setup guide shows how to pick one.",
      `BACKUP_DIR not usable: ${reason}`,
    );
  }
}

export class BackupFolderUnavailableError extends SiteError {
  readonly code = 'BACKUP_FOLDER_UNAVAILABLE';
  override readonly details = { guide: BACKUP_GUIDE };
  constructor(folder: string, problem: string) {
    super(
      `The backup folder (${folder}) isn't available right now. If it's on Google Drive, check that Google Drive for desktop is running, then try again.`,
      `Backup folder ${folder}: ${problem}`,
    );
  }
}

export class SnapshotWriteFailedError extends SiteError {
  readonly code = 'BACKUP_WRITE_FAILED';
  override readonly details = { guide: BACKUP_GUIDE };
  constructor(target: string, problem: string, options?: ErrorOptions) {
    super(
      "I couldn't save the copy in the backup folder (it may be full or read-only). The website and its history are fine; only this copy is missing.",
      `Writing snapshot ${target} failed: ${problem}`,
      options,
    );
  }
}
