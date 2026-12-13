import { readGitIdentity, assertValidGitIdentity, type GitIdentity } from '../setup/gitIdentity.js';
import type { CreateSiteRequest } from './createSiteRequest.js';
import { GitIdentityNeededError } from './errors.js';

/** Where the first commit's name and email come from; "global" means git already knows them. */
export type GitIdentityChoice =
  | { source: 'request' | 'contact-email'; identity: GitIdentity }
  | { source: 'global' };

/**
 * The owner's choice (setup_wizard's git-identity answers) first, then the computer's git settings,
 * then the site name + contact email. Decided before any file is written; otherwise ask.
 */
export async function chooseFirstCommitIdentity(request: CreateSiteRequest, homeDir: string, gitExecutable: string): Promise<GitIdentityChoice> {
  if (request.gitName !== undefined && request.gitEmail !== undefined) {
    const identity = { name: request.gitName.trim(), email: request.gitEmail.trim() };
    assertValidGitIdentity(identity);
    return { source: 'request', identity };
  }
  const known = await readGitIdentity(homeDir, gitExecutable);
  if (known.name !== undefined && known.email !== undefined) {
    return { source: 'global' };
  }
  if (request.contactEmail !== undefined) {
    const identity = { name: request.siteName.trim(), email: request.contactEmail.trim() };
    assertValidGitIdentity(identity);
    return { source: 'contact-email', identity };
  }
  throw new GitIdentityNeededError();
}
