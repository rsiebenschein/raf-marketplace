import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import { BuildToolsMissingError } from '../build/errors.js';
import { hasErrorCode } from '../errors/siteError.js';
import { CloudflareUnreachableError } from '../setup/errors.js';
import { runProgram } from '../system/runProgram.js';
import type { CloudflareTarget } from './deploySettings.js';
import { CloudflareAccessDeniedError, DraftUploadFailedError, DraftUploadTimedOutError } from './errors.js';

const WRANGLER_TIMEOUT_MS = 10 * 60 * 1000;
const OUTPUT_TAIL_LENGTH = 3000;
const AUTH_FAILURE = /Authentication error|\[code: 10000\]|Unable to authenticate|Invalid API Token/i;
const NETWORK_FAILURE = /fetch failed|ENOTFOUND|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|getaddrinfo/i;

const OutputEntrySchema = z.object({ type: z.string() }).loose();
export type WranglerOutputEntry = z.infer<typeof OutputEntrySchema>;

export interface WranglerRun {
  /** The site whose node_modules holds the pinned wrangler (G7, G8). */
  siteFolder: string;
  /** Where wrangler runs: the site folder, or a temp folder for the placeholder page. */
  cwd: string;
  args: readonly string[];
}

/**
 * Runs the site's own wrangler with Node (no shell, no npx). The token goes in through the environment
 * only; machine-readable results come back through WRANGLER_OUTPUT_FILE_PATH in a temp folder.
 */
export async function runWrangler(run: WranglerRun, target: CloudflareTarget, nodeExecutable: string): Promise<WranglerOutputEntry[]> {
  const script = path.join(run.siteFolder, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  if (!existsSync(script)) {
    throw new BuildToolsMissingError(run.siteFolder, 'node_modules/wrangler is missing');
  }
  const workFolder = await mkdtemp(path.join(os.tmpdir(), 'cfwc-wrangler-'));
  try {
    return await runWranglerScript({ script, run, target, nodeExecutable, workFolder });
  } finally {
    await rm(workFolder, { recursive: true, force: true });
  }
}

interface WranglerInvocation {
  script: string;
  run: WranglerRun;
  target: CloudflareTarget;
  nodeExecutable: string;
  /** Temp folder for wrangler's output file and logs, removed afterwards. */
  workFolder: string;
}

async function runWranglerScript(invocation: WranglerInvocation): Promise<WranglerOutputEntry[]> {
  const { script, run, target, workFolder } = invocation;
  const outputFile = path.join(workFolder, 'output.ndjson');
  const extraEnv = wranglerEnvironment(target, outputFile, workFolder);
  const result = await runProgram(invocation.nodeExecutable, [script, ...run.args], { cwd: run.cwd, timeoutMs: WRANGLER_TIMEOUT_MS, extraEnv });
  if (result === 'timed-out') {
    throw new DraftUploadTimedOutError(WRANGLER_TIMEOUT_MS);
  }
  if (result.exitCode !== 0) {
    throw wranglerFailure(hideToken(`${result.stdout}\n${result.stderr}`, target));
  }
  return readOutputEntries(outputFile);
}

function wranglerEnvironment(target: CloudflareTarget, outputFile: string, workFolder: string): Record<string, string> {
  return {
    CLOUDFLARE_API_TOKEN: target.client.token.reveal(),
    CLOUDFLARE_ACCOUNT_ID: target.accountId,
    WRANGLER_OUTPUT_FILE_PATH: outputFile,
    WRANGLER_LOG_PATH: path.join(workFolder, 'logs'),
    WRANGLER_SEND_METRICS: 'false',
    NO_COLOR: '1',
    FORCE_COLOR: '0',
  };
}

/** wrangler never prints the token, but output goes to the log, so make sure. */
function hideToken(output: string, target: CloudflareTarget): string {
  return output.split(target.client.token.reveal()).join('[hidden]').trim();
}

function wranglerFailure(output: string): Error {
  const tail = output.slice(-OUTPUT_TAIL_LENGTH);
  if (AUTH_FAILURE.test(output)) {
    return new CloudflareAccessDeniedError('the upload', tail);
  }
  if (NETWORK_FAILURE.test(output)) {
    return new CloudflareUnreachableError('wrangler', new Error(tail));
  }
  return new DraftUploadFailedError(tail);
}

async function readOutputEntries(outputFile: string): Promise<WranglerOutputEntry[]> {
  const text = await readFileIfPresent(outputFile);
  return text.split('\n').filter((line) => line.trim() !== '').flatMap((line) => {
    const entry = OutputEntrySchema.safeParse(parseJsonLine(line));
    return entry.success ? [entry.data] : [];
  });
}

async function readFileIfPresent(filePath: string): Promise<string> {
  try {
    return await readFile(filePath, 'utf8');
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT')) {
      return '';
    }
    throw error;
  }
}

function parseJsonLine(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
}
