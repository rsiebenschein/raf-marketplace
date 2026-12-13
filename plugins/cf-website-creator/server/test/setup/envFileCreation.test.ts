import { readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseEnvText } from '../../src/config/envFile.js';
import { SECRET_ENV_KEYS } from '../../src/config/envKeyRules.js';
import { EnvTemplateMissingError } from '../../src/setup/errors.js';
import { createSiteEnvFile, fillEnvTemplate, quoteEnvValue } from '../../src/setup/envFileCreation.js';
import { PLUGIN_ROOT } from '../paths.js';
import { TempFolders } from '../helpers/tempFolders.js';

const TEMPLATE = path.join(PLUGIN_ROOT, '.env.example');
const WINDOWS_FOLDER = 'C:\\Users\\Jane Doe\\My Website';

describe('createSiteEnvFile', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  it('creates the folders and file from .env.example, prefilled, with every secret blank', async () => {
    const envPath = path.join(await temp.create(), 'sites', 'jane-doe.env');
    const created = await createSiteEnvFile({ envPath, templatePath: TEMPLATE, prefill: { SITE_DISPLAY_NAME: 'Jane Doe', SITE_SOURCE_DIR: WINDOWS_FOLDER, CLOUDFLARE_WORKER_NAME: 'jane-doe' } });
    const values = parseEnvText(await readFile(envPath, 'utf8')).values;
    expect(created).toBe(true);
    expect(values.get('SITE_DISPLAY_NAME')).toBe('Jane Doe');
    expect(values.get('SITE_SOURCE_DIR')).toBe(WINDOWS_FOLDER);
    expect(values.get('CLOUDFLARE_WORKER_NAME')).toBe('jane-doe');
    for (const key of SECRET_ENV_KEYS) {
      expect(values.get(key)).toBe('');
    }
  });

  it.skipIf(process.platform === 'win32')('makes the file readable by the owner only', async () => {
    const envPath = path.join(await temp.create(), 'sites', 'jane-doe.env');
    await createSiteEnvFile({ envPath, templatePath: TEMPLATE, prefill: {} });
    expect((await stat(envPath)).mode & 0o777).toBe(0o600);
  });

  it('never overwrites an existing file', async () => {
    const envPath = path.join(await temp.create(), 'jane-doe.env');
    await writeFile(envPath, 'CLOUDFLARE_API_TOKEN=keep-me\n');
    expect(await createSiteEnvFile({ envPath, templatePath: TEMPLATE, prefill: {} })).toBe(false);
    expect(await readFile(envPath, 'utf8')).toBe('CLOUDFLARE_API_TOKEN=keep-me\n');
  });

  it('explains a missing template', async () => {
    const folder = await temp.create();
    const request = { envPath: path.join(folder, 'x.env'), templatePath: path.join(folder, 'missing.example'), prefill: {} };
    await expect(createSiteEnvFile(request)).rejects.toBeInstanceOf(EnvTemplateMissingError);
  });
});

describe('fillEnvTemplate', () => {
  it('replaces only the named line', () => {
    expect(fillEnvTemplate('# SITE_DISPLAY_NAME= note\nSITE_DISPLAY_NAME="Old"\nOTHER=1\n', { SITE_DISPLAY_NAME: 'New' })).toBe('# SITE_DISPLAY_NAME= note\nSITE_DISPLAY_NAME="New"\nOTHER=1\n');
  });

  it('refuses to write a secret key', () => {
    expect(() => fillEnvTemplate('GITHUB_TOKEN=\n', { GITHUB_TOKEN: 'x' })).toThrow(RangeError);
  });

  it('quotes values and refuses line breaks', () => {
    expect(quoteEnvValue('G:\\My Drive\\Website Backups')).toBe('"G:\\My Drive\\Website Backups"');
    expect(() => quoteEnvValue('a\nb')).toThrow(RangeError);
  });
});
