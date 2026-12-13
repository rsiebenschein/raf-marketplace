import { hasGitRepository } from '../history/gitRepository.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { readWorkersSubdomain, registerWorkersSubdomain, type CloudflareClient } from './cloudflareApi.js';
import { InvalidSubdomainError, SubdomainAlreadySetError, WizardInputMissingError, WizardStepNotReadyError } from './errors.js';
import { setRepoGitIdentity, type GitIdentity } from './gitIdentity.js';
import { loadSetupEnv, usableEnvSecret, usableEnvValue } from './setupEnv.js';
import { requireSetupSite, type SetupSite, type SetupTargetRequest } from './setupTarget.js';
import type { WizardStepResult } from './wizardEnvSteps.js';

const SUBDOMAIN_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export interface GitIdentityRequest extends SetupTargetRequest {
  gitName?: string;
  gitEmail?: string;
}

/** Sets user.name / user.email in the site's repository only, from the request or the site's settings. */
export async function gitIdentityStep(request: GitIdentityRequest, dependencies: ServerDependencies): Promise<WizardStepResult> {
  const site = await requireSetupSite(request, dependencies.locations);
  if (!site.folderIsManagedSite || !hasGitRepository(site.folder)) {
    throw new WizardStepNotReadyError("The website's history hasn't been started yet, so there's nowhere to set the name. I'll start it first.", 'no git repository in the site folder');
  }
  const identity = await chooseGitIdentity(request, site, dependencies);
  await setRepoGitIdentity(site.folder, identity, dependencies.gitExecutable);
  return { changed: true, done: `Changes to this website are now saved under the name ${identity.name} (${identity.email}).` };
}

async function chooseGitIdentity(request: GitIdentityRequest, site: SetupSite, dependencies: ServerDependencies): Promise<GitIdentity> {
  const env = await loadSetupEnv(dependencies.locations, site.siteId);
  const name = request.gitName ?? usableEnvValue(env, 'SITE_DISPLAY_NAME') ?? site.displayName;
  const email = request.gitEmail ?? usableEnvValue(env, 'CONTACT_EMAIL');
  if (email === undefined) {
    throw new WizardInputMissingError(
      'Which email address should be shown next to each saved change? It is visible on GitHub; a GitHub "noreply" address keeps the real one private.',
      'gitEmail',
    );
  }
  return { name, email };
}

export interface SubdomainRequest extends SetupTargetRequest {
  subdomain?: string;
}

/** Registers the account's workers.dev subdomain via the API, after the owner chose the name (13). */
export async function registerSubdomainStep(request: SubdomainRequest, dependencies: ServerDependencies): Promise<WizardStepResult> {
  const subdomain = requireSubdomainName(request.subdomain);
  const site = await requireSetupSite(request, dependencies.locations);
  const { client, accountId } = await cloudflareAccessFor(site, dependencies);
  const existing = await readWorkersSubdomain(client, accountId);
  if (existing !== undefined) {
    throw new SubdomainAlreadySetError(existing);
  }
  const registered = await registerWorkersSubdomain(client, accountId, subdomain);
  const done = `Registered ${registered}.workers.dev: drafts and the live site will appear at addresses ending in .${registered}.workers.dev. The very first visit can fail for a minute or two while the address gets its security certificate.`;
  return { changed: true, done };
}

function requireSubdomainName(subdomain: string | undefined): string {
  if (subdomain === undefined) {
    throw new WizardInputMissingError('Ask the owner for a short name for the website addresses (lowercase letters, numbers and dashes), then try again with it.', 'subdomain');
  }
  if (!SUBDOMAIN_PATTERN.test(subdomain)) {
    throw new InvalidSubdomainError(subdomain);
  }
  return subdomain;
}

async function cloudflareAccessFor(site: SetupSite, dependencies: ServerDependencies): Promise<{ client: CloudflareClient; accountId: string }> {
  const env = await loadSetupEnv(dependencies.locations, site.siteId);
  const token = usableEnvSecret(env, 'CLOUDFLARE_API_TOKEN');
  const accountId = usableEnvValue(env, 'CLOUDFLARE_ACCOUNT_ID');
  if (token === undefined || accountId === undefined) {
    throw new WizardStepNotReadyError('First the settings file needs a working Cloudflare access key and Account ID.', 'CLOUDFLARE_API_TOKEN or CLOUDFLARE_ACCOUNT_ID not usable');
  }
  return { client: { fetch: dependencies.fetch, baseUrl: dependencies.endpoints.cloudflareApi, token }, accountId };
}
