import { GitCommandFailedError, GitTimedOutError, SiteHistoryDivergedError } from '../history/errors.js';
import { runGit, type GitOutput } from '../history/git.js';
import { NETWORK_TIMEOUT_MS, type ConfiguredRemote } from '../history/githubBackup.js';
import { isInHistory } from '../history/historyQueries.js';
import { GitHubPushFailedError } from './errors.js';

/**
 * Git mode moves two branches on GitHub (03 Mode B): the draft branch (Cloudflare builds a Preview)
 * and the production branch (Cloudflare builds and deploys). Never forced: history is never rewritten.
 */
export interface BranchPush {
  folder: string;
  remote: ConfiguredRemote;
  branch: string;
  gitExecutable: string;
}

/** Refuses when GitHub's branch has changes this computer doesn't (G3), then pushes the current saved version to it. */
export async function fastForwardBranchOnGitHub(push: BranchPush): Promise<void> {
  const remoteTip = await fetchBranchTip(push);
  if (remoteTip !== undefined && !(await isInHistory(push.folder, remoteTip, push.gitExecutable))) {
    throw new SiteHistoryDivergedError(push.branch);
  }
  await runNetworkGit(push, ['push', '--quiet', push.remote.url, `HEAD:refs/heads/${push.branch}`]);
}

/** The commit the branch points at on GitHub (fetched, so it can be compared), or undefined when it doesn't exist yet. */
async function fetchBranchTip(push: BranchPush): Promise<string | undefined> {
  const { stdout } = await runNetworkGit(push, ['ls-remote', push.remote.url, `refs/heads/${push.branch}`]);
  const tip = stdout.trim().split(/\s+/)[0];
  if (tip === undefined || tip === '') {
    return undefined;
  }
  await runNetworkGit(push, ['fetch', '--quiet', '--no-tags', push.remote.url, `refs/heads/${push.branch}`]);
  return tip;
}

async function runNetworkGit(push: BranchPush, args: string[]): Promise<GitOutput> {
  try {
    return await runGit(args, { cwd: push.folder, gitExecutable: push.gitExecutable, extraEnv: push.remote.extraEnv, timeoutMs: NETWORK_TIMEOUT_MS });
  } catch (error) {
    if (error instanceof GitCommandFailedError || error instanceof GitTimedOutError) {
      throw new GitHubPushFailedError(push.branch, error.technicalDetail);
    }
    throw error;
  }
}
