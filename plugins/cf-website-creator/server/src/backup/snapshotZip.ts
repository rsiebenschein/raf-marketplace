import { rename, rm } from 'node:fs/promises';
import { hasErrorCode } from '../errors/siteError.js';
import { GitCommandFailedError, GitTimedOutError } from '../history/errors.js';
import { runGit } from '../history/git.js';
import { SnapshotWriteFailedError } from './errors.js';

const ARCHIVE_TIMEOUT_MS = 180_000;
const PARTIAL_SUFFIX = '.partial';
const WRITE_FAILURE_CODES = ['EACCES', 'EPERM', 'EROFS', 'ENOSPC', 'EBUSY', 'ENOENT'];

export interface SnapshotZipRequest {
  siteFolder: string;
  /** The saved version to archive: exactly its files, never node_modules, dist or secrets (they're not in the history). */
  commit: string;
  /** Top folder inside the zip (the site id), so unzipping never scatters files. */
  prefix: string;
  target: string;
  gitExecutable: string;
}

/**
 * `git archive` writes a zip of one saved version (the commit id goes in the zip comment). It's written
 * under a temporary name and renamed when complete, so a syncing cloud folder never sees half a file.
 */
export async function writeSnapshotZip(request: SnapshotZipRequest): Promise<void> {
  const partial = `${request.target}${PARTIAL_SUFFIX}`;
  try {
    await runGit(['archive', '--format=zip', `--prefix=${request.prefix}/`, '-o', partial, request.commit], { cwd: request.siteFolder, gitExecutable: request.gitExecutable, timeoutMs: ARCHIVE_TIMEOUT_MS });
    await rename(partial, request.target);
  } catch (error) {
    await rm(partial, { force: true });
    throw explainWriteFailure(request.target, error);
  }
}

function explainWriteFailure(target: string, error: unknown): unknown {
  const isWriteProblem = error instanceof GitCommandFailedError || error instanceof GitTimedOutError || WRITE_FAILURE_CODES.some((code) => hasErrorCode(error, code));
  if (!isWriteProblem) {
    return error;
  }
  const problem = error instanceof GitCommandFailedError || error instanceof GitTimedOutError ? error.technicalDetail : String(error);
  return new SnapshotWriteFailedError(target, problem, { cause: error });
}
