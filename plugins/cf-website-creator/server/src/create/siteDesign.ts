import { assertValidSiteId } from '../config/siteId.js';
import type { SiteManifest } from '../config/siteManifest.js';
import { readSiteRegistry } from '../config/siteRegistry.js';
import { isSamePath } from '../config/folderPaths.js';
import { hasSiteManifest } from '../config/siteManifest.js';
import type { ConfigLocations } from '../config/locations.js';
import { UnknownThemeError } from '../site/errors.js';
import { siteLanguageFrom, starterTextLanguage } from '../site/siteLanguage.js';
import { planSiteStructure, type SitePlan } from '../site/sitePlan.js';
import { slugFromTitle } from '../site/slugs.js';
import type { Theme } from '../site/themeLibrary.js';
import type { CreateSiteRequest } from './createSiteRequest.js';
import { SiteIdTakenError } from './errors.js';

export const DEFAULT_THEME_COUNT = 3;
/** The version of templates/astro-starter, recorded in each site's manifest (G1). */
export const STARTER_TEMPLATE_VERSION = '1.2.1';

/** Everything decided before a single file is written; any problem is reported here. */
export interface SiteDesign {
  manifest: SiteManifest;
  plan: SitePlan;
  themes: Theme[];
  activeTheme: Theme;
  /** BCP 47 tag for site.json (siteLanguageFrom). */
  language: string;
}

export function designSite(request: CreateSiteRequest, library: readonly Theme[], today: string): SiteDesign {
  const siteId = request.siteId ?? slugFromTitle(request.siteName);
  assertValidSiteId(siteId);
  const themes = selectThemes(request, library);
  const activeTheme = pickActiveTheme(request.activeTheme, themes, library);
  const language = siteLanguageFrom(request.language);
  const plan = planSiteStructure({ preset: request.preset, menu: request.menu, hiddenPages: request.hiddenPages, language: starterTextLanguage(language) });
  const manifest: SiteManifest = {
    siteId, displayName: request.siteName.trim(), templateVersion: STARTER_TEMPLATE_VERSION,
    createdAt: today, deployMode: request.deployMode ?? 'direct', activeTheme: activeTheme.id,
  };
  return { manifest, plan, themes, activeTheme, language };
}

/** The named themes, or the first themeCount of the library (default 3, at most all of it). */
export function selectThemes(request: Pick<CreateSiteRequest, 'themes' | 'themeCount'>, library: readonly Theme[]): Theme[] {
  if (request.themes === undefined || request.themes.length === 0) {
    const count = Math.min(Math.max(request.themeCount ?? DEFAULT_THEME_COUNT, 1), library.length);
    return library.slice(0, count);
  }
  const unknown = request.themes.filter((id) => !library.some((theme) => theme.id === id));
  if (unknown.length > 0) {
    throw new UnknownThemeError(unknown, library.map((theme) => theme.id));
  }
  return [...new Set(request.themes)].flatMap((id) => library.filter((theme) => theme.id === id));
}

function pickActiveTheme(activeThemeId: string | undefined, selected: readonly Theme[], library: readonly Theme[]): Theme {
  const [first] = selected;
  if (activeThemeId === undefined && first !== undefined) {
    return first;
  }
  const active = selected.find((theme) => theme.id === activeThemeId);
  if (active === undefined) {
    throw new UnknownThemeError([activeThemeId ?? ''], selected.length > 0 ? selected.map((theme) => theme.id) : library.map((theme) => theme.id));
  }
  return active;
}

/** Another site may not use the same id while its folder still holds that website. */
export async function assertSiteIdFree(locations: ConfigLocations, siteId: string, folder: string): Promise<void> {
  const { sites } = await readSiteRegistry(locations);
  const other = sites.find((site) => site.siteId === siteId && !isSamePath(site.folder, folder));
  if (other !== undefined && hasSiteManifest(other.folder)) {
    throw new SiteIdTakenError(siteId, other.folder);
  }
}
