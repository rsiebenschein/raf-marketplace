import type { DeployMode } from '../config/envKeyRules.js';
import type { PlannedMenuItem, SitePreset } from '../site/presets.js';

/** The interview's answers, as create_site receives them (09 §4). */
export interface CreateSiteRequest {
  folder: string;
  siteName: string;
  /** Defaults to a slug of siteName; also the Worker name and the .env file name. */
  siteId?: string;
  tagline?: string;
  purpose: string;
  audience: string;
  tone: string;
  preset: SitePreset;
  menu?: PlannedMenuItem[];
  hiddenPages?: string[];
  /** Theme ids to try; or the first themeCount of the library (default 3). */
  themes?: string[];
  themeCount?: number;
  activeTheme?: string;
  mood?: string;
  colors?: string;
  likedSites?: string;
  contentNotes?: string;
  contactEmail?: string;
  showEmail?: boolean;
  deployMode?: DeployMode;
  hostingNotes?: string;
  /** The website's language as a BCP 47 tag (en, de, de-CH …); default en. */
  language?: string;
  gitName?: string;
  gitEmail?: string;
  /** Allow a folder that already has files (never overwritten). */
  adopt?: boolean;
}

/** Free-text answers, checked for pasted tokens before anything is written. */
export function freeTextFieldsOf(request: CreateSiteRequest): Record<string, string | undefined> {
  const { siteName, siteId, tagline, purpose, audience, tone, mood, colors, likedSites, contentNotes, contactEmail, hostingNotes, language, gitName, gitEmail } = request;
  return { siteName, siteId, tagline, purpose, audience, tone, mood, colors, likedSites, contentNotes, contactEmail, hostingNotes, language, gitName, gitEmail };
}
