import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FolderNotFoundError, ManifestInvalidError, NotAFolderError, RelativeFolderError } from '../../src/config/errors.js';
import { detectSite, type DetectionContext } from '../../src/config/siteDetection.js';
import { readSiteRegistry, registerSite } from '../../src/config/siteRegistry.js';
import { expectNoSecretIn, fakeEnvText } from '../helpers/fakeEnv.js';
import { FIXED_NOW, sampleManifest, TempFolders, testLocations, writeFiles, writeManagedSite } from '../helpers/tempFolders.js';

describe('detectSite', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  async function newContext(): Promise<DetectionContext> {
    return { locations: testLocations(await temp.create('cfwc-config-')), homeDir: await temp.create('cfwc-home-'), now: () => FIXED_NOW };
  }

  describe('state 1: managed site (has site.manifest.json)', () => {
    it('returns the manifest, registers the site and reports a missing .env', async () => {
      const [context, folder] = [await newContext(), await temp.create()];
      await writeManagedSite(folder);
      const detection = await detectSite(folder, context);
      expect(detection).toMatchObject({ state: 'managed-site', folder, manifest: sampleManifest(), hasGitRepository: false, registryUpdated: true, config: { status: 'missing' } });
      expect((await readSiteRegistry(context.locations)).sites).toEqual([
        { siteId: 'jane-doe', displayName: 'Jane Doe', folder, registeredAt: FIXED_NOW.toISOString() },
      ]);
    });

    it('does not rewrite the registry when nothing changed, and includes the summary when present', async () => {
      const [context, folder] = [await newContext(), await temp.create()];
      await writeManagedSite(folder);
      await writeFiles(folder, { [path.join('spec', 'site-summary.md')]: '# Site summary: Jane Doe\n' });
      await registerSite(context.locations, { siteId: 'jane-doe', displayName: 'Jane Doe', folder });
      expect(await detectSite(folder, context)).toMatchObject({ registryUpdated: false, summary: '# Site summary: Jane Doe\n' });
    });

    it('updates the registry when the site folder moved', async () => {
      const [context, folder] = [await newContext(), await temp.create()];
      await writeManagedSite(folder);
      await registerSite(context.locations, { siteId: 'jane-doe', displayName: 'Jane Doe', folder: path.join(folder, 'old-place') });
      expect(await detectSite(folder, context)).toMatchObject({ registryUpdated: true });
      expect((await readSiteRegistry(context.locations)).sites[0]?.folder).toBe(folder);
    });

    it('reports a ready config by key status only, never values', async () => {
      const [context, folder] = [await newContext(), await temp.create()];
      await writeManagedSite(folder);
      await writeFiles(context.locations.configHome, { [path.join('sites', 'jane-doe.env')]: fakeEnvText({ SITE_SOURCE_DIR: folder }) });
      const detection = await detectSite(folder, context);
      expect(detection).toMatchObject({ config: { status: 'ready', missingKeys: [], invalidKeys: [] } });
      expectNoSecretIn(JSON.stringify(detection));
    });

    it('sees an existing git repository', async () => {
      const [context, folder] = [await newContext(), await temp.create()];
      await writeManagedSite(folder);
      await mkdir(path.join(folder, '.git'));
      expect(await detectSite(folder, context)).toMatchObject({ hasGitRepository: true });
    });

    it('throws ManifestInvalidError for a damaged manifest', async () => {
      const [context, folder] = [await newContext(), await temp.create()];
      await writeFiles(folder, { 'site.manifest.json': JSON.stringify({ ...sampleManifest(), deployMode: 'ftp' }) });
      await expect(detectSite(folder, context)).rejects.toBeInstanceOf(ManifestInvalidError);
    });
  });

  describe('state 2: existing website, not managed', () => {
    it('recognizes an Astro project', async () => {
      const [context, folder] = [await newContext(), await temp.create()];
      await writeFiles(folder, { 'astro.config.mjs': 'export default {};', 'package.json': '{}' });
      expect(await detectSite(folder, context)).toEqual({ state: 'existing-website', folder, generator: 'astro', htmlPageCount: 0, hasGitRepository: false });
    });

    it('counts plain HTML pages in subfolders, skipping node_modules', async () => {
      const [context, folder] = [await newContext(), await temp.create()];
      await writeFiles(folder, {
        'index.html': '<h1>Hi</h1>', 'about.HTM': '', [path.join('books', 'first.html')]: '',
        [path.join('node_modules', 'pkg', 'readme.html')]: '',
      });
      expect(await detectSite(folder, context)).toMatchObject({ state: 'existing-website', generator: 'html', htmlPageCount: 3 });
    });

    it('recognizes Eleventy, Hugo and Jekyll markers', async () => {
      const context = await newContext();
      for (const [marker, generator] of [['.eleventy.js', 'eleventy'], ['hugo.toml', 'hugo'], ['_config.yml', 'jekyll']] as const) {
        const folder = await temp.create();
        await writeFiles(folder, { [marker]: '' });
        expect(await detectSite(folder, context)).toMatchObject({ state: 'existing-website', generator });
      }
    });
  });

  describe('state 3: empty or unrelated folder', () => {
    it('treats a folder with only system files as empty', async () => {
      const [context, folder] = [await newContext(), await temp.create()];
      await writeFiles(folder, { '.DS_Store': '', 'Thumbs.db': '', 'desktop.ini': '' });
      expect(await detectSite(folder, context)).toEqual({ state: 'new-folder', folder, isEmpty: true, visibleEntryCount: 0, hasGitRepository: false });
    });

    it('reports an unrelated folder as not empty', async () => {
      const [context, folder] = [await newContext(), await temp.create()];
      await writeFiles(folder, { 'notes.txt': 'x', [path.join('photos', 'a.jpg')]: '' });
      expect(await detectSite(folder, context)).toMatchObject({ state: 'new-folder', isEmpty: false, visibleEntryCount: 2 });
    });

    it('marks the home folder as unsafe without scanning it, even if it has HTML', async () => {
      const context = await newContext();
      await writeFiles(context.homeDir, { 'saved-page.html': '' });
      expect(await detectSite(context.homeDir, context)).toMatchObject({ state: 'new-folder', unsafeReason: 'home-folder' });
    });
  });

  describe('state 4: no folder (registry lookup)', () => {
    it('asks where to create a site when none are known', async () => {
      expect(await detectSite(undefined, await newContext())).toEqual({ state: 'no-folder', sites: [], nextStep: 'ask-where-to-create' });
    });

    it('uses the only known site, or asks which one when there are several', async () => {
      const context = await newContext();
      await registerSite(context.locations, { siteId: 'jane-doe', displayName: 'Jane Doe', folder: 'C:\\Users\\jane\\Website' });
      expect(await detectSite(undefined, context)).toMatchObject({ nextStep: 'use-only-site', sites: [{ siteId: 'jane-doe' }] });
      await registerSite(context.locations, { siteId: 'test-site', displayName: 'Test site', folder: '/Users/raf/test-site' });
      expect(await detectSite(undefined, context)).toMatchObject({ nextStep: 'ask-which-site' });
    });
  });

  describe('bad folder input', () => {
    it('refuses relative, missing and file paths with typed errors', async () => {
      const [context, folder] = [await newContext(), await temp.create()];
      await writeFiles(folder, { 'file.txt': '' });
      await expect(detectSite('Website', context)).rejects.toBeInstanceOf(RelativeFolderError);
      await expect(detectSite(path.join(folder, 'missing'), context)).rejects.toBeInstanceOf(FolderNotFoundError);
      await expect(detectSite(path.join(folder, 'file.txt'), context)).rejects.toBeInstanceOf(NotAFolderError);
    });
  });
});
