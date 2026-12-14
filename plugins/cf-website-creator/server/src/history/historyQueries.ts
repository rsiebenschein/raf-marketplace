import { CHANGELOG_RELATIVE_PATH } from '../config/siteLayout.js';
import { GitCommandFailedError } from './errors.js';
import { runGit } from './git.js';

/** Files every change rewrites: two versions with the same pages can still differ here. */
const BOOKKEEPING_PATHSPECS = [`:(exclude)${CHANGELOG_RELATIVE_PATH}`, ':(exclude)spec/site-summary.md'];
/** git's exit code for "no" (not an ancestor, files differ); 128 means it couldn't tell (unknown commit). */
const ANSWER_NO_EXIT_CODES = new Set([1, 128]);

/** True when a saved version's message carries this exact line (a trailer such as Cloudflare-Deployment: …). */
export async function hasCommitWithLine(folder: string, line: string, gitExecutable: string): Promise<boolean> {
  const { stdout } = await runGit(['log', '--fixed-strings', `--grep=${line}`, '--format=%H', '--max-count=1', 'HEAD', '--'], { cwd: folder, gitExecutable });
  return stdout.trim() !== '';
}

/** True when the commit is the current saved version or one before it. */
export async function isInHistory(folder: string, commit: string, gitExecutable: string): Promise<boolean> {
  return answersYes(['merge-base', '--is-ancestor', commit, 'HEAD'], folder, gitExecutable);
}

/** True when the current saved version has the same files as the commit, apart from CHANGELOG and summary. */
export async function filesMatchVersion(folder: string, commit: string, gitExecutable: string): Promise<boolean> {
  return answersYes(['diff', '--quiet', commit, 'HEAD', '--', '.', ...BOOKKEEPING_PATHSPECS], folder, gitExecutable);
}

async function answersYes(args: string[], folder: string, gitExecutable: string): Promise<boolean> {
  try {
    await runGit(args, { cwd: folder, gitExecutable });
    return true;
  } catch (error) {
    if (error instanceof GitCommandFailedError && ANSWER_NO_EXIT_CODES.has(error.exitCode ?? 0)) {
      return false;
    }
    throw error;
  }
}
