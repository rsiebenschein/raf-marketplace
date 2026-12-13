import path from 'node:path';
import type { PathFlavor } from '../config/folderPaths.js';
import { InvalidSitePathError, PathOutsideSiteError, ProtectedSitePathError } from './errors.js';

/** Never readable or writable at any depth: history, installed packages, secret files. */
const PROTECTED_ANYWHERE = ['.git', 'node_modules'];
/** Build output and tool caches at the top of the site folder. */
const PROTECTED_AT_TOP = ['dist', '.astro', '.wrangler'];
const SECRET_FILE = /^(?:\.env|\.dev\.vars)(?:\..*)?$/i;
const WINDOWS_RESERVED_NAME = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\..*)?$/i;
const FORBIDDEN_CHARACTERS = /[<>:"|?*\p{Cc}]/u;

/**
 * Turns a requested path (relative to the site, or absolute inside it; / or \ separators) into
 * checked segments. Refuses anything that leaves the site root, protected entries and names
 * Windows can't store (drive letters, alternate streams, reserved device names).
 */
export function siteRelativeSegments(siteRoot: string, requested: string, flavor: PathFlavor = path): string[] {
  if (requested.trim() === '') {
    throw new InvalidSitePathError(requested, 'the name is empty');
  }
  const relative = relativeToSiteRoot(siteRoot, requested, flavor);
  const segments = relative.split(/[\\/]+/).filter((segment) => segment !== '' && segment !== '.');
  if (segments.includes('..')) {
    throw new PathOutsideSiteError(requested, siteRoot);
  }
  if (segments.length === 0) {
    throw new InvalidSitePathError(requested, 'that is the whole website folder');
  }
  segments.forEach((segment, index) => {
    assertStorableSegment(requested, segment);
    assertUnprotectedSegment(requested, segment, index);
  });
  return segments;
}

function relativeToSiteRoot(siteRoot: string, requested: string, flavor: PathFlavor): string {
  const isWindowsNetworkPathOnPosix = flavor.sep === '/' && requested.startsWith('\\\\');
  if (isWindowsNetworkPathOnPosix) {
    throw new PathOutsideSiteError(requested, siteRoot);
  }
  if (!flavor.isAbsolute(requested)) {
    return requested;
  }
  const relative = flavor.relative(siteRoot, flavor.resolve(requested));
  if (relative === '..' || relative.startsWith(`..${flavor.sep}`) || flavor.isAbsolute(relative)) {
    throw new PathOutsideSiteError(requested, siteRoot);
  }
  return relative;
}

function assertStorableSegment(requested: string, segment: string): void {
  if (FORBIDDEN_CHARACTERS.test(segment)) {
    throw new InvalidSitePathError(requested, `"${segment}" contains a character like : * ? < > | that file names can't use`);
  }
  if (WINDOWS_RESERVED_NAME.test(segment)) {
    throw new InvalidSitePathError(requested, `"${segment}" is a name Windows reserves`);
  }
  if (/[. ]$/.test(segment)) {
    throw new InvalidSitePathError(requested, `"${segment}" ends with a dot or a space`);
  }
}

function assertUnprotectedSegment(requested: string, segment: string, index: number): void {
  const lower = segment.toLowerCase();
  const isProtected = PROTECTED_ANYWHERE.includes(lower) || (index === 0 && PROTECTED_AT_TOP.includes(lower));
  if (isProtected) {
    throw new ProtectedSitePathError(requested, segment);
  }
  if (SECRET_FILE.test(segment)) {
    throw new ProtectedSitePathError(requested, `${segment} (a settings file that may hold secrets)`);
  }
}

/** Site-relative path with forward slashes, as shown to the owner and matched by rules. */
export function toPortablePath(segments: readonly string[]): string {
  return segments.join('/');
}
