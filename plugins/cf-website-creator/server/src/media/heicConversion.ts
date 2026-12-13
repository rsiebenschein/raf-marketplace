import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runProgram } from '../system/runProgram.js';
import { HeicConversionFailedError, HeicNotSupportedError } from './errors.js';

const SIPS_TIMEOUT_MS = 60_000;

/**
 * iPhone photos (HEIC) can't be decoded by prebuilt sharp (12). macOS converts them with its
 * built-in sips; elsewhere the owner is asked to export a JPEG.
 */
export async function convertHeicToJpeg(source: string, platform: NodeJS.Platform): Promise<Buffer> {
  if (platform !== 'darwin') {
    throw new HeicNotSupportedError(source);
  }
  const workFolder = await mkdtemp(path.join(os.tmpdir(), 'cfwc-heic-'));
  try {
    const output = path.join(workFolder, 'converted.jpg');
    const result = await runProgram('sips', ['-s', 'format', 'jpeg', source, '--out', output], { timeoutMs: SIPS_TIMEOUT_MS });
    if (result === 'timed-out' || result.exitCode !== 0) {
      throw new HeicConversionFailedError(source, result === 'timed-out' ? 'timed out' : result.stderr.trim());
    }
    return await readFile(output);
  } finally {
    await rm(workFolder, { recursive: true, force: true });
  }
}
