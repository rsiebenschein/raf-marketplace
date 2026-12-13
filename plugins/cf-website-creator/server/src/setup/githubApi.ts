import { z } from 'zod';
import type { Secret } from '../config/secret.js';
import { GitHubUnreachableError } from './errors.js';
import { basicAuthorization } from './githubGitAccess.js';
import { isNetworkFailure } from './networkFailure.js';

const REQUEST_TIMEOUT_MS = 15_000;
const USER_AGENT = 'cf-website-creator';

export interface GitHubClient {
  fetch: typeof fetch;
  apiBaseUrl: string;
  webBaseUrl: string;
  token: Secret;
}

export type RepositoryLookup =
  | { outcome: 'found'; isPrivate: boolean }
  | { outcome: 'bad-token' }
  | { outcome: 'not-found' }
  | { outcome: 'refused'; httpStatus: number };

/** 401 = token not accepted; 404 = repo missing or the token wasn't given access to it. */
export async function lookUpRepository(client: GitHubClient, repo: string): Promise<RepositoryLookup> {
  const response = await sendGitHubRequest(client, `${client.apiBaseUrl}/repos/${repo}`, {
    'Authorization': `Bearer ${client.token.reveal()}`,
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  });
  if (response.ok) {
    const isPrivate = z.object({ private: z.boolean() }).safeParse(await response.json()).data?.private ?? true;
    return { outcome: 'found', isPrivate };
  }
  return lookupFailure(response.status);
}

function lookupFailure(httpStatus: number): RepositoryLookup {
  if (httpStatus === 401) {
    return { outcome: 'bad-token' };
  }
  return httpStatus === 404 ? { outcome: 'not-found' } : { outcome: 'refused', httpStatus };
}

export type PushAccess = 'allowed' | 'denied' | 'not-found';

/**
 * Asks for the push ref advertisement (what `git push` requests first) without pushing anything:
 * 200 only when the token may write to the repository.
 */
export async function probePushAccess(client: GitHubClient, repo: string): Promise<PushAccess> {
  const url = `${client.webBaseUrl}/${repo}.git/info/refs?service=git-receive-pack`;
  const response = await sendGitHubRequest(client, url, { Authorization: basicAuthorization(client.token) });
  await response.body?.cancel();
  if (response.ok) {
    return 'allowed';
  }
  return response.status === 404 ? 'not-found' : 'denied';
}

async function sendGitHubRequest(client: GitHubClient, url: string, headers: Record<string, string>): Promise<Response> {
  try {
    return await client.fetch(url, { headers: { ...headers, 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch (error) {
    if (isNetworkFailure(error)) {
      throw new GitHubUnreachableError(new URL(url).origin, error);
    }
    throw error;
  }
}
