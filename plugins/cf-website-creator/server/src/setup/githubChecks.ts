import { logTechnicalDetail } from '../logging/technicalLog.js';
import { GitHubUnreachableError } from './errors.js';
import { lookUpRepository, probePushAccess, type GitHubClient, type PushAccess, type RepositoryLookup } from './githubApi.js';
import { githubHttpsRemote, gitHttpsAuthEnvironment, listRemoteAccess, type RemoteAccess } from './githubGitAccess.js';
import { checkGitHubOverSsh } from './githubSshChecks.js';
import { CONNECTION_FIXES } from './networkFailure.js';
import { checkGroup, failedCheck, passedCheck, skipChecks, type CheckGroup, type SetupCheckId, type SetupCheckItem } from './setupItems.js';
import { gitAuthModeOf, hasEnvValue, usableEnvSecret, usableEnvValue, type SetupEnv } from './setupEnv.js';

export interface GitHubCheckContext {
  fetch: typeof fetch;
  apiBaseUrl: string;
  webBaseUrl: string;
  gitExecutable: string;
  sshExecutable: string;
}

const TOKEN_FIX = 'Create a fine-grained GitHub token for this one repository with "Contents: Read and write" and paste it on the GITHUB_TOKEN line of the settings file (setup_wizard step open-env). Never paste it into the chat.';

/** GitHub access, the repository, and push permission (09 §3), by HTTPS token (default) or SSH key. */
export async function runGitHubChecks(env: SetupEnv, context: GitHubCheckContext): Promise<CheckGroup> {
  const repo = usableEnvValue(env, 'GITHUB_REPO');
  if (repo === undefined) {
    return checkGroup([repoNotSet(env)], skipChecks(['github.auth', 'github.push'], 'github.repo'));
  }
  if (gitAuthModeOf(env) === 'ssh') {
    return checkGitHubOverSsh(repo, context);
  }
  const token = usableEnvSecret(env, 'GITHUB_TOKEN');
  if (token === undefined) {
    return checkGroup([tokenNotSet(env)], skipChecks(['github.repo', 'github.push'], 'github.auth'));
  }
  const client: GitHubClient = { fetch: context.fetch, apiBaseUrl: context.apiBaseUrl, webBaseUrl: context.webBaseUrl, token };
  return guardGitHubCall('github.auth', () => checkWithToken(client, repo, context.gitExecutable));
}

async function checkWithToken(client: GitHubClient, repo: string, gitExecutable: string): Promise<CheckGroup> {
  const lookup = await lookUpRepository(client, repo);
  if (lookup.outcome === 'bad-token' || lookup.outcome === 'refused') {
    return checkGroup([tokenRejected(lookup)], skipChecks(['github.repo', 'github.push'], 'github.auth'));
  }
  const authItem = passedCheck('github.auth', 'GitHub accepts the access key.');
  if (lookup.outcome === 'not-found') {
    return checkGroup([authItem, repoNotReachable(repo)], skipChecks(['github.push'], 'github.repo'));
  }
  const remoteAccess = await listRemoteAccess(githubHttpsRemote(client.webBaseUrl, repo), gitExecutable, gitHttpsAuthEnvironment(client.webBaseUrl, client.token));
  const repoItem = repoItemFor(repo, remoteAccess, lookup.isPrivate);
  if (repoItem.status !== 'ok') {
    return checkGroup([authItem, repoItem], skipChecks(['github.push'], 'github.repo'));
  }
  return checkGroup([authItem, repoItem, pushItemFor(await probePushAccess(client, repo))]);
}

async function guardGitHubCall(id: SetupCheckId, check: () => Promise<CheckGroup>): Promise<CheckGroup> {
  try {
    return await check();
  } catch (error) {
    if (error instanceof GitHubUnreachableError) {
      logTechnicalDetail(error);
      return checkGroup([failedCheck(id, 'broken', { explanation: error.ownerMessage, fix: CONNECTION_FIXES[error.problem], humanMustAct: true })]);
    }
    throw error;
  }
}

function repoNotSet(env: SetupEnv): SetupCheckItem {
  return failedCheck('github.repo', hasEnvValue(env, 'GITHUB_REPO') ? 'broken' : 'missing', {
    explanation: 'The settings file needs the private GitHub repository that keeps an off-site copy of the website, written as owner/name.',
    fix: 'Create a private repository on GitHub, then put owner/name on the GITHUB_REPO line of the settings file (setup_wizard step open-env).',
    humanMustAct: true, guide: 'github-repo', wizardStep: 'open-env',
  });
}

function tokenNotSet(env: SetupEnv): SetupCheckItem {
  const wrong = hasEnvValue(env, 'GITHUB_TOKEN');
  return failedCheck('github.auth', wrong ? 'broken' : 'missing', {
    explanation: wrong ? 'The GitHub access key in the settings file has spaces or line breaks in it, so it was probably not copied completely.' : 'The settings file has no GitHub access key yet. It lets this computer save every change to GitHub.',
    fix: TOKEN_FIX, humanMustAct: true, guide: 'github-auth-https', wizardStep: 'open-env',
  });
}

function tokenRejected(lookup: Extract<RepositoryLookup, { outcome: 'bad-token' | 'refused' }>): SetupCheckItem {
  const explanation = lookup.outcome === 'bad-token'
    ? "GitHub doesn't accept the access key in the settings file. It may have expired, been deleted, or been only partly copied."
    : `GitHub refused the request (HTTP ${String(lookup.httpStatus)}); the access key may be waiting for approval, or GitHub may be limiting requests for a while.`;
  return failedCheck('github.auth', 'broken', { explanation, fix: TOKEN_FIX, humanMustAct: true, guide: 'github-auth-https', wizardStep: 'open-env' });
}

function repoNotReachable(repo: string): SetupCheckItem {
  return failedCheck('github.repo', 'broken', {
    explanation: `GitHub can't find ${repo} with this access key: the repository may not exist yet, the name may be misspelled, or the key wasn't given access to it.`,
    fix: 'Check the GITHUB_REPO line, that the repository exists, and that the token lists it under "Repository access".',
    humanMustAct: true, guide: 'github-repo',
  });
}

function repoItemFor(repo: string, access: RemoteAccess, isPrivate: boolean): SetupCheckItem {
  if (access === 'ok') {
    const visibility = isPrivate ? '' : ' Note: it is public, so anyone can see the website source; private is recommended.';
    return passedCheck('github.repo', `Git can read ${repo}.${visibility}`);
  }
  return failedCheck('github.repo', 'broken', {
    explanation: access === 'timed-out' ? `Reading ${repo} with git took too long.` : `GitHub's API sees ${repo}, but git itself couldn't read it with this access key.`,
    fix: 'Run check_setup again in a minute; if it keeps failing, create a new token for this repository.',
    humanMustAct: access !== 'timed-out', guide: 'github-auth-https',
  });
}

function pushItemFor(access: PushAccess): SetupCheckItem {
  if (access === 'allowed') {
    return passedCheck('github.push', 'This computer may save changes to the repository.');
  }
  return failedCheck('github.push', 'broken', {
    explanation: 'The access key can read the repository but not save to it: it needs the "Contents: Read and write" permission.',
    fix: 'Edit the token on GitHub (or create a new one) so "Contents" is "Read and write"; a new token goes on the GITHUB_TOKEN line.',
    humanMustAct: true, guide: 'github-auth-https', wizardStep: 'open-env',
  });
}
