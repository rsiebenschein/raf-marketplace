import { runGit } from './git.js';

export interface Snapshot {
  commit: string;
  message: string;
}

/** Saves every change in the folder as one commit in the site's history; returns its id. */
export async function snapshotAllChanges(folder: string, message: string, gitExecutable: string): Promise<Snapshot> {
  await runGit(['add', '--all'], { cwd: folder, gitExecutable });
  await runGit(['commit', '--quiet', '--message', message], { cwd: folder, gitExecutable });
  const { stdout } = await runGit(['rev-parse', 'HEAD'], { cwd: folder, gitExecutable });
  return { commit: stdout.trim(), message };
}
