import { GitCommandFailedError } from './errors.js';
import { runGit } from './git.js';

export interface Snapshot {
  commit: string;
  message: string;
}

/** Saves every change in the folder as one commit in the site's history; returns its id. */
export async function snapshotAllChanges(folder: string, message: string, gitExecutable: string): Promise<Snapshot> {
  await runGit(['add', '--all'], { cwd: folder, gitExecutable });
  await runGit(['commit', '--quiet', '--allow-empty', '--message', message], { cwd: folder, gitExecutable });
  const { stdout } = await runGit(['rev-parse', 'HEAD'], { cwd: folder, gitExecutable });
  return { commit: stdout.trim(), message };
}

/** True when files differ from the last saved version (new, changed or deleted; ignored files don't count). */
export async function hasPendingChanges(folder: string, gitExecutable: string): Promise<boolean> {
  const { stdout } = await runGit(['status', '--porcelain'], { cwd: folder, gitExecutable });
  return stdout.trim() !== '';
}

/**
 * Puts the files back to the last saved version after a failed change. Only safe right after a
 * snapshot: then every untracked, not-ignored file was created by the failed change.
 */
export async function discardUnsavedEdits(folder: string, gitExecutable: string): Promise<void> {
  if (!(await hasSavedVersion(folder, gitExecutable))) {
    return;
  }
  await runGit(['restore', '--source=HEAD', '--staged', '--worktree', '--', '.'], { cwd: folder, gitExecutable });
  await runGit(['clean', '-d', '--force', '--quiet', '--', '.'], { cwd: folder, gitExecutable });
}

export async function hasSavedVersion(folder: string, gitExecutable: string): Promise<boolean> {
  try {
    await runGit(['rev-parse', '--verify', '--quiet', 'HEAD'], { cwd: folder, gitExecutable });
    return true;
  } catch (error) {
    if (error instanceof GitCommandFailedError) {
      return false;
    }
    throw error;
  }
}
