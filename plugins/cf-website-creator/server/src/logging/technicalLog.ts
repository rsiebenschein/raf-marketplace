import type { SiteError } from '../errors/siteError.js';

const LOG_PREFIX = '[cf-website-creator]';

/** Writes an error's technical detail to stderr (stdout is the MCP channel). */
export function logTechnicalDetail(error: SiteError): void {
  console.error(`${LOG_PREFIX} ${error.code}: ${error.technicalDetail}`);
}
