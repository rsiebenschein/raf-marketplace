import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SECRET_ENV_KEYS } from '../config/envKeyRules.js';
import { hasErrorCode } from '../errors/siteError.js';
import { EnvFileWriteError, EnvTemplateMissingError } from './errors.js';

export const ENV_TEMPLATE_FILE_NAME = '.env.example';
const OWNER_ONLY_FILE = 0o600;
const OWNER_ONLY_FOLDER = 0o700;

export interface EnvFileRequest {
  envPath: string;
  templatePath: string;
  /** Non-secret values known from the site (name, folder, Worker name, deploy mode). */
  prefill: Readonly<Record<string, string>>;
}

/**
 * Creates the site's .env from .env.example with the known non-secret values filled in and every
 * secret left blank. Never overwrites: returns false when the file already exists.
 */
export async function createSiteEnvFile(request: EnvFileRequest): Promise<boolean> {
  const text = fillEnvTemplate(await readEnvTemplate(request.templatePath), request.prefill);
  try {
    await mkdir(path.dirname(request.envPath), { recursive: true, mode: OWNER_ONLY_FOLDER });
    await writeFile(request.envPath, text, { encoding: 'utf8', flag: 'wx', mode: OWNER_ONLY_FILE });
    return true;
  } catch (error) {
    if (hasErrorCode(error, 'EEXIST')) {
      return false;
    }
    throw new EnvFileWriteError(request.envPath, error);
  }
}

async function readEnvTemplate(templatePath: string): Promise<string> {
  try {
    return await readFile(templatePath, 'utf8');
  } catch (error) {
    throw new EnvTemplateMissingError(templatePath, error);
  }
}

/** Replaces the NAME= line of each prefilled key. Refuses secret keys: those are only typed by the owner. */
export function fillEnvTemplate(template: string, prefill: Readonly<Record<string, string>>): string {
  return Object.entries(prefill).reduce((text, [key, value]) => {
    if (SECRET_ENV_KEYS.includes(key)) {
      throw new RangeError(`Refusing to prefill the secret key ${key}`);
    }
    const line = new RegExp(`^${key}=.*$`, 'm');
    return text.replace(line, () => `${key}=${quoteEnvValue(value)}`);
  }, template);
}

/** Double quotes keep spaces and Windows backslashes literal (the parser applies no escapes). */
export function quoteEnvValue(value: string): string {
  if (/[\r\n]/.test(value)) {
    throw new RangeError('A .env value must be one line');
  }
  return `"${value}"`;
}
