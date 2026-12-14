import type { ConfigLocations } from '../config/locations.js';
import { readSiteEnvValues, usableEnvValue } from '../config/siteEnvValues.js';
import { Secret } from '../config/secret.js';
import { logTechnicalDetail } from '../logging/technicalLog.js';
import { GIT_SSH_BATCH_ENVIRONMENT, gitHttpsAuthEnvironment, githubHttpsRemote, githubSshRemote } from '../setup/githubGitAccess.js';
import { GitCommandFailedError, GitTimedOutError } from './errors.js';
import { runGit } from './git.js';

export const NETWORK_TIMEOUT_MS = 60_000;

/** Where the site's history is backed up (D24), with per-command auth (D38). Never holds a token in text. */
export type BackupRemote = ConfiguredRemote | { kind: 'not-configured'; reason: string };

export interface ConfiguredRemote {
  kind: 'configured';
  url: string;
  /** Where every change is pushed: the production branch in direct mode, the draft branch in git mode (D54). */
  branch: string;
  /** Brought in (fast-forward only) before the session's first change: git mode also has the production branch (G3). */
  syncBranches: string[];
  productionBranch: string;
  draftBranch: string;
  extraEnv: Record<string, string>;
}

const DEFAULT_PRODUCTION_BRANCH = 'main';
const DEFAULT_DRAFT_BRANCH = 'draft';

export type BackupStatus = 'pushed' | 'not-configured' | 'failed';

export interface BackupOutcome {
  status: BackupStatus;
  message: string;
}

export interface GitHubSettings {
  locations: ConfigLocations;
  githubWeb: string;
}

/** Reads GITHUB_REPO, GIT_AUTH, the token and the branch from the site's .env; missing pieces mean "not configured". */
export async function readBackupRemote(siteId: string, settings: GitHubSettings): Promise<BackupRemote> {
  const values = await readSiteEnvValues(settings.locations, siteId);
  if (values === undefined) {
    return { kind: 'not-configured', reason: "the website's settings file is missing or can't be read" };
  }
  const read = (key: string): string | undefined => usableEnvValue(values, key);
  const repo = read('GITHUB_REPO');
  if (repo === undefined) {
    return { kind: 'not-configured', reason: 'no GitHub repository is set in the settings file' };
  }
  return remoteForAuth({ repo, branches: branchesFor(read), auth: read('GIT_AUTH'), token: read('GITHUB_TOKEN') }, settings.githubWeb);
}

type RemoteBranches = Pick<ConfiguredRemote, 'branch' | 'syncBranches' | 'productionBranch' | 'draftBranch'>;

function branchesFor(read: (key: string) => string | undefined): RemoteBranches {
  const productionBranch = read('GITHUB_PRODUCTION_BRANCH') ?? DEFAULT_PRODUCTION_BRANCH;
  const draftBranch = read('GITHUB_DRAFT_BRANCH') ?? DEFAULT_DRAFT_BRANCH;
  return read('DEPLOY_MODE') === 'git'
    ? { branch: draftBranch, syncBranches: [draftBranch, productionBranch], productionBranch, draftBranch }
    : { branch: productionBranch, syncBranches: [productionBranch], productionBranch, draftBranch };
}

function remoteForAuth(choice: { repo: string; branches: RemoteBranches; auth?: string; token?: string }, githubWeb: string): BackupRemote {
  if (choice.auth === 'ssh') {
    return { kind: 'configured', url: githubSshRemote(choice.repo), ...choice.branches, extraEnv: { ...GIT_SSH_BATCH_ENVIRONMENT } };
  }
  if (choice.token === undefined) {
    return { kind: 'not-configured', reason: 'the GitHub access key (GITHUB_TOKEN) is still empty in the settings file' };
  }
  const extraEnv = gitHttpsAuthEnvironment(githubWeb, new Secret(choice.token));
  return { kind: 'configured', url: githubHttpsRemote(githubWeb, choice.repo), ...choice.branches, extraEnv };
}

/** Pushes the current history to GitHub; a failure is reported, never thrown: the change is saved locally either way. */
export async function pushToGitHub(folder: string, remote: BackupRemote, gitExecutable: string): Promise<BackupOutcome> {
  if (remote.kind === 'not-configured') {
    return { status: 'not-configured', message: `Saved on this computer. Not copied to GitHub yet: ${remote.reason}.` };
  }
  try {
    await runGit(['push', '--quiet', remote.url, `HEAD:refs/heads/${remote.branch}`], { cwd: folder, gitExecutable, extraEnv: remote.extraEnv, timeoutMs: NETWORK_TIMEOUT_MS });
    return { status: 'pushed', message: 'Saved, and backed up to GitHub.' };
  } catch (error) {
    if (error instanceof GitCommandFailedError || error instanceof GitTimedOutError) {
      logTechnicalDetail(error);
      return { status: 'failed', message: "Saved on this computer. Copying it to GitHub didn't work just now (offline?); it goes along with the next change." };
    }
    throw error;
  }
}
