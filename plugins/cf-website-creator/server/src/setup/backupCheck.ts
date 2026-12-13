import { rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { hasErrorCode } from '../errors/siteError.js';
import { failedCheck, passedCheck, type SetupCheckItem } from './setupItems.js';
import { hasEnvValue, usableEnvValue, type SetupEnv } from './setupEnv.js';

type FolderAccess = 'writable' | 'not-found' | 'not-a-folder' | 'read-only';

const WRITE_DENIED_CODES = ['EACCES', 'EPERM', 'EROFS'];

const ACCESS_PROBLEMS: Record<Exclude<FolderAccess, 'writable'>, string> = {
  'not-found': "doesn't exist (if it's on Google Drive, check that Drive for desktop is running)",
  'not-a-folder': 'is a file, not a folder',
  'read-only': "can't be written to",
};

/** Optional but recommended (03): zip snapshots go to a synced folder such as Google Drive. */
export async function checkBackupFolder(env: SetupEnv): Promise<SetupCheckItem> {
  const folder = usableEnvValue(env, 'BACKUP_DIR');
  if (folder === undefined) {
    const explanation = hasEnvValue(env, 'BACKUP_DIR') ? 'BACKUP_DIR in the settings file must be a full folder location.' : 'No backup folder is set, so copies of the website are kept only on this computer and on GitHub.';
    return backupFailure('missing', explanation);
  }
  const access = await probeFolderAccess(folder);
  if (access === 'writable') {
    return passedCheck('backup.dir', `Backups go to ${folder}.`);
  }
  return backupFailure('broken', `The backup folder ${folder} ${ACCESS_PROBLEMS[access]}.`);
}

function backupFailure(status: 'missing' | 'broken', explanation: string): SetupCheckItem {
  return failedCheck('backup.dir', status, {
    explanation,
    fix: 'Pick a folder that is synced to the cloud (for example in Google Drive), then put its full location on the BACKUP_DIR line of the settings file (setup_wizard step open-env).',
    humanMustAct: true, guide: 'backup-folder', wizardStep: 'open-env', optional: true,
  });
}

async function probeFolderAccess(folder: string): Promise<FolderAccess> {
  try {
    if (!(await stat(folder)).isDirectory()) {
      return 'not-a-folder';
    }
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT') || hasErrorCode(error, 'ENOTDIR')) {
      return 'not-found';
    }
    throw error;
  }
  return await canWriteInto(folder) ? 'writable' : 'read-only';
}

/** Writes and removes a small file: the only reliable writability test on Windows. */
async function canWriteInto(folder: string): Promise<boolean> {
  const probePath = path.join(folder, `.cf-website-creator-write-test-${String(process.pid)}`);
  try {
    await writeFile(probePath, '');
    await rm(probePath, { force: true });
    return true;
  } catch (error) {
    if (WRITE_DENIED_CODES.some((code) => hasErrorCode(error, code))) {
      return false;
    }
    throw error;
  }
}
