import { GitCommandFailedError } from '../history/errors.js';
import { runGit } from '../history/git.js';
import { InvalidGitIdentityError } from './errors.js';

export interface GitIdentity {
  name: string;
  email: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONFIG_KEY_NOT_SET_EXIT_CODE = 1;

/** The name and email git would use in this repository (local, then global settings). */
export async function readGitIdentity(folder: string, gitExecutable: string): Promise<Partial<GitIdentity>> {
  const [name, email] = await Promise.all([
    readGitConfigValue(folder, 'user.name', gitExecutable),
    readGitConfigValue(folder, 'user.email', gitExecutable),
  ]);
  return { name, email };
}

async function readGitConfigValue(folder: string, key: string, gitExecutable: string): Promise<string | undefined> {
  try {
    const { stdout } = await runGit(['config', '--get', key], { cwd: folder, gitExecutable });
    return stdout.trim() || undefined;
  } catch (error) {
    if (error instanceof GitCommandFailedError && error.exitCode === CONFIG_KEY_NOT_SET_EXIT_CODE) {
      return undefined;
    }
    throw error;
  }
}

/** Sets user.name and user.email for this repository only, never globally (09 §3). */
export async function setRepoGitIdentity(folder: string, identity: GitIdentity, gitExecutable: string): Promise<void> {
  assertValidGitIdentity(identity);
  await runGit(['config', '--local', 'user.name', identity.name], { cwd: folder, gitExecutable });
  await runGit(['config', '--local', 'user.email', identity.email], { cwd: folder, gitExecutable });
}

export function assertValidGitIdentity(identity: GitIdentity): void {
  if (identity.name.trim() === '' || /[\r\n]/.test(identity.name)) {
    throw new InvalidGitIdentityError('name');
  }
  if (!EMAIL_PATTERN.test(identity.email)) {
    throw new InvalidGitIdentityError('email');
  }
}
