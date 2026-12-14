import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditingSessions } from '../../src/history/editingSessions.js';
import { runGit } from '../../src/history/git.js';
import { SiteHistoryDivergedError, VersionNotFoundError } from '../../src/history/errors.js';
import { OUTSIDE_CHANGES_MESSAGE, requireEditableSite, saveSiteChange } from '../../src/history/siteChange.js';
import { findSiteVersion, listSiteVersions, restoreFilesFrom } from '../../src/history/versions.js';
import { PageFileInvalidError } from '../../src/site/errors.js';
import { addPage } from '../../src/site/pageOperations.js';
import { commitMessages, createEditingSite, isWorkingTreeClean, readSiteFile, type EditingSiteFixture } from '../helpers/editingSite.js';
import { FAKE_GITHUB_TOKEN } from '../helpers/fakeEnv.js';
import { TempFolders, writeFiles } from '../helpers/tempFolders.js';

async function headOf(repository: string, ref = 'HEAD'): Promise<string> {
  return (await runGit(['rev-parse', ref], { cwd: repository })).stdout.trim();
}

async function addEventsPage(fixture: EditingSiteFixture): ReturnType<typeof saveSiteChange<{ path: string }>> {
  const site = await requireEditableSite(fixture.folder);
  return saveSiteChange(site, { apply: () => addPage(site.folder, { title: 'Events' }), describe: (page) => `Added the page ${page.path}` }, fixture.dependencies);
}

/** A second clone that pushes a change to the "GitHub" repository, as the developer would. */
async function pushFromAnotherClone(temp: TempFolders, fixture: EditingSiteFixture, fileName: string, branch = 'main'): Promise<void> {
  const clone = path.join(await temp.create('cfwc-clone-'), 'site');
  await runGit(['clone', '--quiet', '--branch', branch, fixture.githubRepository, clone], { cwd: path.dirname(clone) });
  await writeFiles(clone, { [fileName]: 'from the developer\n' });
  await runGit(['add', '--all'], { cwd: clone });
  await runGit(['-c', 'user.name=Dev', '-c', 'user.email=dev@example.com', 'commit', '--quiet', '-m', 'Developer change'], { cwd: clone });
  await runGit(['push', '--quiet', 'origin', `HEAD:${branch}`], { cwd: clone });
}

describe('saveSiteChange (snapshot → apply → CHANGELOG → summary → commit → backup)', () => {
  const temp = new TempFolders();
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => undefined));
  afterEach(async () => {
    vi.restoreAllMocks();
    await temp.removeAll();
  });

  it('commits one version with a CHANGELOG line and a fresh summary, and pushes it to GitHub', async () => {
    const fixture = await createEditingSite(temp);
    const { result, saved } = await addEventsPage(fixture);
    expect(result.path).toBe('/events');
    expect(saved).toMatchObject({ description: 'Added the page /events', savedOutsideChanges: false, sync: 'no-backup-yet', backup: { status: 'pushed' } });
    expect(await commitMessages(fixture.folder)).toEqual(['Added the page /events', 'Created the website']);
    expect(await readSiteFile(fixture.folder, 'CHANGELOG.md')).toMatch(/\n- 2026-12-13: Added the page \/events\n- 2026-12-13: Created the website/);
    expect(await readSiteFile(fixture.folder, 'spec', 'site-summary.md')).toContain('Events');
    expect(await isWorkingTreeClean(fixture.folder)).toBe(true);
    expect(await headOf(fixture.githubRepository, 'main')).toBe(saved.version);
    expect(await readFile(path.join(fixture.folder, '.git', 'config'), 'utf8')).not.toContain(FAKE_GITHUB_TOKEN);
  });

  it('first saves changes made outside Claude as their own version', async () => {
    const fixture = await createEditingSite(temp);
    await writeFile(path.join(fixture.folder, 'src', 'styles', 'global.css'), '/* edited by hand */\n', { flag: 'a' });
    const { saved } = await addEventsPage(fixture);
    expect(saved.savedOutsideChanges).toBe(true);
    expect(await commitMessages(fixture.folder)).toEqual(['Added the page /events', OUTSIDE_CHANGES_MESSAGE, 'Created the website']);
  });

  it('puts every file back when the change fails, and saves nothing new', async () => {
    const fixture = await createEditingSite(temp);
    const site = await requireEditableSite(fixture.folder);
    const failing = saveSiteChange(site, {
      apply: async () => {
        await writeFiles(site.folder, { 'src/content/pages/half-written.md': 'x', 'src/styles/global.css': '/* half done */' });
        return addPage(site.folder, { title: 'Bad', text: '<script>alert(1)</script>' });
      },
      describe: () => 'never',
    }, fixture.dependencies);
    await expect(failing).rejects.toBeInstanceOf(PageFileInvalidError);
    expect(await isWorkingTreeClean(fixture.folder)).toBe(true);
    expect(existsSync(path.join(fixture.folder, 'src', 'content', 'pages', 'half-written.md'))).toBe(false);
    expect(await commitMessages(fixture.folder)).toEqual(['Created the website']);
  });

  it('saves locally and says so when GitHub is not configured', async () => {
    const fixture = await createEditingSite(temp, { github: false });
    const { saved } = await addEventsPage(fixture);
    expect(saved).toMatchObject({ sync: 'not-configured', backup: { status: 'not-configured' } });
    expect(saved.backup.message).toMatch(/Saved on this computer/);
  });

  it('brings in newer GitHub changes once per session before the first change (G3)', async () => {
    const fixture = await createEditingSite(temp);
    await addEventsPage(fixture);
    fixture.dependencies.sessions = new EditingSessions();
    await pushFromAnotherClone(temp, fixture, 'from-dev.txt');
    const site = await requireEditableSite(fixture.folder);
    const { saved } = await saveSiteChange(site, { apply: () => addPage(site.folder, { title: 'News' }), describe: () => 'Added News' }, fixture.dependencies);
    expect(saved.sync).toBe('fast-forwarded');
    expect(existsSync(path.join(fixture.folder, 'from-dev.txt'))).toBe(true);
    expect(await commitMessages(fixture.folder)).toEqual(['Added News', 'Developer change', 'Added the page /events', 'Created the website']);
    const again = await saveSiteChange(site, { apply: () => addPage(site.folder, { title: 'More' }), describe: () => 'Added More' }, fixture.dependencies);
    expect(again.saved.sync).toBe('already-synced');
  });

  it('stops before changing anything when the histories have diverged', async () => {
    const fixture = await createEditingSite(temp);
    await addEventsPage(fixture);
    await pushFromAnotherClone(temp, fixture, 'from-dev.txt');
    await runGit(['commit', '--quiet', '--allow-empty', '-m', 'Local only'], { cwd: fixture.folder });
    fixture.dependencies.sessions = new EditingSessions();
    await expect(addEventsPage(fixture)).rejects.toBeInstanceOf(SiteHistoryDivergedError);
    expect(existsSync(path.join(fixture.folder, 'src', 'content', 'pages', 'events-2.md'))).toBe(false);
  });
});

describe('saveSiteChange in git mode (D54, D65)', () => {
  const temp = new TempFolders();
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => undefined));
  afterEach(async () => {
    vi.restoreAllMocks();
    await temp.removeAll();
  });

  it('pushes every change to the draft branch only; main moves only on publish', async () => {
    const fixture = await createEditingSite(temp, { deployMode: 'git' });
    const { saved } = await addEventsPage(fixture);
    expect(saved.backup.status).toBe('pushed');
    expect(await headOf(fixture.githubRepository, 'draft')).toBe(saved.version);
    await expect(headOf(fixture.githubRepository, 'main')).rejects.toThrow();
  });

  it('brings in changes from both branches before the session\'s first change, and stops when main diverged', async () => {
    const fixture = await createEditingSite(temp, { deployMode: 'git' });
    await addEventsPage(fixture);
    await runGit(['push', '--quiet', fixture.githubRepository, 'HEAD:refs/heads/main'], { cwd: fixture.folder });
    await pushFromAnotherClone(temp, fixture, 'from-draft.txt', 'draft');
    fixture.dependencies.sessions = new EditingSessions();
    const site = await requireEditableSite(fixture.folder);
    const { saved } = await saveSiteChange(site, { apply: () => addPage(site.folder, { title: 'News' }), describe: () => 'Added News' }, fixture.dependencies);
    expect(saved.sync).toBe('fast-forwarded');
    expect(existsSync(path.join(fixture.folder, 'from-draft.txt'))).toBe(true);
    await pushFromAnotherClone(temp, fixture, 'from-main.txt', 'main');
    fixture.dependencies.sessions = new EditingSessions();
    await expect(addEventsPage(fixture)).rejects.toMatchObject({ technicalDetail: expect.stringContaining('main') as unknown });
    await expect(addEventsPage(fixture)).rejects.toBeInstanceOf(SiteHistoryDivergedError);
  });
});

describe('versions: list and restore', () => {
  const temp = new TempFolders();
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => undefined));
  afterEach(async () => {
    vi.restoreAllMocks();
    await temp.removeAll();
  });

  it('restores the files of an earlier version, removing later files but keeping the CHANGELOG and history', async () => {
    const fixture = await createEditingSite(temp, { github: false });
    await addEventsPage(fixture);
    const versions = await listSiteVersions(fixture.folder, 'git');
    expect(versions.map((version) => version.description)).toEqual(['Added the page /events', 'Created the website']);
    const first = versions[1];
    if (first === undefined) throw new Error('missing version');
    const site = await requireEditableSite(fixture.folder);
    await saveSiteChange(site, { apply: async () => restoreFilesFrom(site.folder, await findSiteVersion(site.folder, first.version, 'git'), 'git'), describe: () => 'Went back' }, fixture.dependencies);
    expect(existsSync(path.join(fixture.folder, 'src', 'content', 'pages', 'events.md'))).toBe(false);
    expect(await readSiteFile(fixture.folder, 'src', 'data', 'navigation.json')).not.toContain('/events');
    expect(await readSiteFile(fixture.folder, 'CHANGELOG.md')).toMatch(/- 2026-12-13: Went back\n- 2026-12-13: Added the page \/events\n/);
    expect(await commitMessages(fixture.folder)).toHaveLength(3);
  });

  it('refuses ids that are not saved versions, including option-like and branch names', async () => {
    const fixture = await createEditingSite(temp, { github: false });
    for (const version of ['main', '--all', 'deadbeefdeadbeef', 'HEAD~1']) {
      await expect(findSiteVersion(fixture.folder, version, 'git'), version).rejects.toBeInstanceOf(VersionNotFoundError);
    }
  });
});
