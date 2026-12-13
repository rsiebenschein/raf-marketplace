import { InvalidSiteIdError } from './errors.js';

/** Lowercase words joined by single dashes, at most 63 characters (it also names the .env file). */
export const SITE_ID_PATTERN = /^(?=.{1,63}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function assertValidSiteId(siteId: string): void {
  if (!SITE_ID_PATTERN.test(siteId)) {
    throw new InvalidSiteIdError(siteId);
  }
}
