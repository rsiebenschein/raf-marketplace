import type { Stats } from 'node:fs';
import { lstat } from 'node:fs/promises';
import path from 'node:path';
import { hasErrorCode } from '../errors/siteError.js';
import { NotASiteFileError, SiteFileNotFoundError, SymlinkInSitePathError } from './errors.js';
import { siteRelativeSegments, toPortablePath } from './sitePath.js';

/** A path checked to stay inside the site root, with no link anywhere along it. */
export interface SitePath {
  siteRoot: string;
  absolute: string;
  /** Forward slashes, e.g. src/content/pages/about.md. */
  relative: string;
}

/** The only way file tools turn a requested path into a real one (03: file tools can't escape the site root). */
export async function resolveSitePath(siteRoot: string, requested: string): Promise<SitePath> {
  const segments = siteRelativeSegments(siteRoot, requested);
  await assertNoLinkAlong(siteRoot, segments, requested);
  return { siteRoot, absolute: path.join(siteRoot, ...segments), relative: toPortablePath(segments) };
}

/** lstat each existing part below the root; a symlink or Windows junction anywhere is refused. */
async function assertNoLinkAlong(siteRoot: string, segments: readonly string[], requested: string): Promise<void> {
  for (let depth = 1; depth <= segments.length; depth += 1) {
    const partial = path.join(siteRoot, ...segments.slice(0, depth));
    const stats = await lstatIfPresent(partial);
    if (stats === undefined) {
      return;
    }
    if (stats.isSymbolicLink()) {
      throw new SymlinkInSitePathError(requested, toPortablePath(segments.slice(0, depth)));
    }
  }
}

export async function lstatIfPresent(filePath: string): Promise<Stats | undefined> {
  try {
    return await lstat(filePath);
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT') || hasErrorCode(error, 'ENOTDIR')) {
      return undefined;
    }
    throw error;
  }
}

/** For reading, editing and deleting: the path must be an existing regular file. */
export async function assertExistingSiteFile(sitePath: SitePath): Promise<Stats> {
  const stats = await lstatIfPresent(sitePath.absolute);
  if (stats === undefined) {
    throw new SiteFileNotFoundError(sitePath.relative);
  }
  if (!stats.isFile()) {
    throw new NotASiteFileError(sitePath.relative);
  }
  return stats;
}

/** For writing: a new file, or an existing regular file (never a folder). */
export async function assertWritableSiteFile(sitePath: SitePath): Promise<void> {
  const stats = await lstatIfPresent(sitePath.absolute);
  if (stats !== undefined && !stats.isFile()) {
    throw new NotASiteFileError(sitePath.relative);
  }
}
