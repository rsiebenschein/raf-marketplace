import { existsSync } from 'node:fs';
import { chmod, mkdir, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseEnvText } from '../../src/config/envFile.js';
import { readSiteManifest } from '../../src/config/siteManifest.js';
import { readSiteRegistry } from '../../src/config/siteRegistry.js';
import { parseBriefFacts, parseRecentChanges } from '../../src/config/siteSummaryFacts.js';
import { createSite } from '../../src/create/createSite.js';
import {
  FolderNotEmptyError, ParentFolderNotFoundError, SiteAlreadyManagedError, SiteIdTakenError, TemplateConflictError,
} from '../../src/create/errors.js';
import { RelativeFolderError } from '../../src/config/errors.js';
import { runGit } from '../../src/history/git.js';
import { UnsafeSiteFolderError } from '../../src/history/errors.js';
import { SecretInChatError } from '../../src/setup/errors.js';
import { InvalidSiteLanguageError, MenuInvalidError, UnknownThemeError } from '../../src/site/errors.js';
import { NavigationSchema } from '../../src/site/navigation.js';
import { readWranglerSettings } from '../../src/site/wranglerConfig.js';
import { creationFixture, sampleCreateRequest } from '../helpers/createSiteFixtures.js';
import { isolateGlobalGitConfig } from '../helpers/setupSite.js';
import { TempFolders, writeFiles } from '../helpers/tempFolders.js';

const read = (folder: string, ...parts: string[]): Promise<string> => readFile(path.join(folder, ...parts), 'utf8');

describe('createSite', () => {
  const temp = new TempFolders();
  afterEach(async () => {
    vi.unstubAllEnvs();
    await temp.removeAll();
  });

  it('creates the folder, copies the template and writes the spec, menu, pages and themes', async () => {
    const { dependencies, folder } = await creationFixture(temp);
    const site = await createSite(sampleCreateRequest(folder, { themeCount: 2, contactEmail: 'hello@sunrise.example', showEmail: true }), dependencies);
    expect(site.manifest).toEqual({ siteId: 'sunrise-yoga', displayName: 'Sunrise Yoga', templateVersion: '1.2.1', createdAt: '2026-12-13', deployMode: 'direct', activeTheme: 'classic' });
    expect(await readSiteManifest(folder)).toEqual(site.manifest);
    expect(site.pages.map((page) => page.path)).toEqual(['/', '/services', '/about', '/gallery', '/contact']);
    expect(site.themes).toEqual(['classic', 'garden']);
    const navigation = NavigationSchema.parse(JSON.parse(await read(folder, 'src', 'data', 'navigation.json')));
    expect(navigation.items.map((item) => item.path)).toEqual(['/', '/services', '/about', '/gallery', '/contact']);
    expect(JSON.parse(await read(folder, 'src', 'data', 'themes.json'))).toMatchObject({ active: 'classic', themes: [{ id: 'classic' }, { id: 'garden' }] });
    expect(JSON.parse(await read(folder, 'src', 'data', 'site.json'))).toEqual({
      name: 'Sunrise Yoga', tagline: '', description: 'Yoga classes for every body in Leeds.', language: 'en', workerName: 'sunrise-yoga',
      contact: { email: 'hello@sunrise.example', showEmail: true },
    });
    expect(await read(folder, 'src', 'content', 'pages', 'services.md')).toMatch(/^---\ntitle: "Services"\n[\s\S]*placeholder: true[\s\S]*type: "cards"/);
    expect(await read(folder, 'src', 'content', 'pages', 'index.md')).toContain('heading: "Sunrise Yoga"');
    expect(existsSync(path.join(folder, 'astro.config.mjs'))).toBe(true);
    expect(existsSync(path.join(folder, 'public', '_redirects'))).toBe(true);
  });

  it('writes brief, decisions and changelog in the shape the summary reads (D36)', async () => {
    const { dependencies, folder } = await creationFixture(temp);
    await createSite(sampleCreateRequest(folder, { purpose: 'Yoga classes.\n## Sneaky heading', mood: 'calm' }), dependencies);
    const brief = await read(folder, 'spec', 'brief.md');
    expect(brief.startsWith('# Sunrise Yoga\n')).toBe(true);
    expect(parseBriefFacts(brief)).toEqual({ purpose: 'Yoga classes. ## Sneaky heading', audience: 'Beginners and regulars looking for a class nearby', tone: 'warm' });
    expect(brief).toContain('## Look\n\nThemes to try: Classic, Garden, Studio (starting with Classic). Mood: calm.');
    expect(await read(folder, 'spec', 'decisions.md')).toContain('| 2026-12-13 | Started from the Small business preset with 5 pages |');
    expect(parseRecentChanges(await read(folder, 'CHANGELOG.md'))).toEqual(['2026-12-13: Created the website with 5 pages (Small business preset, theme Classic)']);
    expect(await read(folder, 'spec', 'site-summary.md')).toContain('- Services: `/services`');
  });

  it('names the package, lockfile and Worker after the site id', async () => {
    const { dependencies, folder } = await creationFixture(temp);
    await createSite(sampleCreateRequest(folder, { siteId: 'yoga-leeds' }), dependencies);
    expect(JSON.parse(await read(folder, 'package.json'))).toMatchObject({ name: 'yoga-leeds' });
    expect(JSON.parse(await read(folder, 'package-lock.json'))).toMatchObject({ name: 'yoga-leeds', packages: { '': { name: 'yoga-leeds' } } });
    const wrangler = await read(folder, 'wrangler.jsonc');
    expect(readWranglerSettings(wrangler)).toMatchObject({ name: 'yoga-leeds', preview_urls: true, workers_dev: true });
    expect(wrangler).toContain('// The live site');
  });

  it('starts the history with one commit of every file, under the chosen name', async () => {
    const { dependencies, folder } = await creationFixture(temp);
    const site = await createSite(sampleCreateRequest(folder), dependencies);
    const { stdout: log } = await runGit(['log', '--format=%H %an <%ae> %s'], { cwd: folder });
    expect(log.trim()).toBe(`${site.snapshot.commit} Jane Doe <jane@example.com> Created the website`);
    const { stdout: status } = await runGit(['status', '--porcelain'], { cwd: folder });
    expect(status).toBe('');
    const { stdout: files } = await runGit(['ls-files'], { cwd: folder });
    expect(files).toContain('spec/site-summary.md');
    expect(files).not.toContain('node_modules');
    expect(site.gitIdentitySource).toBe('request');
  });

  it('registers the site and creates its .env with non-secret values only', async () => {
    const { dependencies, folder } = await creationFixture(temp);
    const site = await createSite(sampleCreateRequest(folder, { contactEmail: 'hello@sunrise.example' }), dependencies);
    expect((await readSiteRegistry(dependencies.locations)).sites).toEqual([{ siteId: 'sunrise-yoga', displayName: 'Sunrise Yoga', folder, registeredAt: '2026-12-13T10:00:00.000Z' }]);
    expect(site.envFile).toEqual({ path: path.join(dependencies.locations.configHome, 'sites', 'sunrise-yoga.env'), created: true });
    const env = parseEnvText(await readFile(site.envFile.path, 'utf8')).values;
    expect([env.get('SITE_DISPLAY_NAME'), env.get('SITE_SOURCE_DIR'), env.get('CLOUDFLARE_WORKER_NAME'), env.get('CONTACT_EMAIL')]).toEqual(['Sunrise Yoga', folder, 'sunrise-yoga', 'hello@sunrise.example']);
    expect([env.get('CLOUDFLARE_API_TOKEN'), env.get('GITHUB_TOKEN')]).toEqual(['', '']);
  });

  it('runs check_setup: building tools not installed yet, draft links on, settings to fill in', async () => {
    const { dependencies, folder } = await creationFixture(temp);
    const { setup } = await createSite(sampleCreateRequest(folder), dependencies);
    const status = (id: string) => setup.items.find((item) => item.id === id)?.status;
    expect([status('site'), status('site.git'), status('git.identity'), status('site.preview-urls')]).toEqual(['ok', 'ok', 'ok', 'ok']);
    expect(setup.items.find((item) => item.id === 'site.dependencies')).toMatchObject({ status: 'missing', wizardStep: 'install-dependencies' });
    expect(setup.items.find((item) => item.id === 'env')).toMatchObject({ status: 'broken', wizardStep: 'open-env' });
    expect(setup.ready).toBe(false);
  });

  it("never uses the computer's git identity: the site's name and a private placeholder address instead", async () => {
    await isolateGlobalGitConfig(temp);
    const { dependencies, folder } = await creationFixture(temp);
    await runGit(['config', '--global', 'user.name', 'Dev Eloper'], { cwd: dependencies.homeDir });
    await runGit(['config', '--global', 'user.email', 'dev@work.example'], { cwd: dependencies.homeDir });
    const site = await createSite(sampleCreateRequest(folder, { gitName: undefined, gitEmail: undefined, contactEmail: 'hello@sunrise.example' }), dependencies);
    expect(site.gitIdentitySource).toBe('default');
    const { stdout } = await runGit(['log', '--format=%an <%ae>'], { cwd: folder });
    expect(stdout.trim()).toBe('Sunrise Yoga <website@sunrise-yoga.invalid>');
    expect((await runGit(['config', '--local', '--get', 'user.email'], { cwd: folder })).stdout.trim()).toBe('website@sunrise-yoga.invalid');
  });

  it('uses a chosen name with the private address when no email was given', async () => {
    const { dependencies, folder } = await creationFixture(temp);
    await createSite(sampleCreateRequest(folder, { gitName: 'Peter Holmes', gitEmail: undefined }), dependencies);
    const { stdout } = await runGit(['log', '--format=%an <%ae>'], { cwd: folder });
    expect(stdout.trim()).toBe('Peter Holmes <website@sunrise-yoga.invalid>');
  });

  describe('website language', () => {
    it('writes a German site: html language, German menu, starter text and the decision', async () => {
      const { dependencies, folder } = await creationFixture(temp);
      const site = await createSite(sampleCreateRequest(folder, { language: 'de-CH' }), dependencies);
      expect(JSON.parse(await read(folder, 'src', 'data', 'site.json'))).toMatchObject({ language: 'de-CH' });
      expect(site.pages.map((page) => [page.path, page.title])).toEqual([['/', 'Startseite'], ['/angebot', 'Angebot'], ['/ueber-uns', 'Über uns'], ['/galerie', 'Galerie'], ['/kontakt', 'Kontakt']]);
      expect(await read(folder, 'src', 'content', 'pages', 'index.md')).toContain('## Willkommen');
      expect(await read(folder, 'src', 'content', 'pages', 'kontakt.md')).toContain('Sunrise Yoga freut sich auf Ihre Nachricht');
      expect(await read(folder, 'spec', 'decisions.md')).toContain('Website language: de-CH');
    });

    it("any other language: its code in site.json and the owner's menu titles, with the home page marked by kind", async () => {
      const { dependencies, folder } = await creationFixture(temp);
      const site = await createSite(sampleCreateRequest(folder, { language: 'fr', menu: [{ title: 'Accueil', kind: 'home' }, { title: 'Contact' }] }), dependencies);
      expect(JSON.parse(await read(folder, 'src', 'data', 'site.json'))).toMatchObject({ language: 'fr' });
      expect(site.pages.map((page) => [page.path, page.title])).toEqual([['/', 'Accueil'], ['/contact', 'Contact']]);
    });

    it('refuses a language that is not a language code, before writing anything', async () => {
      const { dependencies, folder } = await creationFixture(temp);
      await expect(createSite(sampleCreateRequest(folder, { language: 'German' }), dependencies)).rejects.toBeInstanceOf(InvalidSiteLanguageError);
      expect(existsSync(folder)).toBe(false);
    });

    it('defaults to English', async () => {
      const { dependencies, folder } = await creationFixture(temp);
      await createSite(sampleCreateRequest(folder), dependencies);
      expect(JSON.parse(await read(folder, 'src', 'data', 'site.json'))).toMatchObject({ language: 'en' });
    });
  });

  describe('refusals (nothing is written)', () => {
    it('refuses the home folder, a drive root and a relative path', async () => {
      const { dependencies } = await creationFixture(temp);
      await expect(createSite(sampleCreateRequest(dependencies.homeDir), dependencies)).rejects.toBeInstanceOf(UnsafeSiteFolderError);
      await expect(createSite(sampleCreateRequest(path.parse(process.cwd()).root), dependencies)).rejects.toBeInstanceOf(UnsafeSiteFolderError);
      await expect(createSite(sampleCreateRequest('MyWebsite'), dependencies)).rejects.toBeInstanceOf(RelativeFolderError);
    });

    it('refuses a non-empty folder unless adopting, and a missing parent', async () => {
      const { dependencies, parent } = await creationFixture(temp);
      await writeFiles(parent, { 'notes.txt': 'keep me' });
      await expect(createSite(sampleCreateRequest(parent), dependencies)).rejects.toBeInstanceOf(FolderNotEmptyError);
      await expect(createSite(sampleCreateRequest(path.join(parent, 'a', 'b')), dependencies)).rejects.toBeInstanceOf(ParentFolderNotFoundError);
      expect(await readdir(parent)).toEqual(['notes.txt']);
    });

    it('refuses a folder that is already a managed site', async () => {
      const { dependencies, folder } = await creationFixture(temp);
      await createSite(sampleCreateRequest(folder), dependencies);
      await expect(createSite(sampleCreateRequest(folder, { adopt: true }), dependencies)).rejects.toBeInstanceOf(SiteAlreadyManagedError);
    });

    it('refuses a site id another live site uses', async () => {
      const { dependencies, folder, parent } = await creationFixture(temp);
      await createSite(sampleCreateRequest(folder), dependencies);
      const second = path.join(parent, 'second');
      await expect(createSite(sampleCreateRequest(second), dependencies)).rejects.toBeInstanceOf(SiteIdTakenError);
      expect(existsSync(second)).toBe(false);
    });

    it('refuses unknown themes, deep menus and pasted tokens', async () => {
      const { dependencies, folder } = await creationFixture(temp);
      await expect(createSite(sampleCreateRequest(folder, { themes: ['neon'] }), dependencies)).rejects.toBeInstanceOf(UnknownThemeError);
      await expect(createSite(sampleCreateRequest(folder, { activeTheme: 'studio', themes: ['classic'] }), dependencies)).rejects.toBeInstanceOf(UnknownThemeError);
      await expect(createSite(sampleCreateRequest(folder, { menu: [{ title: 'A', children: [{ title: 'B', children: [{ title: 'C' }] }] }] }), dependencies)).rejects.toBeInstanceOf(MenuInvalidError);
      await expect(createSite(sampleCreateRequest(folder, { tagline: `cfut_${'a'.repeat(40)}` }), dependencies)).rejects.toBeInstanceOf(SecretInChatError);
      expect(existsSync(folder)).toBe(false);
    });
  });

  describe('adopting a folder with other files', () => {
    it('adds the website next to them and never overwrites', async () => {
      const { dependencies, parent } = await creationFixture(temp);
      await writeFiles(parent, { 'notes.txt': 'keep me' });
      const site = await createSite(sampleCreateRequest(parent, { adopt: true }), dependencies);
      expect(await read(parent, 'notes.txt')).toBe('keep me');
      expect(site.manifest.siteId).toBe('sunrise-yoga');
    });

    it('refuses when a template file already exists, and leaves the folder as it was', async () => {
      const { dependencies, parent } = await creationFixture(temp);
      await writeFiles(parent, { 'package.json': '{"name":"mine"}', 'CHANGELOG.md': 'mine' });
      await expect(createSite(sampleCreateRequest(parent, { adopt: true }), dependencies)).rejects.toBeInstanceOf(TemplateConflictError);
      expect((await readdir(parent)).sort()).toEqual(['CHANGELOG.md', 'package.json']);
      expect(await read(parent, 'package.json')).toBe('{"name":"mine"}');
    });
  });

  it.skipIf(process.platform === 'win32')('undoes a half-written site when writing fails, keeping what was there', async () => {
    const { dependencies, parent } = await creationFixture(temp);
    await mkdir(path.join(parent, '.git'));
    await writeFiles(parent, { 'notes.txt': 'keep me' });
    await mkdir(path.join(parent, 'spec'));
    await chmod(path.join(parent, 'spec'), 0o500);
    try {
      await expect(createSite(sampleCreateRequest(parent, { adopt: true }), dependencies)).rejects.toMatchObject({ code: 'SITE_FILES_WRITE_FAILED' });
    } finally {
      await chmod(path.join(parent, 'spec'), 0o700);
    }
    expect((await readdir(parent)).sort()).toEqual(['.git', 'notes.txt', 'spec']);
  });
});

describe('site summary of a created site', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  it('lists the looks to try and every page that still has starter text', async () => {
    const { dependencies, folder } = await creationFixture(temp);
    await createSite(sampleCreateRequest(folder, { preset: 'portfolio', themes: ['studio', 'garden'] }), dependencies);
    const summary = await read(folder, 'spec', 'site-summary.md');
    expect(summary).toContain('| Available themes | Studio, Garden |');
    expect(summary).toContain('| Active theme | studio |');
    for (const pagePath of ['/', '/about', '/contact', '/work']) {
      expect(summary).toContain(`- Replace the starter text on ${pagePath}\n`);
    }
  });
});
