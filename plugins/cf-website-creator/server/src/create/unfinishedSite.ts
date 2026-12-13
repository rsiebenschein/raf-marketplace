import { readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { SiteError } from '../errors/siteError.js';
import { SiteFilesWriteError } from './errors.js';
import type { PreparedSiteFolder } from './siteFolder.js';

/** Runs the writing steps; on any failure removes what they created (never what was there before) and rethrows. */
export async function writeSiteOrUndo<T>(prepared: PreparedSiteFolder, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    await removeUnfinishedSite(prepared);
    throw isFileSystemError(error) ? new SiteFilesWriteError(prepared.folder, error) : error;
  }
}

/** A folder create_site made goes entirely; otherwise only top-level entries that weren't there before. */
export async function removeUnfinishedSite(prepared: PreparedSiteFolder): Promise<void> {
  if (prepared.createdFolder) {
    await rm(prepared.folder, { recursive: true, force: true });
    return;
  }
  const before = new Set(prepared.existingEntries);
  const now = await readdir(prepared.folder);
  const added = now.filter((name) => !before.has(name) && !PRESERVED_ENTRIES.has(name));
  await Promise.all(added.map((name) => rm(path.join(prepared.folder, name), { recursive: true, force: true })));
}

/** Files the operating system may add while the site is written: never ours to remove. */
const PRESERVED_ENTRIES = new Set(['.DS_Store', '.localized', 'Thumbs.db', 'desktop.ini']);

function isFileSystemError(error: unknown): boolean {
  return !(error instanceof SiteError) && error instanceof Error && typeof (error as NodeJS.ErrnoException).code === 'string';
}
