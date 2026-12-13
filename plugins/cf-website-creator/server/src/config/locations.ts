import os from 'node:os';
import path from 'node:path';
import { assertValidSiteId } from './siteId.js';

export const CONFIG_FOLDER_NAME = '.cf-website-creator';
export const ENV_FILE_OVERRIDE_VARIABLE = 'CF_WEBSITE_CREATOR_ENV';
const REGISTRY_FILE_NAME = 'sites.json';
const SITE_ENV_FOLDER_NAME = 'sites';

/** Where the server keeps its per-user files (registry + per-site .env). */
export interface ConfigLocations {
  configHome: string;
  /** Set from CF_WEBSITE_CREATOR_ENV: one .env path used instead of sites/<site-id>.env. */
  envFileOverride?: string;
}

export function defaultConfigLocations(
  environment: NodeJS.ProcessEnv = process.env,
  homeDir: string = os.homedir(),
): ConfigLocations {
  const configHome = path.join(homeDir, CONFIG_FOLDER_NAME);
  const override = environment[ENV_FILE_OVERRIDE_VARIABLE]?.trim();
  return override ? { configHome, envFileOverride: override } : { configHome };
}

export function registryFilePath(locations: ConfigLocations): string {
  return path.join(locations.configHome, REGISTRY_FILE_NAME);
}

export function siteEnvFilePath(locations: ConfigLocations, siteId: string): string {
  assertValidSiteId(siteId);
  return locations.envFileOverride ?? path.join(locations.configHome, SITE_ENV_FOLDER_NAME, `${siteId}.env`);
}
