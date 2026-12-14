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
  const outcomes: SyncOutcome[] = [];
  for (const branch of remote.syncBranches) {
    const outcome = await syncBranch(run, remote.url, branch);
    if (outcome === 'unreachable') {
      return outcome;
    }
    outcomes.push(outcome);
  }
  return OUTCOME_PRIORITY.find((outcome) => outcomes.includes(outcome)) ?? 'no-backup-yet';
}

/** Git mode syncs two branches: one fast-forward is news; a branch not created yet (main before the first publish) isn't. */
const OUTCOME_PRIORITY: readonly SyncOutcome[] = ['fast-forwarded', 'up-to-date', 'no-backup-yet'];

type GitRunner = (args: string[]) => ReturnType<typeof runGit>;

async function syncBranch(run: GitRunner, url: string, branch: string): Promise<SyncOutcome> {
  const fetched = await fetchRemoteBranch(run, url, branch);
  if (fetched !== 'fetched') {
    return fetched;
  }
  if (await isAncestor(run, 'FETCH_HEAD', 'HEAD')) {
    return 'up-to-date';
  }
  if (!(await isAncestor(run, 'HEAD', 'FETCH_HEAD'))) {
    throw new SiteHistoryDivergedError(branch);
  }
  await run(['merge', '--ff-only', '--quiet', 'FETCH_HEAD']);
  return 'fast-forwarded';
}

async function fetchRemoteBranch(run: GitRunner, url: string, branch: string): Promise<'fetched' | 'no-backup-yet' | 'unreachable'> {
  try {
    const { stdout } = await run(['ls-remote', url, `refs/heads/${branch}`]);
    if (stdout.trim() === '') {
      return 'no-backup-yet';
    }
    await run(['fetch', '--quiet', '--no-tags', url, `refs/heads/${branch}`]);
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
