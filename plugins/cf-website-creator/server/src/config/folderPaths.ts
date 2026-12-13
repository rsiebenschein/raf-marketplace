import { stat } from 'node:fs/promises';
import path from 'node:path';
import { hasErrorCode } from '../errors/siteError.js';
import { FolderNotFoundError, NotAFolderError, RelativeFolderError } from './errors.js';

/** `path.posix` or `path.win32`: lets pure path logic be tested for both platforms on any machine. */
export type PathFlavor = path.PlatformPath;

export type UnsafeFolderReason = 'home-folder' | 'drive-root';

export function isSamePath(first: string, second: string, flavor: PathFlavor = path): boolean {
  const normalize = (value: string): string => stripTrailingSeparator(flavor.resolve(value), flavor);
  const [a, b] = [normalize(first), normalize(second)];
  return flavor === path.win32 ? a.toLowerCase() === b.toLowerCase() : a === b;
}

function stripTrailingSeparator(resolved: string, flavor: PathFlavor): string {
  const isRoot = flavor.parse(resolved).root === resolved;
  return isRoot ? resolved : resolved.replace(/[\\/]+$/, '');
}

/** A site folder must never be the home folder or a drive root: git init there would track everything. */
export function findUnsafeFolderReason(folder: string, homeDir: string, flavor: PathFlavor = path): UnsafeFolderReason | undefined {
  const resolved = flavor.resolve(folder);
  if (flavor.parse(resolved).root === resolved) {
    return 'drive-root';
  }
  return isSamePath(resolved, homeDir, flavor) ? 'home-folder' : undefined;
}

/** Checks the path is absolute and an existing folder; returns it resolved. */
export async function assertExistingFolder(folder: string): Promise<string> {
  if (!path.isAbsolute(folder)) {
    throw new RelativeFolderError(folder);
  }
  const resolved = path.resolve(folder);
  const stats = await statOrNotFound(resolved);
  if (!stats.isDirectory()) {
    throw new NotAFolderError(resolved);
  }
  return resolved;
}

async function statOrNotFound(folder: string): Promise<Awaited<ReturnType<typeof stat>>> {
  try {
    return await stat(folder);
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT') || hasErrorCode(error, 'ENOTDIR')) {
      throw new FolderNotFoundError(folder);
    }
    throw error;
  }
}
