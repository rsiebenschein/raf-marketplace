import { execFile, type ExecFileException } from 'node:child_process';
import { ProgramNotFoundError } from '../setup/errors.js';

export interface ProgramOutput {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface ProgramRunOptions {
  timeoutMs: number;
  cwd?: string;
  extraEnv?: Readonly<Record<string, string>>;
}

type ProgramOutcome =
  | { kind: 'finished'; result: ProgramOutput | 'timed-out' }
  | { kind: 'not-found' }
  | { kind: 'failed'; error: Error };

/**
 * Runs a program with an argument array (never a shell) and returns its exit code and output,
 * whatever the exit code. Resolves 'timed-out' when it had to be stopped.
 */
export function runProgram(executable: string, args: readonly string[], options: ProgramRunOptions): Promise<ProgramOutput | 'timed-out'> {
  return new Promise((resolve, reject) => {
    const execOptions = { cwd: options.cwd, timeout: options.timeoutMs, maxBuffer: 16 * 1024 * 1024, windowsHide: true, env: { ...process.env, ...options.extraEnv } };
    execFile(executable, [...args], execOptions, (error, stdout, stderr) => {
      const outcome = programOutcome(error, { stdout, stderr });
      if (outcome.kind === 'finished') {
        resolve(outcome.result);
      } else {
        reject(outcome.kind === 'not-found' ? new ProgramNotFoundError(executable, error) : outcome.error);
      }
    });
  });
}

function programOutcome(error: ExecFileException | null, output: { stdout: string; stderr: string }): ProgramOutcome {
  if (error === null) {
    return { kind: 'finished', result: { exitCode: 0, ...output } };
  }
  if (error.code === 'ENOENT') {
    return { kind: 'not-found' };
  }
  if (error.killed === true) {
    return { kind: 'finished', result: 'timed-out' };
  }
  return typeof error.code === 'number' ? { kind: 'finished', result: { exitCode: error.code, ...output } } : { kind: 'failed', error };
}
