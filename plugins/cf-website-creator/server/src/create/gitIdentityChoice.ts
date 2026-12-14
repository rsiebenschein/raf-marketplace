import { assertValidGitIdentity, privateHistoryEmail, type GitIdentity } from '../setup/gitIdentity.js';
import type { CreateSiteRequest } from './createSiteRequest.js';

/** Where the history's name and email come from: the owner's choice, or the private default. */
export interface GitIdentityChoice {
  source: 'request' | 'default';
  identity: GitIdentity;
}

/**
 * The owner's name/email, else the site's name with a private placeholder address (D74).
 * Never the computer's own git settings: they may belong to someone else (a developer's work account).
 */
export function chooseFirstCommitIdentity(request: CreateSiteRequest, siteId: string): GitIdentityChoice {
  const chosen = request.gitName !== undefined || request.gitEmail !== undefined;
  const identity = {
    name: (request.gitName ?? request.siteName).trim(),
    email: (request.gitEmail ?? privateHistoryEmail(siteId)).trim(),
  };
  assertValidGitIdentity(identity);
  return { source: chosen ? 'request' : 'default', identity };
}
