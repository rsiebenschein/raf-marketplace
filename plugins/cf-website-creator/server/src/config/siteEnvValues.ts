import path from 'node:path';
import { readEnvFile } from './envFile.js';
import { effectiveEnvValue, ENV_KEY_RULES, type EnvValues } from './envKeyRules.js';
import { EnvFileNotFoundError, EnvFileUnreadableError, EnvSyntaxError } from './errors.js';
import { siteEnvFilePath, type ConfigLocations } from './locations.js';

/**
 * The site's .env values for optional features (GitHub backup, original photos), without requiring
 * the whole file to be valid. Undefined when the file is missing or can't be read.
 */
export async function readSiteEnvValues(locations: ConfigLocations, siteId: string): Promise<EnvValues | undefined> {
  try {
    return await readEnvFile(siteEnvFilePath(locations, siteId));
  } catch (error) {
    if (error instanceof EnvFileNotFoundError || error instanceof EnvSyntaxError || error instanceof EnvFileUnreadableError) {
      return undefined;
    }
    throw error;
  }
}

/** The value with its default applied; undefined when empty or when it breaks its rule. Never logged. */
export function usableEnvValue(values: EnvValues, key: string): string | undefined {
  const rule = ENV_KEY_RULES.find((candidate) => candidate.key === key);
  const value = rule === undefined ? undefined : effectiveEnvValue(values, rule);
  return value === undefined || rule?.findProblem?.(value, path) !== undefined ? undefined : value;
}
