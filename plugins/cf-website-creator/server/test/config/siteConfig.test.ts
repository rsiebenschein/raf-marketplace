import path from 'node:path';
import { inspect } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { parseEnvText } from '../../src/config/envFile.js';
import { SECRET_ENV_KEYS } from '../../src/config/envKeyRules.js';
import { EnvFileNotFoundError, SiteConfigInvalidError } from '../../src/config/errors.js';
import { defaultConfigLocations, ENV_FILE_OVERRIDE_VARIABLE, siteEnvFilePath } from '../../src/config/locations.js';
import { loadSiteConfig, validateSiteEnv } from '../../src/config/siteConfig.js';
import { checkSiteConfig } from '../../src/config/siteConfigStatus.js';
import { expectNoSecretIn, FAKE_CLOUDFLARE_TOKEN, FAKE_GITHUB_TOKEN, fakeEnvText } from '../helpers/fakeEnv.js';
import { TempFolders, testLocations, writeFiles } from '../helpers/tempFolders.js';

const parse = (text: string) => parseEnvText(text).values;

describe('validateSiteEnv', () => {
  it('accepts the complete fake config', () => {
    expect(validateSiteEnv(parse(fakeEnvText()), path.posix)).toEqual({ missingKeys: [], invalidKeys: [], unknownKeys: [] });
  });

  it('lists required keys that are absent or blank', () => {
    const report = validateSiteEnv(parse(fakeEnvText({ SITE_DISPLAY_NAME: '', GITHUB_REPO: undefined })), path.posix);
    expect(report.missingKeys).toEqual(['SITE_DISPLAY_NAME', 'GITHUB_REPO']);
  });

  it('needs the Cloudflare token in both deploy modes (git mode reads Workers Builds with it, D65)', () => {
    const direct = validateSiteEnv(parse(fakeEnvText({ CLOUDFLARE_API_TOKEN: '' })), path.posix);
    const git = validateSiteEnv(parse(fakeEnvText({ CLOUDFLARE_API_TOKEN: '', DEPLOY_MODE: 'git' })), path.posix);
    expect(direct.missingKeys).toEqual(['CLOUDFLARE_API_TOKEN']);
    expect(git.missingKeys).toEqual(['CLOUDFLARE_API_TOKEN']);
  });

  it('needs the GitHub token only for HTTPS git auth (the default)', () => {
    const https = validateSiteEnv(parse(fakeEnvText({ GITHUB_TOKEN: '', GIT_AUTH: undefined })), path.posix);
    const ssh = validateSiteEnv(parse(fakeEnvText({ GITHUB_TOKEN: '', GIT_AUTH: 'ssh' })), path.posix);
    expect(https.missingKeys).toEqual(['GITHUB_TOKEN']);
    expect(ssh.missingKeys).toEqual([]);
  });

  it('explains invalid values without repeating them', () => {
    const report = validateSiteEnv(parse(fakeEnvText({
      CLOUDFLARE_ACCOUNT_ID: 'not-an-id', DEPLOY_MODE: 'ftp', CLOUDFLARE_WORKER_NAME: 'Jane_Site',
      SITE_PRODUCTION_URL: 'http://jane.example', GITHUB_REPO: 'jane-site', BACKUP_KEEP_DAYS: '-3',
      CLOUDFLARE_API_TOKEN: `"${FAKE_CLOUDFLARE_TOKEN} extra"`,
    })), path.posix);
    expect(report.invalidKeys.map(({ key }) => key)).toEqual([
      'DEPLOY_MODE', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_WORKER_NAME', 'SITE_PRODUCTION_URL', 'BACKUP_KEEP_DAYS', 'GITHUB_REPO',
    ]);
    expectNoSecretIn(JSON.stringify(report));
    expect(JSON.stringify(report)).not.toContain('not-an-id');
  });

  it('accepts Windows folders with drive letters when running on Windows', () => {
    const values = parse(fakeEnvText({ SITE_SOURCE_DIR: 'C:\\Users\\jane\\AuthorWebsite', BACKUP_DIR: '"G:\\My Drive\\Website Backups"' }));
    expect(validateSiteEnv(values, path.win32).invalidKeys).toEqual([]);
  });

  it('rejects relative folders and an output folder escaping the site', () => {
    const values = parse(fakeEnvText({ SITE_SOURCE_DIR: 'AuthorWebsite', SITE_OUTPUT_DIR: '..\\outside' }));
    expect(validateSiteEnv(values, path.win32).invalidKeys.map(({ key }) => key)).toEqual(['SITE_SOURCE_DIR', 'SITE_OUTPUT_DIR']);
  });

  it('rejects a POSIX path on Windows and a drive-letter path on macOS', () => {
    expect(validateSiteEnv(parse(fakeEnvText({ SITE_SOURCE_DIR: 'C:\\Site' })), path.posix).invalidKeys.map(({ key }) => key)).toEqual(['SITE_SOURCE_DIR']);
    expect(validateSiteEnv(parse(fakeEnvText({ SITE_SOURCE_DIR: 'C:Site' })), path.win32).invalidKeys.map(({ key }) => key)).toEqual(['SITE_SOURCE_DIR']);
  });

  it('lists unknown keys so typos show up', () => {
    expect(validateSiteEnv(parse(fakeEnvText({ CLOUDFLARE_TOKEN: 'x' })), path.posix).unknownKeys).toEqual(['CLOUDFLARE_TOKEN']);
  });

  it('marks exactly the three secret keys', () => {
    expect(SECRET_ENV_KEYS).toEqual(['CLOUDFLARE_API_TOKEN', 'GITHUB_TOKEN', 'CONTACT_FORM_KEY']);
  });
});

describe('config locations', () => {
  it('defaults to <home>/.cf-website-creator and sites/<id>.env', () => {
    const locations = defaultConfigLocations({}, 'C:\\Users\\jane');
    expect(locations.configHome).toBe(path.join('C:\\Users\\jane', '.cf-website-creator'));
    expect(siteEnvFilePath(locations, 'jane-doe')).toBe(path.join(locations.configHome, 'sites', 'jane-doe.env'));
  });

  it('uses CF_WEBSITE_CREATOR_ENV instead of the per-site file when set', () => {
    const locations = defaultConfigLocations({ [ENV_FILE_OVERRIDE_VARIABLE]: ' D:\\config\\dev.env ' }, '/home/jane');
    expect(siteEnvFilePath(locations, 'jane-doe')).toBe('D:\\config\\dev.env');
  });

  it('refuses site ids that could escape the sites folder', () => {
    expect(() => siteEnvFilePath(defaultConfigLocations({}, '/home/jane'), '../evil')).toThrow(/Site id/);
  });
});

describe('loadSiteConfig and checkSiteConfig', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  async function configHomeWithEnv(envText: string): Promise<string> {
    const configHome = await temp.create();
    await writeFiles(configHome, { [path.join('sites', 'jane-doe.env')]: envText });
    return configHome;
  }

  it('loads a typed config whose secrets never print', async () => {
    const configHome = await configHomeWithEnv(fakeEnvText({ SITE_SOURCE_DIR: await temp.create() }));
    const config = await loadSiteConfig(testLocations(configHome), 'jane-doe');
    expect(config.cloudflare.apiToken?.reveal()).toBe(FAKE_CLOUDFLARE_TOKEN);
    expect(config.github.token?.reveal()).toBe(FAKE_GITHUB_TOKEN);
    expect(config.backup.keepDays).toBe(90);
    expectNoSecretIn(`${JSON.stringify(config)} ${inspect(config, { depth: 5 })} ${String(config.github.token)}`);
  });

  it('reads the override file from CF_WEBSITE_CREATOR_ENV', async () => {
    const configHome = await temp.create();
    await writeFiles(configHome, { 'override.env': fakeEnvText({ SITE_SOURCE_DIR: configHome, SITE_DISPLAY_NAME: 'Override' }) });
    const config = await loadSiteConfig(testLocations(configHome, path.join(configHome, 'override.env')), 'jane-doe');
    expect(config.siteDisplayName).toBe('Override');
  });

  it('throws SiteConfigInvalidError naming keys only', async () => {
    const configHome = await configHomeWithEnv(fakeEnvText({ SITE_SOURCE_DIR: await temp.create(), CLOUDFLARE_ACCOUNT_ID: '', CLOUDFLARE_API_TOKEN: `"${FAKE_CLOUDFLARE_TOKEN} x"` }));
    const error = await loadSiteConfig(testLocations(configHome), 'jane-doe').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SiteConfigInvalidError);
    const message = (error as SiteConfigInvalidError).ownerMessage;
    expect(message).toContain('CLOUDFLARE_ACCOUNT_ID is empty');
    expect(message).toContain('CLOUDFLARE_API_TOKEN must not contain spaces');
    expectNoSecretIn(`${message} ${(error as SiteConfigInvalidError).technicalDetail}`);
  });

  it('throws EnvFileNotFoundError when the site has no .env', async () => {
    await expect(loadSiteConfig(testLocations(await temp.create()), 'jane-doe')).rejects.toBeInstanceOf(EnvFileNotFoundError);
  });

  it('reports each config status without throwing', async () => {
    const empty = await temp.create();
    const complete = await configHomeWithEnv(fakeEnvText({ SITE_SOURCE_DIR: empty }));
    const incomplete = await configHomeWithEnv(fakeEnvText({ SITE_SOURCE_DIR: empty, GITHUB_REPO: '' }));
    const broken = await configHomeWithEnv('A=1\nnot a line\n');
    expect((await checkSiteConfig(testLocations(empty), 'jane-doe')).status).toBe('missing');
    expect((await checkSiteConfig(testLocations(complete), 'jane-doe')).status).toBe('ready');
    expect(await checkSiteConfig(testLocations(incomplete), 'jane-doe')).toMatchObject({ status: 'needs-attention', missingKeys: ['GITHUB_REPO'] });
    expect(await checkSiteConfig(testLocations(broken), 'jane-doe')).toMatchObject({ status: 'syntax-error', lineNumbers: [2] });
  });
});
