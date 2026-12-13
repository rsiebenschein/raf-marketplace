import path from 'node:path';
import { readEnvFile } from './envFile.js';
import { EnvFileNotFoundError, EnvFileUnreadableError, EnvSyntaxError } from './errors.js';
import type { PathFlavor } from './folderPaths.js';
import { siteEnvFilePath, type ConfigLocations } from './locations.js';
import { isUsableReport, validateSiteEnv, type EnvValidationReport } from './siteConfig.js';

/** The state of a site's .env, safe to show: key names and line numbers, never values. */
export type SiteConfigStatus =
  | ({ status: 'ready' | 'needs-attention'; envFile: string } & EnvValidationReport)
  | { status: 'missing' | 'unreadable'; envFile: string }
  | { status: 'syntax-error'; envFile: string; lineNumbers: readonly number[] };

export async function checkSiteConfig(locations: ConfigLocations, siteId: string, flavor: PathFlavor = path): Promise<SiteConfigStatus> {
  const envFile = siteEnvFilePath(locations, siteId);
  try {
    const report = validateSiteEnv(await readEnvFile(envFile), flavor);
    return { status: isUsableReport(report) ? 'ready' : 'needs-attention', envFile, ...report };
  } catch (error) {
    return configStatusForReadError(error, envFile);
  }
}

function configStatusForReadError(error: unknown, envFile: string): SiteConfigStatus {
  if (error instanceof EnvFileNotFoundError) {
    return { status: 'missing', envFile };
  }
  if (error instanceof EnvFileUnreadableError) {
    return { status: 'unreadable', envFile };
  }
  if (error instanceof EnvSyntaxError) {
    return { status: 'syntax-error', envFile, lineNumbers: error.lineNumbers };
  }
  throw error;
}
