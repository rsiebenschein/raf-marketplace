import { logTechnicalDetail } from '../logging/technicalLog.js';
import { GitCommandFailedError, GitTimedOutError, SiteHistoryDivergedError } from './errors.js';
import { runGit } from './git.js';
import { NETWORK_TIMEOUT_MS, type BackupRemote } from './githubBackup.js';

/** What happened when the site was brought up to date from GitHub before the session's first change (G3). */
export type SyncOutcome = 'up-to-date' | 'fast-forwarded' | 'no-backup-yet' | 'not-configured' | 'unreachable';

const NOT_AN_ANCESTOR_EXIT_CODE = 1;

/**
 * `git pull --ff-only`, in steps that don't depend on git's (translated) messages:
 * ls-remote → fetch → ancestor checks → fast-forward. Diverged histories stop the change.
 */
export async function syncFromGitHub(folder: string, remote: BackupRemote, gitExecutable: string): Promise<SyncOutcome> {
  if (remote.kind === 'not-configured') {
    return 'not-configured';
  }
  const run = (args: string[]): ReturnType<typeof runGit> => runGit(args, { cwd: folder, gitExecutable, extraEnv: remote.extraEnv, timeoutMs: NETWORK_TIMEOUT_MS });
  const fetched = await fetchRemoteBranch(run, remote);
  if (fetched !== 'fetched') {
    return fetched;
  }
  if (await isAncestor(run, 'FETCH_HEAD', 'HEAD')) {
    return 'up-to-date';
  }
  if (!(await isAncestor(run, 'HEAD', 'FETCH_HEAD'))) {
    throw new SiteHistoryDivergedError(remote.branch);
  }
  await run(['merge', '--ff-only', '--quiet', 'FETCH_HEAD']);
  return 'fast-forwarded';
}

type GitRunner = (args: string[]) => ReturnType<typeof runGit>;

async function fetchRemoteBranch(run: GitRunner, remote: Extract<BackupRemote, { kind: 'configured' }>): Promise<'fetched' | 'no-backup-yet' | 'unreachable'> {
  try {
    const { stdout } = await run(['ls-remote', remote.url, `refs/heads/${remote.branch}`]);
    if (stdout.trim() === '') {
      return 'no-backup-yet';
    }
    await run(['fetch', '--quiet', '--no-tags', remote.url, `refs/heads/${remote.branch}`]);
    return 'fetched';
  } catch (error) {
    if (error instanceof GitCommandFailedError || error instanceof GitTimedOutError) {
      logTechnicalDetail(error);
      return 'unreachable';
    }
    throw error;
  }
}

async function isAncestor(run: GitRunner, ancestor: string, descendant: string): Promise<boolean> {
  try {
    await run(['merge-base', '--is-ancestor', ancestor, descendant]);
    return true;
  } catch (error) {
    if (error instanceof GitCommandFailedError && error.exitCode === NOT_AN_ANCESTOR_EXIT_CODE) {
      return false;
    }
    throw error;
  }
}
