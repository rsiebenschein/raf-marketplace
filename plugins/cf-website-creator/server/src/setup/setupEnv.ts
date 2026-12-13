import { readEnvFile } from '../config/envFile.js';
import { effectiveEnvValue, ENV_KEY_RULES, type DeployMode, type EnvValues, type GitAuthMode } from '../config/envKeyRules.js';
import type { ConfigLocations } from '../config/locations.js';
import { Secret } from '../config/secret.js';
import { checkSiteConfig, type SiteConfigStatus } from '../config/siteConfigStatus.js';

/** A site's .env as setup sees it: its status (from M1) plus the values, which may be incomplete. */
export interface SetupEnv {
  status: SiteConfigStatus;
  values: EnvValues;
}

export async function loadSetupEnv(locations: ConfigLocations, siteId: string): Promise<SetupEnv> {
  const status = await checkSiteConfig(locations, siteId);
  const hasValues = status.status === 'ready' || status.status === 'needs-attention';
  return { status, values: hasValues ? await readEnvFile(status.envFile) : new Map<string, string>() };
}

/** The value (or its default) when it is set and valid; undefined when empty or invalid. */
export function usableEnvValue(env: SetupEnv, key: string): string | undefined {
  const rule = ENV_KEY_RULES.find((candidate) => candidate.key === key);
  if (rule === undefined) {
    throw new RangeError(`No .env rule for ${key}`);
  }
  return isFlaggedInvalid(env.status, key) ? undefined : effectiveEnvValue(env.values, rule);
}

function isFlaggedInvalid(status: SiteConfigStatus, key: string): boolean {
  return 'invalidKeys' in status && status.invalidKeys.some((invalid) => invalid.key === key);
}

export function usableEnvSecret(env: SetupEnv, key: string): Secret | undefined {
  const value = usableEnvValue(env, key);
  return value === undefined ? undefined : new Secret(value);
}

export function deployModeOf(env: SetupEnv): DeployMode {
  return usableEnvValue(env, 'DEPLOY_MODE') === 'git' ? 'git' : 'direct';
}

export function gitAuthModeOf(env: SetupEnv): GitAuthMode {
  return usableEnvValue(env, 'GIT_AUTH') === 'ssh' ? 'ssh' : 'https';
}

/** Whether the file has a value at all for a key (used to tell "empty" from "wrong"). */
export function hasEnvValue(env: SetupEnv, key: string): boolean {
  return (env.values.get(key)?.trim() ?? '') !== '';
}
