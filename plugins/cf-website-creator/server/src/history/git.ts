import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { GitCommandFailedError, GitNotInstalledError, GitTimedOutError } from './errors.js';

const execFileAsync = promisify(execFile);
const DEFAULT_GIT_TIMEOUT_MS = 30_000;

export interface GitRunOptions {
  cwd: string;
  /** Defaults to `git` on PATH; tests point this elsewhere to simulate a missing git. */
  gitExecutable?: string;
  timeoutMs?: number;
  /** Added to the environment of this one command only (e.g. GIT_CONFIG_* for an auth header). */
  extraEnv?: Readonly<Record<string, string>>;
}

export interface GitOutput {
  stdout: string;
  stderr: string;
}

interface ExecFileFailure extends Error {
  code?: string | number;
  killed?: boolean;
  stderr?: string;
}

/** Runs git with an argument array (never a shell string), without prompts or console windows. */
export async function runGit(args: readonly string[], options: GitRunOptions): Promise<GitOutput> {
  const gitExecutable = options.gitExecutable ?? 'git';
  const timeoutMs = options.timeoutMs ?? DEFAULT_GIT_TIMEOUT_MS;
  try {
    return await execFileAsync(gitExecutable, [...args], {
      cwd: options.cwd,
      timeout: timeoutMs,
      windowsHide: true,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...options.extraEnv },
    });
  } catch (error) {
    throw toGitError(error as ExecFileFailure, { args, gitExecutable, timeoutMs });
  }
}

function toGitError(failure: ExecFileFailure, run: { args: readonly string[]; gitExecutable: string; timeoutMs: number }): Error {
  if (failure.code === 'ENOENT') {
    return new GitNotInstalledError(run.gitExecutable, failure);
  }
  if (failure.killed === true) {
    return new GitTimedOutError(run.args, run.timeoutMs);
  }
  if (typeof failure.code === 'number') {
    return new GitCommandFailedError(run.args, failure.code, failure.stderr ?? '');
  }
  return failure;
}
