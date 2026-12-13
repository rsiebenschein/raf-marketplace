import os from 'node:os';
import type { Secret } from '../config/secret.js';
import { GitCommandFailedError, GitTimedOutError } from '../history/errors.js';
import { runGit } from '../history/git.js';

const LS_REMOTE_TIMEOUT_MS = 30_000;

export function githubHttpsRemote(webBaseUrl: string, repo: string): string {
  return `${webBaseUrl}/${repo}.git`;
}

export function githubSshRemote(repo: string): string {
  return `git@github.com:${repo}.git`;
}

/** GitHub accepts a fine-grained token as the password of any user name over HTTPS. */
export function basicAuthorization(token: Secret): string {
  return `Basic ${Buffer.from(`x-access-token:${token.reveal()}`).toString('base64')}`;
}

/**
 * Per-command git settings passed through the environment (GIT_CONFIG_COUNT, git ≥ 2.31):
 * the auth header never appears in the process list and is never written to any git config.
 * An empty credential.helper stops Git Credential Manager from popping up a login window.
 */
export function gitHttpsAuthEnvironment(webBaseUrl: string, token: Secret): Record<string, string> {
  return {
    GIT_CONFIG_COUNT: '2',
    GIT_CONFIG_KEY_0: `http.${webBaseUrl}/.extraHeader`,
    GIT_CONFIG_VALUE_0: `Authorization: ${basicAuthorization(token)}`,
    GIT_CONFIG_KEY_1: 'credential.helper',
    GIT_CONFIG_VALUE_1: '',
    GCM_INTERACTIVE: 'never',
  };
}

/** SSH without prompts: a missing key or unknown host fails instead of waiting for input. */
export const GIT_SSH_BATCH_ENVIRONMENT: Readonly<Record<string, string>> = { GIT_SSH_COMMAND: 'ssh -o BatchMode=yes' };

export type RemoteAccess = 'ok' | 'denied' | 'timed-out';

/** `git ls-remote`: proves git itself can read the repository with these credentials. */
export async function listRemoteAccess(remoteUrl: string, gitExecutable: string, extraEnv: Readonly<Record<string, string>>): Promise<RemoteAccess> {
  try {
    await runGit(['ls-remote', '--heads', remoteUrl], { cwd: os.tmpdir(), gitExecutable, extraEnv, timeoutMs: LS_REMOTE_TIMEOUT_MS });
    return 'ok';
  } catch (error) {
    if (error instanceof GitCommandFailedError) {
      return 'denied';
    }
    if (error instanceof GitTimedOutError) {
      return 'timed-out';
    }
    throw error;
  }
}
