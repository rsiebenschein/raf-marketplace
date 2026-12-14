import type { ConfigLocations } from '../config/locations.js';
import { Secret } from '../config/secret.js';
import { readSiteEnvValues, usableEnvValue } from '../config/siteEnvValues.js';
import type { EnvValues } from '../config/envKeyRules.js';
import type { CloudflareClient } from '../setup/cloudflareApi.js';
import { DeployModeNotReadyError, DeploySettingsMissingError } from './errors.js';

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
}

/**
 * Reads only what deploying needs from the site's .env (nothing else has to be complete yet).
 * DEPLOY_MODE=git is refused until M6; missing keys are named, never their values.
 */
export async function readDirectDeployTarget(siteId: string, sources: DeployTargetSources): Promise<CloudflareTarget> {
  const values = await readSiteEnvValues(sources.locations, siteId);
  if (values === undefined) {
    throw new DeploySettingsMissingError(['the settings file']);
  }
  const mode = usableEnvValue(values, 'DEPLOY_MODE') ?? 'direct';
  if (mode !== 'direct') {
    throw new DeployModeNotReadyError(mode);
  }
  return targetFromValues(values, sources);
}

function targetFromValues(values: EnvValues, sources: DeployTargetSources): CloudflareTarget {
  const missingKeys = CLOUDFLARE_KEYS.filter((key) => usableEnvValue(values, key) === undefined);
  const [token, accountId, workerName] = CLOUDFLARE_KEYS.map((key) => usableEnvValue(values, key));
  if (token === undefined || accountId === undefined || workerName === undefined) {
    throw new DeploySettingsMissingError(missingKeys);
  }
  const client: CloudflareClient = { fetch: sources.fetch, baseUrl: sources.cloudflareApi, token: new Secret(token) };
  const productionUrl = usableEnvValue(values, 'SITE_PRODUCTION_URL');
  return productionUrl === undefined ? { client, accountId, workerName } : { client, accountId, workerName, productionUrl };
}
