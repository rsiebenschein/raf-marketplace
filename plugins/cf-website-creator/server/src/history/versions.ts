import { CHANGELOG_RELATIVE_PATH } from '../config/siteLayout.js';
import { GitCommandFailedError, VersionNotFoundError } from './errors.js';
import { runGit } from './git.js';
import { hasSavedVersion } from './snapshot.js';

export const DEFAULT_VERSION_COUNT = 20;
const FIELD_SEPARATOR = '\u001f';
const VERSION_ID = /^[0-9a-f]{7,40}$/i;

/** One saved version of the site, newest first in lists. */
export interface SiteVersion {
  version: string;
  fullId: string;
  /** Local time of the change with its offset, e.g. 2026-12-13T10:00:00+01:00. */
  savedAt: string;
  description: string;
}

export async function listSiteVersions(folder: string, gitExecutable: string, count = DEFAULT_VERSION_COUNT): Promise<SiteVersion[]> {
  if (!(await hasSavedVersion(folder, gitExecutable))) {
    return [];
  }
  const format = ['%h', '%H', '%aI', '%s'].join(FIELD_SEPARATOR);
  const { stdout } = await runGit(['log', `--max-count=${String(count)}`, `--format=${format}`], { cwd: folder, gitExecutable });
  return stdout.split('\n').filter((line) => line !== '').map(parseVersionLine);
}

function parseVersionLine(line: string): SiteVersion {
  const [version = '', fullId = '', savedAt = '', ...description] = line.split(FIELD_SEPARATOR);
  return { version, fullId, savedAt, description: description.join(FIELD_SEPARATOR) };
}

/** The saved version a short or full id names; anything else (a branch name, an option) is refused. */
export async function findSiteVersion(folder: string, version: string, gitExecutable: string): Promise<SiteVersion> {
  if (!VERSION_ID.test(version.trim())) {
    throw new VersionNotFoundError(version);
  }
  const format = ['%h', '%H', '%aI', '%s'].join(FIELD_SEPARATOR);
  try {
    const { stdout } = await runGit(['show', '--no-patch', `--format=${format}`, `${version.trim()}^{commit}`, '--'], { cwd: folder, gitExecutable });
    return parseVersionLine(stdout.trim());
  } catch (error) {
    if (error instanceof GitCommandFailedError) {
      throw new VersionNotFoundError(version);
    }
    throw error;
  }
}

/**
 * Makes the files match a saved version (files added since are removed), keeping CHANGELOG.md
 * as it is now so the record of every change survives. History itself is never rewritten.
 */
export async function restoreFilesFrom(folder: string, version: SiteVersion, gitExecutable: string): Promise<void> {
  const keepChangelog = `:(exclude)${CHANGELOG_RELATIVE_PATH}`;
  await runGit(['restore', `--source=${version.fullId}`, '--staged', '--worktree', '--', '.', keepChangelog], { cwd: folder, gitExecutable });
}

/** "Dec 13, 2026 10:00" from the saved time, as written (the computer's local time then). */
export function describeSavedAt(savedAt: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(savedAt);
  if (match === null) {
    return savedAt;
  }
  const [, year, month, day, hour, minute] = match;
  const monthName = new Date(Date.UTC(2000, Number(month) - 1, 1)).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  return `${monthName} ${String(Number(day))}, ${year ?? ''} ${hour ?? ''}:${minute ?? ''}`;
}
