import { existsSync } from 'node:fs';
import { readFile, rm, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerSite } from '../../src/config/siteRegistry.js';
import { OUTSIDE_CHANGES_MESSAGE } from '../../src/history/siteChange.js';
import { runSetupChecks } from '../../src/setup/checkSetup.js';
import { NpmInstallFailedError, WizardStepNotReadyError } from '../../src/setup/errors.js';
import { checkPreviewUrls, checkSiteDependencies } from '../../src/setup/siteFileChecks.js';
import { runSetupWizard } from '../../src/setup/setupWizard.js';
import { WranglerConfigUnreadableError } from '../../src/site/errors.js';
import { readWranglerSettings } from '../../src/site/wranglerConfig.js';
import { commitMessages } from '../helpers/editingSite.js';
import { createSetupSite, STARTER_WRANGLER_CONFIG } from '../helpers/setupSite.js';
import { TempFolders, writeFiles } from '../helpers/tempFolders.js';

describe('site.dependencies', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  it('is not checked for a site without package.json', async () => {
    expect(checkSiteDependencies(await temp.create())).toBeUndefined();
  });

  it('missing node_modules → missing, fixed by install-dependencies', async () => {
    const folder = await temp.create();
    await writeFiles(folder, { 'package.json': '{}', 'package-lock.json': '{}' });
    expect(checkSiteDependencies(folder)).toMatchObject({ id: 'site.dependencies', status: 'missing', wizardStep: 'install-dependencies', humanMustAct: false });
  });

  it('a missing lockfile or one newer than the install is broken', async () => {
    const folder = await temp.create();
    await writeFiles(folder, { 'package.json': '{}', [path.join('node_modules', '.package-lock.json')]: '{}' });
    expect(checkSiteDependencies(folder)).toMatchObject({ status: 'broken', explanation: expect.stringContaining('package-lock.json') as unknown });
    await writeFiles(folder, { 'package-lock.json': '{}' });
    const past = new Date('2026-01-01T00:00:00Z');
    await utimes(path.join(folder, 'node_modules', '.package-lock.json'), past, past);
    expect(checkSiteDependencies(folder)).toMatchObject({ status: 'broken', explanation: expect.stringContaining('changed') as unknown });
  });
});

describe('site.preview-urls', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  it('ok when preview_urls is true; broken when false or absent; missing without a config', async () => {
    const folder = await temp.create();
    expect(await checkPreviewUrls(folder)).toMatchObject({ status: 'missing', wizardStep: 'enable-preview-urls' });
    await writeFiles(folder, { 'wrangler.jsonc': STARTER_WRANGLER_CONFIG });
    expect(await checkPreviewUrls(folder)).toMatchObject({ status: 'ok' });
    await writeFiles(folder, { 'wrangler.jsonc': '{ "name": "x", "preview_urls": false }' });
    expect(await checkPreviewUrls(folder)).toMatchObject({ status: 'broken', wizardStep: 'enable-preview-urls' });
    await writeFiles(folder, { 'wrangler.jsonc': '{ "name": "x" }' });
    expect(await checkPreviewUrls(folder)).toMatchObject({ status: 'broken' });
  });

  it('a damaged config is broken without a wizard step; wrangler.json also counts', async () => {
    const folder = await temp.create();
    await writeFiles(folder, { 'wrangler.json': '{ "name": ' });
    const item = await checkPreviewUrls(folder);
    expect(item).toMatchObject({ status: 'broken' });
    expect(item.wizardStep).toBeUndefined();
  });
});

describe('wizard steps for site files', () => {
  const temp = new TempFolders();
  afterEach(async () => {
    vi.unstubAllEnvs();
    await temp.removeAll();
  });

  it('install-dependencies runs npm ci in the site folder and re-checks', async () => {
    const site = await createSetupSite(temp);
    await rm(path.join(site.folder, 'node_modules'), { recursive: true });
    const outcome = await runSetupWizard({ step: 'install-dependencies', folder: site.folder }, site.dependencies);
    const args = JSON.parse(await readFile(path.join(site.folder, 'node_modules', '.fake-npm-args.json'), 'utf8')) as string[];
    expect(args).toEqual(['ci', '--no-audit', '--no-fund', '--loglevel=error']);
    expect(outcome).toMatchObject({ changed: true });
    expect(outcome.report.items.find((item) => item.id === 'site.dependencies')?.status).toBe('ok');
  });

  it('install-dependencies uses npm install when the lockfile is missing', async () => {
    const site = await createSetupSite(temp);
    await rm(path.join(site.folder, 'package-lock.json'));
    await runSetupWizard({ step: 'install-dependencies', folder: site.folder }, site.dependencies);
    const args = JSON.parse(await readFile(path.join(site.folder, 'node_modules', '.fake-npm-args.json'), 'utf8')) as string[];
    expect(args[0]).toBe('install');
  });

  it('a failed install is a plain-language error', async () => {
    const site = await createSetupSite(temp);
    vi.stubEnv('FAKE_NPM_EXIT_CODE', '1');
    const failure = runSetupWizard({ step: 'install-dependencies', folder: site.folder }, site.dependencies);
    await expect(failure).rejects.toBeInstanceOf(NpmInstallFailedError);
    await expect(failure).rejects.toMatchObject({ ownerMessage: expect.stringContaining('internet') as unknown });
  });

  it('install-dependencies refuses a site without package.json', async () => {
    const site = await createSetupSite(temp, { siteFiles: false });
    await expect(runSetupWizard({ step: 'install-dependencies', folder: site.folder }, site.dependencies)).rejects.toBeInstanceOf(WizardStepNotReadyError);
  });

  it('enable-preview-urls turns them on and keeps comments', async () => {
    const site = await createSetupSite(temp);
    const configPath = path.join(site.folder, 'wrangler.jsonc');
    await writeFile(configPath, STARTER_WRANGLER_CONFIG.replace('"preview_urls": true', '"preview_urls": false'));
    const outcome = await runSetupWizard({ step: 'enable-preview-urls', folder: site.folder }, site.dependencies);
    const text = await readFile(configPath, 'utf8');
    expect(readWranglerSettings(text).preview_urls).toBe(true);
    expect(text).toContain('// comment kept');
    expect(outcome.report.items.find((item) => item.id === 'site.preview-urls')?.status).toBe('ok');
    expect(await commitMessages(site.folder)).toEqual(['Turned on draft links (preview_urls)', OUTSIDE_CHANGES_MESSAGE]);
    expect(await readFile(path.join(site.folder, 'CHANGELOG.md'), 'utf8')).toContain('- 2026-12-13: Turned on draft links (preview_urls)');
  });

  it('enable-preview-urls writes the starter config named after the site when there is none', async () => {
    const site = await createSetupSite(temp, { siteFiles: false });
    await runSetupWizard({ step: 'enable-preview-urls', folder: site.folder }, site.dependencies);
    const settings = readWranglerSettings(await readFile(path.join(site.folder, 'wrangler.jsonc'), 'utf8'));
    expect(settings).toMatchObject({ name: 'jane-doe', preview_urls: true, workers_dev: true });
  });

  it('enable-preview-urls leaves a damaged config alone', async () => {
    const site = await createSetupSite(temp);
    await writeFile(path.join(site.folder, 'wrangler.jsonc'), '{ "name": ');
    await expect(runSetupWizard({ step: 'enable-preview-urls', folder: site.folder }, site.dependencies)).rejects.toBeInstanceOf(WranglerConfigUnreadableError);
    expect(await readFile(path.join(site.folder, 'wrangler.jsonc'), 'utf8')).toBe('{ "name": ');
  });

  it('check_setup skips the file checks when the site folder is gone', async () => {
    const site = await createSetupSite(temp);
    await registerSite(site.dependencies.locations, { siteId: 'jane-doe', displayName: 'Jane Doe', folder: site.folder });
    await rm(site.folder, { recursive: true });
    const report = await runSetupChecks({ siteId: 'jane-doe' }, site.dependencies);
    expect(existsSync(site.folder)).toBe(false);
    expect(report.skipped).toEqual(expect.arrayContaining([{ id: 'site.dependencies', waitingFor: 'site' }, { id: 'site.preview-urls', waitingFor: 'site' }]));
  });
});
