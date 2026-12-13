import { GIT_SSH_BATCH_ENVIRONMENT, githubSshRemote, listRemoteAccess } from './githubGitAccess.js';
import { greetGitHubOverSsh, type SshGreeting } from './githubSsh.js';
import { checkGroup, failedCheck, passedCheck, skipChecks, type CheckGroup, type SetupCheckItem } from './setupItems.js';

export interface GitHubSshContext {
  gitExecutable: string;
  sshExecutable: string;
}

const SSH_FAILURES: Record<Exclude<SshGreeting['outcome'], 'authenticated'>, string> = {
  'denied': "GitHub didn't accept any SSH key from this computer.",
  'host-unknown': "This computer hasn't connected to GitHub over SSH before, so GitHub's identity must be confirmed once by hand.",
  'ssh-missing': "The ssh program isn't installed or can't be found.",
  'timed-out': 'Connecting to GitHub over SSH took too long (a key passphrase may be waiting to be typed).',
};

/**
 * GIT_AUTH=ssh: `ssh -T` proves the key and names the account, `git ls-remote` proves repository access.
 * Push permission over SSH can't be probed without pushing, so it is confirmed on the first save.
 */
export async function checkGitHubOverSsh(repo: string, context: GitHubSshContext): Promise<CheckGroup> {
  const greeting = await greetGitHubOverSsh(context.sshExecutable);
  if (greeting.outcome !== 'authenticated') {
    return checkGroup([sshFailure(greeting.outcome)], skipChecks(['github.repo', 'github.push'], 'github.auth'));
  }
  const authItem = passedCheck('github.auth', `GitHub accepts this computer's SSH key (account ${greeting.account}).`);
  const readable = await listRemoteAccess(githubSshRemote(repo), context.gitExecutable, GIT_SSH_BATCH_ENVIRONMENT) === 'ok';
  const repoItem = sshRepoItem(repo, readable, greeting.account);
  return checkGroup([authItem, repoItem], readable ? [] : skipChecks(['github.push'], 'github.repo'));
}

function sshFailure(outcome: keyof typeof SSH_FAILURES): SetupCheckItem {
  return failedCheck('github.auth', 'broken', {
    explanation: SSH_FAILURES[outcome],
    fix: 'Follow the SSH guide: find or create a key, add it to GitHub, and test it once in a terminal.',
    humanMustAct: true, guide: 'github-auth-ssh',
  });
}

function sshRepoItem(repo: string, readable: boolean, account: string): SetupCheckItem {
  if (readable) {
    return passedCheck('github.repo', `Git can read ${repo} over SSH; saving to it is confirmed on the first save.`);
  }
  return failedCheck('github.repo', 'broken', {
    explanation: `The GitHub account ${account} can't read ${repo}: it may not exist, be misspelled, or belong to another account.`,
    fix: 'Check the GITHUB_REPO line, and that this GitHub account owns the repository or was invited to it.',
    humanMustAct: true, guide: 'github-repo',
  });
}
