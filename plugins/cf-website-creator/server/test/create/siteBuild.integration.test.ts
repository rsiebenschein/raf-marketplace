import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { createSite } from '../../src/create/createSite.js';
import { requireEditableSite } from '../../src/history/siteChange.js';
import { addImage } from '../../src/media/addImage.js';
import { loadImageLibraryFromSite } from '../../src/media/imageLibrary.js';
import { addExternalLink, addMenuSection } from '../../src/site/menuOperations.js';
import { movePage, renamePage } from '../../src/site/pageMoves.js';
import { addPage, editPageContent } from '../../src/site/pageOperations.js';
import { setTheme } from '../../src/site/siteThemes.js';
import { PLUGIN_ROOT } from '../paths.js';
import { runSetupWizard } from '../../src/setup/setupWizard.js';
import { defaultNpmCommand } from '../../src/system/npmCommand.js';
import { runProgram } from '../../src/system/runProgram.js';
import { creationFixture, sampleCreateRequest } from '../helpers/createSiteFixtures.js';
import { isWorkingTreeClean } from '../helpers/editingSite.js';
import { TempFolders } from '../helpers/tempFolders.js';

/** Opt-in: needs the internet (npm ci downloads Astro, Tailwind and wrangler). RUN_BUILD_TESTS=1 npm test */
const RUN = process.env.RUN_BUILD_TESTS === '1';
const BUILD_TIMEOUT_MS = 10 * 60 * 1000;
/**
 * Deleting two sites with node_modules ran past 5 minutes on GitHub's Windows runners. Those
 * machines are thrown away after the job, so CI skips it; locally the folders are removed.
 */
const SKIP_CLEANUP = process.env.CI === 'true';
const CLEANUP_TIMEOUT_MS = 5 * 60 * 1000;

describe.runIf(RUN)('a created site installs and builds (npm ci && npm run build)', () => {
  const temp = new TempFolders();
  afterAll(async () => {
    if (!SKIP_CLEANUP) {
      await temp.removeAll();
    }
  }, CLEANUP_TIMEOUT_MS);

  it('every preset menu and block renders to static HTML', async () => {
    const { dependencies: base, folder } = await creationFixture(temp);
    const dependencies = { ...base, npm: defaultNpmCommand(process.execPath, process.platform) };
    await createSite(sampleCreateRequest(folder, {
      preset: 'author', contactEmail: 'hello@example.com', showEmail: true,
      menu: [{ title: 'Books', children: [{ title: 'First Book' }, { title: 'Publisher', url: 'https://example.com' }] }, { title: 'Gallery' }, { title: 'Events' }, { title: 'Work' }, { title: 'FAQ' }, { title: 'Register' }, { title: 'Venue' }, { title: 'Contact' }],
    }), dependencies);
    const install = await runSetupWizard({ step: 'install-dependencies', folder }, dependencies);
    expect(install.report.items.find((item) => item.id === 'site.dependencies')?.status).toBe('ok');
    const build = await runProgram(dependencies.npm.executable, [...dependencies.npm.prefixArgs, 'run', 'build'], { cwd: folder, timeoutMs: BUILD_TIMEOUT_MS });
    expect(build).toMatchObject({ exitCode: 0 });
    for (const page of ['index.html', 'books/first-book/index.html', 'gallery/index.html', 'contact/index.html', 'book/index.html', '404.html', '_redirects']) {
      expect(existsSync(path.join(folder, 'dist', page)), page).toBe(true);
    }
    const home = await readFile(path.join(folder, 'dist', 'index.html'), 'utf8');
    expect(home).toContain('data-theme="classic"');
    expect(home).toContain('data-worker="sunrise-yoga"');
    expect(home).toContain('hello@example.com');
    // upload_draft tags a draft with the saved version it was built from: the build must not change saved files.
    expect(await isWorkingTreeClean(folder)).toBe(true);
  }, BUILD_TIMEOUT_MS);

  it('a German site builds with German menus, starter text and template words (D75)', async () => {
    const { dependencies: base, folder } = await creationFixture(temp);
    const dependencies = { ...base, npm: defaultNpmCommand(process.execPath, process.platform) };
    await createSite(sampleCreateRequest(folder, { language: 'de-CH', preset: 'event' }), dependencies);
    await runSetupWizard({ step: 'install-dependencies', folder }, dependencies);
    const build = await runProgram(dependencies.npm.executable, [...dependencies.npm.prefixArgs, 'run', 'build'], { cwd: folder, timeoutMs: BUILD_TIMEOUT_MS });
    expect(build).toMatchObject({ exitCode: 0 });
    const home = await readFile(path.join(folder, 'dist', 'index.html'), 'utf8');
    for (const phrase of ['<html lang="de-CH"', 'Zum Inhalt springen', 'Hauptmenü', 'Startseite', 'Veranstaltungsort', '## Willkommen'.slice(3)]) {
      expect(home, phrase).toContain(phrase);
    }
    expect(await readFile(path.join(folder, 'dist', '404.html'), 'utf8')).toContain('Seite nicht gefunden');
    expect(existsSync(path.join(folder, 'dist', 'anmeldung', 'index.html'))).toBe(true);
  }, BUILD_TIMEOUT_MS);

  it('a site changed by the M4 editing tools still builds, with redirects and pictures', async () => {
    const { dependencies: base, folder } = await creationFixture(temp);
    const dependencies = { ...base, npm: defaultNpmCommand(process.execPath, process.platform), loadImageLibrary: loadImageLibraryFromSite };
    await createSite(sampleCreateRequest(folder), dependencies);
    await runSetupWizard({ step: 'install-dependencies', folder }, dependencies);
    await applyEditingTools(folder, dependencies, await temp.create('cfwc-downloads-'));
    const build = await runProgram(dependencies.npm.executable, [...dependencies.npm.prefixArgs, 'run', 'build'], { cwd: folder, timeoutMs: BUILD_TIMEOUT_MS });
    expect(build).toMatchObject({ exitCode: 0 });
    for (const page of ['workshops/spring-retreat/index.html', 'online-classes/index.html', 'classes-and-prices/index.html', 'timetable/index.html', 'images/about/studio.webp']) {
      expect(existsSync(path.join(folder, 'dist', page)), page).toBe(true);
    }
    expect(existsSync(path.join(folder, 'dist', 'services', 'index.html'))).toBe(false);
    const redirects = await readFile(path.join(folder, 'dist', '_redirects'), 'utf8');
    expect(redirects).toContain('/services /classes-and-prices 301');
    expect(redirects).toContain('/workshops/online-classes /online-classes 301');
    const about = await readFile(path.join(folder, 'dist', 'about', 'index.html'), 'utf8');
    expect(about).toContain('/images/about/studio.webp');
    expect(about).toContain('Best class in town');
    expect(about).toContain('data-theme="garden"');
  }, BUILD_TIMEOUT_MS);
});

/** The owner's typical first edits, through the same functions the M4 tools call. */
async function applyEditingTools(folder: string, dependencies: Parameters<typeof addImage>[2], downloads: string): Promise<void> {
  await addMenuSection(folder, { title: 'Workshops', pages: ['Spring Retreat', 'Online Classes'] });
  await movePage(folder, { page: '/workshops/online-classes', position: 2 });
  await renamePage(folder, { page: '/services', title: 'Classes & Prices' });
  await addPage(folder, { title: 'Timetable', text: '## Weekly\n\n- Monday 18:00\n- Thursday 09:00', blocks: [{ type: 'map', query: 'Leeds', title: 'Where we meet' }] });
  await addExternalLink(folder, { title: 'Book a class', url: 'https://booking.example/sunrise' });
  const photo = path.join(downloads, 'studio.jpg');
  await writeFile(photo, await sharp({ create: { width: 3200, height: 2000, channels: 3, background: '#486' } }).jpeg().toBuffer());
  const image = await addImage(await requireEditableSite(folder), { source: photo, page: '/about' }, dependencies);
  await editPageContent(folder, { page: '/about', text: 'Our story.', addBlocks: [{ type: 'image', src: image.src, alt: 'The studio', align: 'wide' }, { type: 'quote', text: 'Best class in town', author: 'Sam' }] });
  await setTheme(folder, PLUGIN_ROOT, { theme: 'garden', layout: { header: 'centered' }, tokens: { primary: '#2f5a43' } });
}
