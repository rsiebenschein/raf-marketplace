import { existsSync } from 'node:fs';
import path from 'node:path';
import { assertExistingFolder, findUnsafeFolderReason } from '../config/folderPaths.js';
import { UnsafeSiteFolderError } from './errors.js';
import { runGit } from './git.js';

const GIT_FOLDER_NAME = '.git';
export const INITIAL_BRANCH = 'main';

export interface SiteRepositoryOptions {
  homeDir: string;
  gitExecutable?: string;
}

export interface SiteRepositoryResult {
  folder: string;
  created: boolean;
}

/** True when the folder itself is a repository root (`.git` folder, or `.git` file for worktrees). */
export function hasGitRepository(folder: string): boolean {
  return existsSync(path.join(folder, GIT_FOLDER_NAME));
}

/** Runs `git init` in the site folder unless it already has a repository. Refuses home and drive roots. */
export async function initSiteRepository(folder: string, options: SiteRepositoryOptions): Promise<SiteRepositoryResult> {
  const resolved = await assertExistingFolder(folder);
  const unsafeReason = findUnsafeFolderReason(resolved, options.homeDir);
  if (unsafeReason) {
    throw new UnsafeSiteFolderError(resolved, unsafeReason);
  }
  if (hasGitRepository(resolved)) {
    return { folder: resolved, created: false };
  }
  await runGit(['init', `--initial-branch=${INITIAL_BRANCH}`], { cwd: resolved, gitExecutable: options.gitExecutable });
  return { folder: resolved, created: true };
}
