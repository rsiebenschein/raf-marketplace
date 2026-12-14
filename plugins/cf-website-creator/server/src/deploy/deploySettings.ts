import type { ConfigLocations } from '../config/locations.js';
import { Secret } from '../config/secret.js';
import { readSiteEnvValues, usableEnvValue } from '../config/siteEnvValues.js';
import type { EnvValues } from '../config/envKeyRules.js';
import type { CloudflareClient } from '../setup/cloudflareApi.js';
import { readBackupRemote, type ConfiguredRemote } from '../history/githubBackup.js';
import { DeploySettingsMissingError } from './errors.js';

const CLOUDFLARE_KEYS = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_WORKER_NAME'] as const;

/** The Worker a site goes online with, and how to reach Cloudflare for it. Holds the token only as a Secret. */
export interface CloudflareTarget {
  client: CloudflareClient;
  accountId: string;
  workerName: string;
  /** SITE_PRODUCTION_URL when the live site has its own domain. */
  productionUrl?: string;
}

export interface DeployTargetSources {
  locations: ConfigLocations;
  fetch: typeof fetch;
  cloudflareApi: string;
  githubWeb: string;
}

/** Git mode (03 Mode B) also needs the GitHub repository it pushes the draft and live branches to. */
export type DeployTarget =
  | { mode: 'direct'; cloudflare: CloudflareTarget }
  | { mode: 'git'; cloudflare: CloudflareTarget; github: ConfiguredRemote };

/**
 * Reads only what deploying needs from the site's .env (nothing else has to be complete yet).
 * Both modes read Cloudflare through the API (D65); missing keys are named, never their values.
 */
export async function readDeployTarget(siteId: string, sources: DeployTargetSources): Promise<DeployTarget> {
  const values = await requireSiteEnvValues(siteId, sources.locations);
  const cloudflare = targetFromValues(values, sources);
  if ((usableEnvValue(values, 'DEPLOY_MODE') ?? 'direct') !== 'git') {
    return { mode: 'direct', cloudflare };
  }
  const github = await readBackupRemote(siteId, { locations: sources.locations, githubWeb: sources.githubWeb });
  if (github.kind === 'not-configured') {
    throw new DeploySettingsMissingError(missingGitHubKeys(values));
  }
  return { mode: 'git', cloudflare, github };
}

/** Only the Worker and the token (the setup wizard creates the Worker before GitHub is connected). */
export async function readCloudflareTarget(siteId: string, sources: Omit<DeployTargetSources, 'githubWeb'>): Promise<CloudflareTarget> {
  return targetFromValues(await requireSiteEnvValues(siteId, sources.locations), sources);
}

async function requireSiteEnvValues(siteId: string, locations: ConfigLocations): Promise<EnvValues> {
  const values = await readSiteEnvValues(locations, siteId);
  if (values === undefined) {
    throw new DeploySettingsMissingError(['the settings file']);
  }
  return values;
}

function missingGitHubKeys(values: EnvValues): string[] {
  const usesToken = (usableEnvValue(values, 'GIT_AUTH') ?? 'https') === 'https';
  const keys = ['GITHUB_REPO', ...(usesToken ? ['GITHUB_TOKEN'] : [])];
  return keys.filter((key) => usableEnvValue(values, key) === undefined);
}

function targetFromValues(values: EnvValues, sources: Omit<DeployTargetSources, 'githubWeb'>): CloudflareTarget {
  const missingKeys = CLOUDFLARE_KEYS.filter((key) => usableEnvValue(values, key) === undefined);
  const [token, accountId, workerName] = CLOUDFLARE_KEYS.map((key) => usableEnvValue(values, key));
  if (token === undefined || accountId === undefined || workerName === undefined) {
    throw new DeploySettingsMissingError(missingKeys);
  }
  const client: CloudflareClient = { fetch: sources.fetch, baseUrl: sources.cloudflareApi, token: new Secret(token) };
  const productionUrl = usableEnvValue(values, 'SITE_PRODUCTION_URL');
  return productionUrl === undefined ? { client, accountId, workerName } : { client, accountId, workerName, productionUrl };
}
