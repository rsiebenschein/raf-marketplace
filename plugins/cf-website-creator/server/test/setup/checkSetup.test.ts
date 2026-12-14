import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerSite } from '../../src/config/siteRegistry.js';
import { runGit } from '../../src/history/git.js';
import { runSetupChecks, type SetupReport } from '../../src/setup/checkSetup.js';
import { expectNoSecretIn } from '../helpers/fakeEnv.js';
import { offlineFetch } from '../helpers/fakeFetch.js';
import { githubRoutes, healthyCloudflareRoutes, workersBuildsRoutes } from '../helpers/setupFixtures.js';
import { createSetupSite, isolateGlobalGitConfig, SITE_REPO } from '../helpers/setupSite.js';
import { TempFolders, testDependencies } from '../helpers/tempFolders.js';

const ALL_IDS = [
  'node', 'git', 'site', 'env', 'env.site-folder', 'site.git', 'git.identity', 'site.dependencies', 'site.preview-urls',
  'cloudflare.token', 'cloudflare.account', 'cloudflare.subdomain', 'github.auth', 'github.repo', 'github.push', 'backup.dir',
];

function item(report: SetupReport, id: string) {
  return report.items.find((candidate) => candidate.id === id);
}

describe('runSetupChecks', () => {
  const temp = new TempFolders();
  afterEach(async () => {
    vi.unstubAllEnvs();
    await temp.removeAll();
  });

  async function checkSite(options: Parameters<typeof createSetupSite>[1] = {}) {
    const site = await createSetupSite(temp, options);
    const report = await runSetupChecks({ folder: site.folder }, site.dependencies);
    expectNoSecretIn(JSON.stringify(report));
    return { site, report };
  }

  it('a fully set-up site passes every check, in order, and is ready', async () => {
    const { site, report } = await checkSite();
    expect(report.items.map(({ id, status }) => [id, status])).toEqual(ALL_IDS.map((id) => [id, 'ok']));
    expect(report).toMatchObject({ ready: true, os: 'macos', skipped: [], site: { siteId: 'jane-doe', folder: site.folder } });
    expect(report.nextItem).toBeUndefined();
  });

  it('a missing .env asks the wizard to create it and waits with the online checks', async () => {
    const { report } = await checkSite({ env: 'none' });
    expect(item(report, 'env')).toMatchObject({ status: 'missing', guide: 'env-file', wizardStep: 'create-env' });
    expect(report.skipped).toEqual(expect.arrayContaining([{ id: 'cloudflare.token', waitingFor: 'env' }, { id: 'github.auth', waitingFor: 'env' }]));
    expect(report.nextItem?.id).toBe('env');
    expect(report.ready).toBe(false);
  });

  it('flags a .env whose SITE_SOURCE_DIR is not the site folder', async () => {
    const elsewhere = path.join(path.parse(process.cwd()).root, 'Old', 'Website');
    const { report } = await checkSite({ env: { SITE_SOURCE_DIR: elsewhere } });
    expect(item(report, 'env.site-folder')).toMatchObject({ status: 'broken', wizardStep: 'open-env', humanMustAct: true });
    expect(item(report, 'env.site-folder')?.explanation).toContain(elsewhere);
  });

  it("reports a missing git identity when only the computer's git settings have one", async () => {
    await isolateGlobalGitConfig(temp);
    const site = await createSetupSite(temp);
    await runGit(['config', '--global', 'user.email', 'dev@work.example'], { cwd: site.dependencies.homeDir });
    await runGit(['config', '--local', '--unset', 'user.email'], { cwd: site.folder });
    const report = await runSetupChecks({ folder: site.folder }, site.dependencies);
    expect(item(report, 'git.identity')).toMatchObject({ status: 'missing', wizardStep: 'git-identity', humanMustAct: false });
  });

  it('a site without history asks for init_site_git and waits with the identity', async () => {
    const { report } = await checkSite({ gitRepository: false });
    expect(item(report, 'site.git')).toMatchObject({ status: 'missing' });
    expect(item(report, 'site.git')?.fix).toContain('init_site_git');
    expect(report.skipped).toContainEqual({ id: 'git.identity', waitingFor: 'site.git' });
  });

  it('on Windows without git: the Windows guide, and git-dependent checks wait', async () => {
    const { report } = await checkSite({ dependencies: { platform: 'win32', gitExecutable: path.join(process.cwd(), 'no-such-git') } });
    expect(report.os).toBe('windows');
    expect(item(report, 'git')).toMatchObject({ status: 'missing', guide: 'git-windows' });
    expect(report.skipped).toEqual(expect.arrayContaining([{ id: 'git.identity', waitingFor: 'git' }, { id: 'github.repo', waitingFor: 'git' }]));
    expect(report.nextItem?.id).toBe('git');
  });

  it('Node 20 comes first in the next steps', async () => {
    const { report } = await checkSite({ dependencies: { nodeVersion: '20.20.2' } });
    expect(report.nextItem).toMatchObject({ id: 'node', status: 'broken', guide: 'node-macos' });
  });

  it('git deploy mode checks the Cloudflare token and the Workers Builds connection', async () => {
    const routes = [...workersBuildsRoutes(), ...healthyCloudflareRoutes(), ...githubRoutes(SITE_REPO)];
    const { report } = await checkSite({ env: { DEPLOY_MODE: 'git' }, routes });
    expect(item(report, 'cloudflare.token')).toMatchObject({ status: 'ok' });
    expect(item(report, 'cloudflare.builds')).toMatchObject({ status: 'ok' });
    expect(report.ready).toBe(true);
  });

  it('git deploy mode without a Worker asks the wizard to create one', async () => {
    const routes = [...workersBuildsRoutes({ worker: false }), ...healthyCloudflareRoutes(), ...githubRoutes(SITE_REPO)];
    const { report } = await checkSite({ env: { DEPLOY_MODE: 'git' }, routes });
    expect(item(report, 'cloudflare.builds')).toMatchObject({ status: 'missing', wizardStep: 'create-worker', guide: 'workers-builds', humanMustAct: false });
    expect(report.ready).toBe(false);
  });

  it('git deploy mode without the token waits with the Workers Builds check', async () => {
    const { report } = await checkSite({ env: { DEPLOY_MODE: 'git', CLOUDFLARE_API_TOKEN: '' } });
    expect(report.skipped).toEqual(expect.arrayContaining([{ id: 'cloudflare.builds', waitingFor: 'cloudflare.token' }]));
    expect(report.ready).toBe(false);
  });

  it('a missing backup folder is optional: the site is still ready', async () => {
    const { report } = await checkSite({ env: { BACKUP_DIR: '' } });
    expect(item(report, 'backup.dir')).toMatchObject({ status: 'missing', optional: true, guide: 'backup-folder' });
    expect(report.ready).toBe(true);
    expect(report.nextItem?.id).toBe('backup.dir');
  });

  it('a backup folder that does not exist is broken', async () => {
    const { report } = await checkSite({ env: { BACKUP_DIR: path.join(process.cwd(), 'no-such-backup-folder') } });
    expect(item(report, 'backup.dir')).toMatchObject({ status: 'broken' });
  });

  it('works offline: the online checks are broken, not crashed', async () => {
    const { report } = await checkSite({ dependencies: { fetch: offlineFetch() } });
    expect(item(report, 'cloudflare.token')).toMatchObject({ status: 'broken' });
    expect(item(report, 'github.auth')).toMatchObject({ status: 'broken' });
  });

  it('without a folder or sites: asks to create a site, machine checks only', async () => {
    const dependencies = testDependencies(await temp.create(), await temp.create());
    const report = await runSetupChecks({}, dependencies);
    expect(report.items.map(({ id }) => id)).toEqual(['node', 'git', 'site']);
    expect(item(report, 'site')).toMatchObject({ status: 'missing' });
    expect(report.ready).toBe(false);
  });

  it('a folder that is not a managed site says so', async () => {
    const dependencies = testDependencies(await temp.create(), await temp.create());
    const report = await runSetupChecks({ folder: await temp.create() }, dependencies);
    expect(item(report, 'site')?.fix).toContain('detect_site');
  });

  it('a registered site whose folder is gone: site broken, folder checks wait, .env still checked', async () => {
    const site = await createSetupSite(temp);
    const gone = path.join(site.folder, 'moved-away');
    await registerSite(site.dependencies.locations, { siteId: 'jane-doe', displayName: 'Jane Doe', folder: gone });
    const report = await runSetupChecks({ siteId: 'jane-doe' }, site.dependencies);
    expect(item(report, 'site')).toMatchObject({ status: 'broken', humanMustAct: true });
    expect(report.skipped).toContainEqual({ id: 'site.git', waitingFor: 'site' });
    expect(item(report, 'env.site-folder')).toMatchObject({ status: 'broken' });
  });
});
