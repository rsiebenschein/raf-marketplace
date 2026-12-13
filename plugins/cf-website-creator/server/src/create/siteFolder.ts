import { mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { RelativeFolderError, NotAFolderError } from '../config/errors.js';
import { findUnsafeFolderReason } from '../config/folderPaths.js';
import { hasSiteManifest } from '../config/siteManifest.js';
import { listVisibleEntryNames } from '../config/websiteMarkers.js';
import { hasErrorCode } from '../errors/siteError.js';
import { UnsafeSiteFolderError } from '../history/errors.js';
import { FolderNotEmptyError, ParentFolderNotFoundError, SiteAlreadyManagedError } from './errors.js';

export interface PreparedSiteFolder {
  folder: string;
  /** True when create_site made the folder itself (so a failure removes all of it). */
  createdFolder: boolean;
  /** Every entry that was there before, hidden ones and .git included: kept on any failure. */
  existingEntries: string[];
}

/** Refuses home folders, drive roots, managed sites and (unless adopting) non-empty folders; creates a missing leaf folder. */
export async function prepareSiteFolder(folder: string, homeDir: string, adopt: boolean): Promise<PreparedSiteFolder> {
  if (!path.isAbsolute(folder)) {
    throw new RelativeFolderError(folder);
  }
  const resolved = path.resolve(folder);
  const unsafeReason = findUnsafeFolderReason(resolved, homeDir);
  if (unsafeReason) {
    throw new UnsafeSiteFolderError(resolved, unsafeReason);
  }
  const createdFolder = await createFolderIfMissing(resolved);
  if (hasSiteManifest(resolved)) {
    throw new SiteAlreadyManagedError(resolved);
  }
  const visibleEntries = await listVisibleEntryNames(resolved);
  if (visibleEntries.length > 0 && !adopt) {
    throw new FolderNotEmptyError(resolved, visibleEntries.length);
  }
  return { folder: resolved, createdFolder, existingEntries: await readdir(resolved) };
}

async function createFolderIfMissing(folder: string): Promise<boolean> {
  const existing = await statOrUndefined(folder);
  if (existing !== undefined) {
    if (!existing.isDirectory()) {
      throw new NotAFolderError(folder);
    }
    return false;
  }
  if ((await statOrUndefined(path.dirname(folder)))?.isDirectory() !== true) {
    throw new ParentFolderNotFoundError(folder);
  }
  await mkdir(folder);
  return true;
}

async function statOrUndefined(target: string): Promise<Awaited<ReturnType<typeof stat>> | undefined> {
  try {
    return await stat(target);
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT') || hasErrorCode(error, 'ENOTDIR')) {
      return undefined;
    }
    throw error;
  }
}
