import { existsSync } from 'node:fs';
import { assertExistingFolder } from '../config/folderPaths.js';
import type { ConfigLocations } from '../config/locations.js';
import { hasSiteManifest, readSiteManifest } from '../config/siteManifest.js';
import { findRegisteredSite, readSiteRegistry, type RegisteredSite } from '../config/siteRegistry.js';
import { NoSiteSelectedError } from './errors.js';
import { failedCheck, passedCheck, type SetupCheckItem } from './setupItems.js';

/** Which site setup is about: from the folder, the site id, or the only registered site. */
export interface SetupTargetRequest {
  folder?: string;
  siteId?: string;
}

export interface SetupSite {
  siteId: string;
  displayName: string;
  folder: string;
  /** False when the folder is gone or no longer holds site.manifest.json. */
  folderIsManagedSite: boolean;
  deployMode?: 'direct' | 'git';
}

export type SetupTarget =
  | { kind: 'site'; site: SetupSite }
  | { kind: 'unresolved'; reason: 'no-sites' | 'several-sites' | 'not-a-managed-site'; knownSiteIds: string[] };

export async function resolveSetupTarget(request: SetupTargetRequest, locations: ConfigLocations): Promise<SetupTarget> {
  if (request.folder !== undefined) {
    return resolveFromFolder(request.folder, locations);
  }
  if (request.siteId !== undefined) {
    return siteTarget(await siteFromRegistration(await findRegisteredSite(locations, request.siteId)));
  }
  const { sites } = await readSiteRegistry(locations);
  const [onlySite] = sites;
  if (sites.length === 1 && onlySite) {
    return siteTarget(await siteFromRegistration(onlySite));
  }
  const reason = sites.length === 0 ? 'no-sites' : 'several-sites';
  return { kind: 'unresolved', reason, knownSiteIds: sites.map((site) => site.siteId) };
}

async function resolveFromFolder(folder: string, locations: ConfigLocations): Promise<SetupTarget> {
  const resolved = await assertExistingFolder(folder);
  if (!hasSiteManifest(resolved)) {
    const { sites } = await readSiteRegistry(locations);
    return { kind: 'unresolved', reason: 'not-a-managed-site', knownSiteIds: sites.map((site) => site.siteId) };
  }
  const manifest = await readSiteManifest(resolved);
  const site = { siteId: manifest.siteId, displayName: manifest.displayName, folder: resolved, folderIsManagedSite: true, deployMode: manifest.deployMode };
  return siteTarget(site);
}

async function siteFromRegistration(registered: RegisteredSite): Promise<SetupSite> {
  const base = { siteId: registered.siteId, displayName: registered.displayName, folder: registered.folder };
  const folderIsManagedSite = existsSync(registered.folder) && hasSiteManifest(registered.folder);
  if (!folderIsManagedSite) {
    return { ...base, folderIsManagedSite };
  }
  const manifest = await readSiteManifest(registered.folder);
  return { ...base, displayName: manifest.displayName, folderIsManagedSite, deployMode: manifest.deployMode };
}

function siteTarget(site: SetupSite): SetupTarget {
  return { kind: 'site', site };
}

export function checkSiteSelection(target: SetupTarget): SetupCheckItem {
  if (target.kind === 'site') {
    return checkSiteFolder(target.site);
  }
  const details: Record<typeof target.reason, { explanation: string; fix: string }> = {
    'no-sites': { explanation: 'There is no website on this computer yet.', fix: 'Create one first: call detect_site with the folder for the new website.' },
    'several-sites': { explanation: `There are several websites on this computer (${target.knownSiteIds.join(', ')}).`, fix: 'Ask the owner which one, then call check_setup again with its siteId.' },
    'not-a-managed-site': { explanation: "This folder isn't one of the websites I look after yet.", fix: 'Call detect_site with this folder to create or adopt a website here first.' },
  };
  return failedCheck('site', 'missing', { ...details[target.reason], humanMustAct: false });
}

function checkSiteFolder(site: SetupSite): SetupCheckItem {
  if (site.folderIsManagedSite) {
    return passedCheck('site', `Working on "${site.displayName}" in ${site.folder}.`);
  }
  return failedCheck('site', 'broken', {
    explanation: `The folder of "${site.displayName}" (${site.folder}) can't be found, or it no longer has its site.manifest.json. It may have been moved or renamed.`,
    fix: 'Ask the owner where the website folder is now, then call detect_site with that folder.',
    humanMustAct: true,
  });
}

/** For wizard steps that act on one site: anything but a resolved site is an error. */
export async function requireSetupSite(request: SetupTargetRequest, locations: ConfigLocations): Promise<SetupSite> {
  const target = await resolveSetupTarget(request, locations);
  if (target.kind !== 'site') {
    throw new NoSiteSelectedError(target.reason);
  }
  return target.site;
}
