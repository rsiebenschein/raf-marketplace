import { runProgram } from '../system/runProgram.js';
import { ProgramNotFoundError } from './errors.js';

const SSH_TIMEOUT_MS = 20_000;
const GREETING = /Hi ([^!\s]+)! You've successfully authenticated/;
const UNKNOWN_HOST = 'Host key verification failed';

export type SshGreeting =
  | { outcome: 'authenticated'; account: string }
  | { outcome: 'denied' | 'host-unknown' | 'ssh-missing' | 'timed-out' };

/**
 * `ssh -T git@github.com` (13): exit code 1 with "successfully authenticated" means the key works,
 * and GitHub names the account. BatchMode: never prompt for a passphrase or a new host key.
 */
export async function greetGitHubOverSsh(sshExecutable: string): Promise<SshGreeting> {
  try {
    const output = await runProgram(sshExecutable, ['-T', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=15', 'git@github.com'], { timeoutMs: SSH_TIMEOUT_MS });
    return output === 'timed-out' ? { outcome: 'timed-out' } : parseSshGreeting(`${output.stdout}\n${output.stderr}`);
  } catch (error) {
    if (error instanceof ProgramNotFoundError) {
      return { outcome: 'ssh-missing' };
    }
    throw error;
  }
}

export function parseSshGreeting(output: string): SshGreeting {
  const account = GREETING.exec(output)?.[1];
  if (account !== undefined) {
    return { outcome: 'authenticated', account };
  }
  return output.includes(UNKNOWN_HOST) ? { outcome: 'host-unknown' } : { outcome: 'denied' };
}
