import { readFile, writeFile } from 'node:fs/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseEnvText } from '../../src/config/envFile.js';
import { runGit } from '../../src/history/git.js';
import {
  InvalidSubdomainError, NoSiteSelectedError, SecretInChatError, SubdomainAlreadySetError, WizardInputMissingError, WizardStepNotReadyError,
} from '../../src/setup/errors.js';
import { runSetupWizard } from '../../src/setup/setupWizard.js';
import { expectNoSecretIn } from '../helpers/fakeEnv.js';
import { cloudflareBody } from '../helpers/fakeFetch.js';
import { githubRoutes, healthyCloudflareRoutes } from '../helpers/setupFixtures.js';
import { createSetupSite, isolateGlobalGitConfig, SITE_REPO } from '../helpers/setupSite.js';
import { TempFolders, testDependencies } from '../helpers/tempFolders.js';

const TOKEN_LIKE = `github_pat_${'A1b2'.repeat(10)}`;

describe('runSetupWizard', () => {
  const temp = new TempFolders();
  afterEach(async () => {
    vi.unstubAllEnvs();
    await temp.removeAll();
  });

  describe('create-env / open-env', () => {
    it('creates the .env prefilled with secrets blank, opens TextEdit on macOS, and re-checks', async () => {
      const site = await createSetupSite(temp, { env: 'none' });
      const outcome = await runSetupWizard({ step: 'create-env', folder: site.folder }, site.dependencies);
      const values = parseEnvText(await readFile(site.envPath, 'utf8')).values;
      expect(values.get('SITE_SOURCE_DIR')).toBe(site.folder);
      expect(values.get('CLOUDFLARE_WORKER_NAME')).toBe('jane-doe');
      expect(values.get('CLOUDFLARE_API_TOKEN')).toBe('');
      expect(site.dependencies.launched).toEqual([{ command: 'open', args: ['-e', site.envPath] }]);
      expect(outcome).toMatchObject({ step: 'create-env', changed: true });
      expect(outcome.done).toContain('TextEdit');
      expect(outcome.report.items.find((item) => item.id === 'env')).toMatchObject({ status: 'broken', wizardStep: 'open-env' });
    });

    it('opens Notepad on Windows', async () => {
      const site = await createSetupSite(temp, { env: 'none', dependencies: { platform: 'win32' } });
      const outcome = await runSetupWizard({ step: 'create-env', folder: site.folder }, site.dependencies);
      expect(site.dependencies.launched).toEqual([{ command: 'notepad.exe', args: [site.envPath] }]);
      expect(outcome.done).toContain('Notepad');
      expect(outcome.done).toContain('Ctrl+S');
    });

    it('never overwrites an existing .env; open-env just opens it', async () => {
      const site = await createSetupSite(temp);
      const before = await readFile(site.envPath, 'utf8');
      const created = await runSetupWizard({ step: 'create-env', folder: site.folder }, site.dependencies);
      const opened = await runSetupWizard({ step: 'open-env', folder: site.folder }, site.dependencies);
      expect([created.changed, opened.changed]).toEqual([false, false]);
      expect(await readFile(site.envPath, 'utf8')).toBe(before);
      expect(site.dependencies.launched).toHaveLength(2);
      expectNoSecretIn(JSON.stringify([created, opened]));
    });

    it('open-env creates the file when there is none yet', async () => {
      const site = await createSetupSite(temp, { env: 'none' });
      expect((await runSetupWizard({ step: 'open-env', folder: site.folder }, site.dependencies)).changed).toBe(true);
    });

    it('needs to know the site', async () => {
      const dependencies = testDependencies(await temp.create(), await temp.create());
      await expect(runSetupWizard({ step: 'create-env' }, dependencies)).rejects.toBeInstanceOf(NoSiteSelectedError);
    });
  });

  describe('git-identity', () => {
    async function localConfig(folder: string, key: string): Promise<string> {
      return (await runGit(['config', '--local', '--get', key], { cwd: folder })).stdout.trim();
    }

    it("sets the site's name and a private address in the site repository only, never the contact email", async () => {
      await isolateGlobalGitConfig(temp);
      const site = await createSetupSite(temp, { env: { SITE_DISPLAY_NAME: '"Jane Q. Doe"', CONTACT_EMAIL: 'jane@example.org' } });
      const outcome = await runSetupWizard({ step: 'git-identity', folder: site.folder }, site.dependencies);
      expect([await localConfig(site.folder, 'user.name'), await localConfig(site.folder, 'user.email')]).toEqual(['Jane Q. Doe', 'website@jane-doe.invalid']);
      expect(outcome.report.items.find((item) => item.id === 'git.identity')).toMatchObject({ status: 'ok' });
    });

    it('uses the name and email the owner chose', async () => {
      const site = await createSetupSite(temp);
      await runSetupWizard({ step: 'git-identity', folder: site.folder, gitName: 'J. Doe', gitEmail: '123+jane@users.noreply.github.com' }, site.dependencies);
      expect(await localConfig(site.folder, 'user.email')).toBe('123+jane@users.noreply.github.com');
    });

    it('changes only the name when the owner gives just a name', async () => {
      const site = await createSetupSite(temp);
      await runSetupWizard({ step: 'git-identity', folder: site.folder, gitName: 'Peter Holmes' }, site.dependencies);
      expect([await localConfig(site.folder, 'user.name'), await localConfig(site.folder, 'user.email')]).toEqual(['Peter Holmes', 'website@jane-doe.invalid']);
    });

    it('refuses a token typed into a name field, before doing anything', async () => {
      const site = await createSetupSite(temp);
      const attempt = runSetupWizard({ step: 'git-identity', folder: site.folder, gitName: TOKEN_LIKE }, site.dependencies);
      await expect(attempt).rejects.toBeInstanceOf(SecretInChatError);
      expect(await localConfig(site.folder, 'user.name')).toBe('Jane Doe');
    });

    it('waits for the site history to exist', async () => {
      const site = await createSetupSite(temp, { gitRepository: false });
      await expect(runSetupWizard({ step: 'git-identity', folder: site.folder }, site.dependencies)).rejects.toBeInstanceOf(WizardStepNotReadyError);
    });
  });

  describe('register-subdomain', () => {
    const putRoute = { method: 'PUT', url: '/workers/subdomain', status: 200, body: cloudflareBody({ subdomain: 'jane-doe' }) };

    it('registers the chosen name, then re-checks', async () => {
      const site = await createSetupSite(temp, { routes: [...healthyCloudflareRoutes(null), putRoute, ...githubRoutes(SITE_REPO)] });
      const outcome = await runSetupWizard({ step: 'register-subdomain', folder: site.folder, subdomain: 'jane-doe' }, site.dependencies);
      expect(outcome).toMatchObject({ changed: true });
      expect(outcome.done).toContain('jane-doe.workers.dev');
      expect(site.dependencies.fetch.requests.filter((request) => request.method === 'PUT')).toHaveLength(1);
    });

    it('asks for a name, and checks its shape', async () => {
      const site = await createSetupSite(temp);
      await expect(runSetupWizard({ step: 'register-subdomain', folder: site.folder }, site.dependencies)).rejects.toBeInstanceOf(WizardInputMissingError);
      await expect(runSetupWizard({ step: 'register-subdomain', folder: site.folder, subdomain: 'Jane_Doe' }, site.dependencies)).rejects.toBeInstanceOf(InvalidSubdomainError);
    });

    it('does not replace an existing subdomain', async () => {
      const site = await createSetupSite(temp);
      await expect(runSetupWizard({ step: 'register-subdomain', folder: site.folder, subdomain: 'jane-doe' }, site.dependencies)).rejects.toBeInstanceOf(SubdomainAlreadySetError);
    });

    it('waits for a usable Cloudflare token', async () => {
      const site = await createSetupSite(temp, { env: { CLOUDFLARE_API_TOKEN: '' } });
      await expect(runSetupWizard({ step: 'register-subdomain', folder: site.folder, subdomain: 'jane-doe' }, site.dependencies)).rejects.toBeInstanceOf(WizardStepNotReadyError);
    });
  });

  it('check-only steps change nothing and return the fresh checklist', async () => {
    const site = await createSetupSite(temp);
    await writeFile(site.envPath, (await readFile(site.envPath, 'utf8')).replace(/^GITHUB_REPO=.*$/m, 'GITHUB_REPO='));
    const outcome = await runSetupWizard({ step: 'verify-github', folder: site.folder }, site.dependencies);
    expect(outcome).toMatchObject({ step: 'verify-github', changed: false });
    expect(outcome.report.nextItem).toMatchObject({ id: 'env' });
    expect(outcome.report.items.find((item) => item.id === 'github.repo')).toMatchObject({ status: 'missing' });
  });
});
