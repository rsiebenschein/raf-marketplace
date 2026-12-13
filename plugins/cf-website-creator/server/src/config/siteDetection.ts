import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { hasErrorCode } from '../errors/siteError.js';
import { hasGitRepository } from '../history/gitRepository.js';
import { assertExistingFolder, findUnsafeFolderReason, type UnsafeFolderReason } from './folderPaths.js';
import type { ConfigLocations } from './locations.js';
import { checkSiteConfig, type SiteConfigStatus } from './siteConfigStatus.js';
import { SITE_SUMMARY_RELATIVE_PATH } from './siteLayout.js';
import { hasSiteManifest, readSiteManifest, type SiteManifest } from './siteManifest.js';
import { isRegisteredAt, readSiteRegistry, registerSite, type RegisteredSite } from './siteRegistry.js';
import { inspectFolderContents, listVisibleEntryNames, type WebsiteGenerator } from './websiteMarkers.js';

export interface DetectionContext {
  locations: ConfigLocations;
  homeDir: string;
  now?: () => Date;
}

export interface ManagedSiteDetection {
  state: 'managed-site';
  folder: string;
  manifest: SiteManifest;
  hasGitRepository: boolean;
  /** Contents of spec/site-summary.md, when it has been written. */
  summary?: string;
  config: SiteConfigStatus;
  /** True when this call added the site to the registry or updated its entry. */
  registryUpdated: boolean;
}

export interface ExistingWebsiteDetection {
  state: 'existing-website';
  folder: string;
  generator: WebsiteGenerator;
  htmlPageCount: number;
  hasGitRepository: boolean;
}

export interface NewFolderDetection {
  state: 'new-folder';
  folder: string;
  isEmpty: boolean;
  visibleEntryCount: number;
  hasGitRepository: boolean;
  /** Set when a site must not be created here (home folder or drive root). */
  unsafeReason?: UnsafeFolderReason;
}

export interface NoFolderDetection {
  state: 'no-folder';
  sites: RegisteredSite[];
  nextStep: 'use-only-site' | 'ask-which-site' | 'ask-where-to-create';
}

export type SiteDetection = ManagedSiteDetection | ExistingWebsiteDetection | NewFolderDetection | NoFolderDetection;

/** Classifies a folder into one of the four states of 09 §2; without a folder, falls back to the registry. */
export async function detectSite(folder: string | undefined, context: DetectionContext): Promise<SiteDetection> {
  if (folder === undefined) {
    return detectFromRegistry(context.locations);
  }
  const resolved = await assertExistingFolder(folder);
  if (hasSiteManifest(resolved)) {
    return detectManagedSite(resolved, context);
  }
  return detectUnmanagedFolder(resolved, context.homeDir);
}

async function detectFromRegistry(locations: ConfigLocations): Promise<NoFolderDetection> {
  const { sites } = await readSiteRegistry(locations);
  const nextStep = sites.length === 0 ? 'ask-where-to-create' : sites.length === 1 ? 'use-only-site' : 'ask-which-site';
  return { state: 'no-folder', sites, nextStep };
}

async function detectManagedSite(folder: string, context: DetectionContext): Promise<ManagedSiteDetection> {
  const manifest = await readSiteManifest(folder);
  const registryUpdated = await registerIfChanged(folder, manifest, context);
  const [summary, config] = await Promise.all([readSummaryIfPresent(folder), checkSiteConfig(context.locations, manifest.siteId)]);
  const detection: ManagedSiteDetection = { state: 'managed-site', folder, manifest, hasGitRepository: hasGitRepository(folder), config, registryUpdated };
  return summary === undefined ? detection : { ...detection, summary };
}

async function registerIfChanged(folder: string, manifest: SiteManifest, context: DetectionContext): Promise<boolean> {
  const registration = { siteId: manifest.siteId, displayName: manifest.displayName, folder };
  if (isRegisteredAt(await readSiteRegistry(context.locations), registration)) {
    return false;
  }
  await registerSite(context.locations, registration, context.now?.());
  return true;
}

async function readSummaryIfPresent(folder: string): Promise<string | undefined> {
  try {
    return await readFile(path.join(folder, SITE_SUMMARY_RELATIVE_PATH), 'utf8');
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT')) {
      return undefined;
    }
    throw error;
  }
}

async function detectUnmanagedFolder(folder: string, homeDir: string): Promise<ExistingWebsiteDetection | NewFolderDetection> {
  const unsafeReason = findUnsafeFolderReason(folder, homeDir);
  if (unsafeReason) {
    return { ...newFolderDetection(folder, await listVisibleEntryNames(folder)), unsafeReason };
  }
  const contents = await inspectFolderContents(folder);
  if (contents.generator) {
    const { generator, htmlPageCount } = contents;
    return { state: 'existing-website', folder, generator, htmlPageCount, hasGitRepository: hasGitRepository(folder) };
  }
  return newFolderDetection(folder, contents.visibleEntryNames);
}

function newFolderDetection(folder: string, visibleEntryNames: readonly string[]): NewFolderDetection {
  const visibleEntryCount = visibleEntryNames.length;
  return { state: 'new-folder', folder, isEmpty: visibleEntryCount === 0, visibleEntryCount, hasGitRepository: hasGitRepository(folder) };
}
